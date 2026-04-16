/**
 * 多租户SaaS教学平台 - 数据库 Schema
 * 
 * 核心设计原则：
 * 1. 数据隔离：所有业务表添加 tenant_id 字段
 * 2. 用户权限系统与业务系统完全解耦
 * 3. 支持多级组织架构（学校、学院、专业、班级）
 * 4. 灵活的 RBAC 权限模型
 */

import { sql } from "drizzle-orm";
import {
  pgTable,
  varchar,
  timestamp,
  boolean,
  integer,
  jsonb,
  text,
  index,
  serial,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// ==================== 租户中心 ====================

/**
 * 租户表 - 每所学校为一个独立租户
 */
export const tenants = pgTable(
  "tenants",
  {
    id: varchar("id", { length: 50 }).primaryKey(), // school_xxx 格式
    name: varchar("name", { length: 200 }).notNull(), // 学校名称
    code: varchar("code", { length: 50 }).notNull(), // 学校编码（唯一标识）
    
    // 联系信息
    contact_name: varchar("contact_name", { length: 50 }), // 联系人
    contact_phone: varchar("contact_phone", { length: 20 }),
    contact_email: varchar("contact_email", { length: 100 }),
    
    // 状态
    status: varchar("status", { length: 20 }).notNull().default("active"), // 'active' | 'suspended' | 'expired'
    
    // 订阅信息
    subscription: jsonb("subscription").$type<{
      plan: 'free' | 'basic' | 'premium' | 'enterprise';
      startedAt: string;
      expiresAt?: string;
      maxUsers?: number;
      maxStorage?: number; // MB
    }>(),
    
    // 租户配置
    config: jsonb("config").$type<{
      allowSelfRegister: boolean; // 是否允许用户自主注册
      requireAudit: boolean; // 注册是否需要审核
      theme?: {
        primaryColor?: string;
        logo?: string;
      };
      features?: string[]; // 启用的功能模块
    }>().default({
      allowSelfRegister: true,
      requireAudit: true,
    }),
    
    // 时间戳
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("tenants_code_idx").on(table.code),
    index("tenants_status_idx").on(table.status),
  ]
);

/**
 * 组织架构表 - 支持学校、学院、专业、班级多级结构
 */
export const organizations = pgTable(
  "organizations",
  {
    id: varchar("id", { length: 50 }).primaryKey(),
    tenant_id: varchar("tenant_id", { length: 50 }).notNull().references(() => tenants.id, { onDelete: "cascade" }),
    
    // 组织信息
    name: varchar("name", { length: 200 }).notNull(),
    code: varchar("code", { length: 50 }), // 组织编码
    type: varchar("type", { length: 20 }).notNull(), // 'school' | 'college' | 'major' | 'class'
    
    // 层级关系
    parent_id: varchar("parent_id", { length: 50 }), // 父组织ID
    level: integer("level").notNull().default(1), // 层级：1=学校, 2=学院, 3=专业, 4=班级
    
    // 组织负责人
    leader_id: varchar("leader_id", { length: 50 }), // 负责人用户ID
    
    // 描述
    description: text("description"),
    
    // 元数据
    metadata: jsonb("metadata").$type<{
      studentCount?: number;
      teacherCount?: number;
      [key: string]: any;
    }>(),
    
    // 排序
    order_index: integer("order_index").default(0),
    
    // 时间戳
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("organizations_tenant_id_idx").on(table.tenant_id),
    index("organizations_parent_id_idx").on(table.parent_id),
    index("organizations_type_idx").on(table.type),
    index("organizations_level_idx").on(table.level),
  ]
);

// ==================== 用户中心 ====================

/**
 * 用户账号表 - 增强版
 * 支持多租户、密码认证、组织关联
 */
export const userAccounts = pgTable(
  "user_accounts",
  {
    id: varchar("id", { length: 50 }).primaryKey(),
    tenant_id: varchar("tenant_id", { length: 50 }), // 租户ID（平台管理员为空）
    
    // 认证信息
    email: varchar("email", { length: 100 }),
    phone: varchar("phone", { length: 20 }),
    password_hash: varchar("password_hash", { length: 256 }), // 密码哈希
    
    // 用户信息
    nickname: varchar("nickname", { length: 50 }).notNull(),
    real_name: varchar("real_name", { length: 50 }), // 真实姓名
    avatar: varchar("avatar", { length: 500 }),
    
    // 身份信息
    identity_type: varchar("identity_type", { length: 20 }), // 'teacher' | 'student' | 'staff'
    identity_number: varchar("identity_number", { length: 50 }), // 工号/学号
    
    // 组织关联
    primary_organization_id: varchar("primary_organization_id", { length: 50 }), // 所属组织（班级/专业）
    
    // 用户类型
    user_type: varchar("user_type", { length: 20 }).notNull().default("tenant"), // 'platform_admin' | 'tenant_admin' | 'user'
    
    // 状态
    status: varchar("status", { length: 20 }).notNull().default("pending"), // 'pending' | 'active' | 'suspended' | 'rejected'
    status_reason: text("status_reason"), // 状态原因（如审核不通过原因）
    
    // 个人信息
    profile: jsonb("profile").$type<{
      gender?: 'male' | 'female';
      birthday?: string;
      bio?: string;
      [key: string]: any;
    }>(),
    
    // 设置
    settings: jsonb("settings").$type<{
      language?: string;
      theme?: 'light' | 'dark';
      notifications?: {
        email: boolean;
        sms: boolean;
      };
    }>().default({}),
    
    // 登录信息
    last_login_at: timestamp("last_login_at", { withTimezone: true }),
    last_login_ip: varchar("last_login_ip", { length: 50 }),
    login_count: integer("login_count").default(0),
    
    // 时间戳
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("user_accounts_email_idx").on(table.email),
    uniqueIndex("user_accounts_phone_idx").on(table.phone),
    index("user_accounts_tenant_id_idx").on(table.tenant_id),
    index("user_accounts_organization_id_idx").on(table.primary_organization_id),
    index("user_accounts_status_idx").on(table.status),
    index("user_accounts_user_type_idx").on(table.user_type),
  ]
);

/**
 * 用户审核记录表
 */
export const userAuditLogs = pgTable(
  "user_audit_logs",
  {
    id: varchar("id", { length: 50 }).primaryKey(),
    tenant_id: varchar("tenant_id", { length: 50 }).notNull(),
    
    // 用户信息
    user_id: varchar("user_id", { length: 50 }).notNull(),
    
    // 审核信息
    action: varchar("action", { length: 20 }).notNull(), // 'register' | 'approve' | 'reject' | 'suspend' | 'activate'
    from_status: varchar("from_status", { length: 20 }),
    to_status: varchar("to_status", { length: 20 }).notNull(),
    
    // 操作人
    operator_id: varchar("operator_id", { length: 50 }), // 操作人ID
    operator_name: varchar("operator_name", { length: 50 }),
    
    // 备注
    reason: text("reason"), // 原因
    remark: text("remark"), // 备注
    
    // 时间戳
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("user_audit_logs_tenant_id_idx").on(table.tenant_id),
    index("user_audit_logs_user_id_idx").on(table.user_id),
    index("user_audit_logs_action_idx").on(table.action),
  ]
);

/**
 * 用户会话表 - 用于 Token 管理
 */
export const userSessions = pgTable(
  "user_sessions",
  {
    id: varchar("id", { length: 50 }).primaryKey(),
    user_id: varchar("user_id", { length: 50 }).notNull(),
    tenant_id: varchar("tenant_id", { length: 50 }),
    
    // Token 信息
    access_token: varchar("access_token", { length: 500 }).notNull(),
    refresh_token: varchar("refresh_token", { length: 500 }),
    
    // 设备信息
    device_info: jsonb("device_info").$type<{
      userAgent?: string;
      ip?: string;
      device?: string;
      os?: string;
      browser?: string;
    }>(),
    
    // 过期时间
    expires_at: timestamp("expires_at", { withTimezone: true }).notNull(),
    
    // 状态
    is_active: boolean("is_active").default(true),
    
    // 时间戳
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("user_sessions_user_id_idx").on(table.user_id),
    index("user_sessions_tenant_id_idx").on(table.tenant_id),
    index("user_sessions_access_token_idx").on(table.access_token),
    index("user_sessions_expires_at_idx").on(table.expires_at),
  ]
);

// ==================== 权限中心 ====================

/**
 * 角色表
 */
export const roles = pgTable(
  "roles",
  {
    id: varchar("id", { length: 50 }).primaryKey(),
    tenant_id: varchar("tenant_id", { length: 50 }), // 租户ID（系统角色为空）
    
    // 角色信息
    name: varchar("name", { length: 50 }).notNull(),
    code: varchar("code", { length: 50 }).notNull(), // 角色编码
    description: text("description"),
    
    // 角色类型
    type: varchar("type", { length: 20 }).notNull(), // 'system' | 'custom'
    level: varchar("level", { length: 20 }), // 'platform' | 'tenant' | 'college' | 'major' | 'class'
    
    // 数据范围
    data_scope: varchar("data_scope", { length: 20 }).default("self"), // 'all' | 'tenant' | 'college' | 'major' | 'class' | 'self'
    
    // 是否为默认角色（不可删除）
    is_default: boolean("is_default").default(false),
    
    // 排序
    order_index: integer("order_index").default(0),
    
    // 状态
    status: varchar("status", { length: 20 }).default("active"), // 'active' | 'inactive'
    
    // 时间戳
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("roles_tenant_id_idx").on(table.tenant_id),
    index("roles_code_idx").on(table.code),
    index("roles_type_idx").on(table.type),
  ]
);

/**
 * 权限表
 */
export const permissions = pgTable(
  "permissions",
  {
    id: varchar("id", { length: 50 }).primaryKey(),
    
    // 权限信息
    name: varchar("name", { length: 100 }).notNull(),
    code: varchar("code", { length: 100 }).notNull(), // 权限编码，如 'textbook:create'
    description: text("description"),
    
    // 权限分组
    group: varchar("group", { length: 50 }).notNull(), // 权限分组，如 'textbook', 'user', 'system'
    
    // 权限类型
    type: varchar("type", { length: 20 }).notNull(), // 'menu' | 'button' | 'api'
    
    // 关联资源
    resource: varchar("resource", { length: 100 }), // 资源标识
    action: varchar("action", { length: 50 }), // 操作：create, read, update, delete
    
    // 父权限
    parent_id: varchar("parent_id", { length: 50 }),
    
    // 排序
    order_index: integer("order_index").default(0),
    
    // 时间戳
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("permissions_code_idx").on(table.code),
    index("permissions_group_idx").on(table.group),
    index("permissions_type_idx").on(table.type),
    index("permissions_parent_id_idx").on(table.parent_id),
  ]
);

/**
 * 用户-角色关联表
 */
export const userRoles = pgTable(
  "user_roles",
  {
    id: varchar("id", { length: 50 }).primaryKey(),
    user_id: varchar("user_id", { length: 50 }).notNull().references(() => userAccounts.id, { onDelete: "cascade" }),
    role_id: varchar("role_id", { length: 50 }).notNull().references(() => roles.id, { onDelete: "cascade" }),
    
    // 授权范围（覆盖角色的默认数据范围）
    scope_organizations: jsonb("scope_organizations").$type<string[]>(), // 授权的组织ID列表
    
    // 授权人
    granted_by: varchar("granted_by", { length: 50 }), // 授权人ID
    
    // 时间戳
    granted_at: timestamp("granted_at", { withTimezone: true }).defaultNow().notNull(),
    expires_at: timestamp("expires_at", { withTimezone: true }), // 过期时间（可选）
    
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("user_roles_user_id_idx").on(table.user_id),
    index("user_roles_role_id_idx").on(table.role_id),
  ]
);

/**
 * 角色-权限关联表
 */
export const rolePermissions = pgTable(
  "role_permissions",
  {
    id: varchar("id", { length: 50 }).primaryKey(),
    role_id: varchar("role_id", { length: 50 }).notNull().references(() => roles.id, { onDelete: "cascade" }),
    permission_id: varchar("permission_id", { length: 50 }).notNull().references(() => permissions.id, { onDelete: "cascade" }),
    
    // 时间戳
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("role_permissions_role_id_idx").on(table.role_id),
    index("role_permissions_permission_id_idx").on(table.permission_id),
  ]
);

/**
 * 操作日志表
 */
export const operationLogs = pgTable(
  "operation_logs",
  {
    id: varchar("id", { length: 50 }).primaryKey(),
    tenant_id: varchar("tenant_id", { length: 50 }),
    
    // 操作信息
    user_id: varchar("user_id", { length: 50 }),
    user_name: varchar("user_name", { length: 50 }),
    
    // 操作详情
    module: varchar("module", { length: 50 }).notNull(), // 模块
    action: varchar("action", { length: 50 }).notNull(), // 操作
    resource_type: varchar("resource_type", { length: 50 }), // 资源类型
    resource_id: varchar("resource_id", { length: 50 }), // 资源ID
    
    // 请求信息
    request_method: varchar("request_method", { length: 10 }),
    request_path: varchar("request_path", { length: 500 }),
    request_params: jsonb("request_params"),
    
    // 响应信息
    response_status: integer("response_status"),
    response_message: text("response_message"),
    
    // IP 和设备信息
    ip: varchar("ip", { length: 50 }),
    user_agent: varchar("user_agent", { length: 500 }),
    
    // 时间戳
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("operation_logs_tenant_id_idx").on(table.tenant_id),
    index("operation_logs_user_id_idx").on(table.user_id),
    index("operation_logs_module_idx").on(table.module),
    index("operation_logs_action_idx").on(table.action),
    index("operation_logs_created_at_idx").on(table.created_at),
  ]
);

// ==================== 类型导出 ====================

export type Tenant = typeof tenants.$inferSelect;
export type Organization = typeof organizations.$inferSelect;
export type UserAccount = typeof userAccounts.$inferSelect;
export type UserAuditLog = typeof userAuditLogs.$inferSelect;
export type UserSession = typeof userSessions.$inferSelect;
export type Role = typeof roles.$inferSelect;
export type Permission = typeof permissions.$inferSelect;
export type UserRole = typeof userRoles.$inferSelect;
export type RolePermission = typeof rolePermissions.$inferSelect;
export type OperationLog = typeof operationLogs.$inferSelect;

// ==================== 常量定义 ====================

/** 系统默认角色编码 */
export const SYSTEM_ROLES = {
  PLATFORM_ADMIN: 'platform_admin',      // 平台超级管理员
  TENANT_ADMIN: 'tenant_admin',          // 学校管理员
  COLLEGE_ADMIN: 'college_admin',        // 学院管理员
  MAJOR_ADMIN: 'major_admin',            // 专业负责人
  TEACHER: 'teacher',                     // 教师
  STUDENT: 'student',                     // 学生
} as const;

/** 权限分组 */
export const PERMISSION_GROUPS = {
  SYSTEM: 'system',        // 系统管理
  TENANT: 'tenant',        // 租户管理
  USER: 'user',            // 用户管理
  ROLE: 'role',            // 角色管理
  ORGANIZATION: 'organization', // 组织管理
  TEXTBOOK: 'textbook',    // 教材管理
  CLASSROOM: 'classroom',  // 课堂管理
  TRAINING: 'training',    // 实训管理
  RESOURCE: 'resource',    // 资源管理
  EXERCISE: 'exercise',    // 练习管理
} as const;

/** 用户状态 */
export const USER_STATUS = {
  PENDING: 'pending',      // 待审核
  ACTIVE: 'active',        // 已激活
  SUSPENDED: 'suspended',  // 已停用
  REJECTED: 'rejected',    // 已拒绝
} as const;

/** 组织类型 */
export const ORG_TYPES = {
  SCHOOL: 'school',        // 学校
  COLLEGE: 'college',      // 学院
  MAJOR: 'major',          // 专业
  CLASS: 'class',          // 班级
} as const;

/** 数据范围 */
export const DATA_SCOPES = {
  ALL: 'all',              // 全部数据
  TENANT: 'tenant',        // 本租户
  COLLEGE: 'college',      // 本学院
  MAJOR: 'major',          // 本专业
  CLASS: 'class',          // 本班级
  SELF: 'self',            // 仅自己
} as const;
