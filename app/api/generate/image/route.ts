/**
 * Image Generation API
 *
 * Generates an image from a text prompt using the specified provider.
 * Called by the client during media generation after slides are produced.
 *
 * POST /api/generate/image
 *
 * Headers:
 *   x-image-provider: ImageProviderId (optional, will use Coze built-in if not configured)
 *   x-api-key: string (optional, server fallback)
 *   x-base-url: string (optional, server fallback)
 *
 * Body: { prompt, negativePrompt?, width?, height?, aspectRatio?, style? }
 * Response: { success: boolean, result?: ImageGenerationResult, error?: string }
 */

import { NextRequest } from 'next/server';
import { generateImage, aspectRatioToDimensions } from '@/lib/media/image-providers';
import { resolveImageApiKey, resolveImageBaseUrl } from '@/lib/server/provider-config';
import type { ImageProviderId, ImageGenerationOptions } from '@/lib/media/types';
import { createLogger } from '@/lib/logger';
import { apiError, apiSuccess } from '@/lib/server/api-response';
import { validateUrlForSSRF } from '@/lib/server/ssrf-guard';
import { ImageGenerationClient, Config } from 'coze-coding-dev-sdk';

const log = createLogger('ImageGeneration API');

export const maxDuration = 60;

/**
 * 使用 Coze 内置 SDK 生成图片
 */
async function generateWithCozeBuiltin(
  options: ImageGenerationOptions,
  customHeaders?: Record<string, string>
): Promise<{ url?: string; base64?: string }> {
  const config = new Config();
  const client = new ImageGenerationClient(config, customHeaders);

  // 计算尺寸
  // ⭐ Coze 图片生成 API 支持非正方形尺寸
  // 对于竖版 9:16 (如 1024x1820)，宽度必须 >= 1024
  let size = '1024:1820'; // 默认使用 9:16 竖版比例
  if (options.width && options.height) {
    // 计算比例并选择最接近的预设比例
    const ratio = options.width / options.height;
    
    if (ratio > 1.3) {
      // 横向：16:9 或更宽
      size = '16:9';
    } else if (ratio > 0.8) {
      // 接近正方形
      size = '1:1';
    } else {
      // 竖向：9:16 或更窄
      size = '9:16';
    }
    
    log.info(`[generateWithCozeBuiltin] 使用比例: ${size}, 原始尺寸: ${options.width}x${options.height}`);
  }

  const response = await client.generate({
    prompt: options.prompt,
    size,
    watermark: false,
  });

  const helper = client.getResponseHelper(response);

  if (!helper.success) {
    throw new Error(helper.errorMessages.join('; ') || 'Image generation failed');
  }

  return {
    url: helper.imageUrls[0],
    base64: helper.imageB64List[0],
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ImageGenerationOptions;

    if (!body.prompt) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'Missing prompt');
    }

    const providerId = request.headers.get('x-image-provider') as ImageProviderId | null;
    const clientApiKey = request.headers.get('x-api-key') || undefined;
    const clientBaseUrl = request.headers.get('x-base-url') || undefined;
    const clientModel = request.headers.get('x-image-model') || undefined;

    // 提取 customHeaders for Coze SDK
    const customHeaders: Record<string, string> = {};
    request.headers.forEach((value, key) => {
      if (key.startsWith('x-')) {
        customHeaders[key] = value;
      }
    });

    if (clientBaseUrl && process.env.NODE_ENV === 'production') {
      const ssrfError = validateUrlForSSRF(clientBaseUrl);
      if (ssrfError) {
        return apiError('INVALID_URL', 403, ssrfError);
      }
    }

    // Resolve dimensions from aspect ratio if not explicitly set
    if (!body.width && !body.height && body.aspectRatio) {
      const dims = aspectRatioToDimensions(body.aspectRatio);
      body.width = dims.width;
      body.height = dims.height;
    }

    // 尝试使用配置的提供商
    let result: { url?: string; base64?: string } = {};

    if (providerId) {
      const apiKey = clientBaseUrl
        ? clientApiKey || ''
        : resolveImageApiKey(providerId, clientApiKey);

      if (apiKey) {
        log.info(`Using configured image provider: ${providerId}`);
        const baseUrl = clientBaseUrl ? clientBaseUrl : resolveImageBaseUrl(providerId, clientBaseUrl);

        log.info(
          `Generating image: provider=${providerId}, model=${clientModel || 'default'}, ` +
            `prompt="${body.prompt.slice(0, 80)}...", size=${body.width ?? 'auto'}x${body.height ?? 'auto'}`,
        );

        const genResult = await generateImage({ providerId, apiKey, baseUrl, model: clientModel }, body);
        result = {
          url: genResult.url,
          base64: genResult.base64,
        };
      }
    }

    // 如果没有配置提供商或 API Key，使用 Coze 内置 SDK
    if (!result.url && !result.base64) {
      log.info('Using Coze built-in image generation');
      const cozeResult = await generateWithCozeBuiltin(body, customHeaders);
      result = {
        url: cozeResult.url,
        base64: cozeResult.base64,
      };
    }

    return apiSuccess({ result });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Detect content safety filter rejections (e.g. Seedream OutputImageSensitiveContentDetected)
    if (message.includes('SensitiveContent') || message.includes('sensitive information')) {
      log.warn(`Image blocked by content safety filter: ${message}`);
      return apiError('CONTENT_SENSITIVE', 400, message);
    }
    log.error('Image generation error:', error);
    return apiError('INTERNAL_ERROR', 500, message);
  }
}
