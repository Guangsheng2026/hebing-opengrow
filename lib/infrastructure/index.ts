/**
 * 基础设施层统一导出
 * 
 * @ai-teaching/infrastructure
 * 
 * 基础设施层包含数据库、AI服务、存储、事件总线等基础服务
 */

// 事件总线
export {
  getEventBus,
  onEvent,
  onceEvent,
  emitEvent,
  emitEventAsync,
} from './event-bus';
export type { EventHandler, EventBusStats } from './event-bus';

// 事件处理器
export {
  getEventHandlerRegistry,
  initializeDefaultHandlers,
  cleanupHandlers,
} from './event-handlers';
export type { HandlerRegistration } from './event-handlers';

// 数据库
export {
  getPool,
  getDb,
  closeDatabase,
  checkDatabaseHealth,
  withTransaction,
} from './database';
