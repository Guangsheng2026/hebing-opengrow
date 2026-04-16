/**
 * 事件处理器模块
 * 
 * 集中管理所有事件处理器，支持动态注册和注销
 */

import { onEvent, emitEvent } from '@/lib/infrastructure/event-bus';
import { createLogger } from '@/lib/core';

const logger = createLogger('EventHandlers');

// ==================== 处理器类型 ====================

export interface HandlerRegistration {
  id: string;
  eventType: string;
  description: string;
  enabled: boolean;
  unsubscribe?: () => void;
}

// ==================== 处理器注册表 ====================

class EventHandlerRegistry {
  private handlers: Map<string, HandlerRegistration> = new Map();

  /**
   * 注册事件处理器
   */
  register(
    id: string,
    eventType: string,
    handler: (event: unknown) => void | Promise<void>,
    options: { description?: string; enabled?: boolean } = {}
  ): () => void {
    const { description = `Handler for ${eventType}`, enabled = true } = options;

    // 如果已存在，先注销
    if (this.handlers.has(id)) {
      this.unregister(id);
    }

    // 注册处理器
    const unsubscribe = onEvent(eventType as any, handler as any);

    const registration: HandlerRegistration = {
      id,
      eventType,
      description,
      enabled,
      unsubscribe,
    };

    this.handlers.set(id, registration);
    logger.info(`Registered handler: ${id} for ${eventType}`);

    // 返回注销函数
    return () => this.unregister(id);
  }

  /**
   * 注销事件处理器
   */
  unregister(id: string): void {
    const registration = this.handlers.get(id);
    if (registration) {
      if (registration.unsubscribe) {
        registration.unsubscribe();
      }
      this.handlers.delete(id);
      logger.info(`Unregistered handler: ${id}`);
    }
  }

  /**
   * 启用/禁用处理器
   */
  setEnabled(id: string, enabled: boolean): void {
    const registration = this.handlers.get(id);
    if (registration) {
      registration.enabled = enabled;
      logger.info(`Handler ${id} ${enabled ? 'enabled' : 'disabled'}`);
    }
  }

  /**
   * 获取所有处理器
   */
  getAll(): HandlerRegistration[] {
    return Array.from(this.handlers.values());
  }

  /**
   * 获取特定处理器
   */
  get(id: string): HandlerRegistration | undefined {
    return this.handlers.get(id);
  }

  /**
   * 清除所有处理器
   */
  clearAll(): void {
    for (const [id, registration] of this.handlers) {
      if (registration.unsubscribe) {
        registration.unsubscribe();
      }
    }
    this.handlers.clear();
    logger.info('All handlers cleared');
  }
}

// ==================== 单例实例 ====================

let registryInstance: EventHandlerRegistry | null = null;

export function getEventHandlerRegistry(): EventHandlerRegistry {
  if (!registryInstance) {
    registryInstance = new EventHandlerRegistry();
  }
  return registryInstance;
}

// ==================== 预定义处理器 ====================

/**
 * 初始化所有默认事件处理器
 * 
 * 注意：这些处理器只是记录日志，不执行实际操作
 * 这是为了验证事件流是否正常工作
 */
export function initializeDefaultHandlers(): void {
  const registry = getEventHandlerRegistry();

  // 用户事件处理器
  registry.register(
    'handler.user.created',
    'user.created',
    async (event) => {
      logger.info('[User Event] User created', event);
      // 未来可以在这里添加：发送欢迎邮件、初始化用户设置等
    },
    { description: 'Handle user creation events' }
  );

  registry.register(
    'handler.user.logged_in',
    'user.logged_in',
    async (event) => {
      logger.info('[User Event] User logged in', event);
      // 未来可以在这里添加：更新最后登录时间、记录登录日志等
    },
    { description: 'Handle user login events' }
  );

  // 教材事件处理器
  registry.register(
    'handler.textbook.created',
    'textbook.created',
    async (event) => {
      logger.info('[Textbook Event] Textbook created', event);
      // 未来可以在这里添加：发送通知、更新统计等
    },
    { description: 'Handle textbook creation events' }
  );

  registry.register(
    'handler.textbook.published',
    'textbook.published',
    async (event) => {
      logger.info('[Textbook Event] Textbook published', event);
      // 未来可以在这里添加：发送通知给订阅者、更新缓存等
    },
    { description: 'Handle textbook publish events' }
  );

  // 通知事件处理器
  registry.register(
    'handler.notification.created',
    'notification.created',
    async (event) => {
      logger.info('[Notification Event] Notification created', event);
      // 未来可以在这里添加：WebSocket 推送、邮件通知等
    },
    { description: 'Handle notification creation events' }
  );

  registry.register(
    'handler.notification.read',
    'notification.read',
    async (event) => {
      logger.info('[Notification Event] Notification read', event);
      // 未来可以在这里添加：更新未读数、记录阅读时间等
    },
    { description: 'Handle notification read events' }
  );

  // 实训事件处理器
  registry.register(
    'handler.training.session_started',
    'training.session_started',
    async (event) => {
      logger.info('[Training Event] Training session started', event);
    },
    { description: 'Handle training session start events' }
  );

  registry.register(
    'handler.training.task_completed',
    'training.task_completed',
    async (event) => {
      logger.info('[Training Event] Training task completed', event);
    },
    { description: 'Handle training task completion events' }
  );

  // 作业事件处理器
  registry.register(
    'handler.assignment.created',
    'assignment.created',
    async (event) => {
      logger.info('[Assignment Event] Assignment created', event);
      // 可以在这里添加：发送通知给学生、更新课程统计等
    },
    { description: 'Handle assignment creation events' }
  );

  registry.register(
    'handler.assignment.submitted',
    'assignment.submitted',
    async (event) => {
      logger.info('[Assignment Event] Assignment submitted', event);
      // 可以在这里添加：通知教师有新提交、更新统计等
    },
    { description: 'Handle assignment submission events' }
  );

  registry.register(
    'handler.assignment.graded',
    'assignment.graded',
    async (event) => {
      logger.info('[Assignment Event] Assignment graded', event);
      // 可以在这里添加：通知学生成绩、更新能力画像等
    },
    { description: 'Handle assignment grading events' }
  );

  // OBE 事件处理器
  registry.register(
    'handler.obe.major_created',
    'obe.major_created',
    async (event) => {
      logger.info('[OBE Event] Major created', event);
    },
    { description: 'Handle major creation events' }
  );

  registry.register(
    'handler.obe.goals_generated',
    'obe.goals_generated',
    async (event) => {
      logger.info('[OBE Event] Goals generated', event);
    },
    { description: 'Handle OBE goals generation events' }
  );

  logger.info('Default event handlers initialized');
}

/**
 * 清理所有事件处理器
 */
export function cleanupHandlers(): void {
  const registry = getEventHandlerRegistry();
  registry.clearAll();
  logger.info('Event handlers cleaned up');
}
