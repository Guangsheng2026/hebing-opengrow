/**
 * 统一生成任务存储层
 * 
 * 将所有任务状态持久化到数据库，支持：
 * - 任务创建与更新
 * - 状态查询与轮询
 * - 失败恢复
 * - 任务依赖检查
 */

import { nanoid } from 'nanoid';
import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';
import type {
  GenerationJob,
  GenerationJobType,
  JobStatus,
  JobStep,
  JobProgress,
  JobResult,
} from './generation-job-types';
import { GenerationErrorCode, JOB_CONFIG } from './generation-job-types';

const log = createLogger('GenerationJobStore');

// ============ 表名 ============
const JOBS_TABLE = 'generation_jobs';
const LOGS_TABLE = 'generation_job_logs';

// ============ 创建任务 ============

export async function createGenerationJob(params: {
  type: GenerationJobType;
  entityType: 'textbook' | 'chapter' | 'classroom' | 'training_scenario';
  entityId: string;
  input: Record<string, any>;
  dependsOn?: string[];
  priority?: number;
  createdBy?: string;
}): Promise<GenerationJob> {
  const client = getSupabaseClient();
  const jobId = nanoid(10);
  const now = new Date().toISOString();
  
  const config = JOB_CONFIG[params.type];
  
  const job: Omit<GenerationJob, 'id'> & { id: string } = {
    id: jobId,
    job_type: params.type,
    entity_type: params.entityType,
    entity_id: params.entityId,
    status: 'queued',
    step: 'initializing',
    progress: 0,
    message: '任务已加入队列',
    input: params.input,
    retry_count: 0,
    max_retries: config.maxRetries,
    depends_on: params.dependsOn || [],
    created_at: now,
    updated_at: now,
    priority: params.priority ?? config.priority,
    created_by: params.createdBy,
  };
  
  const { data, error } = await client
    .from(JOBS_TABLE)
    .insert(job)
    .select()
    .single();
  
  if (error) {
    log.error('Failed to create job:', error);
    throw new Error(`创建任务失败: ${error.message}`);
  }
  
  // 更新实体状态
  await updateEntityStatus(params.entityType, params.entityId, params.type, 'generating');
  
  log.info(`Created job ${jobId}: ${params.type} for ${params.entityType}:${params.entityId}`);
  return data as GenerationJob;
}

// ============ 读取任务 ============

export async function readGenerationJob(jobId: string): Promise<GenerationJob | null> {
  const client = getSupabaseClient();
  
  const { data, error } = await client
    .from(JOBS_TABLE)
    .select('*')
    .eq('id', jobId)
    .single();
  
  if (error) {
    if (error.code === 'PGRST116') return null; // Not found
    throw error;
  }
  
  return data as GenerationJob;
}

// ============ 按实体查询 ============

export async function getJobsByEntity(
  entityType: 'textbook' | 'chapter' | 'classroom' | 'training_scenario',
  entityId: string,
  status?: JobStatus[]
): Promise<GenerationJob[]> {
  const client = getSupabaseClient();
  
  let query = client
    .from(JOBS_TABLE)
    .select('*')
    .eq('entity_type', entityType)
    .eq('entity_id', entityId)
    .order('created_at', { ascending: false });
  
  if (status && status.length > 0) {
    query = query.in('status', status);
  }
  
  const { data, error } = await query;
  
  if (error) throw error;
  return (data || []) as GenerationJob[];
}

// ============ 获取待执行任务 ============

export async function getNextPendingJob(): Promise<GenerationJob | null> {
  // ⚠️ 此方法已弃用，请使用 claimNextPendingJob 代替（原子操作，防止重复执行）
  return claimNextPendingJob();
}

/**
 * 原子地获取并锁定下一个待执行任务
 * 
 * 借鉴 OpenMAIC 的 CAS（Compare-And-Swap）机制：
 * 先查出 queued/retrying 的 job，再用 WHERE status = 旧值 做原子更新，
 * 只有一条线程能成功从 queued → running，避免同一 job 被多次执行。
 */
