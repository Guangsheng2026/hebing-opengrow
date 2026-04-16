/**
 * 班级学生管理 API
 * 
 * GET: 获取班级学生列表
 * POST: 添加学生
 * DELETE: 移除学生
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getClassService } from '@/lib/modules/class';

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

    const { id } = await params;
    const url = new URL(request.url);
    const page = parseInt(url.searchParams.get('page') || '1');
    const pageSize = parseInt(url.searchParams.get('pageSize') || '20');

    const classService = getClassService();

    // 检查权限
    const hasAccess = await classService.checkPermission(id, auth.userId, 'view');
    if (!hasAccess) {
      return NextResponse.json({ error: '没有权限查看班级学生' }, { status: 403 });
    }

    const result = await classService.getClassStudents(id, auth.userId, page, pageSize);

    return NextResponse.json({
      success: true,
      ...result,
      page,
      pageSize,
    });
  } catch (error) {
    console.error('[Class Students API] 获取学生列表失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取学生列表失败' },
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

    const { id } = await params;
    const body = await request.json();
    const { student_ids } = body;

    if (!student_ids || !Array.isArray(student_ids) || student_ids.length === 0) {
      return NextResponse.json({ error: '请选择要添加的学生' }, { status: 400 });
    }

    const classService = getClassService();
    const result = await classService.addStudents(id, auth.userId, student_ids);

    return NextResponse.json({
      success: true,
      ...result,
      message: `成功添加 ${result.added} 名学生${result.skipped > 0 ? `，${result.skipped} 名已在班级中` : ''}`,
    });
  } catch (error) {
    console.error('[Class Students API] 添加学生失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '添加学生失败' },
      { status: 500 }
    );
  }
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

    const { id } = await params;
    const url = new URL(request.url);
    const studentId = url.searchParams.get('student_id');

    if (!studentId) {
      return NextResponse.json({ error: '缺少学生ID' }, { status: 400 });
    }

    const classService = getClassService();
    const success = await classService.removeStudent(id, auth.userId, studentId);

    if (!success) {
      return NextResponse.json({ error: '移除学生失败' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: '学生已移除',
    });
  } catch (error) {
    console.error('[Class Students API] 移除学生失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '移除学生失败' },
      { status: 500 }
    );
  }
}
