/**
 * 专业详情 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { majorService, majorManagerService } from '@/lib/major/services';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

/**
 * 检查用户是否有权限访问专业
 * - 平台管理员：全部权限
 * - 学校管理员：本租户全部权限
 * - 学院负责人：本学院全部权限
 * - 专业负责人：只能访问自己负责的专业
 */
async function checkMajorAccess(
  auth: { success: true; userId: string; tenantId: string; userType: string; organizationId?: string },
  major: { id: string; tenant_id: string; organization_id?: string }
): Promise<{ canRead: boolean; canWrite: boolean; reason?: string }> {
  // 1. 平台管理员：全部权限
  if (auth.userType === 'platform_admin') {
    return { canRead: true, canWrite: true };
  }

  // 2. 租户检查
  if (major.tenant_id !== auth.tenantId) {
    return { canRead: false, canWrite: false, reason: '无权访问其他学校的专业' };
  }

  // 3. 学校管理员：本租户全部权限
  if (auth.userType === 'tenant_admin') {
    return { canRead: true, canWrite: true };
  }

  // 4. 学院负责人：本学院全部权限
  if (auth.userType === 'college_admin') {
    if (auth.organizationId && major.organization_id === auth.organizationId) {
      return { canRead: true, canWrite: true };
    }
    return { canRead: false, canWrite: false, reason: '无权访问其他学院的专业' };
  }

  // 5. 专业负责人：只能访问自己负责的专业
  if (auth.userType === 'major_admin') {
    const isManager = await majorManagerService.isManager(major.id, auth.userId);
    if (isManager) {
      return { canRead: true, canWrite: true };
    }
    return { canRead: false, canWrite: false, reason: '无权访问其他专业' };
  }

  // 6. 其他用户：无权限
  return { canRead: false, canWrite: false, reason: '无权限' };
}

// GET /api/majors/[id] - 获取专业详情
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

    const major = await majorService.getById(id);

    if (!major) {
      return NextResponse.json({ error: '专业不存在' }, { status: 404 });
    }

    // 检查权限
    const access = await checkMajorAccess(auth, major);
    if (!access.canRead) {
      return NextResponse.json({ error: access.reason || '无权访问' }, { status: 403 });
    }

    return NextResponse.json({ major });
  } catch (error) {
    console.error('获取专业详情失败:', error);
    return NextResponse.json({ error: '获取专业详情失败' }, { status: 500 });
  }
}

// PUT /api/majors/[id] - 更新专业
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const major = await majorService.getById(id);
    if (!major) {
      return NextResponse.json({ error: '专业不存在' }, { status: 404 });
    }

    // 检查权限
    const access = await checkMajorAccess(auth, major);
    if (!access.canWrite) {
      return NextResponse.json({ error: access.reason || '无权修改' }, { status: 403 });
    }

    const body = await request.json();
    const updated = await majorService.update(id, body);
    return NextResponse.json({ major: updated });
  } catch (error) {
    console.error('更新专业失败:', error);
    return NextResponse.json({ error: '更新专业失败' }, { status: 500 });
  }
}

// DELETE /api/majors/[id] - 删除专业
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

    const major = await majorService.getById(id);

    if (!major) {
      return NextResponse.json({ error: '专业不存在' }, { status: 404 });
    }

    // 检查权限
    const access = await checkMajorAccess(auth, major);
    if (!access.canWrite) {
      return NextResponse.json({ error: access.reason || '无权删除' }, { status: 403 });
    }

    await majorService.delete(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除专业失败:', error);
    return NextResponse.json({ error: '删除专业失败' }, { status: 500 });
  }
}
