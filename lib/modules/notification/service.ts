/**
 * 通知模块服务层
 * 
 * 支持数据库持久化，如果无数据库配置则回退到内存存储
 * 支持 SSE 实时推送
 */

import { createLogger, generateUUID, EntityId } from '@/lib/core';
import { emitEvent } from '@/lib/infrastructure';
import { getSupabaseClient } from '@/storage/database';
import { getSSEManager } from './sse-service';
import type {
  Notification,
  NotificationType,
  NotificationStatus,
  CreateNotificationRequest,
  GetNotificationsQuery,
  NotificationStats,
} from './types';

const log = createLogger('NotificationService');

// ==================== 内存存储（后备方案） ====================

const memoryStore: Map<string, Notification> = new Map();

// ==================== 数据库可用性检测 ====================

let useDatabase = false;
let databaseChecked = false;

async function checkDatabaseAvailable(): Promise<boolean> {
  if (databaseChecked) return useDatabase;
  
  try {
    const url = process.env.COZE_SUPABASE_URL;
    const key = process.env.COZE_SUPABASE_ANON_KEY;
    
    if (url && key) {
      const client = getSupabaseClient();
      const { error } = await client.from('notifications').select('id').limit(1);
      if (!error || error.code === 'PGRST116') {
        useDatabase = true;
        log.info('通知服务使用数据库存储');
      } else {
        log.warn('通知表不存在，使用内存存储', error.message);
      }
    } else {
      log.info('未配置数据库，使用内存存储');
    }
  } catch (error) {
    log.warn('数据库连接失败，使用内存存储', error);
  }
  
  databaseChecked = true;
  return useDatabase;
}

// ==================== 通知服务 ====================

