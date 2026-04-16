/**
 * 单条作业 API
 * 
 * GET: 获取作业详情
 * PUT: 更新作业
 * DELETE: 删除作业
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAssignmentService } from '@/lib/modules/assignment';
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

    const { id } = await params;
    const service = getAssignmentService();
    const assignment = await service.getAssignment(id);

    if (!assignment) {
      return NextResponse.json({ error: '作业不存在' }, { status: 404 });
    }

    return NextResponse.json(assignment);
  } catch (error) {
    console.error('获取作业详情失败:', error);
    return NextResponse.json(
      { error: '获取作业详情失败' },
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
    const { title, description, status, questions, startTime, endTime, settings } = body;

    const service = getAssignmentService();
    
    // 检查权限（只有创建者可以修改）
    const assignment = await service.getAssignment(id);
    if (!assignment) {
      return NextResponse.json({ error: '作业不存在' }, { status: 404 });
    }

    if (assignment.creatorId !== auth.userId) {
      const allowedRoles = ['platform_admin', 'tenant_admin'];
      const hasPermission = allowedRoles.includes(auth.userType || '');
      
      if (!hasPermission) {
        return NextResponse.json({ error: '无权限修改此作业' }, { status: 403 });
      }
    }

    const updated = await service.updateAssignment(id, {
      title,
      description,
      status,
      questions,
      startTime,
      endTime,
      settings,
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('更新作业失败:', error);
    return NextResponse.json(
      { error: '更新作业失败' },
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
    const service = getAssignmentService();

    // 检查权限
    const assignment = await service.getAssignment(id);
    if (!assignment) {
      return NextResponse.json({ error: '作业不存在' }, { status: 404 });
    }

    if (assignment.creatorId !== auth.userId) {
      const allowedRoles = ['platform_admin', 'tenant_admin'];
      const hasPermission = allowedRoles.includes(auth.userType || '');
      
      if (!hasPermission) {
        return NextResponse.json({ error: '无权限删除此作业' }, { status: 403 });
      }
    }

    await service.deleteAssignment(id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除作业失败:', error);
    return NextResponse.json(
      { error: '删除作业失败' },
      { status: 500 }
    );
  }
}
