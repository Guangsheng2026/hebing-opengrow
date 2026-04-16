/**
 * 实训场景任务状态查询 API
 * 
 * GET /api/training/jobs/[jobId] - 查询单个任务状态
 * 
 * 返回任务状态、进度、结果
 */

import { NextRequest, NextResponse } from 'next/server';
import { readGenerationJob } from '@/lib/server/generation-job-store';
import { createLogger } from '@/lib/logger';

const log = createLogger('training/jobs/[jobId]');

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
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

    log.info('[查询任务状态]', {
      jobId,
      status: job.status,
      progress: job.progress,
      step: job.step,
    });

    // 返回扁平化的任务数据
    return NextResponse.json({
      id: job.id,
      type: job.job_type,
      status: job.status,
      step: job.step,
      progress: job.progress,
      message: job.message,
      result: job.result,
      error: job.error,
      retryCount: job.retry_count,
      maxRetries: job.max_retries,
      createdAt: job.created_at,
      updatedAt: job.updated_at,
      startedAt: job.started_at,
      completedAt: job.completed_at,
    });

  } catch (error) {
    log.error('[查询任务失败]', { error });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '查询任务失败' },
      { status: 500 }
    );
  }
}
