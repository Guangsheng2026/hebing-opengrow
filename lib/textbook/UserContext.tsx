'use client';

import { createContext, useContext, useState, useEffect, ReactNode, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';

// 系统支持的角色类型
export type SystemRole =
  | 'platform_admin'    // 平台超级管理员
  | 'tenant_admin'      // 学校管理员
  | 'college_admin'     // 学院管理员
  | 'major_admin'       // 专业负责人
  | 'teacher'           // 教师
  | 'student';          // 学生

// 可以访问教师端的角色
export const TEACHER_ACCESS_ROLES: SystemRole[] = [
  'teacher',
  'platform_admin',
  'tenant_admin',
  'college_admin',
  'major_admin',
];

interface User {
  id: string;
  nickname: string;
  role: 'teacher' | 'student'; // 兼容旧版：简化角色
  realRole?: SystemRole;       // 真实角色
  roles?: SystemRole[];        // 所有角色（支持多角色）
  avatar?: string;
  real_name?: string;
  email?: string;
  tenantId?: string;           // 租户ID
  organizationId?: string;      // 组织ID
  legacyUserId?: string;       // 旧版用户ID（兼容）
  created_at: string;
}

interface UserContextType {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string, tenantId?: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  setUserData: (userData: User | null) => void;
  // 角色判断方法
  hasRole: (role: SystemRole) => boolean;
  hasAnyRole: (roles: SystemRole[]) => boolean;
  getHomePath: () => string;
  // 安全重定向到登录页（防止循环）
  redirectToAuth: () => void;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

/**
 * 从 URL 参数解析外部平台身份
 * 格式：?user_id=xxx&nickname=xxx&role=student&teacher_id=xxx&student_id=xxx
 */
function getUserFromURL(): User | null {
  if (typeof window === 'undefined') return null;
  
  const params = new URLSearchParams(window.location.search);
  
  // 检查是否有外部平台参数
  const userId = params.get('user_id') || params.get('student_id') || params.get('teacher_id');
  const nickname = params.get('nickname') || '外部用户';
  const role = params.get('role') as SystemRole || 'student';
  
  if (userId) {
    console.log('[AuthContext] 从 URL 解析外部身份:', { userId, nickname, role });
    
    // 判断简化角色
    const hasTeacherRole = TEACHER_ACCESS_ROLES.includes(role);
    const simpleRole: 'teacher' | 'student' = hasTeacherRole ? 'teacher' : 'student';
    
    return {
      id: userId,
      nickname,
      role: simpleRole,
      realRole: role,
      roles: [role],
      tenantId: params.get('tenant_id') || undefined,
      organizationId: params.get('organization_id') || undefined,
      created_at: new Date().toISOString(),
    };
  }
  
  return null;
}

/**
 * 从 cookie 恢复用户状态
 */
function getUserFromCookie(): User | null {
  if (typeof document === 'undefined') return null;
  
  const cookies = document.cookie.split('; ');
  const userCookie = cookies.find(c => c.startsWith('user='));
  
  if (userCookie) {
    try {
      const userData = JSON.parse(decodeURIComponent(userCookie.split('=')[1]));
      console.log('[AuthContext] 从 cookie 恢复用户:', userData?.id, userData?.nickname, 'userType:', userData?.userType, 'roles:', userData?.roles);
      
      // 计算简化角色
      const roles = userData.roles || (userData.userType ? [userData.userType] : []);
      const hasTeacherRole = roles.some((r: string) => TEACHER_ACCESS_ROLES.includes(r as SystemRole));
      const userRole: 'teacher' | 'student' = hasTeacherRole ? 'teacher' : 'student';
      
      return {
        id: userData.id,
        nickname: userData.nickname,
        role: userRole,
        realRole: userData.userType,
        roles: roles,
        email: userData.email,
        tenantId: userData.tenantId,
        created_at: new Date().toISOString(),
      };
    } catch (e) {
      console.error('[AuthContext] 解析 user cookie 失败:', e);
    }
  }
  
  return null;
}

/**
 * 内部组件 - 处理 useSearchParams
 */
function UserProviderInner({ children }: { children: ReactNode }) {
  // 从 cookie 恢复用户状态，避免 Suspense 重挂时丢失
  const [user, setUser] = useState<User | null>(() => getUserFromCookie());
  // 初始化为 true，等待 API 检查完成后再设置为 false
  // 避免在 API 返回前触发重定向
  const [isLoading, setIsLoading] = useState(true);
  const searchParams = useSearchParams();

  // 从 URL 同步身份（URL 变化时自动更新）
  useEffect(() => {
    const syncUserFromURL = () => {
      // 优先使用 URL 参数（外部平台模式）
      const urlUser = getUserFromURL();
      if (urlUser) {
        console.log('[AuthContext] 同步 URL 身份:', urlUser);
        setUser(urlUser);
        setIsLoading(false);
        return;
      }
    };

    syncUserFromURL();
  }, [searchParams?.toString()]);

  // 从 API 获取用户信息（当没有 URL 参数时）
  useEffect(() => {
    const fetchUser = async () => {
      // 如果已有 URL 用户，不需要再查 API
      if (getUserFromURL()) {
        setIsLoading(false);
        return;
      }
      
      // 如果已经有 cookie 用户，不需要再查 API
      // getUserFromCookie() 在 useState 初始化时已经调用过
      // 如果此时 user 不为 null，说明 cookie 有效，跳过 API
      if (user) {
        setIsLoading(false);
        return;
      }
      
      // 检查是否有任何可用的认证凭据
      // 如果 localStorage 没有 token 且 cookie 也没有 user 数据，
      // 说明用户从未登录过，无需调 API，直接标记为未认证
      const hasLocalToken = localStorage.getItem('accessToken');
      const hasCookieUser = document.cookie.split('; ').some(c => c.startsWith('user='));
      
      if (!hasLocalToken && !hasCookieUser) {
        console.log('[AuthContext] 无认证凭据，跳过 API 调用');
        setIsLoading(false);
        return;
      }
      
      try {
        const headers: Record<string, string> = {};
        if (hasLocalToken) {
          headers['Authorization'] = `Bearer ${hasLocalToken}`;
        }
        
        // 有凭据时才尝试 API 验证
        const res = await fetch('/api/auth/me', {
          credentials: 'include',  // 发送 cookie
          headers,
        });

        if (res.ok) {
          const data = await res.json();
          
          console.log('[AuthContext] API 返回数据:', {
            hasDataRoles: !!data.roles,
            dataRoles: data.roles,
            hasUserRoles: !!data.user?.roles,
            userRoles: data.user?.roles,
            userType: data.user?.userType,
          });

          if (data.user) {
            // 解析真实角色
            let realRole: SystemRole | undefined;
            let roles: SystemRole[] = [];

            // 优先使用 roles 数组
            const rolesData = data.roles || data.user?.roles;
            if (rolesData && Array.isArray(rolesData) && rolesData.length > 0) {
              roles = rolesData as SystemRole[];
              realRole = roles[0];
              console.log('[AuthContext] 从 API 获取角色:', roles);
            } else if (data.user?.userType) {
              realRole = data.user.userType as SystemRole;
              roles = [realRole];
              console.log('[AuthContext] 使用 userType 作为角色:', roles);
            }

            // 计算简化角色
            const hasTeacherRole = roles.some((r) => TEACHER_ACCESS_ROLES.includes(r));
            const userRole: 'teacher' | 'student' = hasTeacherRole ? 'teacher' : 'student';

            setUser({
              id: data.user.id,
              nickname: data.user.nickname,
              role: userRole,
              realRole,
              roles,
              avatar: data.user.avatar,
              real_name: data.user.realName,
              email: data.user.email,
              tenantId: data.user.tenantId,
              organizationId: data.user.organizationId,
              created_at: new Date().toISOString(),
            });
          }
        } else {
          // API 返回 401/403 等 — 凭据已过期，清除本地存储
          console.log('[AuthContext] API 返回非 200，清除过期凭据');
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          localStorage.removeItem('user');
          document.cookie = 'user=; path=/; max-age=0';
          document.cookie = 'accessToken=; path=/; max-age=0';
          setUser(null);
        }
      } catch (error) {
        console.error('获取用户信息失败:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchUser();
  }, []);

  // 登录
  const login = async (email: string, password: string, tenantId?: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const body: Record<string, string> = { email, password };
      if (tenantId) {
        body.tenantId = tenantId;
      }

      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        credentials: 'include',
      });

      const data = await response.json();

      if (!data.success) {
        return { success: false, error: data.error || '登录失败' };
      }

      // 保存 token
      if (data.accessToken) {
        localStorage.setItem('accessToken', data.accessToken);
        localStorage.setItem('refreshToken', data.refreshToken);
      }

      // 保存用户信息
      if (data.user) {
        localStorage.setItem('user', JSON.stringify(data.user));
      }

      // 更新状态
      setUser({
        id: data.user.id,
        nickname: data.user.nickname,
        role: data.user.roles?.includes('teacher') || data.user.userType === 'teacher' ? 'teacher' : 'student',
        realRole: data.user.userType,
        roles: data.roles || [data.user.userType],
        email: data.user.email,
        avatar: data.user.avatar,
        real_name: data.user.real_name,
        tenantId: data.user.tenant_id,
        organizationId: data.user.organization_id,
        created_at: new Date().toISOString(),
      });

      return { success: true };
    } catch (error) {
      console.error('登录错误:', error);
      return { success: false, error: '网络错误' };
    }
  };

  // 登出 - 必须调用服务端 API 清除 HttpOnly cookies
  // 注意：此函数只清除凭据和状态，不做页面跳转
  // 页面跳转由调用方负责（通常用 window.location.href 强制刷新）
  const logout = async () => {
    // 1. 调用服务端 API 清除 HttpOnly cookies（唯一可靠方式）
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (err) {
      console.error('登出 API 调用失败:', err);
    }

    // 2. 清除 localStorage
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');

    // 3. 清除客户端可读的 cookie（尽量清除，但 .coze.site 域的 cookie 需要服务端清除）
    document.cookie = 'accessToken=; path=/; max-age=0';
    document.cookie = 'user=; path=/; max-age=0';

    // 4. 清除 React 状态
    const urlUser = getUserFromURL();
    setUser(urlUser);

    console.log('[AuthContext] 登出后重新同步身份:', urlUser ? '外部用户' : '无身份');
  };

  // 设置用户数据
  const setUserData = (userData: User | null) => {
    setUser(userData);
  };

  // 判断是否拥有某角色
  const hasRole = (role: SystemRole): boolean => {
    if (!user?.roles) return false;
    return user.roles.includes(role);
  };

  // 判断是否拥有任一角色
  const hasAnyRole = (roles: SystemRole[]): boolean => {
    if (!user?.roles) return false;
    return roles.some(r => user.roles!.includes(r));
  };

  // 获取用户首页路径
  const getHomePath = (): string => {
    console.log('[AuthContext] getHomePath 调用:', {
      hasUser: !!user,
      userRoles: user?.roles,
      realRole: user?.realRole,
      role: user?.role,
    });
    
    if (!user) return '/auth';
    
    const realRole = user.realRole || user.role;
    console.log('[AuthContext] 计算出的 realRole:', realRole);
    
    switch (realRole) {
      case 'platform_admin':
        return '/platform/portal';
      case 'tenant_admin':
        return '/tenant/dashboard';
      case 'college_admin':
      case 'major_admin':
        return '/major';
      case 'teacher':
        return '/teacher';
      case 'student':
      default:
        return '/student';
    }
  };

  // 安全重定向到登录页（防止循环）
  // 如果当前已经在 /auth 页面，不再重定向
  const redirectToAuth = () => {
    if (typeof window === 'undefined') return;
    // 如果已经在 auth 页面，不重定向
    if (window.location.pathname === '/auth' || window.location.pathname.startsWith('/auth')) {
      console.log('[AuthContext] 已在登录页，跳过重定向');
      return;
    }
    console.log('[AuthContext] 重定向到登录页');
    window.location.href = '/auth';
  };

  return (
    <UserContext.Provider value={{ 
      user, 
      isLoading, 
      login, 
      logout, 
      setUserData,
      hasRole,
      hasAnyRole,
      getHomePath,
      redirectToAuth,
    }}>
      {children}
    </UserContext.Provider>
  );
}

/**
 * UserProvider - 带 Suspense 包裹
 */
export function UserProvider({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div>加载中...</div></div>}>
      <UserProviderInner>{children}</UserProviderInner>
    </Suspense>
  );
}

export function useUser() {
  const context = useContext(UserContext);
  if (context === undefined) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return context;
}
