/**
 * 认证 Hook
 * 统一的身份验证逻辑，支持外部平台 URL 参数
 */

'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

export interface AuthUser {
  id: string;
  nickname: string;
  email?: string;
  avatar?: string;
  real_name?: string;
  userType: string;
  tenantId?: string;
  organizationId?: string;
  roles: string[];
}

export interface UseAuthOptions {
  // 允许访问的用户类型列表
  allowedUserTypes?: string[];
  // 未授权时跳转的路径
  redirectPath?: string;
}

// 空数组常量，作为稳定引用
const EMPTY_ARRAY: string[] = [];

// 全局重定向锁，防止多个 useAuth 同时触发重定向导致循环
let isRedirecting = false;
let redirectTimer: NodeJS.Timeout | null = null;

/**
 * 从 URL 参数解析外部平台身份
 */
function getUserFromURL(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  
  const params = new URLSearchParams(window.location.search);
  
  const userId = params.get('user_id') || params.get('student_id') || params.get('teacher_id');
  const nickname = params.get('nickname') || '外部用户';
  const userType = params.get('role') || 'student';
  
  if (userId) {
    console.log('[useAuth] 从 URL 解析外部身份:', { userId, nickname, userType });
    
    return {
      id: userId,
      nickname,
      userType,
      roles: [userType],
      tenantId: params.get('tenant_id') || undefined,
      organizationId: params.get('organization_id') || undefined,
    };
  }
  
  return null;
}

/**
 * 根据用户类型和角色获取主页路径
 */
function getHomePathByUserType(userType: string, roles: string[]): string {
  // 检查是否有教师角色
  const hasTeacherRole = roles.includes('teacher');
  
  switch (userType) {
    case 'platform_admin':
      return '/platform/portal';
    case 'tenant_admin':
      return '/tenant/dashboard';
    case 'college_admin':
      return '/college';
    case 'major_admin':
      return '/major';
    default:
      // 如果有教师角色，跳转到教师端
      if (hasTeacherRole) {
        return '/teacher';
      }
      return '/student';
  }
}

