import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { extractToken } from '@/lib/auth/auth-utils';
import { userService } from '@/lib/services/user-service';

/**
 * GET /api/tenant/stats - 获取租户统计数据
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const tenantId = searchParams.get('tenantId');

    if (!tenantId) {
      return NextResponse.json({ error: '缺少租户ID' }, { status: 400 });
    }

    // 验证权限
    const authHeader = request.headers.get('authorization');
    const token = extractToken(authHeader);

    if (!token) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const userResult = await userService.verifyAndGetUser(token);

    if (!userResult.valid) {
      return NextResponse.json({ error: 'Token 无效' }, { status: 401 });
    }

    // 验证租户权限
    const user = userResult.user!;
    if (user.user_type !== 'platform_admin' && user.tenant_id !== tenantId) {
      return NextResponse.json({ error: '无权限' }, { status: 403 });
    }

    const client = getSupabaseClient();

    // 用户统计
    const { count: usersTotal } = await client
      .from('user_accounts')
      .select('*', { count: 'exact', head: true })
      .eq('tenant_id', tenantId);

    const { count: usersPending } = await client
      .from('user_accounts')
      .select('*', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)
      .eq('status', 'pending');

    const { count: teachersTotal } = await client
      .from('user_accounts')
      .select('*', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)
      .eq('identity_type', 'teacher');

    const { count: studentsTotal } = await client
      .from('user_accounts')
      .select('*', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)
      .eq('identity_type', 'student');

    // 组织统计
    const { count: orgTotal } = await client
      .from('organizations')
      .select('*', { count: 'exact', head: true })
      .eq('tenant_id', tenantId);

    const { count: orgColleges } = await client
      .from('organizations')
      .select('*', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)
      .eq('type', 'college');

    const { count: orgMajors } = await client
      .from('organizations')
      .select('*', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)
      .eq('type', 'major');

    const { count: orgClasses } = await client
      .from('organizations')
      .select('*', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)
      .eq('type', 'class');

    return NextResponse.json({
      users: {
        total: usersTotal || 0,
        pending: usersPending || 0,
        teachers: teachersTotal || 0,
        students: studentsTotal || 0,
      },
      organizations: {
        total: orgTotal || 0,
        colleges: orgColleges || 0,
        majors: orgMajors || 0,
        classes: orgClasses || 0,
      },
    });
  } catch (error) {
    console.error('获取租户统计错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}
