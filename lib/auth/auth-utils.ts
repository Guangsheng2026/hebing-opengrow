/**
 * 认证工具模块
 * 提供密码哈希、Token 生成、会话管理等功能
 */

import { randomUUID } from 'crypto';
import * as bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

// JWT 配置
const JWT_SECRET = process.env.JWT_SECRET || 'ai-teaching-platform-secret-key';
const JWT_EXPIRES_IN = '7d';
const REFRESH_TOKEN_EXPIRES_IN = '30d';

// Token 有效期（毫秒）
export const ACCESS_TOKEN_EXPIRY = 7 * 24 * 60 * 60 * 1000; // 7天
export const REFRESH_TOKEN_EXPIRY = 30 * 24 * 60 * 60 * 1000; // 30天

/**
 * 密码哈希
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

/**
 * 验证密码
 * 注意：bcrypt 在 Next.js 环境中可能有问题，这里添加了降级处理
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    // 尝试使用异步 bcrypt.compare
    return await bcrypt.compare(password, hash);
  } catch (error) {
    console.error('[Auth] bcrypt.compare failed:', error);
    
    // 降级处理：使用 bcryptjs 的 compareSync
    try {
      return bcrypt.compareSync(password, hash);
    } catch (syncError) {
      console.error('[Auth] bcrypt.compareSync also failed:', syncError);
      return false;
    }
  }
}

/**
 * 生成访问令牌
 */
export function generateAccessToken(payload: {
  userId: string;
  tenantId?: string;
  userType: string;
  roles?: string[];
}): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

/**
 * 生成刷新令牌
 */
export function generateRefreshToken(userId: string): string {
  return jwt.sign({ userId, type: 'refresh' }, JWT_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRES_IN });
}

/**
 * 验证令牌
 */
export function verifyToken(token: string): {
  valid: boolean;
  payload?: { 
    userId?: string; 
    tenantId?: string; 
    userType?: string; 
    roles?: string[];
    [key: string]: unknown;
  };
  error?: string;
} {
  try {
    console.log('[verifyToken] 开始验证 token, 长度:', token?.length);
    const payload = jwt.verify(token, JWT_SECRET) as { 
      userId?: string; 
      tenantId?: string; 
      userType?: string;
      roles?: string[];
      [key: string]: unknown;
    };
    console.log('[verifyToken] 验证成功, userId:', payload?.userId, 'roles:', payload?.roles);
    return { valid: true, payload };
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      console.log('[verifyToken] Token 已过期');
      return { valid: false, error: 'Token expired' };
    }
    if (error instanceof jwt.JsonWebTokenError) {
      console.log('[verifyToken] Token 无效:', error.message);
      return { valid: false, error: 'Invalid token' };
    }
    console.error('[verifyToken] Token 验证未知错误:', error);
    return { valid: false, error: 'Unknown error' };
  }
}

/**
 * 生成唯一 ID
 */
export function generateId(prefix: string = ''): string {
  const uuid = randomUUID().replace(/-/g, '').substring(0, 16);
  return prefix ? `${prefix}_${uuid}` : uuid;
}

/**
 * 生成租户 ID
 */
export function generateTenantId(): string {
  return `school_${randomUUID().replace(/-/g, '').substring(0, 8)}`;
}

/**
 * 生成组织 ID
 */
export function generateOrgId(type: string): string {
  const prefix = {
    school: 'sch',
    college: 'col',
    major: 'maj',
    class: 'cls',
  }[type] || 'org';
  return `${prefix}_${randomUUID().replace(/-/g, '').substring(0, 8)}`;
}

/**
 * 生成用户 ID
 */
export function generateUserId(): string {
  return `user_${randomUUID().replace(/-/g, '').substring(0, 8)}`;
}

/**
 * 生成会话 ID
 */
export function generateSessionId(): string {
  return `sess_${randomUUID().replace(/-/g, '').substring(0, 12)}`;
}

/**
 * 从请求头提取 Token
 */
export function extractToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') return null;
  return parts[1];
}

/**
 * 用户类型
 */
export type UserType = 'platform_admin' | 'tenant_admin' | 'user';

/**
 * 用户状态
 */
export type UserStatus = 'pending' | 'active' | 'suspended' | 'rejected';

/**
 * 组织类型
 */
export type OrgType = 'school' | 'college' | 'major' | 'class';

/**
 * 角色级别
 */
export type RoleLevel = 'platform' | 'tenant' | 'college' | 'major' | 'class';

/**
 * 数据范围
 */
