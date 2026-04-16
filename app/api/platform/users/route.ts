import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { verifyToken, extractToken } from '@/lib/auth/auth-utils';
import { userService } from '@/lib/services/user-service';

/**
 * GET /api/platform/users - 获取用户列表（平台管理员）
 */
export async function GET(request: NextRequest) {
  try {
    // 验证权限
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');

    if (!token) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const tokenData = verifyToken(token);
    if (!tokenData.valid || !tokenData.payload || tokenData.payload.userType !== 'platform_admin') {
      return NextResponse.json({ error: '无权限' }, { status: 403 });
    }

    const client = getSupabaseClient();

    // 解析查询参数
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '10');
    const search = searchParams.get('search') || '';
    const tenantId = searchParams.get('tenantId') || '';
    const status = searchParams.get('status') || '';
    const userType = searchParams.get('userType') || '';

    // 构建查询
    let query = client
      .from('user_accounts')
      .select('id, tenant_id, email, phone, nickname, real_name, user_type, status, identity_type, created_at', { count: 'exact' });

    // 搜索条件
    if (search) {
      query = query.or(`email.ilike.%${search}%,nickname.ilike.%${search}%,phone.ilike.%${search}%`);
    }

    // 租户筛选
    if (tenantId === 'null') {
      query = query.is('tenant_id', null);
    } else if (tenantId) {
      query = query.eq('tenant_id', tenantId);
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

    // 获取租户信息
    let enrichedUsers = users || [];
    if (users && users.length > 0) {
      const tenantIds = [...new Set(users.map(u => u.tenant_id).filter(Boolean))];

      if (tenantIds.length > 0) {
        const { data: tenants } = await client
          .from('tenants')
          .select('id, name')
          .in('id', tenantIds);

        const tenantMap = new Map(tenants?.map(t => [t.id, t.name]) || []);

        enrichedUsers = users.map(u => ({
          ...u,
          tenant: u.tenant_id ? { name: tenantMap.get(u.tenant_id) || '未知学校' } : null,
        }));
      }
    }

    return NextResponse.json({
      users: enrichedUsers,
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
 * POST /api/platform/users - 创建用户（平台管理员）
 */
export async function POST(request: NextRequest) {
  try {
    // 验证权限
    const token = extractToken(request.headers.get('authorization'));

    if (!token) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const userResult = await userService.verifyAndGetUser(token);

    if (!userResult.valid || userResult.user?.user_type !== 'platform_admin') {
      return NextResponse.json({ error: '无权限' }, { status: 403 });
    }

    const body = await request.json();
    const {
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
    } = body;

    // 参数验证
    if (!password || !nickname || !userType) {
      return NextResponse.json({ error: '缺少必要参数：密码、昵称、用户类型' }, { status: 400 });
    }

    if (!email && !phone) {
      return NextResponse.json({ error: '邮箱和手机号至少填写一个' }, { status: 400 });
    }

    // 平台管理员可以创建任意类型用户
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
      operatorId: userResult.user!.id,
      operatorType: 'platform_admin',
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

/**
 * PUT /api/platform/users - 更新用户信息（平台管理员）
 */
export async function PUT(request: NextRequest) {
  try {
    // 验证权限
    const token = extractToken(request.headers.get('authorization'));

    if (!token) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const userResult = await userService.verifyAndGetUser(token);

    if (!userResult.valid || userResult.user?.user_type !== 'platform_admin') {
      return NextResponse.json({ error: '无权限' }, { status: 403 });
    }

    const body = await request.json();
    const {
      userId,
      tenantId,
      email,
      phone,
      password,
      nickname,
      realName,
      userType,
      identityType,
      status,
    } = body;

    // 参数验证
    if (!userId) {
      return NextResponse.json({ error: '缺少用户ID' }, { status: 400 });
    }

    // 更新用户
    const result = await userService.updateUser({
      userId,
      tenantId,
      email,
      phone,
      password,
      nickname,
      realName,
      userType,
      identityType,
      status,
      operatorId: userResult.user!.id,
      operatorType: 'platform_admin',
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      message: '用户更新成功',
      user: result.user,
    });
  } catch (error) {
    console.error('更新用户失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '更新失败' },
      { status: 500 }
    );
  }
}
