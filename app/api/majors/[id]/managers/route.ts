/**
 * 专业负责人管理 API
 * 
 * 支持添加/移除协作者、查询负责人列表
 */

import { NextRequest, NextResponse } from 'next/server';
import { majorService, majorManagerService } from '@/lib/major/services';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

// GET /api/majors/[id]/managers - 获取专业负责人列表
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 检查专业是否存在
    const major = await majorService.getById(id);
    if (!major) {
      return NextResponse.json({ error: '专业不存在' }, { status: 404 });
    }

    // 检查权限：只有本专业负责人、学院负责人、学校管理员可以查看
    const tenantCheck = major.tenant_id === auth.tenantId || auth.userType === 'platform_admin';
    if (!tenantCheck) {
      return NextResponse.json({ error: '无权访问' }, { status: 403 });
    }

    // 获取负责人列表
    const managers = await majorManagerService.listByMajor(id);
    
    // 获取用户详细信息（从 user_accounts 表）
    const pool = (await import('@/lib/major/services')).getMajorDbPool();
    const userIds = managers.map(m => m.userId);
    
    let users: any[] = [];
    if (userIds.length > 0) {
      const usersResult = await pool.query(
        `SELECT id, name, email, phone, user_type FROM user_accounts WHERE id = ANY($1)`,
        [userIds]
      );
      users = usersResult.rows;
    }
    
    // 合并信息
    const managersWithUserInfo = managers.map(m => {
      const user = users.find(u => String(u.id) === m.userId);
      return {
        ...m,
        userName: user?.name || '未知用户',
        userEmail: user?.email || '',
        userPhone: user?.phone || '',
        userType: user?.user_type || '',
      };
    });
    
    return NextResponse.json({ managers: managersWithUserInfo });
  } catch (error) {
    console.error('获取专业负责人列表失败:', error);
    return NextResponse.json({ error: '获取专业负责人列表失败' }, { status: 500 });
  }
}

// POST /api/majors/[id]/managers - 添加专业负责人/协作者
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 检查专业是否存在
    const major = await majorService.getById(id);
    if (!major) {
      return NextResponse.json({ error: '专业不存在' }, { status: 404 });
    }

    // 检查权限：只有创建者、学校管理员、学院负责人可以添加负责人
    let canManage = false;
    
    if (auth.userType === 'platform_admin' || auth.userType === 'tenant_admin') {
      canManage = true;
    } else if (auth.userType === 'college_admin' && major.organization_id === auth.organizationId) {
      canManage = true;
    } else if (auth.userType === 'major_admin') {
      // 检查是否是创建者（有 admin 权限）
      const permissions = await majorManagerService.getPermissions(id, auth.userId);
      canManage = permissions.includes('admin');
    }

    if (!canManage) {
      return NextResponse.json({ error: '无权添加负责人' }, { status: 403 });
    }

    const body = await request.json();
    const { userId, roleType = 'collaborator', permissions = ['read', 'write'] } = body;

    if (!userId) {
      return NextResponse.json({ error: '请指定用户ID' }, { status: 400 });
    }

    // 添加负责人
    await majorManagerService.addManager({
      majorId: id,
      userId,
      tenantId: auth.tenantId,
      roleType,
      permissions,
    });

    return NextResponse.json({ success: true, message: '添加成功' });
  } catch (error) {
    console.error('添加专业负责人失败:', error);
    return NextResponse.json({ error: '添加专业负责人失败' }, { status: 500 });
  }
}

// DELETE /api/majors/[id]/managers - 移除专业负责人
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 检查专业是否存在
    const major = await majorService.getById(id);
    if (!major) {
      return NextResponse.json({ error: '专业不存在' }, { status: 404 });
    }

    // 检查权限
    let canManage = false;
    
    if (auth.userType === 'platform_admin' || auth.userType === 'tenant_admin') {
      canManage = true;
    } else if (auth.userType === 'college_admin' && major.organization_id === auth.organizationId) {
      canManage = true;
    } else if (auth.userType === 'major_admin') {
      const permissions = await majorManagerService.getPermissions(id, auth.userId);
      canManage = permissions.includes('admin');
    }

    if (!canManage) {
      return NextResponse.json({ error: '无权移除负责人' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json({ error: '请指定用户ID' }, { status: 400 });
    }

    // 不能移除创建者
    const managers = await majorManagerService.listByMajor(id);
    const targetManager = managers.find(m => m.userId === userId);
    
    if (targetManager?.roleType === 'creator') {
      return NextResponse.json({ error: '不能移除专业创建者' }, { status: 400 });
    }

    // 移除负责人
    await majorManagerService.removeManager(id, userId);

    return NextResponse.json({ success: true, message: '移除成功' });
  } catch (error) {
    console.error('移除专业负责人失败:', error);
    return NextResponse.json({ error: '移除专业负责人失败' }, { status: 500 });
  }
}
