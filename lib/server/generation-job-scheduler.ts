/**
 * 统一生成任务调度器
 * 
 * 核心功能：
 * 1. 轮询待执行任务
 * 2. 执行任务并更新状态
 * 3. 支持依赖检查和并行执行
 * 4. 失败重试机制
 */

import { createLogger } from '@/lib/logger';
import type { GenerationJob, GenerationJobType, JobProgress, JobResult } from './generation-job-types';
import {
  claimNextPendingJob,
  markJobRunning,
  updateJobProgress,
  markJobSucceeded,
  markJobFailed,
  readGenerationJob,
  recoverInterruptedJobs,
} from './generation-job-store';
import { GenerationErrorCode } from './generation-job-types';

const log = createLogger('JobScheduler');

// ============ 任务执行器注册 ============

type JobExecutor = (
  job: GenerationJob,
  context: {
    baseUrl: string;
    onProgress: (progress: JobProgress) => Promise<void>;
    signal?: AbortSignal;
  }
) => Promise<JobResult>;

const executors = new Map<GenerationJobType, JobExecutor>();

// 注册执行器
export function registerExecutor(type: GenerationJobType, executor: JobExecutor) {
  executors.set(type, executor);
  log.info(`Registered executor for: ${type}`);
}

// ============ 调度器类 ============

export class GenerationJobScheduler {
  private running = false;
  private pollInterval: number;
  private maxConcurrent: number;
  private activeJobs = new Map<string, Promise<void>>();
  private abortControllers = new Map<string, AbortController>();
  
  constructor(config?: {
    pollInterval?: number;
    maxConcurrent?: number;
  }) {
    this.pollInterval = config?.pollInterval ?? 3000;
    this.maxConcurrent = config?.maxConcurrent ?? 3;
  }
  
  /**
   * 启动调度器
   */
  async start() {
    if (this.running) return;
    this.running = true;
    
    log.info('Job scheduler started');
    
    // 先恢复中断的任务
    await recoverInterruptedJobs();
    
    // 开始轮询
    this.poll();
  }
  
  /**
   * 停止调度器
   */
  async stop() {
    this.running = false;
    
    // 取消所有活跃任务
    for (const [jobId, controller] of this.abortControllers) {
      controller.abort();
    }
    
    // 等待所有任务完成
    await Promise.all(this.activeJobs.values());
    
    log.info('Job scheduler stopped');
  }
  
  /**
   * 轮询任务
   */
  private async poll() {
    while (this.running) {
      try {
        // 检查是否有空闲槽位
        if (this.activeJobs.size < this.maxConcurrent) {
          // ⭐ 使用原子 claim：获取并锁定，不会被重复执行
          const job = await claimNextPendingJob();
          
          if (job) {
            this.executeJob(job);
          }
        }
        
        // 等待下一轮
        await this.sleep(this.pollInterval);
      } catch (error) {
        log.error('Poll error:', error);
        await this.sleep(5000); // 错误后等待更长时间
      }
    }
  }
  
  /**
   * 执行单个任务
   * 
   * 借鉴 OpenMAIC 的设计：
   * - claim 阶段已在 claimNextPendingJob 中完成（原子 CAS）
   * - 执行阶段只需要调用 executor
   * - 失败时写入数据库，重试由 store 层管理
   */
  private async executeJob(job: GenerationJob) {
    const jobId = job.id;
    const controller = new AbortController();
    this.abortControllers.set(jobId, controller);
    
    const jobPromise = (async () => {
      try {
        // ⭐ job 已经在 claimNextPendingJob 中标记为 running，不需要再 markJobRunning
        
        // 获取执行器
        const executor = executors.get(job.job_type);
        if (!executor) {
          throw new Error(`No executor registered for: ${job.job_type}`);
        }
        
        // 构建基础 URL
        const baseUrl = process.env.COZE_PROJECT_DOMAIN_DEFAULT 
          ? `https://${process.env.COZE_PROJECT_DOMAIN_DEFAULT}`
          : 'http://localhost:5000';
        
        // 进度回调（异步写入，不阻塞主流程）
        const onProgress = async (progress: JobProgress) => {
          updateJobProgress(jobId, progress).catch((err) => {
            log.warn(`[executeJob] updateJobProgress 失败: ${err.message}`);
          });
        };
        
        // 执行任务
        const result = await executor(job, {
          baseUrl,
          onProgress,
          signal: controller.signal,
        });
        
        // 处理结果
        if (result.success) {
          await markJobSucceeded(jobId, result.data || {});
        } else {
          await markJobFailed(
            jobId,
            result.error?.code || GenerationErrorCode.INTERNAL_ERROR,
            result.error?.message || 'Unknown error'
          );
        }
        
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        log.error(`Job ${jobId} failed:`, error);
        
        await markJobFailed(
          jobId,
          GenerationErrorCode.INTERNAL_ERROR,
          message
        );
      } finally {
        this.activeJobs.delete(jobId);
        this.abortControllers.delete(jobId);
      }
    })();
    
    this.activeJobs.set(jobId, jobPromise);
  }
  
