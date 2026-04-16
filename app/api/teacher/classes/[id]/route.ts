/**
 * 单个班级 API
 * 
 * GET: 获取班级详情
 * PUT: 更新班级信息
 * DELETE: 删除班级（软删除）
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
    const classService = getClassService();
    const classDetail = await classService.getClassById(id, auth.userId);

    if (!classDetail) {
      return NextResponse.json({ error: '班级不存在' }, { status: 404 });
    }

    // 检查是否有权限查看
    const hasAccess = await classService.checkPermission(id, auth.userId, 'view');
    if (!hasAccess) {
      return NextResponse.json({ error: '没有权限查看该班级' }, { status: 403 });
    }

    return NextResponse.json({
      success: true,
      class: classDetail,
    });
  } catch (error) {
    console.error('[Class Detail API] 获取班级详情失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取班级详情失败' },
      { status: 500 }
    );
  }
}

export async function PUT(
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

    const classService = getClassService();
    const updatedClass = await classService.updateClass(id, auth.userId, body);

    if (!updatedClass) {
      return NextResponse.json({ error: '更新班级失败' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      class: updatedClass,
      message: '班级更新成功',
    });
  } catch (error) {
    console.error('[Class Detail API] 更新班级失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '更新班级失败' },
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
    const classService = getClassService();
    const success = await classService.deleteClass(id, auth.userId);

    if (!success) {
      return NextResponse.json({ error: '删除班级失败' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: '班级已删除',
    });
  } catch (error) {
    console.error('[Class Detail API] 删除班级失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '删除班级失败' },
      { status: 500 }
    );
  }
}
