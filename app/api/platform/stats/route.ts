import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { extractToken } from '@/lib/auth/auth-utils';
import { userService } from '@/lib/services/user-service';

/**
 * GET /api/platform/stats - 获取平台统计数据
 */
export async function GET(request: NextRequest) {
  try {
    // 验证权限
    const authHeader = request.headers.get('authorization');
    const token = extractToken(authHeader);

    if (!token) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const userResult = await userService.verifyAndGetUser(token);

    if (!userResult.valid || userResult.user?.user_type !== 'platform_admin') {
      return NextResponse.json({ error: '无权限' }, { status: 403 });
    }

    const client = getSupabaseClient();

    // 获取租户统计
    const { count: tenantsTotal } = await client
      .from('tenants')
      .select('*', { count: 'exact', head: true });

    const { count: tenantsActive } = await client
      .from('tenants')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'active');

    // 获取用户统计
    const { count: usersTotal } = await client
      .from('user_accounts')
      .select('*', { count: 'exact', head: true });

    const { count: usersPending } = await client
      .from('user_accounts')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pending');

    const { count: teachersTotal } = await client
      .from('user_accounts')
      .select('*', { count: 'exact', head: true })
      .eq('identity_type', 'teacher');

    const { count: studentsTotal } = await client
      .from('user_accounts')
      .select('*', { count: 'exact', head: true })
      .eq('identity_type', 'student');

    return NextResponse.json({
      tenants: {
        total: tenantsTotal || 0,
        active: tenantsActive || 0,
        growth: 12.5, // 模拟数据，实际应从数据库计算
      },
      users: {
        total: usersTotal || 0,
        pending: usersPending || 0,
        growth: 8.3,
      },
      teachers: {
        total: teachersTotal || 0,
        growth: 5.2,
      },
      students: {
        total: studentsTotal || 0,
        growth: 15.8,
      },
    });
  } catch (error) {
    console.error('获取统计数据错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}
