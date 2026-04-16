import { NextRequest, NextResponse } from 'next/server';
import { after } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { createGenerationJob, createChapterJobs } from '@/lib/server/generation-job-store';
import { initializeExecutors } from '@/lib/server/generation-executors';
import { runJobManually } from '@/lib/server/generation-job-scheduler';

// 确保执行器已初始化
initializeExecutors();

/**
 * POST /api/textbooks/generate-all
 * 一键生成教材所有内容（内容、图片、习题、图谱、互动课堂）
 * 
 * 所有任务都会纳入状态机管理，支持：
 * - 进度追踪
 * - 失败重试
 * - 断点恢复
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { 
      textbookId, 
      options = {
        content: true,
        images: true,
        exercises: true,
        graphs: true,
        classroom: true,
      }
    } = body;
    
    if (!textbookId) {
      return NextResponse.json(
        { error: '缺少教材ID' },
        { status: 400 }
      );
    }
    
    const client_db = getSupabaseClient();
    
    // 获取教材信息
    const { data: textbook, error } = await client_db
      .from('textbooks')
      .select('id, title, status')
      .eq('id', textbookId)
      .single();
    
    if (error || !textbook) {
      return NextResponse.json(
        { error: '教材不存在' },
        { status: 404 }
      );
    }
    
    // 获取所有需要生成的章节
    const { data: chapters, error: chaptersError } = await client_db
      .from('chapters')
      .select('id, title, level, content_status')
      .eq('textbook_id', textbookId)
      .eq('type', 'content')
      .order('order_index');
    
    if (chaptersError) {
      return NextResponse.json(
        { error: '获取章节失败' },
        { status: 500 }
      );
    }
    
    // 筛选需要生成内容的章节（没有内容或状态为 pending/failed）
    const chaptersToGenerate = (chapters || []).filter(ch => 
      ch.content_status === 'pending' || ch.content_status === 'failed'
    );
    
    if (chaptersToGenerate.length === 0) {
      return NextResponse.json({
        success: true,
        message: '所有章节内容已存在',
        jobs: [],
      });
    }
    
    // 创建主任务
    const mainJob = await createGenerationJob({
      type: 'textbook_full',
      entityType: 'textbook',
      entityId: textbookId,
      input: { textbookId, options },
      priority: 10,
    });
    
    // 创建章节任务
    const chapterJobs = await createChapterJobs(
      textbookId,
      chaptersToGenerate.map(ch => ch.id),
      options
    );
    
    // 更新教材状态
    await client_db
      .from('textbooks')
      .update({
        generation_status: 'generating',
        generation_job_id: mainJob.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', textbookId);
    
    // 在后台执行任务
    after(async () => {
      // 依次执行章节内容任务
      const contentJobs = chapterJobs.filter(j => j.job_type === 'chapter_content');
      
      for (const job of contentJobs) {
        try {
          await runJobManually(job.id);
        } catch (err) {
          console.error(`Job ${job.id} failed:`, err);
        }
      }
      
      // 执行其他任务（依赖内容任务完成）
      const otherJobs = chapterJobs.filter(j => j.job_type !== 'chapter_content');
      
      // 并行执行其他任务
      await Promise.allSettled(
        otherJobs.map(job => runJobManually(job.id).catch(console.error))
      );
      
      // 更新主任务状态
      const { updateJobStatus } = await import('@/lib/server/generation-job-store');
      await updateJobStatus(mainJob.id, {
        status: 'succeeded',
        step: 'completed',
        progress: 100,
        message: '教材生成完成',
        completed_at: new Date().toISOString(),
      });
      
      // 更新教材状态
      await client_db
        .from('textbooks')
        .update({
          generation_status: 'ready',
          generation_progress: 100,
          updated_at: new Date().toISOString(),
        })
        .eq('id', textbookId);
    });
    
    return NextResponse.json({
      success: true,
      mainJobId: mainJob.id,
      totalJobs: chapterJobs.length,
      chaptersCount: chaptersToGenerate.length,
      jobs: chapterJobs.map(j => ({
        id: j.id,
        type: j.job_type,
        chapterId: j.entity_id,
        status: j.status,
      })),
      pollUrl: `/api/generation/jobs?id=${mainJob.id}`,
      pollIntervalMs: 3000,
    }, { status: 202 });
    
  } catch (error) {
    console.error('创建生成任务失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '创建失败' },
      { status: 500 }
    );
  }
}
