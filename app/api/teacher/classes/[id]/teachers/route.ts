/**
 * 班级教师管理 API
 * 
 * GET: 获取班级教师列表
 * POST: 邀请教师加入班级
 * PUT: 更新教师角色
 * DELETE: 移除教师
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

    // 检查权限
    const hasAccess = await classService.checkPermission(id, auth.userId, 'view');
    if (!hasAccess) {
      return NextResponse.json({ error: '没有权限查看班级教师' }, { status: 403 });
    }

    const classDetail = await classService.getClassById(id, auth.userId);
    
    return NextResponse.json({
      success: true,
      teachers: classDetail?.teachers || [],
    });
  } catch (error) {
    console.error('[Class Teachers API] 获取教师列表失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取教师列表失败' },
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
    const { email, role } = body;

    if (!email) {
      return NextResponse.json({ error: '请输入教师邮箱' }, { status: 400 });
    }

    const classService = getClassService();
    const invitation = await classService.inviteTeacher(id, auth.userId, {
      class_id: id,
      email,
      role: role || 'assistant_teacher',
    });

    // 生成邀请链接
    const baseUrl = process.env.COZE_PROJECT_DOMAIN_DEFAULT || 
                    process.env.NEXT_PUBLIC_SITE_URL || 
                    'http://localhost:5000';
    const inviteLink = `${baseUrl}/teacher/invitations?code=${invitation.invite_code}`;

    return NextResponse.json({
      success: true,
      invitation,
      invite_link: inviteLink,
      message: '邀请已创建，请复制链接发送给被邀请人',
    });
  } catch (error) {
    console.error('[Class Teachers API] 邀请教师失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '邀请教师失败' },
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
    const { teacher_id, role } = body;

    if (!teacher_id || !role) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const classService = getClassService();
    const result = await classService.updateTeacherRole(id, auth.userId, {
      class_id: id,
      teacher_id,
      role,
    });

    if (!result) {
      return NextResponse.json({ error: '更新教师角色失败' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: '教师角色已更新',
    });
  } catch (error) {
    console.error('[Class Teachers API] 更新教师角色失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '更新教师角色失败' },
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
    const teacherId = url.searchParams.get('teacher_id');

    if (!teacherId) {
      return NextResponse.json({ error: '缺少教师ID' }, { status: 400 });
    }

    const classService = getClassService();
    const success = await classService.removeTeacher(id, auth.userId, teacherId);

    if (!success) {
      return NextResponse.json({ error: '移除教师失败' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: '教师已移除',
    });
  } catch (error) {
    console.error('[Class Teachers API] 移除教师失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '移除教师失败' },
      { status: 500 }
    );
  }
}
