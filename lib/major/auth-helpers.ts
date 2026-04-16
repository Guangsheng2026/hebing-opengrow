/**
 * API 鉴权辅助函数
 * 统一处理 Authorization header 和用户信息获取
 */

import { NextRequest } from 'next/server';
import { getCurrentUserIdFromRequest } from '@/lib/auth/auth-utils';
import { getSupabaseClient } from '@/storage/database';

export interface AuthResult {
  success: true;
  userId: string;
  tenantId: string;
  userType: string;  // 兼容旧字段，从 user_accounts.user_type 获取
  role?: string;     // 用户主角色代码（如 'major_admin'）
  roleId?: string;   // 角色ID
  roleLevel?: number; // 角色层级
  permissions?: string[]; // 用户权限列表
  organizationId?: string; // 用户所属组织ID
  managedMajors?: string[]; // 管理的专业ID列表（专业负责人）
  managedOrganizations?: string[]; // 管理的组织ID列表
}

export interface AuthError {
  success: false;
  error: string;
  status: number;
}

/**
 * 从请求中获取认证信息
 * 返回用户ID、租户ID、角色和权限信息
 */
export async function getAuthFromRequest(request: NextRequest): Promise<AuthResult | AuthError> {
  try {
    console.log('[getAuthFromRequest] 开始处理认证');
    const userId = await getCurrentUserIdFromRequest(request);
    console.log('[getAuthFromRequest] userId:', userId);
    
    if (!userId) {
      console.log('[getAuthFromRequest] userId 为空，返回 401');
      return {
        success: false,
        error: '未授权，请先登录',
        status: 401,
      };
    }
    
    const client = getSupabaseClient();
    
    // 1. 获取用户基本信息
    const { data: user, error: userError } = await client
      .from('user_accounts')
      .select('id, tenant_id, user_type, primary_organization_id')
      .eq('id', userId)
      .single();

    if (userError || !user) {
      return {
        success: false,
        error: '用户不存在',
        status: 401,
      };
    }

    if (!user.tenant_id) {
      return {
        success: false,
        error: '用户未关联学校',
        status: 403,
      };
    }

    // 2. 获取用户角色（从 user_roles 表）
    const { data: roleData } = await client
      .from('user_roles')
      .select(`
        role_id,
        scope_organizations,
        roles!inner(id, code, name, level)
      `)
      .eq('user_id', userId)
      .is('expires_at', null)
      .order('roles.level', { ascending: true })
      .limit(1)
      .maybeSingle();

    let role: string | undefined;
    let roleId: string | undefined;
    let roleLevel: number | undefined;
    let managedOrganizations: string[] = [];

    if (roleData && roleData.roles) {
      const r = roleData.roles as any;
      role = r.code;
      roleId = r.id;
      roleLevel = r.level;
      
      // 解析 scope_organizations
      if (roleData.scope_organizations) {
        managedOrganizations = Array.isArray(roleData.scope_organizations) 
          ? roleData.scope_organizations 
          : [];
      }
    } else {
      // 回退逻辑：user_roles 没有记录时，使用 user_type 并自动创建 user_roles
      const fallbackRoleCode = user.user_type;
      if (fallbackRoleCode && fallbackRoleCode !== 'user') {
        // 查找角色
        const { data: fallbackRole } = await client
          .from('roles')
          .select('id, code, name, level')
          .eq('code', fallbackRoleCode)
          .maybeSingle();
        
        if (fallbackRole) {
          role = fallbackRole.code;
          roleId = fallbackRole.id;
          roleLevel = fallbackRole.level;
          
          // 自动创建 user_roles 记录
          try {
            const now = new Date().toISOString();
            await client.from('user_roles').insert({
              id: `ur_auto_${userId.substring(0, 8)}`,
              user_id: userId,
              role_id: roleId,
              tenant_id: user.tenant_id,
              granted_at: now,
              created_at: now,
            });
            console.log(`[Auth] 自动为用户 ${userId} 分配角色 ${role}`);
          } catch (e) {
            console.warn(`[Auth] 自动分配角色失败:`, e);
          }
        }
      }
    }

    // 3. 获取用户权限
    let { data: permData } = await client
      .from('user_roles')
      .select(`
        role_id,
        roles!inner(
          role_permissions(
            permissions(code)
          )
        )
      `)
      .eq('user_id', userId)
      .is('expires_at', null);

    let permissions: string[] = [];
    
    if (permData && permData.length > 0) {
      const allPerms = new Set<string>();
      for (const ur of permData) {
        const r = ur.roles as any;
        if (r?.role_permissions) {
          for (const rp of r.role_permissions) {
            if (rp.permissions?.code) {
              allPerms.add(rp.permissions.code);
            }
          }
        }
      }
      permissions = Array.from(allPerms);
    }

    // 如果没有权限，尝试使用角色的默认权限
    if (permissions.length === 0 && roleId) {
      const { data: rolePermData } = await client
        .from('role_permissions')
        .select('permissions(code)')
        .eq('role_id', roleId);
      
      if (rolePermData) {
        permissions = rolePermData
          .filter(rp => rp.permissions && Array.isArray(rp.permissions) && rp.permissions.length > 0)
          .flatMap(rp => (rp.permissions as { code: any }[]).map(p => p.code));
      }
    }

    // 4. 获取专业负责人管理的专业
    let managedMajors: string[] = [];
    if (role === 'major_admin') {
      const { data: majorData } = await client
        .from('major_managers')
        .select('major_id')
        .eq('user_id', userId)
        .eq('status', 'active');
      
      managedMajors = majorData?.map(r => r.major_id) || [];
    }

    return {
      success: true,
      userId: user.id,
      tenantId: user.tenant_id,
      userType: user.user_type,
      role,
      roleId,
      roleLevel,
      permissions,
      organizationId: user.primary_organization_id || undefined,
      managedMajors,
      managedOrganizations,
    };
  } catch (error) {
    console.error('[getAuthFromRequest] 认证失败:', error);
    return {
      success: false,
      error: '认证失败',
      status: 500,
    };
  }
}

