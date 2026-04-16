import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

// 获取任务状态和日志
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const jobId = searchParams.get('job_id');
    const entityId = searchParams.get('entity_id');
    const status = searchParams.get('status');
    const limit = parseInt(searchParams.get('limit') || '20');

    const client = getSupabaseClient();

    // 查询单个任务
    if (jobId) {
      const { data: job, error } = await client
        .from('generation_jobs')
        .select('*')
        .eq('id', jobId)
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      // 查询任务日志
      const { data: logs } = await client
        .from('generation_job_logs')
        .select('*')
        .eq('job_id', jobId)
        .order('created_at', { ascending: true });

      return NextResponse.json({
        job,
        logs: logs || [],
      });
    }

    // 查询任务列表
    let query = client
      .from('generation_jobs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (entityId) {
      query = query.eq('entity_id', entityId);
    }

    if (status) {
      query = query.eq('status', status);
    }

    const { data: jobs, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // 统计任务状态
    const stats = {
      total: jobs?.length || 0,
      queued: jobs?.filter(j => j.status === 'queued').length || 0,
      running: jobs?.filter(j => j.status === 'running').length || 0,
      succeeded: jobs?.filter(j => j.status === 'succeeded').length || 0,
      failed: jobs?.filter(j => j.status === 'failed').length || 0,
    };

    return NextResponse.json({
      jobs: jobs || [],
      stats,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
