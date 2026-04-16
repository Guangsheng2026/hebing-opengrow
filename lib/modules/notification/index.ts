/**
 * 通知模块统一导出
 * 
 * @ai-teaching/notification
 * 
 * 提供站内通知、消息推送、公告管理等功能
 */

// 类型导出
export type {
  Notification,
  NotificationType,
  NotificationPriority,
  NotificationStatus,
  NotificationPreference,
  NotificationTemplate,
  CreateNotificationRequest,
  GetNotificationsQuery,
  NotificationStats,
  NotificationPayload,
} from './types';

// 服务导出
export {
  NotificationService,
  getNotificationService,
  createNotification,
  getNotifications,
  markNotificationRead,
  getNotificationStats,
} from './service';

// SSE 实时推送服务
export {
  getSSEManager,
  sendToUser,
  broadcast,
  type SSEMessage,
  type SSEClient,
} from './sse-service';

// API 路由导出（用于 Next.js API Route）
export { GET, POST, PATCH, DELETE } from './api';
