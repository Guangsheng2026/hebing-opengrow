import { NextRequest, NextResponse } from 'next/server';
import { tenantService } from '@/lib/services/tenant-service';
import { userService } from '@/lib/services/user-service';
import { extractToken } from '@/lib/auth/auth-utils';

/**
 * GET /api/tenants - 获取租户列表（平台管理员）或单个租户信息
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const tenantId = searchParams.get('id');
    const code = searchParams.get('code');
    const status = searchParams.get('status');
    const limit = parseInt(searchParams.get('limit') || '20');
    const offset = parseInt(searchParams.get('offset') || '0');

    // 根据编码获取单个租户（用于注册时选择学校）
    if (code) {
      const tenant = await tenantService.getTenantByCode(code);
      if (!tenant) {
        return NextResponse.json({ error: '学校不存在' }, { status: 404 });
      }
      return NextResponse.json({ tenant });
    }

    // 获取单个租户信息
    if (tenantId) {
      const tenant = await tenantService.getTenant(tenantId);
      if (!tenant) {
        return NextResponse.json({ error: '租户不存在' }, { status: 404 });
      }
      return NextResponse.json({ tenant });
    }

    // 获取租户列表（需要平台管理员权限）
    const authHeader = request.headers.get('authorization');
    const token = extractToken(authHeader);

    if (!token) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const userResult = await userService.verifyAndGetUser(token);

    if (!userResult.valid || userResult.user?.user_type !== 'platform_admin') {
      return NextResponse.json({ error: '无权限' }, { status: 403 });
    }

    const result = await tenantService.listTenants({
      status: status || undefined,
      limit,
      offset,
    });

    return NextResponse.json({
      tenants: result.tenants,
      total: result.total,
    });
  } catch (error) {
    console.error('获取租户错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取租户失败' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/tenants - 创建租户（平台管理员）
 */
export async function POST(request: NextRequest) {
  try {
    // 验证权限
    const authHeader = request.headers.get('authorization');
    const token = extractToken(authHeader);

    if (!token) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const userResult = await userService.verifyAndGetUser(token);

    if (!userResult.valid || userResult.user?.user_type !== 'platform_admin') {
      return NextResponse.json({ error: '无权限创建租户' }, { status: 403 });
    }

    const body = await request.json();
    const { name, code, contactName, contactPhone, contactEmail, subscription, config } = body;

    // 参数验证
    if (!name || !code) {
      return NextResponse.json({ error: '请填写学校名称和编码' }, { status: 400 });
    }

    // 创建租户
    const result = await tenantService.createTenant({
      name,
      code,
      contactName,
      contactPhone,
      contactEmail,
      subscription,
      config,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      message: '租户创建成功',
      tenant: result.tenant,
    });
  } catch (error) {
    console.error('创建租户错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '创建租户失败' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/tenants - 更新租户信息
 */
export async function PUT(request: NextRequest) {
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

    const body = await request.json();
    const { tenantId, ...data } = body;

    if (!tenantId) {
      return NextResponse.json({ error: '缺少租户ID' }, { status: 400 });
    }

    // 检查权限：平台管理员可以更新任何租户，租户管理员只能更新自己的租户
    const user = userResult.user!;
    if (user.user_type !== 'platform_admin' && user.tenant_id !== tenantId) {
      return NextResponse.json({ error: '无权限' }, { status: 403 });
    }

    const result = await tenantService.updateTenant(tenantId, data);

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      message: '租户信息已更新',
      tenant: result.tenant,
    });
  } catch (error) {
    console.error('更新租户错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '更新租户失败' },
      { status: 500 }
    );
  }
}
