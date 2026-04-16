import { NextRequest, NextResponse } from 'next/server';
import { after } from 'next/server';
import { retryJob } from '@/lib/server/generation-job-store';
import { runJobManually } from '@/lib/server/generation-job-scheduler';

interface RouteParams {
  params: Promise<{ jobId: string }>;
}

/**
 * POST /api/generation/jobs/[jobId]/retry
 * 重试任务
 */
export async function POST(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { jobId } = await params;
    const job = await retryJob(jobId);
    
    // 在后台执行任务
    after(() => runJobManually(jobId).catch(console.error));
    
    return NextResponse.json({ success: true, job });
  } catch (error) {
    console.error('重试任务失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '重试失败' },
      { status: 500 }
    );
  }
}
