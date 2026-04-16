/**
 * 开放麦多智能体对话流 API
 * 
 * POST /api/open-mic/sessions/[id]/dialogue-stream
 * 
 * 功能：启动多智能体讨论，支持学生随时加入
 * 特点：
 * - 主持人开场引导
 * - AI角色之间互相讨论
 * - 学生可随时输入发言
 * - TTS 播放完毕后下一个角色再说话
 */

import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@/lib/logger';
import { generateUUID } from '@/lib/core';
import { generateDialogueTTS } from '@/lib/training/tts-service';
import { getQuickModelId } from '@/lib/server/model-config-service';

const log = createLogger('OpenMicDialogueStream');

// 角色发言的系统提示词模板
function buildAgentSystemPrompt(agent: {
  name: string;
  role: string;
  personality: string;
  perspective: string;
  color: string;
}): string {
  const roleDescription = {
    'moderator': '主持人',
    'debater': '辩手',
    'observer': '观察员'
  }[agent.role] || '参与者';

  return `你是${agent.name}，一位${roleDescription}。

【角色设定】
${agent.personality}

【发言原则】
1. 发言要有深度，提供有价值的观点和见解，不要敷衍
2. 可以引用相关案例、数据或亲身经历来支撑观点
3. 回应其他人的观点时，要具体分析，不要泛泛而谈
4. 保持专业但亲切的讨论氛围
5. 每次发言200-400字，要充分展开论述
6. 避免说"我同意你"之类的敷衍话，要提出新的见解

【你的立场】
${agent.perspective}`;
}

// 构建讨论场景的用户提示词
function buildDiscussionUserPrompt(params: {
  topic: string;
  history: Array<{ speaker: string; content: string }>;
  currentAgent: { name: string; role: string };
  previousAgent?: { name: string; content: string };
  isOpening?: boolean;
}): string {
  const { topic, history, currentAgent, previousAgent, isOpening } = params;

  let context = '';

  if (isOpening) {
    context = `这是讨论的开场，请介绍这个话题的背景和重要性，然后提出2-3个值得深入探讨的问题供大家思考。`;
  } else if (previousAgent) {
    context = `刚才${previousAgent.name}说："${previousAgent.content}"

请针对${previousAgent.name}的观点进行回应，可以：
1. 补充新的论据或案例
2. 提出不同的视角
3. 引发新的讨论方向`;
  } else if (history.length > 0) {
    context = `【之前的讨论】
${history.map(h => `${h.speaker}：${h.content}`).join('\n\n')}

请继续推进讨论，提出新的观点或问题。`;
  }

  return `【讨论主题】
${topic}

${context}

请以${currentAgent.name}的身份发言，论述要有深度、有价值，不要敷衍了事。`;
}

