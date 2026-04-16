/**
 * 兼容层模块
 * 
 * 提供旧代码到新代码的平滑迁移路径
 * 
 * @example
 * // 旧代码
 * import { AuthUser } from '@/lib/hooks/use-auth';
 * 
 * // 新代码（推荐）
 * import { User } from '@/lib/core/types';
 * 
 * // 兼容层（过渡期）
 * import { AuthUser } from '@/lib/core/compat';
 */

// ==================== 类型别名 ====================

// 从核心类型导出
export type {
  User,
  UserType,
  UserSession,
  Tenant,
  TenantStatus,
  TenantConfig,
  Organization,
  OrganizationType,
  Role,
  Permission,
  UserRole,
  PaginatedResult,
  ApiResponse,
  ApiError,
  EntityId,
  WithId,
  WithTenantId,
  TimestampFields,
  SoftDeleteFields,
} from '../types';

// 枚举导出
export { SystemRole, EntityStatus } from '../types';

// ==================== 用户类型兼容 ====================

/**
 * AuthUser 类型别名
 * 
 * 旧代码使用 AuthUser，新代码使用 User
 * 
 * @deprecated 请使用 User 类型
 */
export type AuthUser = import('../types').User;

/**
 * LegacyUser 类型 - 兼容 UserContext.tsx 中的定义
 * 
 * @deprecated 请使用 User 类型，并使用 realName 替代 real_name
 */
export interface LegacyUser {
  id: string;
  nickname: string;
  role: 'teacher' | 'student';
  avatar?: string;
  real_name?: string; // 已废弃，请使用 realName
  email?: string;
  created_at: string; // 已废弃，请使用 createdAt
  legacyUserId?: string;
}

/**
 * 将新 User 类型转换为旧 LegacyUser 格式
 */
export function toLegacyUser(user: import('../types').User): LegacyUser {
  return {
    id: user.id,
    nickname: user.nickname,
    role: user.userType === 'student' ? 'student' : 'teacher',
    avatar: user.avatar,
    real_name: user.realName,
    email: user.email,
    created_at: user.createdAt,
    legacyUserId: user.id,
  };
}

/**
 * 将旧 LegacyUser 转换为新 User 格式
 */
export function fromLegacyUser(legacy: LegacyUser): import('../types').User {
  return {
    id: legacy.id,
    nickname: legacy.nickname,
    userType: legacy.role === 'student' ? 'student' : 'teacher',
    avatar: legacy.avatar,
    realName: legacy.real_name,
    email: legacy.email,
    createdAt: legacy.created_at,
    roles: [],
  };
}

// ==================== 函数别名 ====================

import { generateUUID, generateShortId, generateTenantId, generateOrgId, generateUserId } from '../utils';

// 从核心工具函数导出
export {
  generateUUID,
  generateShortId,
  generateTenantId,
  generateOrgId,
  generateUserId,
} from '../utils';

/**
 * 生成 ID（带前缀）
 * 
 * 旧代码在 lib/auth/auth-utils.ts 和 lib/api/stage-api-defaults.ts 中都有此函数
 * 
 * @deprecated 请使用 generateUUID 或 generateShortId
 */
export function generateId(prefix: string = ''): string {
  const uuid = generateUUID().replace(/-/g, '').substring(0, 16);
  return prefix ? `${prefix}_${uuid}` : uuid;
}

/**
 * 生成会话 ID
 * 
 * @deprecated 请使用 generateShortId
 */
export function generateSessionId(): string {
  return `sess_${generateUUID().replace(/-/g, '').substring(0, 12)}`;
}

// ==================== 常量别名 ====================

// 从核心常量导出（使用正确的名称）
export {
  SYSTEM_ROLES,
  ROLE_HIERARCHY,
  USER_TYPES,
  ENTITY_STATUS,
  ORG_TYPES,
  ORG_LEVELS,
  TENANT_STATUS,
  SUBSCRIPTION_PLANS,
  NOTIFICATION_TYPES,
  FILE_SIZE_LIMITS,
  PAGINATION,
  TOKEN,
  CACHE_KEYS,
  REGEX,
  ERROR_MESSAGES,
  SUCCESS_MESSAGES,
} from '../constants';

// ==================== 日志别名 ====================

// 从核心日志导出
export { createLogger, log } from '../logger';
export type { Logger } from '../logger';

// ==================== 错误别名 ====================

// 从核心错误导出
export {
  AppError,
  ValidationError,
  AuthenticationError,
  TokenExpiredError,
  AuthorizationError,
  TenantAccessError,
  NotFoundError,
  ResourceExistsError,
  BusinessError,
  StateConflictError,
  ExternalServiceError,
  AIServiceError,
  DatabaseError,
  RateLimitError,
  ErrorCode,
  isError,
  isAppError,
  toAppError,
  getErrorResponse,
} from '../types/errors';

// ==================== 事件别名 ====================

// 从核心事件导出
export type {
  SystemEvent,
  EventType,
  EventTypeMap,
  NotificationCreatedEvent,
  NotificationReadEvent,
  NotificationType,
  UserCreatedEvent,
  UserLoggedInEvent,
  UserLoggedOutEvent,
  TextbookCreatedEvent,
  TextbookPublishedEvent,
} from '../types/events';
