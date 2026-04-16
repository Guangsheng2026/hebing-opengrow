/**
 * 认证辅助函数
 * 用于 API 路由中获取当前登录用户
 */

import { NextRequest } from 'next/server';
import { verifyToken } from '@/lib/auth/auth-utils';
import { userService } from '@/lib/services/user-service';

/**
 * 从请求中获取当前用户
 * 支持两种认证方式：
 * 1. HttpOnly cookies（优先）
 * 2. Authorization header（Bearer token）
 */
export async function getAuthUser(request: NextRequest): Promise<{
  user: any | null;
  error?: string;
}> {
  try {
    // 方式1：从 cookies 获取 access token
    let accessToken = request.cookies.get('accessToken')?.value;
    
    // 方式2：从 Authorization header 获取
    if (!accessToken) {
      const authHeader = request.headers.get('authorization');
      if (authHeader?.startsWith('Bearer ')) {
        accessToken = authHeader.substring(7);
      }
    }

    if (!accessToken) {
      return { user: null, error: '未登录' };
    }

    // 验证 token
    const result = verifyToken(accessToken);
    if (!result.valid || !result.payload?.userId) {
      return { user: null, error: result.error || 'Token 无效' };
    }

    // 获取用户完整信息
    const user = await userService.getById(result.payload.userId);
    
    if (!user) {
      return { user: null, error: '用户不存在' };
    }

    // 添加扩展信息
    const extendedUser = {
      ...user,
      tenant_id: user.tenant_id || result.payload.tenantId,
      roles: result.payload.roles || [],
      userType: user.user_type,
    };

    return { user: extendedUser };
  } catch (error) {
    console.error('[getAuthUser] Error:', error);
    return { user: null, error: '认证失败' };
  }
}

/**
 * 从请求头获取 Token
 */
export function extractToken(request: NextRequest): string | null {
  // 方式1：从 cookies 获取
  let token = request.cookies.get('accessToken')?.value;
  
  // 方式2：从 Authorization header 获取
  if (!token) {
    const authHeader = request.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    }
  }

  return token || null;
}

/**
 * 验证用户是否有权限访问资源
 */
export function canAccessResource(user: any, resourceUserId: string): boolean {
  if (!user) return false;
  
  // 管理员可以访问所有资源
  if (user.roles?.includes('platform_admin') || user.roles?.includes('tenant_admin')) {
    return true;
  }
  
  // 用户只能访问自己的资源
  return user.id === resourceUserId;
}
