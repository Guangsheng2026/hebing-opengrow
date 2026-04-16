/**
 * 错误类型定义
 * 
 * 统一的错误处理体系
 */

// ==================== 基础错误类 ====================

export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    code: string = 'INTERNAL_ERROR',
    statusCode: number = 500,
    details?: Record<string, unknown>,
    isOperational: boolean = true
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = isOperational;
    
    // 确保正确的原型链
    Object.setPrototypeOf(this, AppError.prototype);
  }

  toJSON() {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      statusCode: this.statusCode,
      details: this.details,
    };
  }
}

// ==================== 验证错误 ====================

export class ValidationError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'VALIDATION_ERROR', 400, details, true);
    this.name = 'ValidationError';
    Object.setPrototypeOf(this, ValidationError.prototype);
  }
}

// ==================== 认证错误 ====================

export class AuthenticationError extends AppError {
  constructor(message: string = '认证失败', details?: Record<string, unknown>) {
    super(message, 'AUTHENTICATION_ERROR', 401, details, true);
    this.name = 'AuthenticationError';
    Object.setPrototypeOf(this, AuthenticationError.prototype);
  }
}

export class TokenExpiredError extends AppError {
  constructor(message: string = '登录已过期，请重新登录') {
    super(message, 'TOKEN_EXPIRED', 401, undefined, true);
    this.name = 'TokenExpiredError';
    Object.setPrototypeOf(this, TokenExpiredError.prototype);
  }
}

// ==================== 授权错误 ====================

export class AuthorizationError extends AppError {
  constructor(message: string = '权限不足', details?: Record<string, unknown>) {
    super(message, 'AUTHORIZATION_ERROR', 403, details, true);
    this.name = 'AuthorizationError';
    Object.setPrototypeOf(this, AuthorizationError.prototype);
  }
}

export class TenantAccessError extends AppError {
  constructor(message: string = '无法访问该租户资源') {
    super(message, 'TENANT_ACCESS_ERROR', 403, undefined, true);
    this.name = 'TenantAccessError';
    Object.setPrototypeOf(this, TenantAccessError.prototype);
  }
}

// ==================== 资源错误 ====================

export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    const message = id 
      ? `${resource} (ID: ${id}) 不存在` 
      : `${resource} 不存在`;
    super(message, 'NOT_FOUND', 404, { resource, id }, true);
    this.name = 'NotFoundError';
    Object.setPrototypeOf(this, NotFoundError.prototype);
  }
}

export class ResourceExistsError extends AppError {
  constructor(resource: string, field?: string, value?: string) {
    const message = field && value 
      ? `${resource} 的 ${field} "${value}" 已存在` 
      : `${resource} 已存在`;
    super(message, 'RESOURCE_EXISTS', 409, { resource, field, value }, true);
    this.name = 'ResourceExistsError';
    Object.setPrototypeOf(this, ResourceExistsError.prototype);
  }
}

// ==================== 业务错误 ====================

export class BusinessError extends AppError {
  constructor(message: string, code: string = 'BUSINESS_ERROR', details?: Record<string, unknown>) {
    super(message, code, 400, details, true);
    this.name = 'BusinessError';
    Object.setPrototypeOf(this, BusinessError.prototype);
  }
}

export class StateConflictError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'STATE_CONFLICT', 409, details, true);
    this.name = 'StateConflictError';
    Object.setPrototypeOf(this, StateConflictError.prototype);
  }
}

// ==================== 外部服务错误 ====================

export class ExternalServiceError extends AppError {
  constructor(service: string, message?: string, details?: Record<string, unknown>) {
    super(
      message || `${service} 服务暂时不可用`,
      'EXTERNAL_SERVICE_ERROR',
      503,
      { service, ...details },
      true
    );
    this.name = 'ExternalServiceError';
    Object.setPrototypeOf(this, ExternalServiceError.prototype);
  }
}

export class AIServiceError extends ExternalServiceError {
  constructor(message?: string, details?: Record<string, unknown>) {
    super('AI Service', message, details);
    this.name = 'AIServiceError';
    Object.assign(this, { code: 'AI_SERVICE_ERROR' });
    Object.setPrototypeOf(this, AIServiceError.prototype);
  }
}

export class DatabaseError extends AppError {
  constructor(message: string = '数据库操作失败', details?: Record<string, unknown>) {
    super(message, 'DATABASE_ERROR', 500, details, false);
    this.name = 'DatabaseError';
    Object.setPrototypeOf(this, DatabaseError.prototype);
  }
}

// ==================== 限流错误 ====================

export class RateLimitError extends AppError {
  constructor(retryAfter?: number) {
    super(
      '请求过于频繁，请稍后再试',
      'RATE_LIMIT_EXCEEDED',
      429,
      retryAfter ? { retryAfter } : undefined,
      true
    );
    this.name = 'RateLimitError';
    Object.setPrototypeOf(this, RateLimitError.prototype);
  }
}

// ==================== 错误代码枚举 ====================

export enum ErrorCode {
  // 通用错误 (1xxx)
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  NOT_FOUND = 'NOT_FOUND',
  RESOURCE_EXISTS = 'RESOURCE_EXISTS',
  
  // 认证错误 (2xxx)
  AUTHENTICATION_ERROR = 'AUTHENTICATION_ERROR',
  TOKEN_EXPIRED = 'TOKEN_EXPIRED',
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  
  // 授权错误 (3xxx)
  AUTHORIZATION_ERROR = 'AUTHORIZATION_ERROR',
  TENANT_ACCESS_ERROR = 'TENANT_ACCESS_ERROR',
  INSUFFICIENT_PERMISSIONS = 'INSUFFICIENT_PERMISSIONS',
  
  // 业务错误 (4xxx)
  BUSINESS_ERROR = 'BUSINESS_ERROR',
  STATE_CONFLICT = 'STATE_CONFLICT',
  INVALID_OPERATION = 'INVALID_OPERATION',
  
  // 外部服务错误 (5xxx)
  EXTERNAL_SERVICE_ERROR = 'EXTERNAL_SERVICE_ERROR',
  AI_SERVICE_ERROR = 'AI_SERVICE_ERROR',
  DATABASE_ERROR = 'DATABASE_ERROR',
  STORAGE_ERROR = 'STORAGE_ERROR',
  
  // 限流错误 (6xxx)
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
}

// ==================== 错误处理工具 ====================

export function isError(error: unknown): error is Error {
  return error instanceof Error;
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function toAppError(error: unknown): AppError {
  if (isAppError(error)) {
    return error;
  }
  
  if (isError(error)) {
    return new AppError(
      error.message,
      ErrorCode.INTERNAL_ERROR,
      500,
      { originalError: error.name },
      false
    );
  }
  
  return new AppError(
    '未知错误',
    ErrorCode.INTERNAL_ERROR,
    500,
    { originalError: String(error) },
    false
  );
}

export function getErrorResponse(error: unknown): {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
} {
  const appError = toAppError(error);
  
  // 非操作错误（系统错误）不暴露详细信息
  if (!appError.isOperational) {
    return {
      success: false,
      error: {
        code: ErrorCode.INTERNAL_ERROR,
        message: '服务器内部错误',
      },
    };
  }
  
  return {
    success: false,
    error: {
      code: appError.code,
      message: appError.message,
      details: appError.details,
    },
  };
}
