import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { extractToken } from '@/lib/auth/auth-utils';
import { userService } from '@/lib/services/user-service';

/**
 * GET /api/tenant/users - 获取用户列表（租户管理员）
 */
export async function GET(request: NextRequest) {
  try {
    // 验证权限
    const token = extractToken(request.headers.get('authorization'));

    if (!token) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const userResult = await userService.verifyAndGetUser(token);

    if (!userResult.valid) {
      return NextResponse.json({ error: 'Token 无效' }, { status: 401 });
    }

    const user = userResult.user!;

    // 检查权限：平台管理员或租户管理员
    if (user.user_type !== 'platform_admin' && user.user_type !== 'tenant_admin') {
      return NextResponse.json({ error: '无权限' }, { status: 403 });
    }

    // 租户管理员只能查看自己租户的用户
    const tenantId = user.user_type === 'platform_admin'
      ? new URL(request.url).searchParams.get('tenantId')
      : user.tenant_id;

    if (!tenantId) {
      return NextResponse.json({ error: '缺少租户ID' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 解析查询参数
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '10');
    const search = searchParams.get('search') || '';
    const status = searchParams.get('status') || '';
    const userType = searchParams.get('userType') || '';

    // 构建查询
    let query = client
      .from('user_accounts')
      .select('id, email, phone, nickname, real_name, user_type, status, identity_type, created_at', { count: 'exact' })
      .eq('tenant_id', tenantId);

    // 搜索条件
    if (search) {
      query = query.or(`email.ilike.%${search}%,nickname.ilike.%${search}%,phone.ilike.%${search}%`);
    }

    // 状态筛选
    if (status) {
      query = query.eq('status', status);
    }

    // 用户类型筛选
    if (userType) {
      query = query.eq('user_type', userType);
    }

    // 分页
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data: users, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      users: users || [],
      total: count || 0,
      page,
      pageSize,
    });
  } catch (error) {
    console.error('获取用户列表失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/tenant/users - 创建用户（租户管理员）
 */
export async function POST(request: NextRequest) {
  try {
    // 验证权限
    const token = extractToken(request.headers.get('authorization'));

    if (!token) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const userResult = await userService.verifyAndGetUser(token);

    if (!userResult.valid) {
      return NextResponse.json({ error: 'Token 无效' }, { status: 401 });
    }

    const operator = userResult.user!;

    // 检查权限：平台管理员或租户管理员
    if (operator.user_type !== 'platform_admin' && operator.user_type !== 'tenant_admin') {
      return NextResponse.json({ error: '无权限' }, { status: 403 });
    }

    const body = await request.json();
    const {
      email,
      phone,
      password,
      nickname,
      realName,
      userType,
      identityType,
      identityNumber,
      organizationId,
      roles,
    } = body;

    // 参数验证
    if (!password || !nickname || !userType) {
      return NextResponse.json({ error: '缺少必要参数：密码、昵称、用户类型' }, { status: 400 });
    }

    if (!email && !phone) {
      return NextResponse.json({ error: '邮箱和手机号至少填写一个' }, { status: 400 });
    }

    // 租户管理员只能创建本校用户
    const tenantId = operator.user_type === 'platform_admin'
      ? body.tenantId
      : operator.tenant_id;

    if (!tenantId) {
      return NextResponse.json({ error: '缺少租户ID' }, { status: 400 });
    }

    // 租户管理员只能创建教师和学生
    if (operator.user_type === 'tenant_admin') {
      const allowedTypes = ['teacher', 'student', 'college_admin', 'major_admin', 'user'];
      if (!allowedTypes.includes(userType)) {
        return NextResponse.json(
          { error: '租户管理员只能创建教师、学生或校内管理员账号' },
          { status: 403 }
        );
      }
    }

    const result = await userService.createUser({
      tenantId,
      email,
      phone,
      password,
      nickname,
      realName,
      userType,
      identityType,
      identityNumber,
      organizationId,
      roles,
      operatorId: operator.id,
      operatorType: operator.user_type,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      message: '用户创建成功',
      user: {
        id: result.user?.id,
        nickname: result.user?.nickname,
        email: result.user?.email,
        userType: result.user?.user_type,
      },
    });
  } catch (error) {
    console.error('创建用户失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '创建失败' },
      { status: 500 }
    );
  }
}
