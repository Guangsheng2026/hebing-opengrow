import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserIdFromRequest } from '@/lib/auth/auth-utils';
import { getOpenMicService, SimpleLLMClient } from '@/lib/modules/open-mic';
import { resolveModel } from '@/lib/server/resolve-model';
import { createLogger } from '@/lib/logger';
import { getQuickModelId } from '@/lib/server/model-config-service';

const log = createLogger('OpenMicGenerateSummaryAPI');

/**
 * POST /api/open-mic/sessions/[id]/generate-summary
 * 生成会议纪要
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

    const service = getOpenMicService();

    // 获取LLM客户端
    const modelId = await getQuickModelId('llm');
    const modelConfig = resolveModel({
      modelString: `coze:${modelId}`,
    });
    const llmClient = new SimpleLLMClient(modelConfig.model);

    // 生成纪要
    const summary = await service.generateSummary(id, llmClient);

    return NextResponse.json({
      success: true,
      summary,
    });
  } catch (error) {
    log.error('Generate summary failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : '生成纪要失败',
      },
      { status: 500 }
    );
  }
}
