import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserIdFromRequest } from '@/lib/auth/auth-utils';
import { getOpenMicService, SimpleLLMClient } from '@/lib/modules/open-mic';
import { resolveModel } from '@/lib/server/resolve-model';
import { createLogger } from '@/lib/logger';
import { getQuickModelId } from '@/lib/server/model-config-service';

const log = createLogger('OpenMicGenerateReportAPI');

/**
 * POST /api/open-mic/sessions/[id]/generate-report
 * 生成可视化报告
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
    const { chartType = 'wordcloud' } = body;

    const service = getOpenMicService();

    // 获取LLM客户端
    const modelId = await getQuickModelId('llm');
    const modelConfig = resolveModel({
      modelString: `coze:${modelId}`,
    });
    const llmClient = new SimpleLLMClient(modelConfig.model);

    // 生成报告
    const report = await service.generateReport(id, chartType, llmClient);

    return NextResponse.json({
      success: true,
      report,
    });
  } catch (error) {
    log.error('Generate report failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : '生成报告失败',
      },
      { status: 500 }
    );
  }
}
