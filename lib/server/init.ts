/**
 * 服务启动时初始化
 */

import { initializeExecutors } from './generation-executors';
import { startScheduler } from './generation-job-scheduler';
import { initializeDefaultHandlers } from '@/lib/infrastructure';
import { createLogger } from '@/lib/logger';

const log = createLogger('Init');

let initialized = false;

export async function initializeServer() {
  if (initialized) {
    return;
  }
  
  try {
    log.info('Initializing server...');
    
    // 初始化事件处理器
    initializeDefaultHandlers();
    log.info('Event handlers initialized');
    
    // 初始化执行器
    initializeExecutors();
    log.info('Executors initialized');
    
    // 启动调度器
    await startScheduler();
    log.info('Scheduler started');
    
    initialized = true;
    log.info('Server initialized successfully');
  } catch (error) {
    log.error('Failed to initialize server:', error);
    throw error;
  }
}

// 自动初始化（在模块加载时执行）
if (typeof window === 'undefined') {
  // 仅在服务端执行
  initializeServer().catch(err => {
    console.error('Auto initialization failed:', err);
  });
}
