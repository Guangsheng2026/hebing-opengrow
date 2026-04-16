/**
 * 租户服务模块
 * 提供租户管理、组织架构管理的核心功能
 */

import { getSupabaseClient } from '@/storage/database';
import { generateTenantId, generateOrgId, generateId } from '@/lib/auth/auth-utils';
import type { Tenant, Organization } from '@/storage/database/shared/tenant-schema';

/**
 * 租户服务
 */
export class TenantService {
  /**
   * 创建租户（学校）
   */
  async createTenant(data: {
    name: string;
    code: string;
    contactName?: string;
    contactPhone?: string;
    contactEmail?: string;
    subscription?: {
      plan: 'free' | 'basic' | 'premium' | 'enterprise';
      startedAt: string;
      expiresAt?: string;
      maxUsers?: number;
      maxStorage?: number;
    };
    config?: {
      allowSelfRegister?: boolean;
      requireAudit?: boolean;
      theme?: {
        primaryColor?: string;
        logo?: string;
      };
      features?: string[];
    };
  }): Promise<{ success: boolean; tenant?: Tenant; error?: string }> {
    try {
      const client = getSupabaseClient();
      const tenantId = generateTenantId();

      const tenant = {
        id: tenantId,
        name: data.name,
        code: data.code,
        contact_name: data.contactName,
        contact_phone: data.contactPhone,
        contact_email: data.contactEmail,
        status: 'active',
        subscription: data.subscription || {
          plan: 'free',
          startedAt: new Date().toISOString(),
        },
        config: data.config || {
          allowSelfRegister: true,
          requireAudit: true,
        },
      };

      const { data: result, error } = await client
        .from('tenants')
        .insert(tenant)
        .select()
        .single();

      if (error) {
        // 唯一约束冲突
        if (error.code === '23505') {
          return { success: false, error: '租户编码已存在' };
        }
        return { success: false, error: error.message };
      }

      // 创建默认的学校级组织
      await this.createOrganization({
        tenantId: tenantId,
        name: data.name,
        code: data.code,
        type: 'school',
        level: 1,
      });

      return { success: true, tenant: result as Tenant };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : '未知错误' };
    }
  }

  /**
   * 获取租户信息
   */
  async getTenant(tenantId: string): Promise<Tenant | null> {
    try {
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('tenants')
        .select('*')
        .eq('id', tenantId)
        .single();

      if (error || !data) return null;
      return data as Tenant;
    } catch {
      return null;
    }
  }

  /**
   * 根据编码获取租户
   */
  async getTenantByCode(code: string): Promise<Tenant | null> {
    try {
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('tenants')
        .select('*')
        .eq('code', code)
        .single();

      if (error || !data) return null;
      return data as Tenant;
    } catch {
      return null;
    }
  }

  /**
   * 获取所有租户（平台管理员）
   */
  async listTenants(options?: {
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ tenants: Tenant[]; total: number }> {
    try {
      const client = getSupabaseClient();
      let query = client.from('tenants').select('*', { count: 'exact' });

      if (options?.status) {
        query = query.eq('status', options.status);
      }

      if (options?.limit) {
        query = query.limit(options.limit);
      }

      if (options?.offset) {
        query = query.range(options.offset, options.offset + (options.limit || 10) - 1);
      }

      const { data, error, count } = await query;

      if (error) {
        return { tenants: [], total: 0 };
      }

      return { tenants: (data || []) as Tenant[], total: count || 0 };
    } catch {
      return { tenants: [], total: 0 };
    }
  }

  /**
   * 更新租户信息
   */
  async updateTenant(
    tenantId: string,
    data: Partial<{
      name: string;
      contactName: string;
      contactPhone: string;
      contactEmail: string;
      status: string;
      subscription: any;
      config: any;
    }>
  ): Promise<{ success: boolean; tenant?: Tenant; error?: string }> {
    try {
      const client = getSupabaseClient();

      const updateData: any = {
        updated_at: new Date().toISOString(),
      };

      if (data.name) updateData.name = data.name;
      if (data.contactName) updateData.contact_name = data.contactName;
      if (data.contactPhone) updateData.contact_phone = data.contactPhone;
      if (data.contactEmail) updateData.contact_email = data.contactEmail;
      if (data.status) updateData.status = data.status;
      if (data.subscription) updateData.subscription = data.subscription;
      if (data.config) updateData.config = data.config;

      const { data: result, error } = await client
        .from('tenants')
        .update(updateData)
        .eq('id', tenantId)
        .select()
        .single();

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true, tenant: result as Tenant };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : '未知错误' };
    }
  }

  /**
   * 创建组织
   */
  async createOrganization(data: {
    tenantId: string;
    name: string;
    code?: string;
    type: 'school' | 'college' | 'major' | 'class';
    parentId?: string;
    level: number;
    leaderId?: string;
    description?: string;
    metadata?: any;
  }): Promise<{ success: boolean; organization?: Organization; error?: string }> {
    try {
      const client = getSupabaseClient();
      const orgId = generateOrgId(data.type);

      const organization = {
        id: orgId,
        tenant_id: data.tenantId,
        name: data.name,
        code: data.code,
        type: data.type,
        parent_id: data.parentId,
        level: data.level,
        leader_id: data.leaderId,
        description: data.description,
        metadata: data.metadata,
      };

      const { data: result, error } = await client
        .from('organizations')
        .insert(organization)
        .select()
        .single();

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true, organization: result as Organization };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : '未知错误' };
    }
  }

  /**
   * 获取租户的组织架构树
   */
  async getOrganizationTree(tenantId: string): Promise<Organization[]> {
    try {
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('organizations')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('level')
        .order('order_index');

      if (error || !data) return [];
      return data as Organization[];
    } catch {
      return [];
    }
  }

  /**
   * 获取组织及其子组织
   */
  async getOrganizationWithChildren(orgId: string): Promise<Organization[]> {
    try {
      const client = getSupabaseClient();
      
      // 先获取当前组织
      const { data: org, error: orgError } = await client
        .from('organizations')
        .select('*')
        .eq('id', orgId)
        .single();

      if (orgError || !org) return [];

      // 获取所有子组织
      const { data: children, error: childrenError } = await client
        .from('organizations')
        .select('*')
        .eq('tenant_id', org.tenant_id);

      if (childrenError || !children) return [org as Organization];

      // 过滤出子组织（递归查找）
      const findChildren = (parentId: string): Organization[] => {
        const directChildren = children.filter(c => c.parent_id === parentId);
        return directChildren.flatMap(child => [
          child as Organization,
          ...findChildren(child.id),
        ]);
      };

      return [org as Organization, ...findChildren(orgId)];
    } catch {
      return [];
    }
  }

  /**
   * 更新组织
   */
  async updateOrganization(
    orgId: string,
    data: Partial<{
      name: string;
      code: string;
      leaderId: string;
      description: string;
      metadata: any;
      orderIndex: number;
    }>
  ): Promise<{ success: boolean; organization?: Organization; error?: string }> {
    try {
      const client = getSupabaseClient();

      const updateData: any = {
        updated_at: new Date().toISOString(),
      };

      if (data.name) updateData.name = data.name;
      if (data.code) updateData.code = data.code;
      if (data.leaderId) updateData.leader_id = data.leaderId;
      if (data.description) updateData.description = data.description;
      if (data.metadata) updateData.metadata = data.metadata;
      if (data.orderIndex !== undefined) updateData.order_index = data.orderIndex;

      const { data: result, error } = await client
        .from('organizations')
        .update(updateData)
        .eq('id', orgId)
        .select()
        .single();

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true, organization: result as Organization };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : '未知错误' };
    }
  }

  /**
   * 删除组织（级联删除子组织）
   */
  async deleteOrganization(orgId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const client = getSupabaseClient();

      // 获取所有子组织
      const children = await this.getOrganizationWithChildren(orgId);
      
      // 从最深层开始删除
      const sortedChildren = children.sort((a, b) => b.level - a.level);
      
      for (const child of sortedChildren) {
        const { error } = await client
          .from('organizations')
          .delete()
          .eq('id', child.id);

        if (error) {
          return { success: false, error: error.message };
        }
      }

      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : '未知错误' };
    }
  }

  /**
   * 检查用户是否有权限操作租户
   */
  async checkTenantAccess(
    userId: string,
    tenantId: string,
    requiredPermission: string
  ): Promise<boolean> {
    try {
      const client = getSupabaseClient();
      
      // 获取用户的角色
      const { data: userRoles, error } = await client
        .from('user_roles')
        .select('role_id, roles!inner(code, tenant_id)')
        .eq('user_id', userId);

      if (error || !userRoles) return false;

      // 检查是否有平台管理员角色
      const isPlatformAdmin = userRoles.some(
        (ur: any) => ur.roles.code === 'platform_admin'
      );

      if (isPlatformAdmin) return true;

      // 检查是否有租户管理员角色
      const isTenantAdmin = userRoles.some(
        (ur: any) => ur.roles.code === 'tenant_admin' && ur.roles.tenant_id === tenantId
      );

      if (isTenantAdmin) return true;

      // 检查是否有特定权限
      for (const ur of userRoles) {
        const { data: permissions } = await client
          .from('role_permissions')
          .select('permissions!inner(code)')
          .eq('role_id', ur.role_id);

        if (permissions?.some((p: any) => p.permissions.code === requiredPermission)) {
          return true;
        }
      }

      return false;
    } catch {
      return false;
    }
  }
}

// 导出单例
export const tenantService = new TenantService();
