/**
 * 公告已读 API
 * POST: 标记公告已读
 */

import { NextRequest, NextResponse } from 'next/server';
import { getClassService } from '@/lib/modules/class';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

interface RouteParams {
  params: Promise<{ id: string; annId: string }>;
}

export async function POST(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { annId } = await params;

    const service = getClassService();
    const success = await service.markAnnouncementRead(annId, auth.userId);

    return NextResponse.json({ success });
  } catch (error) {
    console.error('标记已读失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '操作失败' },
      { status: 500 }
    );
  }
}
