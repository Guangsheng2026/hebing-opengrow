/**
 * 沉浸式实训会话 API
 * 
 * POST   /api/immersive-training/sessions     - 创建会话
 * GET    /api/immersive-training/sessions     - 获取用户的会话列表
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { generateUUID } from '@/lib/core';
import type { SessionState, CharacterStateSnapshot } from '@/lib/immersive-training/session-persistence-service';
import type { DialogueMessage } from '@/lib/immersive-training/types';

export const dynamic = 'force-dynamic';

/**
 * POST /api/immersive-training/sessions
 * 
 * 创建新的沉浸式实训会话
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { 
      sceneId, 
      studentId, 
      studentName,
      tenantId,
      classId 
    } = body;

    if (!sceneId || !studentId || !studentName) {
      return NextResponse.json(
        { error: '缺少必要参数：sceneId, studentId, studentName' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // 1. 获取场景信息
    const { data: scene, error: sceneError } = await client
      .from('training_scenarios')
      .select('*')
      .eq('id', sceneId)
      .single();

    if (sceneError || !scene) {
      return NextResponse.json(
        { error: '场景不存在' },
        { status: 404 }
      );
    }

    // 2. 检查是否有进行中的会话
    const { data: existingSession } = await client
      .from('immersive_sessions')
      .select('id, status')
      .eq('scene_id', sceneId)
      .eq('student_id', studentId)
      .in('status', ['not_started', 'in_progress'])
      .maybeSingle();

    if (existingSession) {
      // 返回现有的进行中会话
      return NextResponse.json({
        success: true,
        data: {
          sessionId: existingSession.id,
          message: '存在进行中的会话，继续学习',
          isResumed: true,
        },
      });
    }

    // 3. 创建新会话
    const sessionId = generateUUID();
    const config = scene.config as any || {};
    const characters = config.characters || [];
    
    // 初始化角色状态
    const characterStates: CharacterStateSnapshot[] = characters.map((char: any) => ({
      characterId: char.id,
      characterName: char.name,
      satisfaction: 50,  // 初始满意度 50%
      emotion: 'neutral',
      lastInteractionAt: undefined,
    }));

    // 构建会话数据
    const sessionData = {
      id: sessionId,
      scene_id: sceneId,
      scene_snapshot: {
        id: scene.id,
        title: scene.title,
        description: scene.description,
        config: config,
        difficulty: scene.difficulty,
        estimatedDuration: scene.estimated_duration,
      },
      student_id: studentId,
      student_name: studentName,
      tenant_id: tenantId || null,
      status: 'not_started',
      current_challenge_id: null,
      completed_challenge_ids: [],
      dialogues: [],
      character_states: characterStates,
      prop_usage: [],
      evaluation_report: null,
      class_id: classId || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    // 4. 保存会话
    const { data: session, error: insertError } = await client
      .from('immersive_sessions')
      .insert(sessionData)
      .select()
      .single();

    if (insertError) {
      console.error('[创建会话失败]', insertError);
      return NextResponse.json(
        { error: '创建会话失败' },
        { status: 500 }
      );
    }

    // 5. 返回会话信息
    return NextResponse.json({
      success: true,
      data: {
        sessionId: session.id,
        sceneId: scene.id,
        title: scene.title,
        description: scene.description,
        characters: characters.map((c: any) => ({
          id: c.id,
          name: c.name,
          role: c.role,
          portrait: c.portrait,
        })),
        tasks: (config.tasks || []).map((t: any, index: number) => ({
          id: t.id,
          title: t.title,
          description: t.description,
          type: t.type,
          status: index === 0 ? 'available' : 'locked',
        })),
        status: session.status,
        createdAt: session.created_at,
        isResumed: false,
      },
    });
  } catch (error) {
    console.error('[创建会话失败]', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '创建会话失败' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/immersive-training/sessions
 * 
 * 获取用户的会话列表
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get('studentId');
    const sceneId = searchParams.get('sceneId');
    const status = searchParams.get('status');

    if (!studentId) {
      return NextResponse.json(
        { error: '缺少 studentId 参数' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    let query = client
      .from('immersive_sessions')
      .select(`
        id,
        scene_id,
        student_id,
        student_name,
        status,
        current_challenge_id,
        completed_challenge_ids,
        dialogues,
        character_states,
        evaluation_report,
        created_at,
        started_at,
        completed_at,
        updated_at
      `)
      .eq('student_id', studentId)
      .order('updated_at', { ascending: false });

    if (sceneId) {
      query = query.eq('scene_id', sceneId);
    }

    if (status) {
      query = query.eq('status', status);
    }

    const { data: sessions, error } = await query;

    if (error) {
      console.error('[查询会话失败]', error);
      return NextResponse.json(
        { error: '查询会话失败' },
        { status: 500 }
      );
    }

    // 获取关联的场景信息
    const sceneIds = [...new Set((sessions || []).map(s => s.scene_id))];
    const { data: scenes } = await client
      .from('training_scenarios')
      .select('id, title, description, difficulty')
      .in('id', sceneIds);

    const sceneMap = new Map((scenes || []).map(s => [s.id, s]));

    // 格式化返回
    const formattedSessions = (sessions || []).map(session => {
      const scene = sceneMap.get(session.scene_id);
      return {
        sessionId: session.id,
        sceneId: session.scene_id,
        title: scene?.title || '未知场景',
        description: scene?.description || '',
        difficulty: scene?.difficulty || 'intermediate',
        status: session.status,
        currentChallengeId: session.current_challenge_id,
        completedChallengeIds: session.completed_challenge_ids || [],
        dialogueCount: (session.dialogues || []).length,
        evaluationReport: session.evaluation_report,
        createdAt: session.created_at,
        startedAt: session.started_at,
        completedAt: session.completed_at,
        updatedAt: session.updated_at,
      };
    });

    return NextResponse.json({
      success: true,
      data: formattedSessions,
    });
  } catch (error) {
    console.error('[获取会话列表失败]', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取会话列表失败' },
      { status: 500 }
    );
  }
}
