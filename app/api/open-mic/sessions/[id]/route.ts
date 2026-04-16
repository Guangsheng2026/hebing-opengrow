import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserIdFromRequest } from '@/lib/auth/auth-utils';
import { getOpenMicService } from '@/lib/modules/open-mic';
import { createLogger } from '@/lib/logger';

const log = createLogger('OpenMicSessionDetailAPI');

/**
 * GET /api/open-mic/sessions/[id]
 * 获取开放麦会话详情
 */
export async function GET(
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
    const session = await service.getSessionWithDetails(id);

    if (!session) {
      return NextResponse.json(
        { success: false, error: '会话不存在' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      session,
    });
  } catch (error) {
    log.error('Get open mic session detail failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : '获取会话详情失败',
      },
      { status: 500 }
    );
  }
}
