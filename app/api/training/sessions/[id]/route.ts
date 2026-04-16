/**
 * 沉浸式实训会话管理 API
 * 
 * GET    /api/immersive-training/sessions/[id]     - 获取会话详情
 * PUT    /api/immersive-training/sessions/[id]     - 更新会话状态
 * DELETE /api/immersive-training/sessions/[id]     - 删除会话
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/immersive-training/sessions/[id]
 * 
 * 获取会话详情
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json(
        { error: '缺少会话ID' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    const { data: session, error } = await client
      .from('immersive_sessions')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !session) {
      return NextResponse.json(
        { error: '会话不存在' },
        { status: 404 }
      );
    }

    // 获取关联场景信息
    const { data: scene } = await client
      .from('training_scenarios')
      .select('id, title, description, difficulty, estimated_duration, config')
      .eq('id', session.scene_id)
      .single();

    return NextResponse.json({
      success: true,
      data: {
        sessionId: session.id,
        sceneId: session.scene_id,
        studentId: session.student_id,
        studentName: session.student_name,
        status: session.status,
        currentChallengeId: session.current_challenge_id,
        completedChallengeIds: session.completed_challenge_ids || [],
        dialogues: session.dialogues || [],
        characterStates: session.character_states || [],
        propUsage: session.prop_usage || [],
        evaluationReport: session.evaluation_report,
        createdAt: session.created_at,
        startedAt: session.started_at,
        completedAt: session.completed_at,
        updatedAt: session.updated_at,
        scene: scene ? {
          id: scene.id,
          title: scene.title,
          description: scene.description,
          difficulty: scene.difficulty,
          estimatedDuration: scene.estimated_duration,
          config: scene.config,
        } : null,
      },
    });
  } catch (error) {
    console.error('[获取会话失败]', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取会话失败' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/immersive-training/sessions/[id]
 * 
 * 更新会话状态
 */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const body = await request.json();

    if (!id) {
      return NextResponse.json(
        { error: '缺少会话ID' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // 验证会话存在
    const { data: existingSession, error: checkError } = await client
      .from('immersive_sessions')
      .select('id, status')
      .eq('id', id)
      .single();

    if (checkError || !existingSession) {
      return NextResponse.json(
        { error: '会话不存在' },
        { status: 404 }
      );
    }

    // 构建更新数据
    const updateData: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    // 处理各个字段的更新
    if (body.status !== undefined) {
      updateData.status = body.status;
      
      // 根据状态更新相关时间
      if (body.status === 'in_progress' && existingSession.status === 'not_started') {
        updateData.started_at = new Date().toISOString();
      } else if (body.status === 'paused') {
        updateData.paused_at = new Date().toISOString();
      }
    }

    if (body.dialogues !== undefined) {
      updateData.dialogues = body.dialogues;
    }

    if (body.characterStates !== undefined) {
      updateData.character_states = body.characterStates;
    }

    if (body.currentChallengeId !== undefined) {
      updateData.current_challenge_id = body.currentChallengeId;
    }

    if (body.completedChallengeIds !== undefined) {
      updateData.completed_challenge_ids = body.completedChallengeIds;
    }

    if (body.propUsage !== undefined) {
      updateData.prop_usage = body.propUsage;
    }

    // 更新会话
    const { data: session, error: updateError } = await client
      .from('immersive_sessions')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (updateError) {
      console.error('[更新会话失败]', updateError);
      return NextResponse.json(
        { error: '更新会话失败' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        sessionId: session.id,
        status: session.status,
        updatedAt: session.updated_at,
      },
    });
  } catch (error) {
    console.error('[更新会话失败]', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '更新会话失败' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/immersive-training/sessions/[id]
 * 
 * 删除会话
 */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json(
        { error: '缺少会话ID' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    const { error } = await client
      .from('immersive_sessions')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('[删除会话失败]', error);
      return NextResponse.json(
        { error: '删除会话失败' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: '会话已删除',
    });
  } catch (error) {
    console.error('[删除会话失败]', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '删除会话失败' },
      { status: 500 }
    );
  }
}
