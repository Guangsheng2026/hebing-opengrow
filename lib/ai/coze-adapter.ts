/**
 * Coze Language Model Provider
 *
 * Creates an OpenAI-compatible provider that internally routes requests
 * through the Coze built-in SDK. This allows using Coze models within
 * OpenMAIC's provider system without implementing the full LanguageModel interface.
 *
 * IMPORTANT: This adapter should only be used on the server side.
 */

import 'server-only';

import { createOpenAI } from '@ai-sdk/openai';
import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { createLogger } from '@/lib/logger';

const log = createLogger('CozeAdapter');

/**
 * Coze provider configuration
 */
export interface CozeProviderConfig {
  modelId: string;
  customHeaders?: Record<string, string>;
}

// Singleton Coze client
let cozeClient: LLMClient | null = null;

function getCozeClient(customHeaders?: Record<string, string>): LLMClient {
  if (!cozeClient) {
    const config = new Config();
    cozeClient = new LLMClient(config, customHeaders);
  }
  return cozeClient;
}

/**
 * Create a Coze-backed language model using OpenAI-compatible interface
 *
 * This creates an OpenAI provider instance with a custom fetch wrapper
 * that routes requests through the Coze SDK.
 */
export function createCozeModel(config: CozeProviderConfig) {
  const cozeClient = getCozeClient(config.customHeaders);

  // Create OpenAI-compatible provider with custom fetch
  const openai = createOpenAI({
    apiKey: 'coze-placeholder', // Required by SDK but not used
    baseURL: 'https://coze.internal/v1', // Placeholder URL

    // Custom fetch that intercepts requests and routes through Coze SDK
    fetch: async (url: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const urlString = url.toString();

      // Parse the request body
      let requestBody: {
        messages?: Array<{
          role: string;
          content: string | Array<{ type: string; text?: string; image_url?: { url: string } }>;
        }>;
        stream?: boolean;
        temperature?: number;
        model?: string;
      } = {};

      if (init?.body && typeof init.body === 'string') {
        try {
          requestBody = JSON.parse(init.body);
        } catch {
          log.error('Failed to parse request body');
        }
      }

      // Determine streaming mode - respect the original request setting
      const isStream = requestBody.stream ?? false;
      const messages = requestBody.messages || [];
      const model = requestBody.model || config.modelId;
      const temperature = requestBody.temperature;

      // Convert messages to Coze format
      const cozeMessages = messages.map((msg) => {
        const role = msg.role as 'system' | 'user' | 'assistant';
        if (typeof msg.content === 'string') {
          return { role, content: msg.content };
        }
        // Handle multimodal content
        if (Array.isArray(msg.content)) {
          const textParts = msg.content.filter((p) => p.type === 'text');
          const imageParts = msg.content.filter((p) => p.type === 'image_url');

          if (imageParts.length > 0) {
            return {
              role,
              content: [
                { type: 'text' as const, text: textParts.map((p) => p.text || '').join('\n') },
                ...imageParts.map((p) => ({
                  type: 'image_url' as const,
                  image_url: { url: p.image_url?.url || '' },
                })),
              ],
            };
          }
          return { role, content: textParts.map((p) => p.text || '').join('\n') };
        }
        return { role, content: '' };
      });

      log.info(`Coze request: model=${model}, messages=${cozeMessages.length}, stream=${isStream}`);

      // For non-streaming requests, use invoke() directly
      if (!isStream) {
        log.debug('Starting Coze invoke (non-stream)...');
        try {
          const response = await cozeClient.invoke(cozeMessages, {
            model,
            temperature,
          });

          log.info(`Coze invoke completed, response length: ${response.content?.length || 0}`);

          const responseData = {
            id: `chatcmpl-${Date.now()}`,
            object: 'chat.completion',
            created: Math.floor(Date.now() / 1000),
            model,
            choices: [
              {
                index: 0,
                message: {
                  role: 'assistant',
                  content: response.content,
                },
                finish_reason: 'stop',
              },
            ],
            usage: {
              prompt_tokens: 0,
              completion_tokens: 0,
              total_tokens: 0,
            },
          };

          return new Response(JSON.stringify(responseData), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
            },
          });
        } catch (error) {
          log.error('Coze invoke error:', error);
          return new Response(
            JSON.stringify({
              error: {
                message: error instanceof Error ? error.message : 'Unknown error',
                type: 'coze_error',
              },
            }),
            {
              status: 500,
              headers: {
                'Content-Type': 'application/json',
              },
            },
          );
        }
      }

      // Streaming response
      try {
        log.debug('Starting Coze stream...');
        const stream = cozeClient.stream(cozeMessages, {
          model,
          temperature,
        });

        // Create a ReadableStream from the Coze stream
        const readableStream = new ReadableStream<Uint8Array>({
          async start(controller) {
            const encoder = new TextEncoder();
            let id = `chatcmpl-${Date.now()}`;
            let chunkCount = 0;

            try {
              for await (const chunk of stream) {
                chunkCount++;
                if (chunk.content) {
                  const text = chunk.content.toString();
                  log.debug(`Stream chunk ${chunkCount}: ${text.substring(0, 100)}...`);
                  // Format as SSE data
                  const sseData = JSON.stringify({
                    id,
                    object: 'chat.completion.chunk',
                    created: Math.floor(Date.now() / 1000),
                    model,
                    choices: [
                      {
                        index: 0,
                        delta: { content: text },
                        finish_reason: null,
                      },
                    ],
                  });
                  controller.enqueue(encoder.encode(`data: ${sseData}\n\n`));
                }
              }

              log.info(`Coze stream completed with ${chunkCount} chunks`);
              // Send final chunk
              const finalData = JSON.stringify({
                id,
                object: 'chat.completion.chunk',
                created: Math.floor(Date.now() / 1000),
                model,
                choices: [
                  {
                    index: 0,
                    delta: {},
                    finish_reason: 'stop',
                  },
                ],
              });
              controller.enqueue(encoder.encode(`data: ${finalData}\n\n`));
              controller.enqueue(encoder.encode('data: [DONE]\n\n'));
              controller.close();
            } catch (error) {
              log.error('Stream error:', error);
              controller.error(error);
            }
          },
        });

        return new Response(readableStream, {
          status: 200,
          headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
          },
        });
      } catch (error) {
        log.error('Coze stream error:', error);
        return new Response(
          JSON.stringify({
            error: {
              message: error instanceof Error ? error.message : 'Unknown error',
              type: 'coze_error',
            },
          }),
          {
            status: 500,
            headers: {
              'Content-Type': 'application/json',
            },
          },
        );
      }
    },
  });

  // Return the chat model
  return openai.chat(config.modelId);
}
