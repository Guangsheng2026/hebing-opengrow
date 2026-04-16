import { NextRequest, NextResponse } from 'next/server';
import { after } from 'next/server';
import {
  readGenerationJob,
  cancelJob,
  retryJob,
} from '@/lib/server/generation-job-store';
import { runJobManually } from '@/lib/server/generation-job-scheduler';

interface RouteParams {
  params: Promise<{ jobId: string }>;
}

/**
 * GET /api/generation/jobs/[jobId]
 * 查询单个任务状态
 */
export async function GET(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { jobId } = await params;
    const job = await readGenerationJob(jobId);
    
    if (!job) {
      return NextResponse.json(
        { error: '任务不存在' },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ success: true, job });
  } catch (error) {
    console.error('查询任务失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '查询失败' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/generation/jobs/[jobId]/cancel
 * 取消任务
 */
export async function POST(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { jobId } = await params;
    
    // 判断是取消还是重试
    const url = new URL(request.url);
    const action = url.searchParams.get('action');
    
    if (action === 'cancel') {
      const job = await cancelJob(jobId);
      return NextResponse.json({ success: true, job });
    }
    
    if (action === 'retry') {
      const job = await retryJob(jobId);
      
      // 在后台执行任务
      after(() => runJobManually(jobId).catch(console.error));
      
      return NextResponse.json({ success: true, job });
    }
    
    return NextResponse.json(
      { error: '未知操作' },
      { status: 400 }
    );
  } catch (error) {
    console.error('操作任务失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '操作失败' },
      { status: 500 }
    );
  }
}
