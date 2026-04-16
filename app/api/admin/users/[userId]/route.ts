/**
 * 用户详情管理 API
 * 支持修改用户权限配置
 */

import { NextRequest, NextResponse } from 'next/server';
import { userService } from '@/lib/services/user-service';
import { userPermissionService } from '@/lib/services/user-permission-service';
import { extractToken } from '@/lib/auth/auth-utils';

interface UserPermissionConfig {
  userId: string;
  userType: string;
  tenantId: string;
  // 学生配置
  studentConfig?: {
    classId: string;
    studentNumber?: string;
    enrollmentYear?: number;
    enrollmentSemester?: number;
  };
  // 教师配置
  teacherConfig?: {
    classRelations?: Array<{
      classId: string;
      roleType: 'head_teacher' | 'subject_teacher' | 'counselor' | 'assistant';
      semester?: string;
      isPrimary?: boolean;
      courseId?: string;
    }>;
    organizationRelations?: Array<{
      organizationId: string;
      roleType: 'major_admin' | 'college_admin' | 'department_head' | 'dean';
      isPrimary?: boolean;
    }>;
  };
  // 专业负责人配置
  majorAdminConfig?: {
    majorId: string;
    roleType?: 'owner' | 'creator' | 'manager';
  };
}

/**
 * GET /api/admin/users/[userId] - 获取用户详情
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const { userId } = await params;
    const authHeader = request.headers.get('authorization');
    const token = extractToken(authHeader);

    if (!token) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const userResult = await userService.verifyAndGetUser(token);

    if (!userResult.valid) {
      return NextResponse.json({ error: 'Token 无效' }, { status: 401 });
    }

    const user = userResult.user!;
    const hasPermission = user.user_type === 'platform_admin' || 
                          user.user_type === 'tenant_admin';

    if (!hasPermission) {
      return NextResponse.json({ error: '无权限访问' }, { status: 403 });
    }

    // 获取用户基本信息
    const userDetail = await userService.getById(userId);
    if (!userDetail) {
      return NextResponse.json({ error: '用户不存在' }, { status: 404 });
    }

    // 检查租户权限
    if (user.user_type === 'tenant_admin' && userDetail.tenant_id !== user.tenant_id) {
      return NextResponse.json({ error: '无权查看其他租户用户' }, { status: 403 });
    }

    return NextResponse.json({
      success: true,
      user: userDetail,
    });
  } catch (error) {
    console.error('获取用户详情错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取用户详情失败' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/admin/users/[userId] - 更新用户权限配置
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const { userId } = await params;
    const authHeader = request.headers.get('authorization');
    const token = extractToken(authHeader);

    if (!token) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const userResult = await userService.verifyAndGetUser(token);

    if (!userResult.valid) {
      return NextResponse.json({ error: 'Token 无效' }, { status: 401 });
    }

    const user = userResult.user!;
    const hasPermission = user.user_type === 'platform_admin' || 
                          user.user_type === 'tenant_admin';

    if (!hasPermission) {
      return NextResponse.json({ error: '无权限修改用户' }, { status: 403 });
    }

    const body = await request.json();
    const { action, permissionConfig } = body;

    // 获取目标用户信息
    const targetUser = await userService.getById(userId);
    if (!targetUser) {
      return NextResponse.json({ error: '用户不存在' }, { status: 404 });
    }

    // 检查租户权限
    if (user.user_type === 'tenant_admin' && targetUser.tenant_id !== user.tenant_id) {
      return NextResponse.json({ error: '无权修改其他租户用户' }, { status: 403 });
    }

    // 更新用户权限配置
    if (action === 'configure_permissions' && permissionConfig) {
      const result = await userPermissionService.configureUserPermissions({
        userId,
        userType: targetUser.user_type,
        tenantId: targetUser.tenant_id!,
        ...permissionConfig,
      });

      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }

      return NextResponse.json({
        success: true,
        message: '权限配置更新成功',
        configuredItems: result.configuredItems,
      });
    }

    return NextResponse.json({ error: '无效的操作' }, { status: 400 });
  } catch (error) {
    console.error('更新用户权限错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '更新用户权限失败' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/admin/users/[userId] - 删除用户
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const { userId } = await params;
    const authHeader = request.headers.get('authorization');
    const token = extractToken(authHeader);

    if (!token) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const userResult = await userService.verifyAndGetUser(token);

    if (!userResult.valid) {
      return NextResponse.json({ error: 'Token 无效' }, { status: 401 });
    }

    const user = userResult.user!;
    const hasPermission = user.user_type === 'platform_admin' || 
                          user.user_type === 'tenant_admin';

    if (!hasPermission) {
      return NextResponse.json({ error: '无权限删除用户' }, { status: 403 });
    }

    // 获取目标用户信息
    const targetUser = await userService.getById(userId);
    if (!targetUser) {
      return NextResponse.json({ error: '用户不存在' }, { status: 404 });
    }

    // 检查租户权限
    if (user.user_type === 'tenant_admin' && targetUser.tenant_id !== user.tenant_id) {
      return NextResponse.json({ error: '无权删除其他租户用户' }, { status: 403 });
    }

    // 删除用户
    await userService.delete(userId);

    return NextResponse.json({
      success: true,
      message: '用户删除成功',
    });
  } catch (error) {
    console.error('删除用户错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '删除用户失败' },
      { status: 500 }
    );
  }
}
