/**
 * 事件总线系统
 * 
 * 用于模块间解耦通信，支持同步和异步事件处理
 */

import type { SystemEvent, EventType, EventTypeMap } from '@/lib/core';

// ==================== 类型定义 ====================

type EventHandler<T extends SystemEvent> = (event: T) => void | Promise<void>;

interface EventSubscription {
  id: string;
  eventType: EventType;
  handler: EventHandler<SystemEvent>;
  once: boolean;
}

interface EventBusStats {
  totalEvents: number;
  totalHandlers: number;
  eventsByType: Record<string, number>;
}

// ==================== 事件总线实现 ====================

class EventBusImpl {
  private subscriptions: Map<string, EventSubscription[]> = new Map();
  private eventHistory: SystemEvent[] = [];
  private maxHistorySize = 100;
  private isProcessing = false;
  private queue: SystemEvent[] = [];

  /**
   * 订阅事件
   * @returns 取消订阅的函数
   */
  on<T extends EventType>(
    eventType: T,
    handler: EventHandler<EventTypeMap[T]>
  ): () => void {
    const subscriptionId = `sub_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    
    const subscription: EventSubscription = {
      id: subscriptionId,
      eventType,
      handler: handler as EventHandler<SystemEvent>,
      once: false,
    };

    if (!this.subscriptions.has(eventType)) {
      this.subscriptions.set(eventType, []);
    }
    
    this.subscriptions.get(eventType)!.push(subscription);

    // 返回取消订阅函数
    return () => {
      const handlers = this.subscriptions.get(eventType);
      if (handlers) {
        const index = handlers.findIndex((s) => s.id === subscriptionId);
        if (index !== -1) {
          handlers.splice(index, 1);
        }
      }
    };
  }

  /**
   * 一次性订阅事件
   */
  once<T extends EventType>(
    eventType: T,
    handler: EventHandler<EventTypeMap[T]>
  ): () => void {
    const subscriptionId = `sub_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    
    const subscription: EventSubscription = {
      id: subscriptionId,
      eventType,
      handler: handler as EventHandler<SystemEvent>,
      once: true,
    };

    if (!this.subscriptions.has(eventType)) {
      this.subscriptions.set(eventType, []);
    }
    
    this.subscriptions.get(eventType)!.push(subscription);

    return () => {
      const handlers = this.subscriptions.get(eventType);
      if (handlers) {
        const index = handlers.findIndex((s) => s.id === subscriptionId);
        if (index !== -1) {
          handlers.splice(index, 1);
        }
      }
    };
  }

  /**
   * 发布事件（异步处理）
   */
  emit<T extends SystemEvent>(event: T): void {
    // 添加时间戳
    if (!event.timestamp) {
      event.timestamp = new Date().toISOString();
    }

    // 记录事件历史
    this.eventHistory.push(event);
    if (this.eventHistory.length > this.maxHistorySize) {
      this.eventHistory.shift();
    }

    // 加入队列异步处理
    this.queue.push(event);
    this.processQueue();
  }

  /**
   * 发布事件（同步处理，等待所有处理器完成）
   */
  async emitAsync<T extends SystemEvent>(event: T): Promise<void> {
    if (!event.timestamp) {
      event.timestamp = new Date().toISOString();
    }

    this.eventHistory.push(event);
    if (this.eventHistory.length > this.maxHistorySize) {
      this.eventHistory.shift();
    }

    await this.dispatchEvent(event);
  }

  /**
   * 处理事件队列
   */
  private processQueue(): void {
    if (this.isProcessing || this.queue.length === 0) {
      return;
    }

    this.isProcessing = true;

    // 使用 setImmediate 或 setTimeout 异步处理
    const processNext = async () => {
      const event = this.queue.shift();
      if (event) {
        await this.dispatchEvent(event);
      }

      this.isProcessing = false;

      if (this.queue.length > 0) {
        this.processQueue();
      }
    };

    if (typeof setImmediate !== 'undefined') {
      setImmediate(processNext);
    } else {
      setTimeout(processNext, 0);
    }
  }

  /**
   * 分发事件到所有订阅者
   */
  private async dispatchEvent(event: SystemEvent): Promise<void> {
    const handlers = this.subscriptions.get(event.type);
    if (!handlers || handlers.length === 0) {
      return;
    }

    const toRemove: string[] = [];

    // 并行执行所有处理器
    const results = await Promise.allSettled(
      handlers.map(async (subscription) => {
        try {
          await subscription.handler(event);
          if (subscription.once) {
            toRemove.push(subscription.id);
          }
        } catch (error) {
          console.error(`[EventBus] Handler error for ${event.type}:`, error);
        }
      })
    );

    // 移除一次性订阅
    if (toRemove.length > 0) {
      const remaining = handlers.filter((s) => !toRemove.includes(s.id));
      this.subscriptions.set(event.type, remaining);
    }
  }

  /**
   * 清除所有订阅
   */
  clearAll(): void {
    this.subscriptions.clear();
    this.queue = [];
    this.eventHistory = [];
  }

  /**
   * 获取事件历史
   */
  getHistory(eventType?: EventType): SystemEvent[] {
    if (eventType) {
      return this.eventHistory.filter((e) => e.type === eventType);
    }
    return [...this.eventHistory];
  }

  /**
   * 获取统计信息
   */
  getStats(): EventBusStats {
    const eventsByType: Record<string, number> = {};
    
    for (const event of this.eventHistory) {
      eventsByType[event.type] = (eventsByType[event.type] || 0) + 1;
    }

    let totalHandlers = 0;
    for (const handlers of this.subscriptions.values()) {
      totalHandlers += handlers.length;
    }

    return {
      totalEvents: this.eventHistory.length,
      totalHandlers,
      eventsByType,
    };
  }
}

// ==================== 单例实例 ====================

let eventBusInstance: EventBusImpl | null = null;

/**
 * 获取事件总线实例
 */
export function getEventBus(): EventBusImpl {
  if (!eventBusInstance) {
    eventBusInstance = new EventBusImpl();
  }
  return eventBusInstance;
}

// ==================== 便捷函数 ====================

/**
 * 订阅事件
 */
export function onEvent<T extends EventType>(
  eventType: T,
  handler: EventHandler<EventTypeMap[T]>
): () => void {
  return getEventBus().on(eventType, handler);
}

/**
 * 一次性订阅事件
 */
export function onceEvent<T extends EventType>(
  eventType: T,
  handler: EventHandler<EventTypeMap[T]>
): () => void {
  return getEventBus().once(eventType, handler);
}

/**
 * 发布事件
 */
export function emitEvent<T extends SystemEvent>(event: T): void {
  getEventBus().emit(event);
}

/**
 * 发布事件（异步等待）
 */
export function emitEventAsync<T extends SystemEvent>(event: T): Promise<void> {
  return getEventBus().emitAsync(event);
}

// ==================== 类型导出 ====================

export type { EventHandler, EventBusStats };