export class NotificationService {
  /**
   * 创建通知
   */
  async create(data: CreateNotificationRequest): Promise<Notification> {
    const id = generateUUID();
    const now = new Date().toISOString();
    
    const notification: Notification = {
      id,
      userId: data.userId,
      type: data.type,
      title: data.title,
      content: data.content,
      priority: data.priority || 'normal',
      entityType: data.entityType,
      entityId: data.entityId,
      status: 'unread',
      metadata: data.metadata,
      createdAt: now,
      expiresAt: data.expiresIn
        ? new Date(Date.now() + data.expiresIn * 60 * 60 * 1000).toISOString()
        : undefined,
    };

    // 尝试使用数据库
    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        const { error } = await client.from('notifications').insert({
          id,
          user_id: data.userId,
          type: data.type,
          title: data.title,
          content: data.content,
          priority: data.priority || 'normal',
          status: 'unread',
          entity_type: data.entityType,
          entity_id: data.entityId,
          metadata: data.metadata,
          expires_at: notification.expiresAt,
          created_at: now,
        });

        if (error) {
          log.error('数据库插入失败，回退到内存存储', error);
          memoryStore.set(id, notification);
        }
      } catch (error) {
        log.error('数据库操作失败，回退到内存存储', error);
        memoryStore.set(id, notification);
      }
    } else {
      memoryStore.set(id, notification);
    }
    
    // 发布通知创建事件
    emitEvent({
      type: 'notification.created',
      payload: {
        notificationId: id,
        userId: data.userId,
        type: data.type,
        title: data.title,
      },
      timestamp: now,
    });
    
    // SSE 实时推送
    try {
      const sseManager = getSSEManager();
      const pushed = sseManager.sendToUser(data.userId, {
        type: 'notification',
        payload: notification,
      });
      if (pushed > 0) {
        log.info(`SSE 推送通知给用户 ${data.userId} (${pushed} 个连接)`);
      }
    } catch (error) {
      log.error('SSE 推送失败', error);
    }
    
    log.info(`创建通知: ${id} -> 用户 ${data.userId}`);
    
    return notification;
  }

  /**
   * 批量创建通知
   */
  async createBatch(items: CreateNotificationRequest[]): Promise<Notification[]> {
    const results: Notification[] = [];
    
    for (const item of items) {
      const notification = await this.create(item);
      results.push(notification);
    }
    
    return results;
  }

  /**
   * 获取用户通知列表
   */
  async getNotifications(query: GetNotificationsQuery): Promise<{
    data: Notification[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const { userId, type, status, page = 1, pageSize = 20 } = query;

    // 尝试从数据库获取
    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        let request = client
          .from('notifications')
          .select('*', { count: 'exact' })
          .eq('user_id', userId)
          .order('created_at', { ascending: false });

        if (type) {
          request = request.eq('type', type);
        }
        if (status) {
          request = request.eq('status', status);
        }

        // 过滤过期通知
        request = request.or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`);

        const from = (page - 1) * pageSize;
        const to = from + pageSize - 1;
        request = request.range(from, to);

        const { data, count, error } = await request;

        if (error) {
          log.error('数据库查询失败', error);
        } else if (data) {
          return {
            data: data.map(this.dbToNotification),
            total: count || 0,
            page,
            pageSize,
          };
        }
      } catch (error) {
        log.error('数据库操作失败', error);
      }
    }

    // 回退到内存存储
    let list = Array.from(memoryStore.values())
      .filter((n) => n.userId === userId);
    
    if (type) {
      list = list.filter((n) => n.type === type);
    }
    if (status) {
      list = list.filter((n) => n.status === status);
    }
    
    list = list.filter((n) => {
      if (!n.expiresAt) return true;
      return new Date(n.expiresAt) > new Date();
    });
    
    list.sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    
    const total = list.length;
    const start = (page - 1) * pageSize;
    const data = list.slice(start, start + pageSize);
    
    return { data, total, page, pageSize };
  }

  /**
   * 获取单条通知
   */
  async getById(id: EntityId, userId: EntityId): Promise<Notification | null> {
    // 尝试从数据库获取
    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        const { data, error } = await client
          .from('notifications')
          .select('*')
          .eq('id', id)
          .eq('user_id', userId)
          .single();

        if (error) {
          log.error('数据库查询失败', error);
        } else if (data) {
          return this.dbToNotification(data);
        }
      } catch (error) {
        log.error('数据库操作失败', error);
      }
    }

    // 回退到内存存储
    const notification = memoryStore.get(id);
    if (!notification || notification.userId !== userId) {
      return null;
    }
    return notification;
  }

  /**
   * 标记为已读
   */
  async markAsRead(id: EntityId, userId: EntityId): Promise<Notification | null> {
    const now = new Date().toISOString();

    // 尝试更新数据库
    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        const { data, error } = await client
          .from('notifications')
          .update({ status: 'read', read_at: now, updated_at: now })
          .eq('id', id)
          .eq('user_id', userId)
          .select()
          .single();

        if (error) {
          log.error('数据库更新失败', error);
        } else if (data) {
          const notification = this.dbToNotification(data);
          
          // 发布通知已读事件
          emitEvent({
            type: 'notification.read',
            payload: {
              notificationId: id,
              userId,
              readAt: now,
            },
            timestamp: now,
          });
          
          log.info(`通知已读: ${id}`);
          return notification;
        }
      } catch (error) {
        log.error('数据库操作失败', error);
      }
    }

    // 回退到内存存储
    const notification = memoryStore.get(id);
    
    if (!notification || notification.userId !== userId) {
      return null;
    }
    
    notification.status = 'read';
    notification.readAt = now;
    notification.updatedAt = now;
    
    memoryStore.set(id, notification);
    
    // 发布通知已读事件
    emitEvent({
      type: 'notification.read',
      payload: {
        notificationId: id,
        userId,
        readAt: now,
      },
      timestamp: now,
    });
    
    log.info(`通知已读: ${id}`);
    
    return notification;
  }

  /**
   * 批量标记为已读
   */
  async markAllAsRead(userId: EntityId, type?: NotificationType): Promise<number> {
    const now = new Date().toISOString();

    // 尝试更新数据库
    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        let request = client
          .from('notifications')
          .update({ status: 'read', read_at: now, updated_at: now })
          .eq('user_id', userId)
          .eq('status', 'unread');

        if (type) {
          request = request.eq('type', type);
        }

        const { data, error } = await request.select();

        if (error) {
          log.error('数据库批量更新失败', error);
        } else {
          const count = data?.length || 0;
          log.info(`批量标记已读: ${count} 条通知`);
          return count;
        }
      } catch (error) {
        log.error('数据库操作失败', error);
      }
    }

    // 回退到内存存储
    let count = 0;
    
    for (const notification of memoryStore.values()) {
      if (notification.userId !== userId) continue;
      if (notification.status !== 'unread') continue;
      if (type && notification.type !== type) continue;
      
      notification.status = 'read';
      notification.readAt = now;
      notification.updatedAt = now;
      memoryStore.set(notification.id, notification);
      count++;
    }
    
    log.info(`批量标记已读: ${count} 条通知`);
    
    return count;
  }

  /**
   * 归档通知
   */
  async archive(id: EntityId, userId: EntityId): Promise<boolean> {
    const now = new Date().toISOString();

    // 尝试更新数据库
    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        const { error } = await client
          .from('notifications')
          .update({ status: 'archived', updated_at: now })
          .eq('id', id)
          .eq('user_id', userId);

        if (error) {
          log.error('数据库归档失败', error);
        } else {
          return true;
        }
      } catch (error) {
        log.error('数据库操作失败', error);
      }
    }

    // 回退到内存存储
    const notification = memoryStore.get(id);
    
    if (!notification || notification.userId !== userId) {
      return false;
    }
    
    notification.status = 'archived';
    notification.updatedAt = now;
    
    memoryStore.set(id, notification);
    
    return true;
  }

  /**
   * 删除通知
   */
  async delete(id: EntityId, userId: EntityId): Promise<boolean> {
    // 尝试删除数据库记录
    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        const { error } = await client
          .from('notifications')
          .delete()
          .eq('id', id)
          .eq('user_id', userId);

        if (error) {
          log.error('数据库删除失败', error);
        } else {
          log.info(`删除通知: ${id}`);
          return true;
        }
      } catch (error) {
        log.error('数据库操作失败', error);
      }
    }

    // 回退到内存存储
    const notification = memoryStore.get(id);
    
    if (!notification || notification.userId !== userId) {
      return false;
    }
    
    memoryStore.delete(id);
    log.info(`删除通知: ${id}`);
    
    return true;
  }

  /**
   * 获取统计信息
   */
  async getStats(userId: EntityId): Promise<NotificationStats> {
    // 尝试从数据库获取
    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        
        // 获取总数和未读数
        const { data: allData, error: allError } = await client
          .from('notifications')
          .select('type, status')
          .eq('user_id', userId)
          .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`);

        if (allError) {
          log.error('数据库统计查询失败', allError);
        } else if (allData) {
          const stats: NotificationStats = {
            total: allData.length,
            unread: allData.filter(n => n.status === 'unread').length,
            byType: {
              system: 0,
              course: 0,
              assignment: 0,
              grade: 0,
              message: 0,
              announcement: 0,
            },
          };

          for (const item of allData) {
            if (item.type in stats.byType) {
              stats.byType[item.type as keyof typeof stats.byType]++;
            }
          }

          return stats;
        }
      } catch (error) {
        log.error('数据库操作失败', error);
      }
    }

    // 回退到内存存储
    const list = Array.from(memoryStore.values())
      .filter((n) => n.userId === userId);
    
    const stats: NotificationStats = {
      total: list.length,
      unread: list.filter((n) => n.status === 'unread').length,
      byType: {
        system: 0,
        course: 0,
        assignment: 0,
        grade: 0,
        message: 0,
        announcement: 0,
      },
    };
    
    for (const notification of list) {
      if (notification.type in stats.byType) {
        stats.byType[notification.type as keyof typeof stats.byType]++;
      }
    }
    
    return stats;
  }

  /**
   * 清理过期通知
   */
  async cleanExpired(): Promise<number> {
    const now = new Date();

    // 尝试清理数据库
    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        const { data, error } = await client
          .from('notifications')
          .delete()
          .lt('expires_at', now.toISOString())
          .select();

        if (error) {
          log.error('数据库清理失败', error);
        } else {
          const count = data?.length || 0;
          if (count > 0) {
            log.info(`清理过期通知: ${count} 条`);
          }
          return count;
        }
      } catch (error) {
        log.error('数据库操作失败', error);
      }
    }

    // 回退到内存存储
    let count = 0;
    
    for (const [id, notification] of memoryStore) {
      if (notification.expiresAt && new Date(notification.expiresAt) < now) {
        memoryStore.delete(id);
        count++;
      }
    }
    
    if (count > 0) {
      log.info(`清理过期通知: ${count} 条`);
    }
    
    return count;
  }

  /**
   * 数据库记录转换为通知对象
   */
  private dbToNotification(data: Record<string, unknown>): Notification {
    return {
      id: data.id as string,
      userId: data.user_id as string,
      type: data.type as NotificationType,
      title: data.title as string,
      content: data.content as string | undefined,
      priority: (data.priority as 'low' | 'normal' | 'high' | 'urgent') || 'normal',
      status: (data.status as NotificationStatus) || 'unread',
      entityType: data.entity_type as string | undefined,
      entityId: data.entity_id as string | undefined,
      metadata: data.metadata as Record<string, unknown> | undefined,
      readAt: data.read_at as string | undefined,
      expiresAt: data.expires_at as string | undefined,
      createdAt: data.created_at as string,
      updatedAt: data.updated_at as string | undefined,
    };
  }
}

// 单例实例
let notificationServiceInstance: NotificationService | null = null;

export function getNotificationService(): NotificationService {
  if (!notificationServiceInstance) {
    notificationServiceInstance = new NotificationService();
  }
  return notificationServiceInstance;
}

// 便捷函数导出
export const createNotification = (data: CreateNotificationRequest) => 
  getNotificationService().create(data);

export const getNotifications = (query: GetNotificationsQuery) => 
  getNotificationService().getNotifications(query);

export const markNotificationRead = (id: EntityId, userId: EntityId) => 
  getNotificationService().markAsRead(id, userId);

export const getNotificationStats = (userId: EntityId) => 
  getNotificationService().getStats(userId);
