/**
 * POST /api/training/capability-evaluation
 * 
 * 基于能力模型的实训评估 API
 * 
 * 功能：
 * 1. 接收实训场景和对话历史
 * 2. 调用能力评估引擎进行评估
 * 3. 保存评估结果到数据库
 * 4. 返回评估报告
 */

import { NextRequest, NextResponse } from 'next/server';
import { createEvaluationEngine } from '@/lib/capability-model/server';
import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';
import type { TrainingScenario, DialogueMessage } from '@/lib/training/types';

const log = createLogger('training/capability-evaluation');

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      scenarioId,
      sessionId,
      studentId,
      taskId,
      evaluationType,
      dialogues,
    } = body;

    // 参数验证
    if (!scenarioId || !sessionId || !studentId) {
      return NextResponse.json(
        { error: '缺少必要参数: scenarioId, sessionId, studentId' },
        { status: 400 }
      );
    }

    log.info('[开始能力评估]', {
      scenarioId,
      sessionId,
      studentId,
      taskId,
      evaluationType,
      dialogueCount: dialogues?.length || 0,
    });

    const client = getSupabaseClient();

    // 1. 获取场景数据
    const { data: scenarioData, error: scenarioError } = await client
      .from('training_scenarios')
      .select('*')
      .eq('id', scenarioId)
      .single();

    if (scenarioError || !scenarioData) {
      log.error('[获取场景失败]', { scenarioError });
      return NextResponse.json(
        { error: '场景不存在' },
        { status: 404 }
      );
    }

    // 转换场景数据格式
    const scenario: TrainingScenario = {
      id: scenarioData.id,
      title: scenarioData.title,
      description: scenarioData.description,
      background: scenarioData.background,
      characters: scenarioData.characters || [],
      tasks: scenarioData.tasks || [],
      status: scenarioData.status,
      currentTaskIndex: scenarioData.current_task_index || 0,
      dialogues: [],
      props: scenarioData.props || [],
      createdAt: scenarioData.created_at,
      evaluationConfig: scenarioData.evaluation_config || undefined,
    };

    // 2. 获取对话历史
    let dialogueHistory: DialogueMessage[] = dialogues || [];
    
    if (!dialogues || dialogues.length === 0) {
      // 从数据库获取对话历史
      const { data: messages, error: messagesError } = await client
        .from('training_dialogues')
        .select('*')
        .eq('session_id', sessionId)
        .order('timestamp', { ascending: true });

      if (!messagesError && messages) {
        dialogueHistory = messages.map(m => ({
          id: m.id,
          speakerId: m.speaker_id,
          speakerName: m.speaker_name,
          content: m.content,
          timestamp: m.timestamp,
          type: m.type || 'dialogue',
        }));
      }
    }

    // 3. 创建评估引擎并执行评估
    const customHeaders: Record<string, string> = {};
    const authHeader = request.headers.get('authorization');
    if (authHeader) {
      customHeaders['authorization'] = authHeader;
    }

    const engine = createEvaluationEngine(customHeaders);
    
    const result = await engine.evaluate({
      scenario,
      taskId,
      dialogues: dialogueHistory,
      studentId,
      sessionId,
      evaluationType: evaluationType || 'task',
    });

    if (!result.success || !result.report) {
      log.warn('[评估未执行]', { error: result.error });
      return NextResponse.json({
        success: false,
        error: result.error,
        skipped: true,
      });
    }

    // 4. 保存评估结果到 capability_evaluation_records 表
    const evaluationId = `eval_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    
    const { error: insertError } = await client
      .from('capability_evaluation_records')
      .insert({
        id: evaluationId,
        tenant_id: scenarioData.tenant_id || null,
        scenario_id: scenarioId,
        session_id: sessionId,
        student_id: studentId,
        task_id: taskId || null,
        evaluation_type: evaluationType || 'task',
        capability_details: result.report.capabilityDetails,
        overall_score: result.report.overallScore,
        overall_level: result.report.overallLevel,
        summary: result.report.summary,
        strengths: result.report.strengths,
        improvements: result.report.improvements,
        passed: result.report.passed,
        evaluated_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      });

    if (insertError) {
      log.error('[保存评估结果失败]', { insertError });
      // 仍然返回评估结果，只是记录保存失败
    }

    // 5. 更新学生能力画像
    await updateStudentCapabilityProfile(studentId, scenarioId, scenario.title, result.report);

    log.info('[能力评估完成]', {
      evaluationId,
      overallScore: result.report.overallScore,
      overallLevel: result.report.overallLevel,
      passed: result.report.passed,
    });

    return NextResponse.json({
      success: true,
      evaluationId,
      report: result.report,
    });
  } catch (error) {
    log.error('[能力评估异常]', { error });
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}

/**
 * 更新学生能力画像
 */
async function updateStudentCapabilityProfile(
  studentId: string,
  scenarioId: string,
  scenarioName: string,
  report: any
): Promise<void> {
  const client = getSupabaseClient();

  try {
    // 检查是否已有画像
    const { data: existing } = await client
      .from('student_capability_profiles_v2')
      .select('*')
      .eq('student_id', studentId)
      .single();

    const now = new Date().toISOString();
    
    // 构建能力状态更新
    const capabilities: Record<string, any> = existing?.capabilities || {};
    
    for (const detail of report.capabilityDetails) {
      const prev = capabilities[detail.dimensionId] || { score: 50, level: 2, trend: 'stable' };
      
      capabilities[detail.dimensionId] = {
        score: Math.round((prev.score * 0.7 + detail.score * 0.3)), // 加权平均
        level: detail.level,
        trend: detail.score > prev.score ? 'up' : detail.score < prev.score ? 'down' : 'stable',
        lastUpdated: now,
      };
    }

    // 更新历史记录
    const history = existing?.history || [];
    history.push({
      date: now,
      scenarioId,
      scenarioName,
      overallScore: report.overallScore,
      overallLevel: report.overallLevel,
      capabilityScores: report.capabilityDetails.reduce((acc: any, d: any) => {
        acc[d.dimensionId] = d.score;
        return acc;
      }, {}),
    });

    // 保留最近 50 条记录
    const trimmedHistory = history.slice(-50);

    if (existing) {
      // 更新现有画像
      await client
        .from('student_capability_profiles_v2')
        .update({
          capabilities,
          history: trimmedHistory,
          updated_at: now,
        })
        .eq('student_id', studentId);
    } else {
      // 创建新画像
      await client
        .from('student_capability_profiles_v2')
        .insert({
          id: `profile_${studentId}`,
          student_id: studentId,
          capabilities,
          history: trimmedHistory,
          created_at: now,
          updated_at: now,
        });
    }

    log.info('[能力画像已更新]', { studentId, overallScore: report.overallScore });
  } catch (error) {
    log.error('[更新能力画像失败]', { error });
  }
}

/**
 * GET /api/training/capability-evaluation
 * 
 * 获取评估历史记录
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId');
    const studentId = searchParams.get('studentId');
    const scenarioId = searchParams.get('scenarioId');

    const client = getSupabaseClient();
    let query = client
      .from('capability_evaluation_records')
      .select('*')
      .order('evaluated_at', { ascending: false });

    if (sessionId) {
      query = query.eq('session_id', sessionId);
    }
    if (studentId) {
      query = query.eq('student_id', studentId);
    }
    if (scenarioId) {
      query = query.eq('scenario_id', scenarioId);
    }

    const { data, error } = await query.limit(20);

    if (error) {
      return NextResponse.json({ error: '查询失败' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      evaluations: data,
    });
  } catch (error) {
    log.error('[获取评估历史异常]', { error });
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}
