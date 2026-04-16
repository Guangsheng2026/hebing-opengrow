/**
 * Next.js Instrumentation Hook
 * 
 * 在服务器启动时执行，用于初始化状态机
 */

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // 仅在 Node.js runtime 执行
    console.log('[Instrumentation] Initializing server...');
    
    try {
      // 动态导入初始化模块
      const { initializeServer } = await import('./lib/server/init');
      await initializeServer();
      console.log('[Instrumentation] Server initialized successfully');
    } catch (error) {
      console.error('[Instrumentation] Failed to initialize server:', error);
      // 不抛出错误，避免阻塞应用启动
    }
  }
}