// 执行原始 SQL
async function executeRawSQL(sql: string, params: any[]): Promise<any[]> {
  const { Pool } = await import('pg');
  const { execSync } = await import('child_process');

  let pgPool: any = null;
  let connectionString = process.env.PGDATABASE_URL || process.env.DATABASE_URL;

  if (!connectionString) {
    try {
      const pythonCode = `
from coze_workload_identity import Client
client = Client()
env_vars = client.get_project_env_vars()
client.close()
for env_var in env_vars:
    if "PGDATABASE_URL" in env_var.key:
        print(env_var.value)
`;
      const output = execSync(`python3 -c '${pythonCode.replace(/'/g, "'\"'\"'")}'`, {
        encoding: 'utf-8',
        timeout: 10000,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      connectionString = output.trim();
    } catch {
      // 忽略
    }
  }

  if (!connectionString) {
    throw new Error('DATABASE_URL not configured');
  }

  pgPool = new Pool({ connectionString });
  const result = await pgPool.query(sql, params);
  await pgPool.end();
  return result.rows || [];
}

// LLM 调用函数
async function callLLM(
  systemPrompt: string,
  userPrompt: string,
  customHeaders?: Record<string, string>
): Promise<string> {
  try {
    const { LLMClient } = await import('coze-coding-dev-sdk');
    const llmClient = new LLMClient();
    
    // 使用统一模型配置服务获取模型 ID
    const modelId = await getQuickModelId('llm');

    const result = await llmClient.invoke([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ], {
      model: modelId,
      temperature: 0.8,
    });

    if (result && typeof result === 'object') {
      return (result as any).content || JSON.stringify(result);
    }
    return String(result);
  } catch (error) {
    log.error('[LLM 调用失败]', error);
    throw error;
  }
}

// 流式 LLM 调用
async function* streamLLM(
  systemPrompt: string,
  userPrompt: string
): AsyncGenerator<string> {
  try {
    const { LLMClient } = await import('coze-coding-dev-sdk');
    const llmClient = new LLMClient();
    
    // 使用统一模型配置服务获取模型 ID
    const modelId = await getQuickModelId('llm');

    const stream = await llmClient.stream([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ], {
      model: modelId,
      temperature: 0.8,
    });

    for await (const chunk of stream) {
      if (chunk && typeof chunk === 'object') {
        const content = (chunk as any).content || '';
        if (content) yield content;
      }
    }
  } catch (error) {
    log.error('[流式 LLM 调用失败]', error);
    throw error;
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: sessionId } = await params;
    const body = await request.json();
    const { 
      turnCount = 10, 
      resumeFrom = 0,  // 断点续传的起始对话数
      conversationHistory = [],  // 已完成的对话历史
    } = body;

    // 测试模式
    const isTestMode = request.headers.get('X-Test-Mode') === 'true';
    log.info(`[开放麦对话流] 会话: ${sessionId}, 测试模式: ${isTestMode}, 断点: ${resumeFrom}, 历史长度: ${conversationHistory.length}`);

    // 获取会话信息
    let session: any;
    try {
      const sessions = await executeRawSQL(
        'SELECT * FROM open_mic_sessions WHERE id = $1',
        [sessionId]
      );
      if (sessions.length === 0) {
        return NextResponse.json(
          { success: false, error: '会话不存在' },
          { status: 404 }
        );
      }
      session = sessions[0];
    } catch (error) {
      log.error('[开放麦对话流] SQL 查询会话失败:', error);
      return NextResponse.json(
        { success: false, error: '查询会话失败' },
        { status: 500 }
      );
    }

    // 获取参与者
    let participants: any[];
    try {
      participants = await executeRawSQL(
        'SELECT * FROM open_mic_participants WHERE session_id = $1 ORDER BY created_at',
        [sessionId]
      );
    } catch (error) {
      log.error('[开放麦对话流] SQL 查询参与者失败:', error);
      return NextResponse.json(
        { success: false, error: '查询参与者失败' },
        { status: 500 }
      );
    }

    if (!participants || participants.length === 0) {
      return NextResponse.json(
        { success: false, error: '没有参与者' },
        { status: 400 }
      );
    }

    const aiParticipants = participants.filter((p: any) => p.is_ai);
    if (aiParticipants.length === 0) {
      return NextResponse.json(
        { success: false, error: '没有 AI 参与者' },
        { status: 400 }
      );
    }

    // 按顺序发言：主持人 -> 辩手1 -> 辩手2 -> 观察员 -> 循环
    const speakingOrder = [...aiParticipants].sort((a, b) => {
      // 主持人优先
      if (a.role === 'moderator') return -1;
      if (b.role === 'moderator') return 1;
      // 然后按创建顺序
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });

    log.info(`[开放麦对话流] 发言顺序: ${speakingOrder.map(p => p.name).join(' -> ')}`);

    // 创建 SSE 流
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (type: string, data: any) => {
          try {
            const message = `data: ${JSON.stringify({ type, ...data })}\n\n`;
            controller.enqueue(encoder.encode(message));
          } catch (e) {
            log.error('[SSE 发送失败]', e);
          }
        };

        // 使用传入的历史记录（用于断点续传）
        const dialogueHistory: Array<{ speaker: string; content: string }> = [...conversationHistory];

        try {
          // 判断是首次开始还是断点续传
          const isResuming = resumeFrom > 0 || conversationHistory.length > 0;
          
          if (isResuming) {
            // 断点续传：跳过主持人开场，直接继续讨论
            log.info(`[开放麦对话流] 断点续传，已有 ${dialogueHistory.length} 条对话`);
            
            // 发送恢复提示
            sendEvent('thinking', {
              stage: 'resuming',
              message: '继续讨论中...',
            });
          } else {
            // 首次开始：主持人开场
            const host = speakingOrder.find((p: any) => p.role === 'moderator');
            if (host) {
              log.info(`[开放麦对话流] 主持人 ${host.name} 开场`);

              sendEvent('thinking', { 
                stage: 'opening', 
                agentId: host.id,
                agentName: host.name,
                message: '主持人正在开场...' 
              });

              const systemPrompt = buildAgentSystemPrompt({
                name: host.name,
                role: host.role,
                personality: host.personality || '',
                perspective: host.perspective || '',
                color: host.metadata?.color || '#FF8C42',
              });

              const userPrompt = buildDiscussionUserPrompt({
                topic: session.topic || '通用话题',
                history: dialogueHistory,
                currentAgent: { name: host.name, role: host.role },
                isOpening: true,
              });

              // 流式生成内容
              let fullContent = '';
              for await (const chunk of streamLLM(systemPrompt, userPrompt)) {
                fullContent += chunk;
                sendEvent('streaming', {
                  participantId: host.id,
                  participantName: host.name,
                  content: chunk,
                  isComplete: false,
                });
              }

            // 确保内容完整
            if (!fullContent || fullContent.length < 50) {
              fullContent = `大家好，欢迎来到今天的开放麦讨论！我是${host.name}。\n\n今天我们要讨论的主题是"${session.topic || '通用话题'}"。\n\n这个话题很有意义，涉及到我们学习和生活的方方面面。我想先请各位参与者分享一下自己的看法，然后我们可以深入探讨其中的几个关键问题。\n\n首先，我想问：对这个话题，大家最初的印象是什么？有没有什么特别想分享的观点？`;
            }

            // 保存对话
            const dialogueId = `dialogue-${Date.now()}-${Math.random().toString(36).slice(2)}`;
            try {
              await executeRawSQL(
                `INSERT INTO open_mic_dialogues (id, session_id, participant_id, content, turn_order, metadata)
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [dialogueId, sessionId, host.id, fullContent, dialogueHistory.length, '{}']
              );
            } catch (dbError) {
              log.warn('[开放麦对话流] 保存对话失败:', dbError);
            }

            dialogueHistory.push({ speaker: host.name, content: fullContent });

            // 发送完成事件
            sendEvent('dialogue_complete', {
              id: dialogueId,
              participantId: host.id,
              participantName: host.name,
              participantColor: host.metadata?.color || '#FF8C42',
              content: fullContent,
              turnOrder: dialogueHistory.length - 1,
              timestamp: Date.now(),
              isHost: true,
            });

            // 提示 TTS 播放（前端会处理）
            sendEvent('tts_ready', {
              participantId: host.id,
              content: fullContent,
              voice: host.metadata?.voice || 'zh_female_xiaohe_uranus_bigtts',
            });
          }
          // 关闭 else 块
          }

          // AI 角色之间继续讨论几轮（首次开始和断点续传都会执行到这里）
          const totalRounds = isResuming ? turnCount : Math.min(turnCount, speakingOrder.length * 2);
          const nonModerators = speakingOrder.filter((p: any) => p.role !== 'moderator');
          
          for (let round = 0; round < totalRounds; round++) {
            const currentAgent = nonModerators[round % nonModerators.length];
            const previousAgent = dialogueHistory[dialogueHistory.length - 1];

            log.info(`[开放麦对话流] ${currentAgent.name} 发言（第${round + 1}轮${isResuming ? ' - 续传' : ''})`);

            sendEvent('thinking', {
              stage: 'thinking',
              agentId: currentAgent.id,
              agentName: currentAgent.name,
              message: `${currentAgent.name}正在思考...`,
            });

            const systemPrompt = buildAgentSystemPrompt({
              name: currentAgent.name,
              role: currentAgent.role,
              personality: currentAgent.personality || '',
              perspective: currentAgent.perspective || '',
              color: currentAgent.metadata?.color || '#888',
            });

            const userPrompt = buildDiscussionUserPrompt({
              topic: session.topic || '通用话题',
              history: dialogueHistory.slice(-4), // 只传最近4条，避免上下文过长
              currentAgent: { name: currentAgent.name, role: currentAgent.role },
              previousAgent: previousAgent ? { name: previousAgent.speaker, content: previousAgent.content.slice(0, 100) } : undefined,
            });

            // 流式生成
            let fullContent = '';
            for await (const chunk of streamLLM(systemPrompt, userPrompt)) {
              fullContent += chunk;
              sendEvent('streaming', {
                participantId: currentAgent.id,
                participantName: currentAgent.name,
                content: chunk,
                isComplete: false,
              });
            }

            // 确保内容有意义
            if (!fullContent || fullContent.length < 30) {
              fullContent = previousAgent 
                ? `关于${previousAgent.speaker}提到的观点，我觉得确实值得思考。我从另一个角度来看待这个问题：${session.topic || '这个话题'}其实涉及到很多层面的因素。`
                : `针对"${session.topic || '这个话题'}"，我有一些想法想和大家分享。首先，这个问题的核心在于...`;
            }

            // 保存对话
            const dialogueId = `dialogue-${Date.now()}-${Math.random().toString(36).slice(2)}`;
            try {
              await executeRawSQL(
                `INSERT INTO open_mic_dialogues (id, session_id, participant_id, content, turn_order, metadata)
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [dialogueId, sessionId, currentAgent.id, fullContent, dialogueHistory.length, '{}']
              );
            } catch (dbError) {
              log.warn('[开放麦对话流] 保存对话失败:', dbError);
            }

            dialogueHistory.push({ speaker: currentAgent.name, content: fullContent });

            sendEvent('dialogue_complete', {
              id: dialogueId,
              participantId: currentAgent.id,
              participantName: currentAgent.name,
              participantColor: currentAgent.metadata?.color || '#888',
              content: fullContent,
              turnOrder: dialogueHistory.length - 1,
              isHost: false,
            });

            sendEvent('tts_ready', {
              participantId: currentAgent.id,
              content: fullContent,
              voice: currentAgent.metadata?.voice || 'zh_male_m191_uranus_bigtts',
            });

            // 每轮之间稍作停顿
            await new Promise(resolve => setTimeout(resolve, 500));
          }

          // 发送完成信号
          sendEvent('complete', {
            sessionId,
            dialogueCount: dialogueHistory.length,
            waitingForUser: true, // 等待用户加入
          });

        } catch (error) {
          log.error('[开放麦对话流异常]', error);
          sendEvent('error', {
            message: error instanceof Error ? error.message : '未知错误',
          });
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
        'X-Accel-Buffering': 'no',
      },
    });

  } catch (error) {
    log.error('[开放麦对话流失败]', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : '启动讨论失败',
      },
      { status: 500 }
    );
  }
}
