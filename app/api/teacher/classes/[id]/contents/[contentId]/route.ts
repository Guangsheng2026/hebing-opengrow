/**
 * 单个内容 API
 * DELETE: 移除班级内容
 */

import { NextRequest, NextResponse } from 'next/server';
import { getClassService } from '@/lib/modules/class';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { ContentType } from '@/lib/modules/class/types';

interface RouteParams {
  params: Promise<{ id: string; contentId: string }>;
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

    const { id: classId, contentId } = await params;
    const { searchParams } = new URL(request.url);
    const contentType = searchParams.get('type') as ContentType;

    if (!contentType) {
      return NextResponse.json(
        { error: '缺少内容类型参数' },
        { status: 400 }
      );
    }

    const service = getClassService();
    const success = await service.removeContent(classId, contentId, contentType, auth.userId);

    return NextResponse.json({ success });
  } catch (error) {
    console.error('移除内容失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '移除失败' },
      { status: 500 }
    );
  }
}
