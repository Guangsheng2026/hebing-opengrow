import { NextResponse } from 'next/server';
import { startScheduler } from '@/lib/server/generation-job-scheduler';
import { initializeExecutors } from '@/lib/server/generation-executors';

// 初始化状态机调度器
export async function GET() {
  try {
    // 初始化执行器
    initializeExecutors();
    
    // 启动调度器
    await startScheduler();
    
    return NextResponse.json({
      success: true,
      message: 'Scheduler initialized and started',
    });
  } catch (error) {
    console.error('Failed to initialize scheduler:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 500 });
  }
}