export async function claimNextPendingJob(): Promise<GenerationJob | null> {
  const client = getSupabaseClient();

  // Step 1: 查找候选任务（不加锁，只读）
  const { data: candidates, error: queryError } = await client
    .from(JOBS_TABLE)
    .select('*')
    .in('status', ['queued', 'retrying'])
    .order('priority', { ascending: false })
    .order('created_at', { ascending: true })
    .limit(5); // 取前5个候选，逐个尝试 claim

  if (queryError) {
    if (queryError.code === 'PGRST116') return null;
    throw queryError;
  }

  if (!candidates || candidates.length === 0) return null;

  // Step 2: 逐个尝试 CAS 锁定
  for (const candidate of candidates) {
    const job = candidate as GenerationJob;

    // 检查依赖
    if (job.depends_on && job.depends_on.length > 0) {
      const depsSatisfied = await checkDependencies(job.depends_on);
      if (!depsSatisfied) continue; // 依赖未满足，跳过
    }

    // ⭐ CAS 原子操作：只有 status 仍为 queued/retrying 时才能更新为 running
    const { data: updated, error: updateError } = await client
      .from(JOBS_TABLE)
      .update({
        status: 'running',
        step: 'initializing',
        progress: 0,
        message: '任务开始执行',
        started_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', job.id)
      .in('status', ['queued', 'retrying']) // ⭐ CAS 核心：只更新状态没变的
      .select()
      .single();

    if (updateError) {
      // PGRST116 = 没有匹配行（被其他线程抢走了），跳过
      if (updateError.code === 'PGRST116') {
        log.info(`[claimNextPendingJob] Job ${job.id} 已被其他线程抢占，跳过`);
        continue;
      }
      log.warn(`[claimNextPendingJob] Job ${job.id} 更新失败`, { error: updateError });
      continue;
    }

    if (updated) {
      // CAS 成功，更新关联实体状态
      await updateEntityStatus(job.entity_type, job.entity_id, job.job_type, 'generating');
      log.info(`[claimNextPendingJob] 成功锁定 Job ${job.id}`);
      return { ...job, status: 'running', step: 'initializing', progress: 0, message: '任务开始执行' };
    }
  }

  return null; // 所有候选都被抢走了
}

// ============ 更新任务状态 ============

export async function updateJobStatus(
  jobId: string,
  update: Partial<Pick<GenerationJob, 'status' | 'step' | 'progress' | 'message' | 'result' | 'error' | 'error_code' | 'retry_count' | 'started_at' | 'completed_at'>>
): Promise<GenerationJob> {
  const client = getSupabaseClient();
  
  const { data, error } = await client
    .from(JOBS_TABLE)
    .update({
      ...update,
      updated_at: new Date().toISOString(),
    })
    .eq('id', jobId)
    .select()
    .single();
  
  if (error) {
    log.error(`Failed to update job ${jobId}:`, error);
    throw error;
  }
  
  return data as GenerationJob;
}

// ============ 标记任务开始 ============

export async function markJobRunning(jobId: string): Promise<GenerationJob> {
  const job = await readGenerationJob(jobId);
  if (!job) throw new Error(`任务不存在: ${jobId}`);

  // ⭐ 幂等性：如果已经是 running，直接返回（被 claimNextPendingJob 提前标记了）
  if (job.status === 'running') {
    log.info(`[markJobRunning] Job ${jobId} 已是 running 状态，跳过`);
    return job;
  }

  // ⭐ 安全检查：只允许从 queued/retrying 转为 running
  if (job.status !== 'queued' && job.status !== 'retrying') {
    throw new Error(`任务状态不正确: ${job.status}，无法标记为 running`);
  }

  const updated = await updateJobStatus(jobId, {
    status: 'running',
    started_at: new Date().toISOString(),
    message: '任务开始执行',
  });

  await updateEntityStatus(job.entity_type, job.entity_id, job.job_type, 'generating');

  return updated;
}

// ============ 更新进度 ============

export async function updateJobProgress(
  jobId: string,
  progress: JobProgress
): Promise<GenerationJob> {
  return updateJobStatus(jobId, {
    step: progress.step,
    progress: progress.progress,
    message: progress.message,
  });
}

// ============ 标记成功 ============

export async function markJobSucceeded(
  jobId: string,
  result: Record<string, any>
): Promise<GenerationJob> {
  const job = await readGenerationJob(jobId);
  if (!job) throw new Error(`任务不存在: ${jobId}`);
  
  const updated = await updateJobStatus(jobId, {
    status: 'succeeded',
    step: 'completed',
    progress: 100,
    message: '任务完成',
    result,
    completed_at: new Date().toISOString(),
  });
  
  await updateEntityStatus(job.entity_type, job.entity_id, job.job_type, 'ready');
  
  log.info(`Job ${jobId} succeeded: ${job.job_type}`);
  return updated;
}

// ============ 标记失败 ============

export async function markJobFailed(
  jobId: string,
  errorCode: GenerationErrorCode,
  errorMessage: string
): Promise<GenerationJob> {
  const job = await readGenerationJob(jobId);
  if (!job) throw new Error(`任务不存在: ${jobId}`);
  
  const { isRetryableError } = await import('./generation-job-types');
  const canRetry = isRetryableError(errorCode) && job.retry_count < job.max_retries;
  
  const updated = await updateJobStatus(jobId, {
    status: canRetry ? 'retrying' : 'failed',
    error: errorMessage,
    error_code: errorCode,
    retry_count: canRetry ? job.retry_count + 1 : job.retry_count,
    message: canRetry ? `任务失败，准备重试 (${job.retry_count + 1}/${job.max_retries})` : '任务失败',
    ...(canRetry ? {} : { completed_at: new Date().toISOString() as any }),
  });
  
  await updateEntityStatus(job.entity_type, job.entity_id, job.job_type, 'failed');
  
  log.error(`Job ${jobId} failed: ${errorMessage}`);
  return updated;
}

// ============ 取消任务 ============

export async function cancelJob(jobId: string): Promise<GenerationJob> {
  const job = await readGenerationJob(jobId);
  if (!job) throw new Error(`任务不存在: ${jobId}`);
  
  if (job.status === 'succeeded' || job.status === 'cancelled') {
    throw new Error(`无法取消已${job.status === 'succeeded' ? '完成' : '取消'}的任务`);
  }
  
  const updated = await updateJobStatus(jobId, {
    status: 'cancelled',
    completed_at: new Date().toISOString(),
    message: '任务已取消',
  });
  
  await updateEntityStatus(job.entity_type, job.entity_id, job.job_type, 'pending');
  
  return updated;
}

// ============ 重试任务 ============

export async function retryJob(jobId: string): Promise<GenerationJob> {
  const job = await readGenerationJob(jobId);
  if (!job) throw new Error(`任务不存在: ${jobId}`);
  
  if (job.status !== 'failed' && job.status !== 'cancelled') {
    throw new Error('只能重试失败或已取消的任务');
  }
  
  const updated = await updateJobStatus(jobId, {
    status: 'queued',
    step: 'initializing',
    progress: 0,
    message: '任务已重新加入队列',
    error: undefined,
    error_code: undefined,
    retry_count: 0,
  });
  
  await updateEntityStatus(job.entity_type, job.entity_id, job.job_type, 'generating');
  
  return updated;
}

// ============ 检查依赖 ============

async function checkDependencies(dependsOn: string[]): Promise<boolean> {
  const client = getSupabaseClient();
  
  const { data, error } = await client
    .from(JOBS_TABLE)
    .select('id, status')
    .in('id', dependsOn);
  
  if (error) throw error;
  
  // 所有依赖任务都必须成功
  return dependsOn.every(depId => 
    data?.some(job => job.id === depId && job.status === 'succeeded')
  );
}

// ============ 更新实体状态 ============

async function updateEntityStatus(
  entityType: 'textbook' | 'chapter' | 'classroom' | 'training_scenario',
  entityId: string,
  jobType: GenerationJobType,
  status: 'pending' | 'generating' | 'ready' | 'failed'
): Promise<void> {
  const client = getSupabaseClient();
  const { ENTITY_STATUS_FIELD } = await import('./generation-job-types');
  
  const fieldMap = ENTITY_STATUS_FIELD[entityType];
  if (!fieldMap) return;
  
  const field = fieldMap[jobType];
  if (!field) return;
  
  const tableName = entityType === 'textbook' ? 'textbooks' : 
                    entityType === 'chapter' ? 'chapters' : 
                    entityType === 'training_scenario' ? 'training_scenarios' : 'classrooms';
  
  const { error } = await client
    .from(tableName)
    .update({ [field]: status, updated_at: new Date().toISOString() })
    .eq('id', entityId);
  
  if (error) {
    log.warn(`Failed to update entity status: ${entityType}:${entityId}.${field}`, error);
  }
}

// ============ 写入日志 ============

export async function writeJobLog(
  jobId: string,
  level: 'info' | 'warn' | 'error',
  message: string,
  metadata?: Record<string, any>
): Promise<void> {
  const client = getSupabaseClient();
  
  await client.from(LOGS_TABLE).insert({
    job_id: jobId,
    level,
    message,
    metadata,
    created_at: new Date().toISOString(),
  });
}

// ============ 恢复中断任务 ============

export async function recoverInterruptedJobs(): Promise<void> {
  const client = getSupabaseClient();
  
  // 查找所有 running 状态超过 1 小时的任务
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  
  const { data: staleJobs, error } = await client
    .from(JOBS_TABLE)
    .select('*')
    .eq('status', 'running')
    .lt('updated_at', oneHourAgo);
  
  if (error) {
    log.error('Failed to find stale jobs:', error);
    return;
  }
  
  if (!staleJobs || staleJobs.length === 0) return;
  
  log.info(`Found ${staleJobs.length} stale jobs to recover`);
  
  for (const job of staleJobs) {
    await updateJobStatus(job.id, {
      status: 'queued',
      message: '任务恢复：服务重启后自动恢复',
    });
    
    log.info(`Recovered job ${job.id}`);
  }
}

// ============ 批量创建章节任务 ============

export async function createChapterJobs(
  textbookId: string,
  chapterIds: string[],
  options: {
    content?: boolean;
    images?: boolean;
    exercises?: boolean;
    graphs?: boolean;
    classroom?: boolean;
  }
): Promise<GenerationJob[]> {
  const jobs: GenerationJob[] = [];
  
  for (const chapterId of chapterIds) {
    // 内容任务
    if (options.content) {
      const job = await createGenerationJob({
        type: 'chapter_content',
        entityType: 'chapter',
        entityId: chapterId,
        input: { textbookId, chapterId },
      });
      jobs.push(job);
    }
  }
  
  // 图片、习题、图谱任务依赖内容任务完成
  const contentJobIds = jobs.filter(j => j.job_type === 'chapter_content').map(j => j.id);
  
  for (const chapterId of chapterIds) {
    const contentJobId = contentJobIds.find(id => {
      const job = jobs.find(j => j.id === id);
      return job?.input.chapterId === chapterId;
    });
    
    if (options.images && contentJobId) {
      const job = await createGenerationJob({
        type: 'chapter_images',
        entityType: 'chapter',
        entityId: chapterId,
        input: { textbookId, chapterId },
        dependsOn: [contentJobId],
      });
      jobs.push(job);
    }
    
    if (options.exercises && contentJobId) {
      const job = await createGenerationJob({
        type: 'chapter_exercises',
        entityType: 'chapter',
        entityId: chapterId,
        input: { textbookId, chapterId },
        dependsOn: [contentJobId],
      });
      jobs.push(job);
    }
    
    if (options.graphs && contentJobId) {
      const job = await createGenerationJob({
        type: 'chapter_graphs',
        entityType: 'chapter',
        entityId: chapterId,
        input: { textbookId, chapterId },
        dependsOn: [contentJobId],
      });
      jobs.push(job);
    }
    
    if (options.classroom && contentJobId) {
      const job = await createGenerationJob({
        type: 'chapter_classroom',
        entityType: 'chapter',
        entityId: chapterId,
        input: { textbookId, chapterId },
        dependsOn: [contentJobId],
      });
      jobs.push(job);
    }
  }
  
  return jobs;
}
