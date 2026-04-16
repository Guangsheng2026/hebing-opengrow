/**
 * 班级公告 API
 * GET: 获取公告列表
 * POST: 创建公告
 */

import { NextRequest, NextResponse } from 'next/server';
import { getClassService } from '@/lib/modules/class';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id: classId } = await params;
    const { searchParams } = new URL(request.url);

    const type = searchParams.get('type') as 'notice' | 'homework' | 'exam' | 'activity' | null;
    const status = searchParams.get('status') as 'draft' | 'published' | null;
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '20');

    const service = getClassService();
    const result = await service.getAnnouncements(classId, auth.userId, {
      type: type || undefined,
      status: status || undefined,
      page,
      pageSize,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error('获取班级公告失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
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

    const { id: classId } = await params;
    const body = await request.json();

    const { title, content, type, priority, attachments, status } = body;

    if (!title || !content || !type) {
      return NextResponse.json(
        { error: '缺少必要参数' },
        { status: 400 }
      );
    }

    const service = getClassService();
    const announcement = await service.createAnnouncement(classId, auth.userId, {
      class_id: classId,
      title,
      content,
      type,
      priority,
      attachments,
      status,
    });

    return NextResponse.json({ success: true, data: announcement });
  } catch (error) {
    console.error('创建公告失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '创建失败' },
      { status: 500 }
    );
  }
}