export type DataScope = 'all' | 'tenant' | 'college' | 'major' | 'class' | 'self';

/**
 * 审核动作
 */
export type AuditAction = 'register' | 'approve' | 'reject' | 'suspend' | 'activate';

/**
 * 从请求中获取租户ID（服务端）
 * 优先从 Token 中解析，其次从 cookies 中获取
 */
export async function getTenantId(): Promise<string | null> {
  try {
    // 在服务端环境下，从 cookies 获取
    const { cookies } = await import('next/headers');
    const cookieStore = await cookies();
    
    // 尝试从 accessToken 获取
    const accessToken = cookieStore.get('accessToken')?.value;
    if (accessToken) {
      const result = verifyToken(accessToken);
      if (result.valid && result.payload?.tenantId) {
        return result.payload.tenantId;
      }
    }
    
    // 尝试从用户信息 cookie 获取
    const userCookie = cookieStore.get('user')?.value;
    if (userCookie) {
      const user = JSON.parse(userCookie);
      return user.tenantId || null;
    }
    
    return null;
  } catch (error) {
    // 客户端环境或其他错误
    return null;
  }
}

/**
 * 从请求中获取当前用户ID（服务端）
 * 
 * 认证策略：统一从 HttpOnly cookies 读取
 */
export async function getCurrentUserId(): Promise<string | null> {
  try {
    const { cookies } = await import('next/headers');
    const cookieStore = await cookies();
    
    // 从 HttpOnly cookies 读取
    const accessToken = cookieStore.get('accessToken')?.value;
    if (accessToken) {
      const result = verifyToken(accessToken);
      if (result.valid && result.payload?.userId) {
        return result.payload.userId;
      }
    }
    
    return null;
  } catch (error) {
    return null;
  }
}

/**
 * 从 NextRequest 中获取当前用户ID
 * 
 * 用途：API Routes 中从 request 对象读取认证信息
 * 优先从 Authorization header 读取，其次从 cookies 读取
 */
export async function getCurrentUserIdFromRequest(request: NextRequest): Promise<string | null> {
  try {
    // 1. 优先从 Authorization header 读取
    const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
    const headerToken = extractToken(authHeader);
    
    console.log('[getCurrentUserIdFromRequest] authHeader:', authHeader ? `${authHeader.substring(0, 30)}...` : 'null');
    console.log('[getCurrentUserIdFromRequest] headerToken:', headerToken ? `${headerToken.substring(0, 30)}...` : 'null');
    
    if (headerToken) {
      const result = verifyToken(headerToken);
      console.log('[getCurrentUserIdFromRequest] header token verify result:', result.valid, result.payload?.userId);
      if (result.valid && result.payload?.userId) {
        return result.payload.userId;
      }
    }
    
    // 2. 其次从 HttpOnly cookies 读取
    const accessToken = request.cookies.get('accessToken')?.value;
    console.log('[getCurrentUserIdFromRequest] cookie accessToken:', accessToken ? `${accessToken.substring(0, 30)}...` : 'null');
    
    if (accessToken) {
      const result = verifyToken(accessToken);
      console.log('[getCurrentUserIdFromRequest] cookie token verify result:', result.valid, result.payload?.userId);
      if (result.valid && result.payload?.userId) {
        return result.payload.userId;
      }
    }
    
    console.log('[getCurrentUserIdFromRequest] 未找到有效的认证信息');
    return null;
  } catch (error) {
    console.error('[getCurrentUserIdFromRequest] 异常:', error);
    return null;
  }
}

/**
 * 从 NextRequest 中获取租户ID
 * 
 * 用途：API Routes 中从 request 对象读取租户信息
 * 优先从 Authorization header 读取，其次从 cookies 读取
 */
export async function getTenantIdFromRequest(request: NextRequest): Promise<string | null> {
  try {
    // 1. 优先从 Authorization header 读取
    const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
    const headerToken = extractToken(authHeader);
    if (headerToken) {
      const result = verifyToken(headerToken);
      if (result.valid && result.payload?.tenantId) {
        return result.payload.tenantId;
      }
    }
    
    // 2. 其次从 HttpOnly cookies 读取
    const accessToken = request.cookies.get('accessToken')?.value;
    if (accessToken) {
      const result = verifyToken(accessToken);
      if (result.valid && result.payload?.tenantId) {
        return result.payload.tenantId;
      }
    }
    
    return null;
  } catch (error) {
    return null;
  }
}

// 导入 NextRequest 类型
import { NextRequest } from 'next/server';
