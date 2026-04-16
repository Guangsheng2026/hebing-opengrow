/**
 * 通知统计 API
 * 
 * GET /api/notifications/stats - 获取通知统计
 */

import { NextRequest, NextResponse } from 'next/server';
import { getNotificationService } from '@/lib/modules/notification';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    
    if (!userId) {
      return NextResponse.json(
        { success: false, error: { code: 'VALIDATION_ERROR', message: '缺少 userId 参数' } },
        { status: 400 }
      );
    }
    
    const service = getNotificationService();
    const stats = await service.getStats(userId);
    
    return NextResponse.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error('[NotificationStatsAPI] GET error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: '获取统计失败' } },
      { status: 500 }
    );
  }
}
