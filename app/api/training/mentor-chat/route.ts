/**
 * POST /api/training/mentor-chat
 * 
 * 导师服务 API
 * 
 * 功能：
 * 1. 评估后反馈
 * 2. 学生求助
 * 3. 多轮对话
 */

import { NextRequest, NextResponse } from 'next/server';
import { createMentorService } from '@/lib/capability-model/server';
import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';

const log = createLogger('training/mentor-chat');

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      action,
      studentId,
      scenarioId,
      trainingSessionId,
      evaluationReport,
      question,
      relatedCapabilities,
      sessionId, // 用于多轮对话
    } = body;

    // 参数验证
    if (!studentId || !action) {
      return NextResponse.json(
        { error: '缺少必要参数: studentId, action' },
        { status: 400 }
      );
    }

    log.info('[导师服务请求]', { action, studentId, scenarioId });

    // 获取自定义请求头
    const customHeaders: Record<string, string> = {};
    const authHeader = request.headers.get('authorization');
    if (authHeader) {
      customHeaders['authorization'] = authHeader;
    }

    const mentorService = createMentorService(customHeaders);

    switch (action) {
      case 'evaluation_feedback':
        // 评估后反馈
        if (!evaluationReport) {
          return NextResponse.json(
            { error: '缺少评估报告' },
            { status: 400 }
          );
        }

        const feedbackResult = await mentorService.generateEvaluationFeedback({
          studentId,
          scenarioId,
          trainingSessionId,
          evaluationReport,
        });

        return NextResponse.json({
          success: true,
          sessionId: feedbackResult.sessionId,
          message: feedbackResult.message,
          suggestions: feedbackResult.suggestions,
          relatedCapabilities: feedbackResult.relatedCapabilities,
        });

      case 'help_request':
        // 学生求助
        if (!question) {
          return NextResponse.json(
            { error: '缺少问题内容' },
            { status: 400 }
          );
        }

        const helpResult = await mentorService.handleHelpRequest({
          studentId,
          question,
          scenarioId,
          trainingSessionId,
          relatedCapabilities,
        });

        return NextResponse.json({
          success: true,
          sessionId: helpResult.sessionId,
          message: helpResult.message,
          suggestions: helpResult.suggestions,
          relatedCapabilities: helpResult.relatedCapabilities,
        });

      case 'continue_chat':
        // 继续多轮对话
        if (!sessionId || !question) {
          return NextResponse.json(
            { error: '缺少会话ID或问题内容' },
            { status: 400 }
          );
        }

        const continueResult = await continueMentorChat({
          sessionId,
          studentId,
          question,
          mentorService,
        });

        return NextResponse.json({
          success: true,
          message: continueResult.message,
        });

      case 'end_session':
        // 结束会话
        if (!sessionId) {
          return NextResponse.json(
            { error: '缺少会话ID' },
            { status: 400 }
          );
        }

        await mentorService.endSession(sessionId);

        return NextResponse.json({
          success: true,
          message: '会话已结束',
        });

      default:
        return NextResponse.json(
          { error: '未知操作类型' },
          { status: 400 }
        );
    }
  } catch (error) {
    log.error('[导师服务异常]', { error });
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}

/**
 * 继续导师对话
 */
async function continueMentorChat(params: {
  sessionId: string;
  studentId: string;
  question: string;
  mentorService: ReturnType<typeof createMentorService>;
}): Promise<{ message: any }> {
  const { sessionId, studentId, question, mentorService } = params;
  const client = getSupabaseClient();

  // 获取会话历史
  const { data: session, error } = await client
    .from('mentor_session_history')
    .select('*')
    .eq('id', sessionId)
    .single();

  if (error || !session) {
    throw new Error('会话不存在');
  }

  // 获取学生能力画像
  const { data: profile } = await client
    .from('student_capability_profiles_v2')
    .select('weaknesses, strengths')
    .eq('student_id', studentId)
    .single();

  const weaknesses = profile?.weaknesses || [];
  const strengths = profile?.strengths || [];

  // 构建对话上下文
  const messages = session.messages || [];
  
  // 添加学生消息
  const studentMessage = {
    id: `student_msg_${Date.now() - 1}`,
    role: 'student' as const,
    content: question,
    timestamp: new Date().toISOString(),
  };

  // 使用导师服务处理（复用 help_request 的逻辑）
  const helpResult = await mentorService.handleHelpRequest({
    studentId,
    question,
    scenarioId: session.scenario_id,
    trainingSessionId: session.training_session_id,
    relatedCapabilities: session.related_capabilities,
  });

  // 更新会话消息
  messages.push(studentMessage);
  messages.push(helpResult.message);

  await client
    .from('mentor_session_history')
    .update({
      messages,
      related_capabilities: helpResult.relatedCapabilities,
    })
    .eq('id', sessionId);

  return { message: helpResult.message };
}

/**
 * GET /api/training/mentor-chat
 * 
 * 获取导师会话历史
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get('studentId');
    const sessionId = searchParams.get('sessionId');

    const client = getSupabaseClient();

    if (sessionId) {
      // 获取特定会话
      const { data, error } = await client
        .from('mentor_session_history')
        .select('*')
        .eq('id', sessionId)
        .single();

      if (error) {
        return NextResponse.json({ error: '会话不存在' }, { status: 404 });
      }

      return NextResponse.json({
        success: true,
        session: {
          id: data.id,
          studentId: data.student_id,
          scenarioId: data.scenario_id,
          trainingSessionId: data.training_session_id,
          sessionType: data.session_type,
          messages: data.messages,
          summary: data.summary,
          relatedCapabilities: data.related_capabilities,
          startedAt: data.started_at,
          endedAt: data.ended_at,
        },
      });
    }

    if (studentId) {
      // 获取学生的所有会话
      const { data, error } = await client
        .from('mentor_session_history')
        .select('*')
        .eq('student_id', studentId)
        .order('started_at', { ascending: false })
        .limit(20);

      if (error) {
        return NextResponse.json({ error: '查询失败' }, { status: 500 });
      }

      return NextResponse.json({
        success: true,
        sessions: data.map(s => ({
          id: s.id,
          studentId: s.student_id,
          scenarioId: s.scenario_id,
          trainingSessionId: s.training_session_id,
          sessionType: s.session_type,
          summary: s.summary,
          relatedCapabilities: s.related_capabilities,
          startedAt: s.started_at,
          endedAt: s.ended_at,
          messageCount: s.messages?.length || 0,
        })),
      });
    }

    return NextResponse.json(
      { error: '缺少查询参数: studentId 或 sessionId' },
      { status: 400 }
    );
  } catch (error) {
    log.error('[获取导师会话历史异常]', { error });
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}
