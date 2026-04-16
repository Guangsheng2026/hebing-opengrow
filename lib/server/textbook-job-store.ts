import { promises as fs } from 'fs';
import path from 'path';
import { nanoid } from 'nanoid';
import type {
  TextbookGenerationJob,
  TextbookGenerationJobStatus,
  TextbookGenerationProgress,
  TextbookGenerationStep,
  GenerateTextbookInput,
  GenerateTextbookResult,
} from './textbook-generation-types';

// Job 存储目录
const TEXTBOOK_JOBS_DIR = '/tmp/textbook-jobs';

// 确保目录存在
async function ensureJobsDir(): Promise<void> {
  try {
    await fs.mkdir(TEXTBOOK_JOBS_DIR, { recursive: true });
  } catch {
    // 忽略已存在错误
  }
}

// 原子写入JSON文件
async function writeJsonFileAtomic(filePath: string, data: unknown): Promise<void> {
  const tempPath = `${filePath}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf-8');
  await fs.rename(tempPath, filePath);
}

function jobFilePath(jobId: string): string {
  return path.join(TEXTBOOK_JOBS_DIR, `${jobId}.json`);
}

function buildInputSummary(input: GenerateTextbookInput): TextbookGenerationJob['inputSummary'] {
  return {
    textbookId: input.textbookId,
    generateOutline: input.generateOutline ?? false,
    generateImages: input.generateImages ?? false,
    generateExercises: input.generateExercises ?? false,
  };
}

// 简单的 per-job 互斥锁
const jobLocks = new Map<string, Promise<void>>();

async function withJobLock<T>(jobId: string, fn: () => Promise<T>): Promise<T> {
  const prev = jobLocks.get(jobId) ?? Promise.resolve();
  let resolve: () => void;
  const next = new Promise<void>((r) => {
    resolve = r;
  });
  jobLocks.set(jobId, next);
  try {
    await prev;
    return await fn();
  } finally {
    resolve!();
    if (jobLocks.get(jobId) === next) jobLocks.delete(jobId);
  }
}

// 过期检测
const STALE_JOB_TIMEOUT_MS = 60 * 60 * 1000; // 60 minutes

function markStaleIfNeeded(job: TextbookGenerationJob): TextbookGenerationJob {
  if (job.status !== 'running') return job;
  const updatedAt = new Date(job.updatedAt).getTime();
  if (Date.now() - updatedAt > STALE_JOB_TIMEOUT_MS) {
    return {
      ...job,
      status: 'failed',
      step: 'failed',
      message: '任务超时（超过60分钟无更新）',
      error: 'Stale job: process may have restarted during generation',
      completedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }
  return job;
}

export function isValidJobId(jobId: string): boolean {
  return /^[a-zA-Z0-9_-]+$/.test(jobId);
}

// 创建任务
export async function createTextbookGenerationJob(
  input: GenerateTextbookInput,
): Promise<TextbookGenerationJob> {
  await ensureJobsDir();
  const jobId = nanoid(10);
  const now = new Date().toISOString();
  
  const job: TextbookGenerationJob = {
    id: jobId,
    textbookId: input.textbookId,
    status: 'queued',
    step: 'queued',
    progress: 0,
    message: '教材生成任务已加入队列',
    createdAt: now,
    updatedAt: now,
    inputSummary: buildInputSummary(input),
    chapterIndex: 0,
    totalChapters: 0,
  };

  await writeJsonFileAtomic(jobFilePath(jobId), job);
  return job;
}

// 读取任务
export async function readTextbookGenerationJob(
  jobId: string,
): Promise<TextbookGenerationJob | null> {
  try {
    const content = await fs.readFile(jobFilePath(jobId), 'utf-8');
    const job = JSON.parse(content) as TextbookGenerationJob;
    return markStaleIfNeeded(job);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

// 更新任务
export async function updateTextbookGenerationJob(
  jobId: string,
  patch: Partial<TextbookGenerationJob>,
): Promise<TextbookGenerationJob> {
  return withJobLock(jobId, async () => {
    const existing = await readTextbookGenerationJob(jobId);
    if (!existing) {
      throw new Error(`任务不存在: ${jobId}`);
    }

    const updated: TextbookGenerationJob = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };

    await writeJsonFileAtomic(jobFilePath(jobId), updated);
    return updated;
  });
}

// 标记为运行中
export async function markJobRunning(jobId: string): Promise<TextbookGenerationJob> {
  return withJobLock(jobId, async () => {
    const existing = await readTextbookGenerationJob(jobId);
    if (!existing) {
      throw new Error(`任务不存在: ${jobId}`);
    }

    const updated: TextbookGenerationJob = {
      ...existing,
      status: 'running',
      startedAt: existing.startedAt || new Date().toISOString(),
      message: '教材生成已开始',
      updatedAt: new Date().toISOString(),
    };

    await writeJsonFileAtomic(jobFilePath(jobId), updated);
    return updated;
  });
}

// 更新进度
export async function updateJobProgress(
  jobId: string,
  progress: TextbookGenerationProgress,
): Promise<TextbookGenerationJob> {
  return updateTextbookGenerationJob(jobId, {
    status: 'running',
    step: progress.step,
    progress: progress.progress,
    message: progress.message,
    chapterIndex: progress.chapterIndex,
    totalChapters: progress.totalChapters,
    currentChapterTitle: progress.currentChapterTitle,
  });
}

// 标记为成功
export async function markJobSucceeded(
  jobId: string,
  result: GenerateTextbookResult,
): Promise<TextbookGenerationJob> {
  return updateTextbookGenerationJob(jobId, {
    status: 'succeeded',
    step: 'completed',
    progress: 100,
    message: '教材生成完成',
    completedAt: new Date().toISOString(),
    result: {
      textbookId: result.id,
      title: result.title,
      chaptersCount: result.chaptersCount,
      pagesCount: result.pagesCount,
      exercisesCount: result.exercisesCount,
    },
  });
}

// 标记为失败
export async function markJobFailed(
  jobId: string,
  error: string,
): Promise<TextbookGenerationJob> {
  return updateTextbookGenerationJob(jobId, {
    status: 'failed',
    step: 'failed',
    message: '教材生成失败',
    completedAt: new Date().toISOString(),
    error,
  });
}