export function useAuth(options: UseAuthOptions = {}) {
  const allowedUserTypes = options.allowedUserTypes ?? EMPTY_ARRAY;
  const redirectPath = options.redirectPath ?? '/auth';
  
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const searchParams = useSearchParams();

  // 从 URL 同步身份 - 包含初始同步
  useEffect(() => {
    const syncFromURL = () => {
      const urlUser = getUserFromURL();
      if (urlUser) {
        console.log('[useAuth] 同步 URL 身份:', urlUser);
        setUser(urlUser);
        setLoading(false);
        return true;
      }
      return false;
    };

    // 1. 立即尝试同步（处理初始渲染）
    const hasURLUser = syncFromURL();
    
    // 2. 如果没有 URL 用户，设置 loading 为 false 让组件可以处理重定向
    //    后续 API 检查会覆盖 user 状态
    if (!hasURLUser) {
      // 不在这里设置 loading，让 API 检查来决定
    }
  }, [searchParams?.toString()]);

  // 从 API 获取用户信息
  useEffect(() => {
    let mounted = true;
    
    const checkAuth = async () => {
      // 如果已有 URL 用户，不需要再查 API
      const urlUser = getUserFromURL();
      if (urlUser) {
        console.log('[useAuth] 有 URL 用户，跳过 API 检查');
        if (mounted) {
          setLoading(false);
        }
        return;
      }
      
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
        
        // 检查是否有任何可用的认证凭据
        const hasCookieUser = typeof window !== 'undefined' && document.cookie.split('; ').some(c => c.startsWith('user='));
        
        // 如果没有任何凭据，直接标记为未认证，不发 API 请求
        if (!token && !hasCookieUser) {
          console.log('[useAuth] 无认证凭据，跳过 API 调用');
          if (mounted) {
            setLoading(false);
          }
          return;
        }
        
        console.log('[useAuth] Checking auth...', { hasToken: !!token });
        
        const headers: Record<string, string> = {};
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }
        
        const res = await fetch('/api/auth/me', {
          credentials: 'include',
          headers,
        });
        
        if (!mounted) return;
        
        if (!res.ok) {
          console.log('[useAuth] Not authenticated, clearing stale credentials');
          // 清除过期凭据
          if (typeof window !== 'undefined') {
            localStorage.removeItem('accessToken');
            localStorage.removeItem('refreshToken');
            localStorage.removeItem('user');
            document.cookie = 'user=; path=/; max-age=0';
            document.cookie = 'accessToken=; path=/; max-age=0';
          }
          if (mounted) {
            setUser(null);
            setLoading(false);
          }
          return;
        }

        const data = await res.json();
        
        if (!mounted) return;
        
        if (!data.user) {
          console.log('[useAuth] No user in response');
          setLoading(false);
          return;
        }

        // 验证用户类型（同时检查 userType 和 roles）
        const userTypeAllowed = allowedUserTypes === EMPTY_ARRAY || allowedUserTypes.includes(data.user.userType);
        const roleAllowed = allowedUserTypes === EMPTY_ARRAY || (data.roles && data.roles.some((r: string) => allowedUserTypes.includes(r)));
        
        if (!userTypeAllowed && !roleAllowed) {
          console.log('[useAuth] User type not allowed:', data.user.userType, 'roles:', data.roles, 'allowed:', allowedUserTypes);
          
          // 检查全局重定向锁，防止循环
          if (isRedirecting) {
            console.log('[useAuth] Redirect already in progress, skipping');
            setLoading(false);
            return;
          }
          
          // 设置全局重定向锁
          isRedirecting = true;
          if (redirectTimer) {
            clearTimeout(redirectTimer);
          }
          // 3秒后解锁，防止卡死
          redirectTimer = setTimeout(() => {
            isRedirecting = false;
          }, 3000);
          
          // 根据用户类型重定向到对应主页
          const redirectPath = getHomePathByUserType(data.user.userType, data.roles || []);
          console.log('[useAuth] Redirecting to:', redirectPath);
          
          if (mounted) {
            setLoading(false);
            // 使用 replace 避免返回按钮回到当前页面
            router.replace(redirectPath);
          }
          return;
        }

        // 认证成功，清除重定向锁
        isRedirecting = false;
        if (redirectTimer) {
          clearTimeout(redirectTimer);
          redirectTimer = null;
        }

        console.log('[useAuth] Auth successful:', data.user.nickname);
        setUser({
          id: data.user.id,
          nickname: data.user.nickname,
          email: data.user.email,
          avatar: data.user.avatar,
          userType: data.user.userType,
          tenantId: data.user.tenantId,
          organizationId: data.user.organizationId,
          roles: data.roles || [],
        });
      } catch (err) {
        console.error('[useAuth] Check failed:', err);
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    checkAuth();
    
    return () => {
      mounted = false;
    };
  }, []);

  // 登出 - 按当前 URL 重新套用外部身份
  const logout = useCallback(async () => {
    // 清除 localStorage
    if (typeof window !== 'undefined') {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('user');
      
      // 清除 Cookie
      document.cookie = 'accessToken=; path=/; max-age=0';
      document.cookie = 'user=; path=/; max-age=0';
    }
    
    // 调用登出 API
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (err) {
      console.error('登出失败:', err);
    }
    
    // 按当前 URL 重新套用外部身份（无参时留在当前页）
    const urlUser = getUserFromURL();
    if (urlUser) {
      // 有外部身份，恢复外部身份
      setUser(urlUser);
      console.log('[useAuth] 登出后恢复外部身份');
    } else {
      // 无外部身份，跳转到登录页
      setUser(null);
      router.push(redirectPath);
    }
  }, [router, redirectPath]);

  return { user, loading, logout };
}
