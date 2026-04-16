/**
 * POST /api/training/evaluation
 * 
 * 保存任务评估结果
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';

const log = createLogger('training/evaluation');

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      sessionId,
      scenarioId,
      taskId,
      isCompleted,
      score,
      feedback,
      strengths,
      improvements,
      dimensionScores,
    } = body;

    if (!sessionId || !scenarioId || !taskId) {
      return NextResponse.json(
        { error: '缺少必要参数' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // 检查是否已有评估记录
    const { data: existing } = await client
      .from('training_evaluations')
      .select('id')
      .eq('session_id', sessionId)
      .eq('task_id', taskId)
      .single();

    if (existing) {
      // 更新现有记录
      const { error } = await client
        .from('training_evaluations')
        .update({
          is_completed: isCompleted,
          score,
          feedback,
          strengths,
          improvements,
          dimension_scores: dimensionScores,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id);

      if (error) {
        log.error('[更新评估结果失败]', { error });
        return NextResponse.json({ error: '更新失败' }, { status: 500 });
      }

      log.info('[评估结果已更新]', { sessionId, taskId, score });
      return NextResponse.json({ success: true, id: existing.id });
    }

    // 创建新记录
    const { data, error } = await client
      .from('training_evaluations')
      .insert({
        session_id: sessionId,
        scenario_id: scenarioId,
        task_id: taskId,
        is_completed: isCompleted,
        score,
        feedback,
        strengths,
        improvements,
        dimension_scores: dimensionScores,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    if (error) {
      log.error('[保存评估结果失败]', { error });
      return NextResponse.json({ error: '保存失败' }, { status: 500 });
    }

    log.info('[评估结果已保存]', { sessionId, taskId, score, id: data.id });
    return NextResponse.json({ success: true, id: data.id });
  } catch (error) {
    log.error('[保存评估结果异常]', { error });
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/training/evaluation
 * 
 * 获取评估结果
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId');
    const taskId = searchParams.get('taskId');

    if (!sessionId) {
      return NextResponse.json(
        { error: '缺少 sessionId' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    let query = client
      .from('training_evaluations')
      .select('*')
      .eq('session_id', sessionId);

    if (taskId) {
      query = query.eq('task_id', taskId);
    }

    const { data, error } = await query.order('created_at', { ascending: true });

    if (error) {
      log.error('[查询评估结果失败]', { error });
      return NextResponse.json({ error: '查询失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    log.error('[查询评估结果异常]', { error });
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}
