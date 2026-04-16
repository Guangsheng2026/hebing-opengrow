/**
 * 系统常量定义
 */

// ==================== 系统角色 ====================

export const SYSTEM_ROLES = {
  PLATFORM_ADMIN: 'platform_admin',
  TENANT_ADMIN: 'tenant_admin',
  COLLEGE_ADMIN: 'college_admin',
  MAJOR_ADMIN: 'major_admin',
  TEACHER: 'teacher',
  STUDENT: 'student',
} as const;

export const ROLE_HIERARCHY: Record<string, number> = {
  [SYSTEM_ROLES.PLATFORM_ADMIN]: 100,
  [SYSTEM_ROLES.TENANT_ADMIN]: 80,
  [SYSTEM_ROLES.COLLEGE_ADMIN]: 60,
  [SYSTEM_ROLES.MAJOR_ADMIN]: 40,
  [SYSTEM_ROLES.TEACHER]: 20,
  [SYSTEM_ROLES.STUDENT]: 10,
};

// ==================== 用户类型 ====================

export const USER_TYPES = {
  TEACHER: 'teacher',
  STUDENT: 'student',
} as const;

// ==================== 实体状态 ====================

export const ENTITY_STATUS = {
  DRAFT: 'draft',
  PUBLISHED: 'published',
  ARCHIVED: 'archived',
  DELETED: 'deleted',
} as const;

// ==================== 组织类型 ====================

export const ORG_TYPES = {
  SCHOOL: 'school',
  COLLEGE: 'college',
  MAJOR: 'major',
  CLASS: 'class',
} as const;

export const ORG_LEVELS: Record<string, number> = {
  [ORG_TYPES.SCHOOL]: 1,
  [ORG_TYPES.COLLEGE]: 2,
  [ORG_TYPES.MAJOR]: 3,
  [ORG_TYPES.CLASS]: 4,
};

// ==================== 租户状态 ====================

export const TENANT_STATUS = {
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  EXPIRED: 'expired',
} as const;

// ==================== 订阅计划 ====================

export const SUBSCRIPTION_PLANS = {
  FREE: 'free',
  BASIC: 'basic',
  PREMIUM: 'premium',
  ENTERPRISE: 'enterprise',
} as const;

// ==================== 通知类型 ====================

export const NOTIFICATION_TYPES = {
  SYSTEM: 'system',
  COURSE: 'course',
  ASSIGNMENT: 'assignment',
  GRADE: 'grade',
  MESSAGE: 'message',
  ANNOUNCEMENT: 'announcement',
} as const;

// ==================== 文件大小限制 ====================

export const FILE_SIZE_LIMITS = {
  IMAGE: 10 * 1024 * 1024, // 10MB
  VIDEO: 500 * 1024 * 1024, // 500MB
  DOCUMENT: 50 * 1024 * 1024, // 50MB
  AUDIO: 100 * 1024 * 1024, // 100MB
} as const;

// ==================== 分页默认值 ====================

export const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 100,
} as const;

// ==================== Token 相关 ====================

export const TOKEN = {
  ACCESS_TOKEN_EXPIRY: 24 * 60 * 60 * 1000, // 24小时
  REFRESH_TOKEN_EXPIRY: 7 * 24 * 60 * 60 * 1000, // 7天
  COOKIE_NAME: 'accessToken',
  REFRESH_COOKIE_NAME: 'refreshToken',
} as const;

// ==================== 缓存 Key ====================

export const CACHE_KEYS = {
  USER_PREFIX: 'user:',
  TENANT_PREFIX: 'tenant:',
  SESSION_PREFIX: 'session:',
  PERMISSION_PREFIX: 'permission:',
} as const;

// ==================== 正则表达式 ====================

export const REGEX = {
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  PHONE_CN: /^1[3-9]\d{9}$/,
  PASSWORD: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[a-zA-Z\d]{8,}$/,
  ACCESS_CODE: /^[A-Z0-9]{6}$/,
  UUID: /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
} as const;

// ==================== 错误消息 ====================

export const ERROR_MESSAGES = {
  UNAUTHORIZED: '请先登录',
  FORBIDDEN: '权限不足',
  NOT_FOUND: '资源不存在',
  VALIDATION_ERROR: '数据验证失败',
  INTERNAL_ERROR: '服务器内部错误',
  RATE_LIMIT: '请求过于频繁，请稍后再试',
  TOKEN_EXPIRED: '登录已过期，请重新登录',
} as const;

// ==================== 成功消息 ====================

export const SUCCESS_MESSAGES = {
  CREATED: '创建成功',
  UPDATED: '更新成功',
  DELETED: '删除成功',
  SAVED: '保存成功',
  PUBLISHED: '发布成功',
} as const;
