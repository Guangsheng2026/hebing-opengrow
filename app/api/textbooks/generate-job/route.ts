import { after, type NextRequest } from 'next/server';
import { nanoid } from 'nanoid';
import { apiError, apiSuccess } from '@/lib/server/api-response';
import { createTextbookGenerationJob } from '@/lib/server/textbook-job-store';
import { runTextbookGenerationJob } from '@/lib/server/textbook-job-runner';
import type { GenerateTextbookInput } from '@/lib/server/textbook-generation-types';

export const maxDuration = 60;

/**
 * POST /api/textbooks/generate-job
 * 创建教材生成任务
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as Partial<GenerateTextbookInput>;
    
    if (!body.textbookId) {
      return apiError('MISSING_REQUIRED_FIELD', 400, '缺少教材ID');
    }

    const input: GenerateTextbookInput = {
      textbookId: body.textbookId,
      generateOutline: body.generateOutline ?? false,
      generateImages: body.generateImages ?? false,
      generateExercises: body.generateExercises ?? false,
      enableWebSearch: body.enableWebSearch ?? false,
    };

    // 构建请求来源
    const protocol = req.headers.get('x-forwarded-proto') || 'https';
    const host = req.headers.get('host') || 'localhost:5000';
    const baseUrl = `${protocol}://${host}`;

    // 创建任务
    const jobId = nanoid(10);
    const job = await createTextbookGenerationJob(input);
    
    // 轮询 URL
    const pollUrl = `${baseUrl}/api/textbooks/generate-job/${jobId}`;

    // 在响应完成后异步执行任务
    after(() => runTextbookGenerationJob(jobId, input, baseUrl));

    return apiSuccess(
      {
        jobId,
        status: job.status,
        step: job.step,
        message: job.message,
        pollUrl,
        pollIntervalMs: 3000,
      },
      202,
    );
  } catch (error) {
    return apiError(
      'INTERNAL_ERROR',
      500,
      '创建教材生成任务失败',
      error instanceof Error ? error.message : 'Unknown error',
    );
  }
}