  /**
   * 取消任务
   */
  async cancelJob(jobId: string) {
    const controller = this.abortControllers.get(jobId);
    if (controller) {
      controller.abort();
    }
  }
  
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// ============ 单例调度器 ============

let schedulerInstance: GenerationJobScheduler | null = null;

export function getScheduler(): GenerationJobScheduler {
  if (!schedulerInstance) {
    schedulerInstance = new GenerationJobScheduler();
  }
  return schedulerInstance;
}

export async function startScheduler() {
  const scheduler = getScheduler();
  await scheduler.start();
  return scheduler;
}

export async function stopScheduler() {
  if (schedulerInstance) {
    await schedulerInstance.stop();
  }
}

// ============ 手动执行任务（用于 API 调用）============

// ⭐ 防重入锁：记录正在手动执行的 job，避免同一 job 被重复触发
const manuallyRunningJobs = new Set<string>();

export async function runJobManually(jobId: string): Promise<void> {
  // ⭐ 防重入检查
  if (manuallyRunningJobs.has(jobId)) {
    log.warn(`[runJobManually] Job ${jobId} 已在执行中，跳过重复触发`);
    return;
  }
  manuallyRunningJobs.add(jobId);

  try {
    const job = await readGenerationJob(jobId);
    if (!job) {
      throw new Error(`任务不存在: ${jobId}`);
    }

    // ⭐ 幂等性：如果已是 running 状态，说明已被其他路径执行，跳过
    if (job.status === 'running') {
      log.info(`[runJobManually] Job ${jobId} 已在运行中，跳过`);
      return;
    }

    if (job.status !== 'queued' && job.status !== 'retrying') {
      throw new Error(`任务状态不正确: ${job.status}`);
    }

    // 获取执行器
    const executor = executors.get(job.job_type);
    if (!executor) {
      throw new Error(`No executor registered for: ${job.job_type}`);
    }

    // ⭐ CAS 标记为 running（原子操作，防止并发）
    await markJobRunning(jobId);

    const baseUrl = process.env.COZE_PROJECT_DOMAIN_DEFAULT 
      ? `https://${process.env.COZE_PROJECT_DOMAIN_DEFAULT}`
      : 'http://localhost:5000';
    
    const result = await executor(job, {
      baseUrl,
      onProgress: async (progress) => {
        // ⭐ 异步更新进度，不阻塞主流程
        updateJobProgress(jobId, progress).catch((err) => {
          log.warn(`[runJobManually] updateJobProgress 失败: ${err.message}`);
        });
      },
    });
    
    if (result.success) {
      await markJobSucceeded(jobId, result.data || {});
    } else {
      await markJobFailed(
        jobId,
        result.error?.code || GenerationErrorCode.INTERNAL_ERROR,
        result.error?.message || 'Unknown error'
      );
    }
    
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await markJobFailed(jobId, GenerationErrorCode.INTERNAL_ERROR, message);
    throw error;
  } finally {
    manuallyRunningJobs.delete(jobId);
  }
}
