import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserIdFromRequest } from '@/lib/auth/auth-utils';
import { getOpenMicService, SimpleLLMClient } from '@/lib/modules/open-mic';
import { resolveModel } from '@/lib/server/resolve-model';
import { createLogger } from '@/lib/logger';
import { getQuickModelId } from '@/lib/server/model-config-service';

const log = createLogger('OpenMicGenerateDialoguesAPI');

/**
 * POST /api/open-mic/sessions/[id]/generate-dialogues
 * 生成AI对话
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const userId = await getCurrentUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json(
        { success: false, error: '未登录' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { turnCount = 10 } = body;

    const service = getOpenMicService();

    // 获取LLM客户端
    const modelId = await getQuickModelId('llm');
    const modelConfig = resolveModel({
      modelString: `coze:${modelId}`,
    });
    const llmClient = new SimpleLLMClient(modelConfig.model);

    // 生成对话
    await service.generateAIDialogues(id, llmClient, turnCount);

    return NextResponse.json({
      success: true,
      message: '对话生成成功',
    });
  } catch (error) {
    log.error('Generate dialogues failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : '生成对话失败',
      },
      { status: 500 }
    );
  }
}
