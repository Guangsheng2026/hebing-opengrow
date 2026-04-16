/**
 * GET /api/training/session
 * POST /api/training/session
 * 
 * 获取或创建实训会话
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

export const dynamic = 'force-dynamic';

/**
 * GET - 获取会话
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId');
    const scenarioId = searchParams.get('scenarioId');
    const studentId = searchParams.get('studentId');

    const supabase = getSupabaseClient();

    if (sessionId) {
      // 获取指定会话
      const { data, error } = await supabase
        .from('main_training_sessions')
        .select('*')
        .eq('id', sessionId)
        .single();

      if (error) {
        return NextResponse.json({ error: '会话不存在' }, { status: 404 });
      }

      return NextResponse.json({ success: true, session: data });
    }

    if (scenarioId && studentId) {
      // 查找学生的会话
      const { data, error } = await supabase
        .from('main_training_sessions')
        .select('*')
        .eq('scenario_id', scenarioId)
        .eq('student_id', studentId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .single();

      if (error && error.code !== 'PGRST116') {
        return NextResponse.json({ error: '查询失败' }, { status: 500 });
      }

      if (data) {
        return NextResponse.json({ success: true, session: data });
      }

      // 没有找到会话，创建新会话
      const newSession = {
        id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        scenario_id: scenarioId,
        student_id: studentId,
        status: 'in_progress',
        current_task_index: 0,
        dialogues: [],
        answers: [],
        total_score: 0,
        dimension_scores: {},
      };

      const { data: created, error: createError } = await supabase
        .from('main_training_sessions')
        .insert(newSession)
        .select()
        .single();

      if (createError) {
        return NextResponse.json({ error: '创建会话失败' }, { status: 500 });
      }

      return NextResponse.json({ success: true, session: created, isNew: true });
    }

    return NextResponse.json({ error: '缺少参数' }, { status: 400 });
  } catch (error) {
    console.error('获取会话失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

/**
 * POST - 更新会话
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { sessionId, updates } = body;

    if (!sessionId || !updates) {
      return NextResponse.json({ error: '缺少参数' }, { status: 400 });
    }

    const supabase = getSupabaseClient();

    const { data, error } = await supabase
      .from('main_training_sessions')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', sessionId)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: '更新失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, session: data });
  } catch (error) {
    console.error('更新会话失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
