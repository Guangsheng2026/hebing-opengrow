/**
 * POST /api/training/mentor-chat-stream
 * 
 * 导师服务流式对话 API (SSE)
 * 
 * 功能：
 * - 支持流式输出
 * - 多轮对话上下文
 * - 能力画像个性化指导
 */

import { NextRequest } from 'next/server';
import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';
import { CAPABILITY_DIMENSIONS } from '@/lib/capability-model';
import { createLogger } from '@/lib/logger';

const log = createLogger('training/mentor-chat-stream');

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
      sessionId,
    } = body;

    // 参数验证
    if (!studentId || !action) {
      return new Response(JSON.stringify({ error: '缺少必要参数' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    log.info('[导师流式服务请求]', { action, studentId, scenarioId });

    // 获取学生能力画像
    const profile = await getStudentProfile(studentId);
    const weaknesses = profile?.weaknesses || [];
    const strengths = profile?.strengths || [];

    // 获取会话历史
    let sessionHistory: any[] = [];
    let mentorSessionId = sessionId;

    if (sessionId) {
      sessionHistory = await getSessionHistory(sessionId);
    } else if (trainingSessionId) {
      // 查找或创建新会话
      mentorSessionId = await findOrCreateSession({
        studentId,
        scenarioId,
        trainingSessionId,
        sessionType: action === 'evaluation_feedback' ? 'evaluation_feedback' : 'help_request',
      });
    }

    // 构建系统提示词
    const systemPrompt = buildMentorSystemPrompt(weaknesses, strengths);

    // 构建用户消息
    let userMessage = '';
    switch (action) {
      case 'evaluation_feedback':
        userMessage = buildEvaluationFeedbackPrompt(evaluationReport);
        break;
      case 'help_request':
      case 'continue_chat':
        userMessage = buildHelpRequestPrompt(question);
        break;
      default:
        userMessage = question || '';
    }

    // 构建消息历史
    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemPrompt },
    ];

    // 添加历史对话
    for (const msg of sessionHistory) {
      if (msg.role === 'student') {
        messages.push({ role: 'user', content: msg.content });
      } else if (msg.role === 'mentor') {
        messages.push({ role: 'assistant', content: msg.content });
      }
    }

    // 添加当前用户消息
    messages.push({ role: 'user', content: userMessage });

    // 创建 LLM 客户端
    const customHeaders: Record<string, string> = {};
    const authHeader = request.headers.get('authorization');
    if (authHeader) {
      customHeaders['authorization'] = authHeader;
    }

    const config = new Config();
    const llmClient = new LLMClient(config, customHeaders);
    
    // 使用统一模型配置服务获取模型 ID
    const { getQuickModelId } = await import('@/lib/server/model-config-service');
    const modelId = await getQuickModelId('llm');
    log.debug(`[导师服务] 使用模型: ${modelId}`);

    // 创建流式响应
    const encoder = new TextEncoder();
    let fullResponse = '';

    const stream = new ReadableStream({
      async start(controller) {
        try {
          // 发送会话ID
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'session', sessionId: mentorSessionId })}\n\n`)
          );

          // 调用流式 LLM
          const llmStream = await llmClient.stream(messages, {
            model: modelId,
            temperature: 0.7,
          });

          for await (const chunk of llmStream) {
            const content = chunk.content || '';
            if (content) {
              fullResponse += content;
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: 'content', content })}\n\n`)
              );
            }
          }

          // 保存消息到会话
          if (mentorSessionId) {
            await saveMessagesToSession(mentorSessionId, studentId, question, fullResponse);
          }

          // 发送完成信号
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'done', fullResponse })}\n\n`)
          );
        } catch (error) {
          log.error('[流式生成错误]', { error });
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'error', error: String(error) })}\n\n`)
          );
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (error) {
    log.error('[导师流式服务异常]', { error });
    return new Response(JSON.stringify({ error: '服务器错误' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

// ============================================================================
// 辅助函数
// ============================================================================

async function getStudentProfile(studentId: string) {
  const client = getSupabaseClient();
  const { data } = await client
    .from('student_capability_profiles_v2')
    .select('weaknesses, strengths')
    .eq('student_id', studentId)
    .single();
  return data;
}

async function getSessionHistory(sessionId: string) {
  const client = getSupabaseClient();
  const { data } = await client
    .from('mentor_session_history')
    .select('messages')
    .eq('id', sessionId)
    .single();
  return data?.messages || [];
}

async function findOrCreateSession(params: {
  studentId: string;
  scenarioId?: string;
  trainingSessionId?: string;
  sessionType: string;
}): Promise<string> {
  const { studentId, scenarioId, trainingSessionId, sessionType } = params;
  const client = getSupabaseClient();

  // 尝试查找现有会话
  if (trainingSessionId) {
    const { data: existing } = await client
      .from('mentor_session_history')
      .select('id')
      .eq('student_id', studentId)
      .eq('training_session_id', trainingSessionId)
      .is('ended_at', null)
      .single();

    if (existing) {
      return existing.id;
    }
  }

  // 创建新会话
  const sessionId = `mentor_session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  
  await client.from('mentor_session_history').insert({
    id: sessionId,
    student_id: studentId,
    scenario_id: scenarioId,
    training_session_id: trainingSessionId,
    session_type: sessionType,
    messages: [],
    started_at: new Date().toISOString(),
  });

  return sessionId;
}

async function saveMessagesToSession(
  sessionId: string,
  studentId: string,
  question: string,
  response: string
) {
  const client = getSupabaseClient();

  // 获取现有消息
  const { data: session } = await client
    .from('mentor_session_history')
    .select('messages')
    .eq('id', sessionId)
    .single();

  const messages = session?.messages || [];
  const now = new Date().toISOString();

  // 添加新消息
  messages.push(
    {
      id: `student_msg_${Date.now() - 1}`,
      role: 'student',
      content: question,
      timestamp: now,
    },
    {
      id: `mentor_msg_${Date.now()}`,
      role: 'mentor',
      content: response,
      timestamp: now,
    }
  );

  // 更新会话
  await client
    .from('mentor_session_history')
    .update({ messages })
    .eq('id', sessionId);
}

function buildMentorSystemPrompt(weaknesses: string[], strengths: string[]): string {
  let prompt = `你是一位专业、耐心的实训导师，负责指导学生成长。

【角色定位】
- 你是独立于场景的导师，不参与场景剧情
- 你的职责是帮助学生理解评估结果、提供改进建议
- 你的语气应该专业、鼓励性，但也要指出问题

【指导原则】
1. 以学生成长为中心，不评判对错，而是引导改进
2. 结合学生的能力画像提供个性化指导
3. 具体指出学生的优点和待改进之处
4. 给出可操作的改进建议
5. 鼓励学生继续努力，相信他们能做得更好`;

  if (weaknesses.length > 0) {
    prompt += `\n\n【学生薄弱能力】\n${weaknesses.map(w => `- ${w}`).join('\n')}\n在相关领域给予更多关注和指导。`;
  }

  if (strengths.length > 0) {
    prompt += `\n\n【学生优势能力】\n${strengths.map(s => `- ${s}`).join('\n')}\n在反馈中肯定学生这些方面的表现。`;
  }

  prompt += `\n\n【回复格式】
1. 开头：肯定学生的努力（1-2句话）
2. 主体：分析问题（指出亮点和不足）
3. 结尾：给出具体建议和鼓励

保持回复简洁（100-200字），避免说教。使用自然的口语化表达。`;

  return prompt;
}

function buildEvaluationFeedbackPrompt(report: any): string {
  if (!report) {
    return '请对学生的实训表现给予反馈。';
  }

  const detailsText = report.capabilityDetails
    ?.map((d: any) => {
      const dim = CAPABILITY_DIMENSIONS[d.dimensionId as keyof typeof CAPABILITY_DIMENSIONS];
      const deductionReasons = d.deductions?.map((ded: any) => ded.reason).join('；') || '';
      const improvements = d.improvements?.join('；') || '';
      return `- ${dim?.name || d.dimensionId}: ${d.score}分\n  丢分原因: ${deductionReasons}\n  建议: ${improvements}`;
    })
    .join('\n\n') || '';

  return `请分析学生的实训评估结果并给予反馈。

【综合得分】${report.overallScore}分
【是否通过】${report.passed ? '通过' : '未通过'}

【各维度评估】
${detailsText}

【整体优势】
${report.strengths?.join('、') || '暂无'}

【改进方向】
${report.improvements?.join('、') || '暂无'}

请给学生一个简短的反馈（100-200字），包括：
1. 肯定学生的努力和优点
2. 指出需要改进的地方
3. 给出具体的改进建议`;
}

function buildHelpRequestPrompt(question: string): string {
  return `学生提出了一个问题：\n\n${question}\n\n请根据学生的问题，给出清晰、实用的指导。`;
}
