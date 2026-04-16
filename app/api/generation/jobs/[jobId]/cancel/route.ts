import { NextRequest, NextResponse } from 'next/server';
import { cancelJob } from '@/lib/server/generation-job-store';

interface RouteParams {
  params: Promise<{ jobId: string }>;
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
    const job = await cancelJob(jobId);
    
    return NextResponse.json({ success: true, job });
  } catch (error) {
    console.error('取消任务失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '取消失败' },
      { status: 500 }
    );
  }
}
