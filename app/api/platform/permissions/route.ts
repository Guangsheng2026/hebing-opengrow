import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { verifyToken } from '@/lib/auth/auth-utils';

/**
 * GET /api/platform/permissions - 获取权限列表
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
    
    const { data: permissions, error } = await client
      .from('permissions')
      .select('*')
      .order('resource', { ascending: true });

    if (error) {
      // 如果表不存在，返回默认权限列表
      const defaultPermissions = [
        { id: '1', name: '查看租户', code: 'tenant:read', resource: 'platform', action: 'read', description: '查看租户列表和详情' },
        { id: '2', name: '创建租户', code: 'tenant:create', resource: 'platform', action: 'create', description: '创建新租户' },
        { id: '3', name: '编辑租户', code: 'tenant:update', resource: 'platform', action: 'update', description: '编辑租户信息' },
        { id: '4', name: '删除租户', code: 'tenant:delete', resource: 'platform', action: 'delete', description: '删除租户' },
        { id: '5', name: '查看用户', code: 'user:read', resource: 'user', action: 'read', description: '查看用户列表和详情' },
        { id: '6', name: '审核用户', code: 'user:audit', resource: 'user', action: 'audit', description: '审核用户注册申请' },
        { id: '7', name: '管理教材', code: 'textbook:manage', resource: 'textbook', action: 'manage', description: '创建、编辑、删除教材' },
        { id: '8', name: '查看教材', code: 'textbook:read', resource: 'textbook', action: 'read', description: '查看教材内容' },
      ];
      return NextResponse.json({ permissions: defaultPermissions });
    }

    return NextResponse.json({ permissions: permissions || [] });
  } catch (error) {
    console.error('获取权限列表失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}
