/**
 * 通知模块类型定义
 */

import type { EntityId, TimestampFields, WithTenantId } from '@/lib/core';

// ==================== 通知类型 ====================

// 注意：这里定义的类型需要与 core/types/events.ts 中的 NotificationType 保持一致
export type NotificationType =
  | 'system'      // 系统通知
  | 'course'      // 课程通知
  | 'assignment'  // 作业通知
  | 'grade'       // 成绩通知
  | 'message'     // 消息通知
  | 'announcement'; // 公告（移除 training 以保持与核心类型一致）

export type NotificationPriority = 'low' | 'normal' | 'high' | 'urgent';

export type NotificationStatus = 'unread' | 'read' | 'archived';

// ==================== 通知实体 ====================

export interface Notification {
  id: EntityId;
  tenantId?: string;
  userId: EntityId;
  
  // 通知内容
  type: NotificationType;
  title: string;
  content?: string;
  priority: NotificationPriority;
  
  // 关联资源
  entityType?: string;
  entityId?: EntityId;
  
  // 状态
  status: NotificationStatus;
  readAt?: string;
  
  // 元数据
  metadata?: Record<string, unknown>;
  
  // 时间戳
  createdAt: string;
  updatedAt?: string;
  expiresAt?: string;
}

// ==================== 通知偏好 ====================

export interface NotificationPreference {
  id: EntityId;
  userId: EntityId;
  tenantId?: string;
  
  // 通知类型偏好
  enabledTypes: NotificationType[];
  disabledTypes: NotificationType[];
  
  // 渠道偏好
  channels: {
    inApp: boolean;
    email: boolean;
    push: boolean;
  };
  
  // 免打扰时间
  quietHours?: {
    start: string; // HH:mm
    end: string;   // HH:mm
  };
  
  createdAt: string;
  updatedAt?: string;
}

// ==================== 通知模板 ====================

export interface NotificationTemplate {
  id: EntityId;
  tenantId?: string;
  
  code: string; // 模板代码，如 'course.assigned'
  name: string;
  description?: string;
  
  type: NotificationType;
  priority: NotificationPriority;
  
  // 模板内容（支持变量替换）
  titleTemplate: string;
  contentTemplate?: string;
  
  // 默认过期时间（小时）
  defaultExpiresIn?: number;
  
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

// ==================== API 请求/响应类型 ====================

export interface CreateNotificationRequest {
  userId: EntityId;
  type: NotificationType;
  title: string;
  content?: string;
  priority?: NotificationPriority;
  entityType?: string;
  entityId?: EntityId;
  metadata?: Record<string, unknown>;
  expiresIn?: number; // 过期时间（小时）
}

export interface GetNotificationsQuery {
  userId: EntityId;
  type?: NotificationType;
  status?: NotificationStatus;
  page?: number;
  pageSize?: number;
}

export interface NotificationStats {
  total: number;
  unread: number;
  byType: Record<NotificationType, number>;
}

// ==================== 事件载荷 ====================

export interface NotificationPayload {
  notificationId: EntityId;
  userId: EntityId;
  type: NotificationType;
  title: string;
}
