/**
 * 实训场景生成任务 API
 * 
 * POST /api/training/jobs - 创建实训场景生成任务
 * GET /api/training/jobs - 查询任务列表
 * 
 * 使用 OpenMAIC 成熟的任务管理机制：
 * - 状态机跟踪（queued → running → succeeded/failed）
 * - 失败重试（最多 3 次）
 * - 进度追踪（step + percentage）
 * - 后台静默生成
 */

import { NextRequest, NextResponse, after } from 'next/server';
import { createGenerationJob, getJobsByEntity, readGenerationJob } from '@/lib/server/generation-job-store';
import { getSupabaseClient } from '@/storage/database';
import { registerExecutor, runJobManually } from '@/lib/server/generation-job-scheduler';
import { executeTrainingScenarioJob } from '@/lib/server/training-scenario-job-runner';
import { createLogger } from '@/lib/logger';
import { HeaderUtils } from 'coze-coding-dev-sdk';

const log = createLogger('training/jobs');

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

/**
 * POST /api/training/jobs
 * 创建实训场景生成任务
 */
export async function POST(request: NextRequest) {
  ensureExecutorRegistered();

  try {
    const body = await request.json();
    const {
      topic,
      scenarioType = 'customer_service',
      scenarioTypeDescription,
      userRole = '学员',
      difficulty = 'medium',
      learningObjectives = [],
      duration = 30,
      userId: bodyUserId,
      nickname,
      courseId,
      // 专业标签
      majorTagId,
      majorTagName,
      majorTagPath,
      // 知识库相关参数
      use_knowledge = false,
      book_ids,
    } = body;

    // ⭐ 使用前端传递的 userId（更可靠）
    // 不从 cookie 读取，因为 cookie 可能残留旧账号的 token
    // 前端的 userId 来自 UserContext，会在登录时正确更新
    const userId = bodyUserId;

    log.info('[创建任务] 收到请求', {
      topic,
      scenarioType,
      userRole,
      difficulty,
      use_knowledge,
      book_ids,
      majorTagId,
      majorTagName,
      userId,
      bodyUserId,
    });

    if (!topic) {
      return NextResponse.json(
        { error: '请提供场景主题' },
        { status: 400 }
      );
    }

    // ⭐ 检查是否有正在运行的任务
    const client = getSupabaseClient();
    const { data: runningJobs } = await client
      .from('generation_jobs')
      .select('*')
      .eq('job_type', 'training_scenario')
      .eq('status', 'running')
      .limit(1);
    
    if (runningJobs && runningJobs.length > 0) {
      const runningJob = runningJobs[0];
      return NextResponse.json(
        { 
          error: '已有任务正在执行',
          code: 'TASK_IN_PROGRESS',
          runningJob: {
            id: runningJob.id,
            step: runningJob.step,
            progress: runningJob.progress,
            message: runningJob.message,
          },
          suggestion: '请等待当前任务完成，或刷新页面查看进度'
        },
        { status: 409 }  // Conflict
      );
    }

    // 生成场景 ID
    const scenarioId = `scenario-${Date.now()}`;

    // 提取请求头（用于知识库搜索）
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);

    // 创建任务
    const job = await createGenerationJob({
      type: 'training_scenario',
      entityType: 'training_scenario',
      entityId: scenarioId,
      input: {
        topic,
        scenarioType,
        scenarioTypeDescription,
        userRole,
        difficulty,
        learningObjectives,
        duration,
        userId,  // ⭐ 使用解析后的 userId
        nickname,
        courseId,
        // 专业标签
        majorTagId,
        majorTagName,
        majorTagPath,
        // 知识库参数
        use_knowledge,
        book_ids,
        customHeaders,
      },
      createdBy: userId,
    });

    log.info('[创建任务] 任务已创建', { jobId: job.id, scenarioId, userId });

    // ⭐ 使用 after() 在响应发送后异步执行任务
    // 这是 Next.js 推荐的 fire-and-forget 模式：
    // - 响应立即返回 jobId，前端开始轮询
    // - 任务在后台执行，不阻塞 HTTP 请求
    // - after() 确保任务在请求结束后继续运行
    after(() => {
      runJobManually(job.id).catch((err) => {
        log.error('[创建任务] 后台执行失败', { jobId: job.id, error: err instanceof Error ? err.message : String(err) });
      });
    });

    return NextResponse.json({
      success: true,
      jobId: job.id,
      scenarioId,
      message: '任务已创建，正在后台执行',
    }, { status: 201 });

  } catch (error) {
    log.error('[创建任务失败]', { error });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '创建任务失败' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/training/jobs
 * 查询任务状态
 * 
 * Query params:
 * - jobId: 任务 ID
 * - scenarioId: 场景 ID（查询该场景的所有任务）
 * - status: 状态过滤（逗号分隔）
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const jobId = searchParams.get('jobId');
    const scenarioId = searchParams.get('scenarioId');
    const statusStr = searchParams.get('status');

    // 查询单个任务
    if (jobId) {
      const job = await readGenerationJob(jobId);
      
      if (!job) {
        return NextResponse.json(
          { error: '任务不存在' },
          { status: 404 }
        );
      }

      return NextResponse.json({ job });
    }

    // 查询场景的所有任务
    if (scenarioId) {
      const statusList = statusStr ? statusStr.split(',') as any : undefined;
      const jobs = await getJobsByEntity('training_scenario', scenarioId, statusList);
      
      return NextResponse.json({ jobs });
    }

    return NextResponse.json(
      { error: '请提供 jobId 或 scenarioId' },
      { status: 400 }
    );

  } catch (error) {
    log.error('[查询任务失败]', { error });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '查询任务失败' },
      { status: 500 }
    );
  }
}
