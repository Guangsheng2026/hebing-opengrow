import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserIdFromRequest } from '@/lib/auth/auth-utils';
import { getOpenMicService } from '@/lib/modules/open-mic';
import { createLogger } from '@/lib/logger';

const log = createLogger('OpenMicSessionCompleteAPI');

/**
 * POST /api/open-mic/sessions/[id]/complete
 * 完成会话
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

    // 完成会话
    await service.updateSessionStatus(id, 'completed');

    return NextResponse.json({
      success: true,
      message: '会话已完成',
    });
  } catch (error) {
    log.error('Complete session failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : '完成会话失败',
      },
      { status: 500 }
    );
  }
}
