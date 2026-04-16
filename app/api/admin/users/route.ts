/**
 * 用户管理 API
 * 支持管理员添加用户并配置权限
 */

import { NextRequest, NextResponse } from 'next/server';
import { userService } from '@/lib/services/user-service';
import { userPermissionService, getDbPool } from '@/lib/services/user-permission-service';
import { extractToken } from '@/lib/auth/auth-utils';
import { generateUUID } from '@/lib/core';

/**
 * GET /api/admin/users - 获取用户列表
 */
export async function GET(request: NextRequest) {
  try {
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
    const { searchParams } = new URL(request.url);
    const tenantId = searchParams.get('tenantId');
    const status = searchParams.get('status');
    const userType = searchParams.get('userType');

    // 检查权限
    const hasPermission = user.user_type === 'platform_admin' || 
                          user.user_type === 'tenant_admin';

    if (!hasPermission) {
      return NextResponse.json({ error: '无权限访问' }, { status: 403 });
    }

    // 如果是租户管理员，只能查看本租户用户
    if (user.user_type === 'tenant_admin' && (!tenantId || tenantId !== user.tenant_id)) {
      return NextResponse.json({ error: '无权查看其他租户用户' }, { status: 403 });
    }

    // 使用 Supabase 查询用户列表
    const supabase = getDbPool();
    let dbQuery = supabase
      .from('user_accounts')
      .select('id, nickname, email, phone, real_name, user_type, status, created_at')
      .order('created_at', { ascending: false })
      .limit(100);

    // 添加筛选条件
    if (tenantId) {
      dbQuery = dbQuery.eq('tenant_id', tenantId);
    } else if (user.user_type === 'tenant_admin') {
      dbQuery = dbQuery.eq('tenant_id', user.tenant_id);
    }

    if (status) {
      dbQuery = dbQuery.eq('status', status);
    }

    if (userType) {
      dbQuery = dbQuery.eq('user_type', userType);
    }

    const { data: users, error } = await dbQuery;
    
    if (error) {
      throw error;
    }

    return NextResponse.json({
      success: true,
      users: users || [],
    });
  } catch (error) {
    console.error('获取用户列表错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取用户列表失败' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/admin/users - 添加用户并配置权限
 */
export async function POST(request: NextRequest) {
  try {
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
      return NextResponse.json({ error: '无权限添加用户' }, { status: 403 });
    }

    const body = await request.json();
    const {
      tenantId,
      email,
      phone,
      password,
      nickname,
      realName,
      identityType,
      identityNumber,
      permissionConfig,
    } = body;

    if (!tenantId || !nickname || !password) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    if (!email && !phone) {
      return NextResponse.json({ error: '请提供邮箱或手机号' }, { status: 400 });
    }

    // 检查租户权限
    if (user.user_type === 'tenant_admin' && tenantId !== user.tenant_id) {
      return NextResponse.json({ error: '无权添加其他租户用户' }, { status: 403 });
    }

    // 注册用户
    const registerResult = await userService.register({
      tenantId,
      email: email?.trim(),
      phone: phone?.trim(),
      password,
      nickname: nickname.trim(),
      realName,
      identityType,
      identityNumber,
    });

    if (!registerResult.success) {
      return NextResponse.json({ error: registerResult.error }, { status: 400 });
    }

    // 配置权限
    let permissionResult = null;
    if (permissionConfig && registerResult.user) {
      permissionResult = await userPermissionService.configureUserPermissions({
        userId: registerResult.user.id,
        userType: registerResult.user.user_type,
        tenantId,
        ...permissionConfig,
      });
    }

    return NextResponse.json({
      success: true,
      message: '用户添加成功',
      user: {
        id: registerResult.user?.id,
        nickname: registerResult.user?.nickname,
        email: registerResult.user?.email,
        phone: registerResult.user?.phone,
        status: registerResult.user?.status,
      },
      permissionResult,
    });
  } catch (error) {
    console.error('添加用户错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '添加用户失败' },
      { status: 500 }
    );
  }
}
