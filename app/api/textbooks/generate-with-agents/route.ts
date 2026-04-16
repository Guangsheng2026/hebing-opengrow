import { NextRequest } from 'next/server';
import { runTextbookPipeline } from '@/lib/server/textbook-agents-pipeline';
import type { TextbookPipelineProgress } from '@/lib/server/textbook-agents-types';
import { createLogger } from '@/lib/logger';

const log = createLogger('GenerateWithAgents');

/**
 * 多智能体教材生成 API
 * 
 * 流程：
 * 1. 学科分析 → 确定图片策略
 * 2. 章节设计 → 架构师生成设计稿（规划图片类型、位置、数量）
 * 3. 内容生成 → 作者根据设计稿编写内容，预留图片位置
 * 4. 图片生成 → 插画师根据需求生成图片
 * 5. 整合润色 → 编辑整合内容和图片
 * 
 * 特点：
 * - 先设计再实施，每章节都有详细的设计稿
 * - 根据学科特点自动调整图片策略
 * - 支持停止生成
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { textbook_id, enable_illustrations = true } = body;

    if (!textbook_id) {
      return new Response(JSON.stringify({ error: '缺少 textbook_id' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const baseUrl = process.env.COZE_PROJECT_DOMAIN_DEFAULT || `http://localhost:5000`;

    // 创建流式响应
    const encoder = new TextEncoder();
    let abortController: AbortController | null = null;

    const stream = new ReadableStream({
      async start(controller) {
        abortController = new AbortController();

        const sendProgress = async (progress: TextbookPipelineProgress) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: 'progress',
            ...progress
          })}\n\n`));
        };

        try {
          const result = await runTextbookPipeline({
            textbookId: textbook_id,
            baseUrl,
            onProgress: sendProgress,
            abortSignal: abortController.signal,
          });

          // 发送完成信号
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: 'completed',
            stats: result.stats,
          })}\n\n`));
          controller.close();

        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: 'error',
            error: errorMessage
          })}\n\n`));
          controller.close();
        }
      },
      cancel() {
        // 客户端断开连接时停止生成
        if (abortController) {
          abortController.abort();
        }
      }
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });

  } catch (error) {
    log.error('生成失败:', error);
    return new Response(JSON.stringify({
      error: error instanceof Error ? error.message : '生成失败'
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
