/**
 * 核心模块统一导出
 * 
 * @ai-teaching/core
 * 
 * 核心层包含所有模块共享的基础代码，无外部依赖
 */

// 类型导出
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
  TimestampFields,
  SoftDeleteFields,
  EntityId,
  WithId,
  WithTenantId,
} from './types';

// 事件类型导出
export type {
  UserCreatedEvent,
  UserLoggedInEvent,
  UserLoggedOutEvent,
  UserUpdatedEvent,
  TextbookCreatedEvent,
  TextbookPublishedEvent,
  TextbookDeletedEvent,
  ChapterCreatedEvent,
  ChapterContentGeneratedEvent,
  TrainingScenarioCreatedEvent,
  TrainingSessionStartedEvent,
  TrainingTaskCompletedEvent,
  TrainingSessionEndedEvent,
  MajorCreatedEvent,
  OBEGoalsGeneratedEvent,
  OBEExportedEvent,
  CourseCreatedEvent,
  CourseAssignedEvent,
  NotificationCreatedEvent,
  NotificationReadEvent,
  NotificationType,
  SystemEvent,
  EventTypeMap,
  EventType,
} from './types/events';

// 枚举导出
export { SystemRole, EntityStatus } from './types';

// 错误类导出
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
} from './types/errors';

// 日志导出
export { createLogger, log } from './logger';
export type { Logger } from './logger';

// 工具函数导出
export {
  // ID 生成
  generateUUID,
  generateShortId,
  generateTenantId,
  generateOrgId,
  generateUserId,
  // 日期工具
  formatDate,
  getRelativeTime,
  // 字符串工具
  capitalize,
  camelToSnake,
  snakeToCamel,
  truncate,
  randomString,
  // 验证工具
  isValidEmail,
  isValidPhone,
  isStrongPassword,
  // 数值工具
  formatNumber,
  formatFileSize,
  clamp,
  // 对象工具
  deepClone,
  omitNullish,
  pick,
  // 异步工具
  delay,
  retry,
  // 数组工具
  unique,
  groupBy,
  paginate,
} from './utils';

// 常量导出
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
} from './constants';

// 兼容层导出（用于迁移旧代码）
export * from './compat';
