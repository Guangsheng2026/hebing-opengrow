/**
 * 用户服务模块
 * 提供用户注册、登录、审核等核心功能
 */

import { getSupabaseClient } from '@/storage/database';
import {
  generateUserId,
  generateSessionId,
  hashPassword,
  verifyPassword,
  generateAccessToken,
  generateRefreshToken,
  verifyToken,
} from '@/lib/auth/auth-utils';
import type { UserAccount, UserAuditLog, UserSession } from '@/storage/database/shared/tenant-schema';

/**
 * 用户服务
 */
export class UserService {
  /**
   * 用户注册
   */
  async register(data: {
    tenantId: string;
    email?: string;
    phone?: string;
    password: string;
    nickname: string;
    realName?: string;
    identityType?: 'teacher' | 'student' | 'staff' | 'major_admin' | 'college_admin';
    identityNumber?: string;
    organizationId?: string;
  }): Promise<{ success: boolean; user?: UserAccount; error?: string; needAudit?: boolean }> {
    try {
      const client = getSupabaseClient();
      
      // 检查租户是否存在
      const { data: tenant, error: tenantError } = await client
        .from('tenants')
        .select('id, config, status')
        .eq('id', data.tenantId)
        .single();

      if (tenantError || !tenant) {
        return { success: false, error: '租户不存在' };
      }

      if (tenant.status !== 'active') {
        return { success: false, error: '租户已被停用' };
      }

      // 检查邮箱/手机号是否已存在
      if (data.email) {
        const { data: existingEmail } = await client
          .from('user_accounts')
          .select('id')
          .eq('email', data.email)
          .maybeSingle();
        
        if (existingEmail) {
          return { success: false, error: '邮箱已被注册' };
        }
      }

      if (data.phone) {
        const { data: existingPhone } = await client
          .from('user_accounts')
          .select('id')
          .eq('phone', data.phone)
          .maybeSingle();
        
        if (existingPhone) {
          return { success: false, error: '手机号已被注册' };
        }
      }

      // 检查是否需要审核
      const needAudit = tenant.config?.requireAudit ?? true;
      
      // 创建用户
      const userId = generateUserId();
      const passwordHash = await hashPassword(data.password);

      // 根据身份类型确定用户类型
      let userType: string = 'user';
      if (data.identityType === 'major_admin') {
        userType = 'major_admin';
      } else if (data.identityType === 'college_admin') {
        userType = 'college_admin';
      } else if (data.identityType === 'teacher') {
        userType = 'teacher';
      } else if (data.identityType === 'student') {
        userType = 'student';
      }

      const user = {
        id: userId,
        tenant_id: data.tenantId,
        email: data.email,
        phone: data.phone,
        password_hash: passwordHash,
        nickname: data.nickname,
        real_name: data.realName,
        identity_type: data.identityType,
        identity_number: data.identityNumber,
        organization_id: data.organizationId,
        user_type: userType,
        status: needAudit ? 'pending' : 'active',
      };

      const { data: result, error } = await client
        .from('user_accounts')
        .insert(user)
        .select()
        .single();

      if (error) {
        return { success: false, error: error.message };
      }

      // 创建审核记录
      await this.createAuditLog({
        tenantId: data.tenantId,
        userId: userId,
        action: 'register',
        toStatus: needAudit ? 'pending' : 'active',
        reason: '用户注册',
      });

      // 如果不需要审核，分配默认角色
      if (!needAudit) {
        await this.assignDefaultRole(userId, data.tenantId, data.identityType || 'student');
      }

      return { 
        success: true, 
        user: result as UserAccount,
        needAudit,
      };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : '未知错误' };
    }
  }

  /**
   * 用户登录
   */
  async login(data: {
    email?: string;
    phone?: string;
    password: string;
    tenantId?: string;
    deviceInfo?: any;
  }): Promise<{
    success: boolean;
    user?: UserAccount;
    accessToken?: string;
    refreshToken?: string;
    roles?: string[];
    error?: string;
  }> {
    try {
      const client = getSupabaseClient();

      // 查找用户
      let query = client.from('user_accounts').select('*');
      
      if (data.email) {
        query = query.eq('email', data.email);
      } else if (data.phone) {
        query = query.eq('phone', data.phone);
      } else {
        return { success: false, error: '请输入邮箱或手机号' };
      }

      const { data: user, error } = await query.maybeSingle();

      if (error || !user) {
        return { success: false, error: '用户不存在' };
      }

      // 检查租户
      if (data.tenantId && user.tenant_id !== data.tenantId && user.user_type !== 'platform_admin') {
        return { success: false, error: '用户不属于该租户' };
      }

      // 验证密码
      if (!user.password_hash) {
        return { success: false, error: '账号未设置密码' };
      }

      const validPassword = await verifyPassword(data.password, user.password_hash);
      if (!validPassword) {
        return { success: false, error: '密码错误' };
      }

      // 检查状态
      if (user.status === 'pending') {
        return { success: false, error: '账号待审核，请等待管理员审核' };
      }

      if (user.status === 'suspended') {
        return { success: false, error: '账号已被停用' };
      }

      if (user.status === 'rejected') {
        return { success: false, error: '注册申请已被拒绝' };
      }

      // 获取用户角色
      const { data: userRoles } = await client
        .from('user_roles')
        .select('roles!inner(code)')
        .eq('user_id', user.id);

      let roles = userRoles?.map((ur: any) => ur.roles.code) || [];
      
      // 如果 user_roles 表中没有记录，使用 user_type 作为角色
      if (roles.length === 0 && user.user_type) {
        roles = [user.user_type];
        console.log(`[登录] 用户 ${user.nickname} 在 user_roles 表中无记录，使用 user_type: ${user.user_type}`);
      }

      // 生成 Token
      const accessToken = generateAccessToken({
        userId: user.id,
        tenantId: user.tenant_id,
        userType: user.user_type,
        roles,
      });
      const refreshToken = generateRefreshToken(user.id);

      // 创建会话
      await this.createSession({
        userId: user.id,
        tenantId: user.tenant_id,
        accessToken,
        refreshToken,
        deviceInfo: data.deviceInfo,
      });

      // 更新登录信息
      await client
        .from('user_accounts')
        .update({
          last_login_at: new Date().toISOString(),
          login_count: (user.login_count || 0) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id);

      return {
        success: true,
        user: user as UserAccount,
        accessToken,
        refreshToken,
        roles, // 添加角色信息
      };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : '未知错误' };
    }
  }

  /**
   * 获取当前用户
   */
  async getCurrentUser(userId: string): Promise<UserAccount | null> {
    try {
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('user_accounts')
        .select('*')
        .eq('id', userId)
        .single();

      if (error || !data) return null;
      return data as UserAccount;
    } catch {
      return null;
    }
  }

  /**
   * 获取用户权限
   */
  async getUserPermissions(userId: string): Promise<string[]> {
    try {
      const client = getSupabaseClient();
      
      const { data: userRoles, error } = await client
        .from('user_roles')
        .select('role_id')
        .eq('user_id', userId);

      if (error || !userRoles?.length) return [];

      const roleIds = userRoles.map(ur => ur.role_id);

      const { data: rolePermissions } = await client
        .from('role_permissions')
        .select('permissions!inner(code)')
        .in('role_id', roleIds);

      return rolePermissions?.map((rp: any) => rp.permissions.code) || [];
    } catch {
      return [];
    }
  }

  /**
   * 获取用户角色
   */
  async getUserRoles(userId: string): Promise<string[]> {
    try {
      const client = getSupabaseClient();
      
      const { data, error } = await client
        .from('user_roles')
        .select('roles!inner(code)')
        .eq('user_id', userId);

      if (error || !data) return [];
      return data.map((ur: any) => ur.roles.code);
    } catch {
      return [];
    }
  }

  /**
   * 审核用户
   */
  async auditUser(data: {
    tenantId: string;
    userId: string;
    action: 'approve' | 'reject';
    operatorId: string;
    operatorName: string;
    reason?: string;
  }): Promise<{ success: boolean; error?: string }> {
    try {
      const client = getSupabaseClient();
      
      const { data: user, error: userError } = await client
        .from('user_accounts')
        .select('id, status')
        .eq('id', data.userId)
        .eq('tenant_id', data.tenantId)
        .single();

      if (userError || !user) {
        return { success: false, error: '用户不存在' };
      }

      if (user.status !== 'pending') {
        return { success: false, error: '用户不在待审核状态' };
      }

      const newStatus = data.action === 'approve' ? 'active' : 'rejected';

      // 更新用户状态
      const { error: updateError } = await client
        .from('user_accounts')
        .update({
          status: newStatus,
          status_reason: data.reason,
          updated_at: new Date().toISOString(),
        })
        .eq('id', data.userId);

      if (updateError) {
        return { success: false, error: updateError.message };
      }

      // 创建审核记录
      await this.createAuditLog({
        tenantId: data.tenantId,
        userId: data.userId,
        action: data.action,
        fromStatus: 'pending',
        toStatus: newStatus,
        operatorId: data.operatorId,
        operatorName: data.operatorName,
        reason: data.reason,
      });

      // 如果通过审核，分配默认角色
      if (data.action === 'approve') {
        const { data: userData } = await client
          .from('user_accounts')
          .select('identity_type')
          .eq('id', data.userId)
          .single();

        await this.assignDefaultRole(
          data.userId,
          data.tenantId,
          userData?.identity_type || 'student'
        );
      }

      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : '未知错误' };
    }
  }

  /**
   * 分配默认角色
   */
  private async assignDefaultRole(
    userId: string,
    tenantId: string,
    identityType: string
  ): Promise<void> {
    try {
      const client = getSupabaseClient();
      
      // 根据身份类型确定角色
      const roleMapping: Record<string, string> = {
        'major_admin': 'major_admin',
        'college_admin': 'college_admin',
        'teacher': 'teacher',
        'student': 'student',
      };
      
      const roleCode = roleMapping[identityType] || 'student';
      
      // 获取角色ID
      const { data: role } = await client
        .from('roles')
        .select('id')
        .eq('code', roleCode)
        .maybeSingle();

      if (!role) return;

      // 检查是否已分配
      const { data: existing } = await client
        .from('user_roles')
        .select('id')
        .eq('user_id', userId)
        .eq('role_id', role.id)
        .maybeSingle();

      if (existing) return;

      // 分配角色
      await client.from('user_roles').insert({
        id: `ur_${generateSessionId().substring(5)}`,
        user_id: userId,
        role_id: role.id,
      });
    } catch (error) {
      console.error('分配默认角色失败:', error);
    }
  }

  /**
   * 创建审核记录
   */
  private async createAuditLog(data: {
    tenantId: string;
    userId: string;
    action: string;
    fromStatus?: string;
    toStatus: string;
    operatorId?: string;
    operatorName?: string;
    reason?: string;
  }): Promise<void> {
    try {
      const client = getSupabaseClient();
      
      await client.from('user_audit_logs').insert({
        id: `log_${generateSessionId().substring(5)}`,
        tenant_id: data.tenantId,
        user_id: data.userId,
        action: data.action,
        from_status: data.fromStatus,
        to_status: data.toStatus,
        operator_id: data.operatorId,
        operator_name: data.operatorName,
        reason: data.reason,
      });
    } catch (error) {
      console.error('创建审核记录失败:', error);
    }
  }

  /**
   * 创建会话
   */
  private async createSession(data: {
    userId: string;
    tenantId?: string;
    accessToken: string;
    refreshToken: string;
    deviceInfo?: any;
  }): Promise<void> {
    try {
      const client = getSupabaseClient();
      const sessionId = generateSessionId();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7天

      await client.from('user_sessions').insert({
        id: sessionId,
        user_id: data.userId,
        tenant_id: data.tenantId,
        access_token: data.accessToken,
        refresh_token: data.refreshToken,
        device_info: data.deviceInfo,
        expires_at: expiresAt.toISOString(),
        is_active: true,
      });
    } catch (error) {
      console.error('创建会话失败:', error);
    }
  }

  /**
   * 管理员创建用户
   * 支持创建任意角色的用户，无需审核
   */
  async createUser(data: {
    tenantId?: string;
    email?: string;
    phone?: string;
    password: string;
    nickname: string;
    realName?: string;
    userType: string; // platform_admin, tenant_admin, college_admin, major_admin, teacher, student
    identityType?: 'teacher' | 'student' | 'staff';
    identityNumber?: string;
    organizationId?: string;
    roles?: string[]; // 要分配的角色代码列表
    operatorId: string;
    operatorType: string;
  }): Promise<{ success: boolean; user?: UserAccount; error?: string }> {
    try {
      const client = getSupabaseClient();

      // 权限验证
      if (data.userType === 'platform_admin' && data.operatorType !== 'platform_admin') {
        return { success: false, error: '只有平台管理员可以创建平台管理员账号' };
      }

      // 如果指定了租户，检查租户是否存在
      if (data.tenantId) {
        const { data: tenant, error: tenantError } = await client
          .from('tenants')
          .select('id, status')
          .eq('id', data.tenantId)
          .single();

        if (tenantError || !tenant) {
          return { success: false, error: '租户不存在' };
        }

        if (tenant.status !== 'active') {
          return { success: false, error: '租户已被停用' };
        }
      }

      // 检查邮箱/手机号是否已存在
      if (data.email) {
        const { data: existingEmail } = await client
          .from('user_accounts')
          .select('id')
          .eq('email', data.email)
          .maybeSingle();

        if (existingEmail) {
          return { success: false, error: '邮箱已被注册' };
        }
      }

      if (data.phone) {
        const { data: existingPhone } = await client
          .from('user_accounts')
          .select('id')
          .eq('phone', data.phone)
          .maybeSingle();

        if (existingPhone) {
          return { success: false, error: '手机号已被注册' };
        }
      }

      // 创建用户
      const userId = generateUserId();
      const passwordHash = await hashPassword(data.password);

      const user = {
        id: userId,
        tenant_id: data.tenantId || null,
        email: data.email || null,
        phone: data.phone || null,
        password_hash: passwordHash,
        nickname: data.nickname,
        real_name: data.realName || null,
        identity_type: data.identityType || null,
        identity_number: data.identityNumber || null,
        organization_id: data.organizationId || null,
        user_type: data.userType,
        status: 'active', // 管理员创建的用户直接激活
      };

      const { data: result, error } = await client
        .from('user_accounts')
        .insert(user)
        .select()
        .single();

      if (error) {
        return { success: false, error: error.message };
      }

      // 分配角色
      const rolesToAssign = data.roles || this.getDefaultRolesForUserType(data.userType);
      const assignResult = await this.assignRoles(userId, rolesToAssign, data.tenantId);
      
      if (!assignResult.success) {
        console.error('[UserService] 角色分配失败:', assignResult.error);
        // 角色分配失败，删除已创建的用户
        await client.from('user_accounts').delete().eq('id', userId);
        return { success: false, error: `角色分配失败: ${assignResult.error}` };
      }

      // 创建审核记录
      if (data.tenantId) {
        await this.createAuditLog({
          tenantId: data.tenantId,
          userId: userId,
          action: 'admin_create',
          toStatus: 'active',
          operatorId: data.operatorId,
          reason: `管理员创建用户，类型: ${data.userType}`,
        });
      }

      return {
        success: true,
        user: result as UserAccount,
      };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : '未知错误' };
    }
  }

  /**
   * 更新用户信息
   */
  async updateUser(data: {
    userId: string;
    tenantId?: string;
    email?: string;
    phone?: string;
    password?: string;
    nickname?: string;
    realName?: string;
    userType?: string;
    identityType?: 'teacher' | 'student' | 'staff';
    status?: 'active' | 'suspended' | 'pending';
    operatorId: string;
    operatorType: string;
  }): Promise<{ success: boolean; user?: UserAccount; error?: string }> {
    try {
      const client = getSupabaseClient();

      // 获取现有用户
      const { data: existingUser, error: fetchError } = await client
        .from('user_accounts')
        .select('*')
        .eq('id', data.userId)
        .single();

      if (fetchError || !existingUser) {
        return { success: false, error: '用户不存在' };
      }

      // 检查邮箱是否被其他用户占用
      if (data.email && data.email !== existingUser.email) {
        const { data: existingEmail } = await client
          .from('user_accounts')
          .select('id')
          .eq('email', data.email)
          .neq('id', data.userId)
          .maybeSingle();

        if (existingEmail) {
          return { success: false, error: '邮箱已被其他用户使用' };
        }
      }

      // 检查手机号是否被其他用户占用
      if (data.phone && data.phone !== existingUser.phone) {
        const { data: existingPhone } = await client
          .from('user_accounts')
          .select('id')
          .eq('phone', data.phone)
          .neq('id', data.userId)
          .maybeSingle();

        if (existingPhone) {
          return { success: false, error: '手机号已被其他用户使用' };
        }
      }

      // 构建更新数据
      const updateData: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };

      if (data.tenantId !== undefined) {
        updateData.tenant_id = data.tenantId || null;
      }
      if (data.email !== undefined) {
        updateData.email = data.email || null;
      }
      if (data.phone !== undefined) {
        updateData.phone = data.phone || null;
      }
      if (data.nickname !== undefined) {
        updateData.nickname = data.nickname;
      }
      if (data.realName !== undefined) {
        updateData.real_name = data.realName || null;
      }
      if (data.userType !== undefined) {
        updateData.user_type = data.userType;
      }
      if (data.identityType !== undefined) {
        updateData.identity_type = data.identityType || null;
      }
      if (data.status !== undefined) {
        updateData.status = data.status;
      }
      if (data.password) {
        updateData.password_hash = await hashPassword(data.password);
      }

      // 更新用户
      const { data: result, error: updateError } = await client
        .from('user_accounts')
        .update(updateData)
        .eq('id', data.userId)
        .select()
        .single();

      if (updateError) {
        return { success: false, error: updateError.message };
      }

      // 如果修改了用户类型，同步更新角色
      if (data.userType && data.userType !== existingUser.user_type) {
        const rolesToAssign = this.getDefaultRolesForUserType(data.userType);
        const assignResult = await this.assignRoles(data.userId, rolesToAssign, data.tenantId || existingUser.tenant_id);
        
        if (!assignResult.success) {
          console.error('[UserService] 角色更新失败:', assignResult.error);
          return { success: false, error: `角色更新失败: ${assignResult.error}` };
        }
      }

      return {
        success: true,
        user: result as UserAccount,
      };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : '未知错误' };
    }
  }

  /**
   * 获取用户类型对应的默认角色
   */
  private getDefaultRolesForUserType(userType: string): string[] {
    const roleMap: Record<string, string[]> = {
      platform_admin: ['platform_admin'],
      tenant_admin: ['tenant_admin'],
      college_admin: ['college_admin'],
      major_admin: ['major_admin'],
      teacher: ['teacher'],
      student: ['student'],
    };
    return roleMap[userType] || ['user'];
  }

  /**
   * 分配角色给用户
   */
  async assignRoles(
    userId: string,
    roleCodes: string[],
    tenantId?: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const client = getSupabaseClient();

      // 获取角色ID
      const { data: roles, error: rolesError } = await client
        .from('roles')
        .select('id, code')
        .in('code', roleCodes);

      if (rolesError || !roles?.length) {
        return { success: false, error: '角色不存在' };
      }

      // 删除现有角色
      await client
        .from('user_roles')
        .delete()
        .eq('user_id', userId);

      // 分配新角色
      const now = new Date().toISOString();
      const userRoles = roles.map(role => ({
        id: `ur_${generateSessionId().substring(5)}`,
        user_id: userId,
        role_id: role.id,
        granted_at: now,
        created_at: now,
      }));

      const { error: insertError } = await client
        .from('user_roles')
        .insert(userRoles);

      if (insertError) {
        return { success: false, error: insertError.message };
      }

      // 更新用户的 user_type
      const primaryRole = roleCodes[0];
      await client
        .from('user_accounts')
        .update({
          user_type: primaryRole,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId);

      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : '未知错误' };
    }
  }

  /**
   * 获取待审核用户列表
   */
  async getPendingUsers(tenantId: string): Promise<UserAccount[]> {
    try {
      const client = getSupabaseClient();
      
      const { data, error } = await client
        .from('user_accounts')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (error) return [];
      return data as UserAccount[];
    } catch {
      return [];
    }
  }

  /**
   * 验证 Token 并获取用户信息
   */
  async verifyAndGetUser(token: string): Promise<{
    valid: boolean;
    user?: UserAccount;
    permissions?: string[];
    roles?: string[];
    error?: string;
  }> {
    const result = verifyToken(token);

    if (!result.valid) {
      return { valid: false, error: result.error };
    }

    const user = await this.getCurrentUser(result.payload.userId);

    if (!user) {
      return { valid: false, error: '用户不存在' };
    }

    if (user.status !== 'active') {
      return { valid: false, error: '用户状态异常' };
    }

    const permissions = await this.getUserPermissions(user.id);
    const roles = await this.getUserRoles(user.id);

    return {
      valid: true,
      user,
      permissions,
      roles,
    };
  }

  /**
   * 根据 ID 获取用户信息
   */
  async getById(userId: string): Promise<UserAccount | null> {
    try {
      const client = getSupabaseClient();
      
      const { data, error } = await client
        .from('user_accounts')
        .select('*')
        .eq('id', userId)
        .single();

      if (error || !data) {
        return null;
      }

      return data as UserAccount;
    } catch (error) {
      console.error('获取用户信息失败:', error);
      return null;
    }
  }

  /**
   * 删除用户（软删除或硬删除）
   */
  async delete(userId: string, hardDelete: boolean = false): Promise<{ success: boolean; error?: string }> {
    try {
      const client = getSupabaseClient();

      if (hardDelete) {
        // 硬删除：直接删除用户记录及相关数据
        // 先删除关联数据
        await client.from('user_roles').delete().eq('user_id', userId);
        await client.from('user_audit_logs').delete().eq('user_id', userId);
        await client.from('user_sessions').delete().eq('user_id', userId);
        
        // 删除用户记录
        const { error } = await client
          .from('user_accounts')
          .delete()
          .eq('id', userId);

        if (error) {
          return { success: false, error: error.message };
        }
      } else {
        // 软删除：更新用户状态
        const { error } = await client
          .from('user_accounts')
          .update({
            status: 'deleted',
            updated_at: new Date().toISOString(),
          })
          .eq('id', userId);

        if (error) {
          return { success: false, error: error.message };
        }
      }

      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : '未知错误' };
    }
  }
}

// 导出单例
export const userService = new UserService();
