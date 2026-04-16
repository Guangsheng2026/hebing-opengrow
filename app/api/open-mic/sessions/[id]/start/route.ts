import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserIdFromRequest } from '@/lib/auth/auth-utils';
import { getOpenMicService } from '@/lib/modules/open-mic';
import { createLogger } from '@/lib/logger';

const log = createLogger('OpenMicSessionStatusAPI');

/**
 * POST /api/open-mic/sessions/[id]/start
 * 开始会话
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

    // 开始会话
    await service.updateSessionStatus(id, 'active');

    return NextResponse.json({
      success: true,
      message: '会话已开始',
    });
  } catch (error) {
    log.error('Start session failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : '开始会话失败',
      },
      { status: 500 }
    );
  }
}
