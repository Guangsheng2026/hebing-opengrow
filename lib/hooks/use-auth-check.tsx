/**
 * 登录检查 Hook
 * 用于客户端页面检查用户是否已登录
 */
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

interface UseAuthCheckOptions {
  redirectTo?: string;
  enabled?: boolean;
}

/**
 * 检查用户是否已登录
 * 如果未登录，重定向到登录页
 */
export function useAuthCheck(options: UseAuthCheckOptions = {}) {
  const { redirectTo = '/auth', enabled = true } = options;
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setIsLoading(false);
      return;
    }

    // 检查 localStorage 中的 token
    const token = localStorage.getItem('accessToken');
    const userStr = localStorage.getItem('user');

    if (token && userStr) {
      try {
        JSON.parse(userStr);
        setIsAuthenticated(true);
      } catch {
        // JSON 解析失败，视为未登录
        localStorage.removeItem('accessToken');
        localStorage.removeItem('user');
        setIsAuthenticated(false);
      }
    } else {
      setIsAuthenticated(false);
    }

    setIsLoading(false);
    
    // 未登录，重定向
    if (!isAuthenticated && typeof window !== 'undefined') {
      router.push(`${redirectTo}?from=${encodeURIComponent(window.location.pathname)}`);
    }
  }, [enabled, redirectTo, router, isAuthenticated]);

  return { isLoading, isAuthenticated };
}

/**
 * 获取当前登录用户信息
 */
export function getCurrentUser() {
  if (typeof window === 'undefined') return null;
  
  const userStr = localStorage.getItem('user');
  if (userStr) {
    try {
      return JSON.parse(userStr);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * 获取当前用户 token
 */
export function getAuthToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('accessToken');
}

/**
 * 检查是否已登录
 */
export function isLoggedIn() {
  return !!getAuthToken() && !!getCurrentUser();
}
