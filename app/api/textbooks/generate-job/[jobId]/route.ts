import { type NextRequest, NextResponse } from 'next/server';
import { readTextbookGenerationJob, isValidJobId } from '@/lib/server/textbook-job-store';

/**
 * GET /api/textbooks/generate-job/[jobId]
 * 查询教材生成任务状态
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  try {
    const { jobId } = await params;

    if (!jobId || !isValidJobId(jobId)) {
      return NextResponse.json(
        { error: '无效的任务ID' },
        { status: 400 }
      );
    }

    const job = await readTextbookGenerationJob(jobId);

    if (!job) {
      return NextResponse.json(
        { error: '任务不存在' },
        { status: 404 }
      );
    }

    return NextResponse.json(job);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '查询失败' },
      { status: 500 }
    );
  }
}
