import { NextRequest, NextResponse } from 'next/server';
import { tenantService } from '@/lib/services/tenant-service';
import { userService } from '@/lib/services/user-service';
import { extractToken } from '@/lib/auth/auth-utils';

/**
 * GET /api/organizations - 获取组织架构
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const tenantId = searchParams.get('tenantId');

    if (!tenantId) {
      return NextResponse.json({ error: '缺少租户ID' }, { status: 400 });
    }

    const organizations = await tenantService.getOrganizationTree(tenantId);

    return NextResponse.json({ organizations });
  } catch (error) {
    console.error('获取组织架构错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取组织架构失败' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/organizations - 创建组织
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

    // 检查权限：平台管理员或租户管理员
    const user = userResult.user!;
    const isAdmin = user.user_type === 'platform_admin' || 
                    user.user_type === 'tenant_admin' ||
                    userResult.permissions?.includes('organization:create');

    if (!isAdmin) {
      return NextResponse.json({ error: '无权限' }, { status: 403 });
    }

    const body = await request.json();
    const { tenantId, name, code, type, parentId, level, leaderId, description, metadata } = body;

    if (!tenantId || !name || !type || !level) {
      return NextResponse.json({ error: '请填写完整信息' }, { status: 400 });
    }

    const result = await tenantService.createOrganization({
      tenantId,
      name,
      code,
      type,
      parentId,
      level,
      leaderId,
      description,
      metadata,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      message: '组织创建成功',
      organization: result.organization,
    });
  } catch (error) {
    console.error('创建组织错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '创建组织失败' },
      { status: 500 }
    );
  }
}
