/**
 * 调度器初始化组件
 *
 * 在应用启动时初始化任务调度器
 */

import { startScheduler } from '@/lib/server/generation-job-scheduler';
import { initializeExecutors } from '@/lib/server/generation-executors';

export async function SchedulerInit() {
  try {
    // 初始化执行器
    initializeExecutors();
    
    // 启动调度器
    await startScheduler();
    
    console.log('[Scheduler] 调度器已启动');
  } catch (error) {
    console.error('[Scheduler] 调度器启动失败:', error);
  }
  
  return null;
}
