/**
 * 专业建设异步任务 API
 * 
 * 支持后台静默生成培养目标、映射矩阵等
 */

import { NextRequest, NextResponse } from 'next/server';
import { majorGenerationJobService } from '@/lib/major/job-service';
import { majorService } from '@/lib/major/services';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

// POST /api/majors/[id]/jobs - 创建异步任务
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 验证专业归属
    const major = await majorService.getById(id);
    if (!major) {
      return NextResponse.json({ error: '专业不存在' }, { status: 404 });
    }
    
    if (auth.userType !== 'platform_admin' && major.tenant_id !== auth.tenantId) {
      return NextResponse.json({ error: '无权访问' }, { status: 403 });
    }

    const body = await request.json();
    const { jobType, inputData } = body;

    if (!jobType) {
      return NextResponse.json({ error: '请指定任务类型' }, { status: 400 });
    }

    // 创建任务
    const jobId = await majorGenerationJobService.createJob({
      majorId: id,
      tenantId: auth.tenantId,
      userId: auth.userId,
      jobType,
      inputData,
    });

    return NextResponse.json({ 
      jobId,
      message: '任务已创建，正在后台执行',
    }, { status: 201 });
  } catch (error) {
    console.error('创建任务失败:', error);
    return NextResponse.json({ error: '创建任务失败' }, { status: 500 });
  }
}

// GET /api/majors/[id]/jobs - 获取任务列表
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 验证专业归属
    const major = await majorService.getById(id);
    if (!major) {
      return NextResponse.json({ error: '专业不存在' }, { status: 404 });
    }
    
    if (auth.userType !== 'platform_admin' && major.tenant_id !== auth.tenantId) {
      return NextResponse.json({ error: '无权访问' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const jobId = searchParams.get('jobId');
    
    // 如果指定了jobId，返回单个任务状态
    if (jobId) {
      const job = await majorGenerationJobService.getJobStatus(jobId);
      
      if (!job) {
        return NextResponse.json({ error: '任务不存在' }, { status: 404 });
      }
      
      return NextResponse.json({ job });
    }
    
    // 否则返回任务列表
    const jobs = await majorGenerationJobService.listJobsByMajor(id);
    
    return NextResponse.json({ jobs });
  } catch (error) {
    console.error('获取任务状态失败:', error);
    return NextResponse.json({ error: '获取任务状态失败' }, { status: 500 });
  }
}