/**
 * 检查用户是否有权限访问某个资源
 */
export async function checkResourceAccess(
  request: NextRequest,
  resourceTenantId: string
): Promise<AuthResult | AuthError> {
  const auth = await getAuthFromRequest(request);
  
  if (!auth.success) {
    return auth;
  }
  
  // 平台管理员可以访问所有资源
  if (auth.userType === 'platform_admin' || auth.role === 'platform_admin') {
    return auth;
  }
  
  // 其他用户只能访问自己租户的资源
  if (auth.tenantId !== resourceTenantId) {
    return {
      success: false,
      error: '无权访问',
      status: 403,
    };
  }
  
  return auth;
}

/**
 * 检查用户是否有指定权限
 * @param auth 认证结果
 * @param permissionCode 权限代码（如 'major:create'）
 * @returns 是否有权限
 */
export function hasPermission(auth: AuthResult, permissionCode: string): boolean {
  // 平台管理员拥有所有权限
  if (auth.role === 'platform_admin' || auth.userType === 'platform_admin') {
    return true;
  }
  
  // 检查权限列表
  return auth.permissions?.includes(permissionCode) ?? false;
}

/**
 * 检查用户是否有任一权限
 * @param auth 认证结果
 * @param permissionCodes 权限代码列表
 * @returns 是否有任一权限
 */
export function hasAnyPermission(auth: AuthResult, permissionCodes: string[]): boolean {
  // 平台管理员拥有所有权限
  if (auth.role === 'platform_admin' || auth.userType === 'platform_admin') {
    return true;
  }
  
  return permissionCodes.some(code => auth.permissions?.includes(code) ?? false);
}

/**
 * 检查用户是否可以管理指定专业
 * @param auth 认证结果
 * @param majorId 专业ID
 * @returns 是否可以管理
 */
export function canManageMajor(auth: AuthResult, majorId: string): boolean {
  // 平台管理员和学校管理员可以管理所有专业
  if (['platform_admin', 'tenant_admin'].includes(auth.role || '')) {
    return true;
  }
  
  // 学院管理员检查是否在其管理的学院下
  if (auth.role === 'college_admin' && auth.managedOrganizations?.length) {
    // 这里需要进一步检查专业是否属于这些组织
    return true;
  }
  
  // 专业负责人检查是否在其管理的专业列表中
  if (auth.role === 'major_admin' && auth.managedMajors?.length) {
    return auth.managedMajors.includes(majorId);
  }
  
  return false;
}

/**
 * 要求用户具有指定权限，否则返回错误
 * @param auth 认证结果
 * @param permissionCode 权限代码
 * @returns AuthError 或 null
 */
export function requirePermission(auth: AuthResult, permissionCode: string): AuthError | null {
  if (!hasPermission(auth, permissionCode)) {
    return {
      success: false,
      error: '权限不足',
      status: 403,
    };
  }
  return null;
}
