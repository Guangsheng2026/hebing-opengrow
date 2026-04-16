/**
 * PTC-Agent 实训场景生成 API
 *
 * POST /api/training/ptc - 教师一句话→全自动生成可运行实训场景
 *
 * PTC 五层闭环：
 * ① 需求解析 → ② 全域生成 → ③ 实训校验 → ④ 运行适配 → ⑤ 持久化输出
 */

import { NextRequest, NextResponse, after } from 'next/server';
import { createGenerationJob } from '@/lib/server/generation-job-store';
import { registerExecutor, runJobManually } from '@/lib/server/generation-job-scheduler';
import { executePTCTrainingJob } from '@/lib/server/ptc-job-runner';
import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';
import { HeaderUtils } from 'coze-coding-dev-sdk';

const log = createLogger('training/ptc');

// 注册 PTC 执行器（只注册一次）
let ptcExecutorRegistered = false;

function ensurePTCExecutorRegistered() {
  if (!ptcExecutorRegistered) {
    registerExecutor('training_scenario_ptc', executePTCTrainingJob);
    ptcExecutorRegistered = true;
    log.info('PTC executor registered');
  }
}

export const dynamic = 'force-dynamic';

/**
 * POST /api/training/ptc
 * PTC-Agent 实训场景生成
 *
 * 请求体：
 * {
 *   userInput: string;       // 教师的一句话需求（必填）
 *   userRole?: string;       // 学生角色（可选，自动推断）
 *   majorTag?: string;       // 专业标签（可选，自动推断）
 *   majorTagId?: string;     // 专业标签ID
 *   majorTagName?: string;   // 专业标签名称
 *   majorTagPath?: string;   // 专业标签路径
 *   taskCount?: number;      // 任务数量（默认4）
 *   difficulty?: string;     // 难度（默认medium）
 *   userId?: string;         // 用户ID
 * }
 */
export async function POST(request: NextRequest) {
  ensurePTCExecutorRegistered();

  try {
    const body = await request.json();
    const {
      userInput,
      userRole,
      majorTag,
      majorTagId,
      majorTagName,
      majorTagPath,
      taskCount = 4,
      difficulty = 'medium',
      userId: bodyUserId,
    } = body;

    const userId = bodyUserId;

    log.info('[PTC 创建任务] 收到请求', {
      userInput,
      userRole,
      majorTag,
      taskCount,
      difficulty,
      userId,
    });

    if (!userInput) {
      return NextResponse.json(
        { error: '请提供实训需求描述' },
        { status: 400 }
      );
    }

    // 检查是否有正在运行的 PTC 任务
    const client = getSupabaseClient();
    const { data: runningJobs } = await client
      .from('generation_jobs')
      .select('*')
      .eq('job_type', 'training_scenario_ptc')
      .eq('status', 'running')
      .limit(1);

    if (runningJobs && runningJobs.length > 0) {
      const runningJob = runningJobs[0];
      // 如果 running 任务超过 10 分钟，标记为失败（防止卡死任务阻止新任务）
      const jobAge = Date.now() - new Date(runningJob.created_at).getTime();
      if (jobAge > 10 * 60 * 1000) {
        console.warn(`[PTC API] 清理超时 running 任务: ${runningJob.id}, age: ${Math.round(jobAge / 1000)}s`);
        await client
          .from('generation_jobs')
          .update({ status: 'failed', error: '任务超时自动清理（>10min）', updated_at: new Date().toISOString() })
          .eq('id', runningJob.id);
      } else {
        return NextResponse.json(
          {
            error: '已有PTC任务正在执行',
            code: 'TASK_IN_PROGRESS',
            runningJob: {
              id: runningJob.id,
              step: runningJob.step,
              progress: runningJob.progress,
              message: runningJob.message,
            },
          },
          { status: 409 }
        );
      }
    }

    // 生成场景 ID
    const scenarioId = `ptc-${Date.now()}`;

    // 提取请求头
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);

    // 创建任务
    const job = await createGenerationJob({
      type: 'training_scenario_ptc',
      entityType: 'training_scenario',
      entityId: scenarioId,
      input: {
        topic: userInput,
        scenarioType: majorTag || '通用实训',
        userRole: userRole || '学员',
        difficulty,
        learningObjectives: [],
        duration: 30,
        userId,
        majorTagId,
        majorTagName,
        majorTagPath,
        taskCount,
        customHeaders,
      },
      createdBy: userId,
    });

    log.info('[PTC 创建任务] 任务已创建', { jobId: job.id, scenarioId });

    // 使用 after() 在响应发送后异步执行任务
    after(() => {
      runJobManually(job.id).catch((err) => {
        log.error('[PTC 创建任务] 后台执行失败', {
          jobId: job.id,
          error: err instanceof Error ? err.message : String(err),
        });
      });
    });

    return NextResponse.json({
      success: true,
      jobId: job.id,
      scenarioId,
      message: 'PTC 任务已创建，正在后台执行',
      mode: 'ptc',
    }, { status: 201 });

  } catch (error) {
    log.error('[PTC 创建任务失败]', { error });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '创建任务失败' },
      { status: 500 }
    );
  }
}
