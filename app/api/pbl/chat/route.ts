/**
 * PBL Chat API
 *
 * 统一的 PBL 对话接口，支持多种对话场景：
 * - NPC 对话
 * - 场景内容生成
 * - 评价报告生成
 *
 * 使用 Coze 内置模型，无需配置 API Key。
 */

import { NextRequest } from 'next/server';
import { callLLM, streamLLM } from '@/lib/ai/llm';
import { createCozeModel } from '@/lib/ai/coze-adapter';
import { apiError, apiSuccess } from '@/lib/server/api-response';
import { createLogger } from '@/lib/logger';
import { getQuickModelId } from '@/lib/server/model-config-service';

const log = createLogger('PBL-Chat');

export const maxDuration = 60;

interface PBLChatRequest {
  type: 'npc' | 'content' | 'evaluation';
  userId: string;
  messages: { role: 'user' | 'assistant' | 'system'; content: string }[];
  context?: {
    scenarioTitle?: string;
    chapterTitle?: string;
    chapterTask?: string;
    npcName?: string;
    npcPersonality?: string;
    criteria?: Record<string, unknown>;
  };
  stream?: boolean;
}

/**
 * 构建 NPC 对话系统提示词
 */
function buildNPCSystemPrompt(context: PBLChatRequest['context']): string {
  return `你是一个实训场景中的 NPC 角色。

当前场景：${context?.scenarioTitle || '实训场景'}
当前章节：${context?.chapterTitle || '当前章节'}
章节任务：${context?.chapterTask || '进行中'}
你的角色：${context?.npcName || '导师'}
角色性格：${context?.npcPersonality || '专业、友善'}

请以你的角色身份进行回复，引导学生完成实训任务。
回复要自然、专业，符合角色性格设定。`;
}

/**
 * 构建内容生成系统提示词
 */
function buildContentSystemPrompt(): string {
  return `你是一个教学设计专家，擅长生成实训场景内容。

你的任务是根据用户的需求生成高质量的教学内容，包括：
- 场景大纲
- 章节内容
- 知识点描述

输出格式要求：
- 结构清晰
- 内容专业
- 适合教学使用`;
}

/**
 * 构建评价报告系统提示词
 */
function buildEvaluationSystemPrompt(context: PBLChatRequest['context']): string {
  return `你是一个实训评价专家，负责根据学生的表现生成评价报告。

评价标准：${JSON.stringify(context?.criteria || {}, null, 2)}

请根据对话记录，从以下维度进行评价：
1. 知识掌握程度
2. 问题解决能力
3. 沟通表达能力
4. 职业素养

输出格式要求（JSON）：
{
  "overall_score": 0-100,
  "dimensions": {
    "knowledge": { "score": 0-100, "feedback": "..." },
    "problem_solving": { "score": 0-100, "feedback": "..." },
    "communication": { "score": 0-100, "feedback": "..." },
    "professionalism": { "score": 0-100, "feedback": "..." }
  },
  "strengths": ["优点1", "优点2"],
  "improvements": ["改进建议1", "改进建议2"],
  "summary": "总体评价..."
}`;
}

export async function POST(req: NextRequest) {
  try {
    const body: PBLChatRequest = await req.json();

    if (!body.messages || body.messages.length === 0) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'Missing required field: messages');
    }

    log.info(`PBL Chat request: type=${body.type}, userId=${body.userId}, messages=${body.messages.length}`);

    // 提取 customHeaders for Coze SDK
    const customHeaders: Record<string, string> = {};
    req.headers.forEach((value, key) => {
      if (key.startsWith('x-')) {
        customHeaders[key] = value;
      }
    });

    // 使用统一模型配置服务获取模型 ID
    const baseModelId = await getQuickModelId('llm');
    const modelId = body.type === 'evaluation' ? baseModelId : baseModelId; // 可以根据需要区分不同任务类型使用不同模型
    const languageModel = createCozeModel({ modelId, customHeaders });

    // 构建系统提示词
    let systemPrompt = '';
    switch (body.type) {
      case 'npc':
        systemPrompt = buildNPCSystemPrompt(body.context);
        break;
      case 'content':
        systemPrompt = buildContentSystemPrompt();
        break;
      case 'evaluation':
        systemPrompt = buildEvaluationSystemPrompt(body.context);
        break;
      default:
        systemPrompt = buildNPCSystemPrompt(body.context);
    }

    // 构建消息
    const messages = [
      { role: 'system' as const, content: systemPrompt },
      ...body.messages
        .filter((m) => m.role !== 'system')
        .map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        })),
    ];

    // 流式响应
    if (body.stream) {
      const encoder = new TextEncoder();
      const { readable, writable } = new TransformStream();
      const writer = writable.getWriter();

      // 后台执行流式生成
      (async () => {
        try {
          const result = streamLLM(
            {
              model: languageModel,
              messages,
            },
            'pbl-chat-stream',
          );

          for await (const chunk of result.textStream) {
            const data = `data: ${JSON.stringify({ content: chunk })}\n\n`;
            await writer.write(encoder.encode(data));
          }

          await writer.write(encoder.encode('data: [DONE]\n\n'));
          await writer.close();
        } catch (error) {
          log.error('Stream error:', error);
          const errorMessage = error instanceof Error ? error.message : String(error);
          await writer.write(encoder.encode(`data: ${JSON.stringify({ error: errorMessage })}\n\n`));
          await writer.close();
        }
      })();

      return new Response(readable, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        },
      });
    }

    // 非流式响应
    const result = await callLLM(
      {
        model: languageModel,
        messages,
      },
      'pbl-chat',
    );

    // 对于评价报告，尝试解析 JSON
    if (body.type === 'evaluation') {
      try {
        const jsonMatch = result.text.match(/```json\s*([\s\S]*?)\s*```/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[1]);
          return apiSuccess({ content: result.text, parsed });
        }
        return apiSuccess({ content: result.text });
      } catch {
        return apiSuccess({ content: result.text });
      }
    }

    return apiSuccess({ content: result.text });
  } catch (error) {
    log.error('PBL Chat error:', error);
    return apiError(
      'INTERNAL_ERROR',
      500,
      error instanceof Error ? error.message : 'Failed to process request',
    );
  }
}
