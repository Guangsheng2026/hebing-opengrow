/**
 * 核心类型定义
 * 
 * 所有模块共享的基础类型，无外部依赖
 */

// ==================== 用户相关类型 ====================

export interface User {
  id: string;
  nickname: string;
  email?: string;
  avatar?: string;
  realName?: string;
  userType: UserType;
  tenantId?: string;
  organizationId?: string;
  roles: string[];
  createdAt: string;
  updatedAt?: string;
}

export type UserType = 
  | 'teacher' 
  | 'student' 
  | 'platform_admin' 
  | 'tenant_admin' 
  | 'college_admin' 
  | 'major_admin';

export interface UserSession {
  id: string;
  userId: string;
  token: string;
  expiresAt: string;
  createdAt: string;
}

// ==================== 租户相关类型 ====================

export interface Tenant {
  id: string;
  name: string;
  code: string;
  status: TenantStatus;
  config?: TenantConfig;
  createdAt: string;
  updatedAt?: string;
}

export type TenantStatus = 'active' | 'suspended' | 'expired';

export interface TenantConfig {
  allowSelfRegister?: boolean;
  requireAudit?: boolean;
  theme?: {
    primaryColor?: string;
    logo?: string;
  };
  features?: string[];
}

// ==================== 组织架构类型 ====================

export interface Organization {
  id: string;
  tenantId: string;
  name: string;
  code?: string;
  type: OrganizationType;
  parentId?: string;
  level: number;
  leaderId?: string;
  description?: string;
  orderIndex?: number;
  createdAt: string;
  updatedAt?: string;
}

export type OrganizationType = 'school' | 'college' | 'major' | 'class';

// ==================== 角色权限类型 ====================

export interface Role {
  id: string;
  code: string;
  name: string;
  description?: string;
  level: number;
  isSystem: boolean;
  createdAt: string;
}

export interface Permission {
  id: string;
  code: string;
  name: string;
  resource: string;
  action: string;
  description?: string;
}

export interface UserRole {
  userId: string;
  roleId: string;
  organizationId?: string;
  createdAt: string;
}

// ==================== 通用类型 ====================

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: ApiError;
  meta?: Record<string, unknown>;
}

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface TimestampFields {
  createdAt: string;
  updatedAt?: string;
}

export interface SoftDeleteFields {
  deletedAt?: string;
  deletedBy?: string;
}

// ==================== ID 类型 ====================

export type EntityId = string;

export interface WithId {
  id: EntityId;
}

export interface WithTenantId {
  tenantId?: string;
}

// ==================== 枚举 ====================

export enum SystemRole {
  PLATFORM_ADMIN = 'platform_admin',
  TENANT_ADMIN = 'tenant_admin',
  COLLEGE_ADMIN = 'college_admin',
  MAJOR_ADMIN = 'major_admin',
  TEACHER = 'teacher',
  STUDENT = 'student',
}

export enum EntityStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
  DELETED = 'deleted',
}
