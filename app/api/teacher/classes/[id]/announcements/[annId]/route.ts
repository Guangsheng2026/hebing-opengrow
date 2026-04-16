/**
 * 单个公告 API
 * DELETE: 删除公告
 */

import { NextRequest, NextResponse } from 'next/server';
import { getClassService } from '@/lib/modules/class';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

interface RouteParams {
  params: Promise<{ id: string; annId: string }>;
}

export async function DELETE(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id: classId, annId } = await params;

    const service = getClassService();
    const success = await service.deleteAnnouncement(classId, annId, auth.userId);

    return NextResponse.json({ success });
  } catch (error) {
    console.error('删除公告失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '删除失败' },
      { status: 500 }
    );
  }
}
