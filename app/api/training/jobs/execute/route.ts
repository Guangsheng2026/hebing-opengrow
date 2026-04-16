/**
 * 实训场景任务执行 API
 *
 * POST /api/training/jobs/execute - 触发任务执行
 *
 * 方案：在 API route 中同步 await 执行任务。
 * 虽然请求会长时间运行（2-5分钟），但：
 * 1. 前端通过 fetch 触发后不等待结果（fire-and-forget）
 * 2. Next.js API route 在 await 期间不会终止
 * 3. 任务进度通过轮询 API 获取，不依赖 execute 请求的响应
 */

import { NextRequest, NextResponse } from 'next/server';
import { registerExecutor, runJobManually } from '@/lib/server/generation-job-scheduler';
import { executeTrainingScenarioJob } from '@/lib/server/training-scenario-job-runner';
import { createLogger } from '@/lib/logger';

const log = createLogger('training/jobs/execute');

// 注册执行器（只注册一次）
let executorRegistered = false;

function ensureExecutorRegistered() {
  if (!executorRegistered) {
    registerExecutor('training_scenario', executeTrainingScenarioJob);
    executorRegistered = true;
    log.info('Training scenario executor registered');
  }
}

export const dynamic = 'force-dynamic';

// 设置较长的超时时间（5分钟），因为任务执行涉及多次 LLM 调用
export const maxDuration = 300;

/**
 * POST /api/training/jobs/execute
 * 触发任务执行（同步等待完成）
 *
 * 请求体: { jobId: string }
 */
export async function POST(request: NextRequest) {
  ensureExecutorRegistered();

  try {
    const { jobId } = await request.json();

    if (!jobId) {
      return NextResponse.json(
        { error: '请提供 jobId' },
        { status: 400 }
      );
    }

    log.info('[执行任务] 收到请求', { jobId });

    // 同步执行任务（会长时间运行，2-5分钟）
    // 前端通过 fetch 触发后不等待此请求完成，进度通过轮询 /api/training/jobs/[jobId] 获取
    await runJobManually(jobId);

    log.info('[执行任务] 执行完成', { jobId });

    return NextResponse.json({
      success: true,
      jobId,
      message: '任务执行完成',
    });

  } catch (error) {
    log.error('[执行任务失败]', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '执行任务失败' },
      { status: 500 }
    );
  }
}
