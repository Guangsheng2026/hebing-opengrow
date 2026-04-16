import { NextRequest, NextResponse } from 'next/server';
import { after } from 'next/server';
import { nanoid } from 'nanoid';
import {
  createGenerationJob,
  getJobsByEntity,
  readGenerationJob,
} from '@/lib/server/generation-job-store';
import { runJobManually } from '@/lib/server/generation-job-scheduler';
import type { GenerationJobType } from '@/lib/server/generation-job-types';

/**
 * POST /api/generation/jobs
 * 创建生成任务
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { 
      type, 
      entityType, 
      entityId, 
      input, 
      dependsOn,
      priority 
    } = body;
    
    if (!type || !entityType || !entityId) {
      return NextResponse.json(
        { error: '缺少必要参数: type, entityType, entityId' },
        { status: 400 }
      );
    }
    
    // 创建任务
    const job = await createGenerationJob({
      type: type as GenerationJobType,
      entityType,
      entityId,
      input: input || {},
      dependsOn,
      priority,
    });
    
    // 在后台执行任务（使用 after 确保响应先返回）
    after(() => runJobManually(job.id).catch(console.error));
    
    return NextResponse.json({
      success: true,
      job: {
        id: job.id,
        type: job.job_type,
        status: job.status,
        message: job.message,
        createdAt: job.created_at,
      },
    }, { status: 202 });
    
  } catch (error) {
    console.error('创建任务失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '创建失败' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/generation/jobs
 * 查询任务列表
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const jobId = searchParams.get('id');
    const entityType = searchParams.get('entityType');
    const entityId = searchParams.get('entityId');
    const status = searchParams.get('status');
    
    // 查询单个任务
    if (jobId) {
      const job = await readGenerationJob(jobId);
      if (!job) {
        return NextResponse.json({ error: '任务不存在' }, { status: 404 });
      }
      return NextResponse.json({ success: true, job });
    }
    
    // 按实体查询
    if (entityType && entityId) {
      const statusList = status ? status.split(',') as any : undefined;
      const jobs = await getJobsByEntity(entityType as any, entityId, statusList);
      return NextResponse.json({ success: true, jobs });
    }
    
    return NextResponse.json(
      { error: '请提供 jobId 或 entityType + entityId' },
      { status: 400 }
    );
    
  } catch (error) {
    console.error('查询任务失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '查询失败' },
      { status: 500 }
    );
  }
}
