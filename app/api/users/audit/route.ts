import { NextRequest, NextResponse } from 'next/server';
import { userService } from '@/lib/services/user-service';
import { userPermissionService } from '@/lib/services/user-permission-service';
import { extractToken } from '@/lib/auth/auth-utils';

/**
 * POST /api/users/audit - 审核用户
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

    // 检查权限
    const user = userResult.user!;
    const hasPermission = user.user_type === 'platform_admin' || 
                          user.user_type === 'tenant_admin' ||
                          userResult.permissions?.includes('user:audit');

    if (!hasPermission) {
      return NextResponse.json({ error: '无审核权限' }, { status: 403 });
    }

    const body = await request.json();
    const { tenantId, userId, action, reason, permissionConfig } = body;

    if (!tenantId || !userId || !action) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    if (action !== 'approve' && action !== 'reject') {
      return NextResponse.json({ error: '无效的审核动作' }, { status: 400 });
    }

    // 检查审核人是否属于该租户
    if (user.user_type !== 'platform_admin' && user.tenant_id !== tenantId) {
      return NextResponse.json({ error: '无权审核该租户用户' }, { status: 403 });
    }

    const result = await userService.auditUser({
      tenantId,
      userId,
      action,
      operatorId: user.id,
      operatorName: user.nickname || user.real_name || '',
      reason,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    // 如果通过审核且提供了权限配置，配置用户权限
    let permissionResult = null;
    if (action === 'approve' && permissionConfig) {
      // 获取用户信息
      const userResult = await userService.getById(userId);
      if (userResult) {
        permissionResult = await userPermissionService.configureUserPermissions({
          userId,
          userType: userResult.user_type,
          tenantId: userResult.tenant_id || tenantId,
          ...permissionConfig,
        });
      }
    }

    return NextResponse.json({
      success: true,
      message: action === 'approve' ? '已通过审核' : '已拒绝申请',
      permissionResult,
    });
  } catch (error) {
    console.error('审核用户错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '审核失败' },
      { status: 500 }
    );
  }
}
