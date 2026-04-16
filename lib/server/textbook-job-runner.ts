import { createLogger } from '@/lib/logger';
import { generateTextbook } from './textbook-generation';
import type { GenerateTextbookInput } from './textbook-generation-types';
import {
  markJobRunning,
  markJobSucceeded,
  markJobFailed,
  updateJobProgress,
  readTextbookGenerationJob,
} from './textbook-job-store';

const log = createLogger('TextbookJob');
const runningJobs = new Map<string, Promise<void>>();

/**
 * 运行教材生成任务
 */
export function runTextbookGenerationJob(
  jobId: string,
  input: GenerateTextbookInput,
  baseUrl: string,
): Promise<void> {
  // 检查是否已有运行中的任务
  const existing = runningJobs.get(jobId);
  if (existing) {
    return existing;
  }

  const jobPromise = (async () => {
    try {
      // 标记为运行中
      await markJobRunning(jobId);

      // 执行生成
      const result = await generateTextbook(input, {
        baseUrl,
        onProgress: async (progress) => {
          await updateJobProgress(jobId, progress);
        },
      });

      // 标记成功
      await markJobSucceeded(jobId, result);
      log.info(`教材生成任务完成: ${jobId}`);

    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      log.error(`教材生成任务失败 ${jobId}:`, error);

      try {
        await markJobFailed(jobId, message);
      } catch (markFailedError) {
        log.error(`标记任务失败状态时出错 ${jobId}:`, markFailedError);
      }
    } finally {
      runningJobs.delete(jobId);
    }
  })();

  runningJobs.set(jobId, jobPromise);
  return jobPromise;
}

/**
 * 获取任务状态
 */
export async function getTextbookJobStatus(jobId: string) {
  const job = await readTextbookGenerationJob(jobId);
  return job;
}
