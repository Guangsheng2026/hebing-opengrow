/**
 * 开放麦学生发言 API
 * 
 * POST /api/open-mic/sessions/[id]/chat
 * 
 * 功能：处理学生消息，AI角色回应
 * 特点：流式输出，TTS准备
 */

import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@/lib/logger';
import { getQuickModelId } from '@/lib/server/model-config-service';

const log = createLogger('OpenMicChatAPI');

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

// 构建 Agent 系统提示词
function buildAgentSystemPrompt(agent: {
  name: string;
  role: string;
  personality: string;
  perspective: string;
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
1. 发言要有深度，提供有价值的观点和见解
2. 可以引用相关案例、数据或亲身经历来支撑观点
3. 回应他人观点时，要具体分析，不要泛泛而谈
4. 保持专业但亲切的讨论氛围
5. 每次发言200-400字，要充分展开论述
6. 避免敷衍的客套话

【你的立场】
${agent.perspective}`;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: sessionId } = await params;
    const body = await request.json();
    const { userMessage, conversationHistory = [] } = body;

    // 测试模式
    const isTestMode = request.headers.get('X-Test-Mode') === 'true';
    log.info(`[开放麦聊天] 会话: ${sessionId}, 用户消息: ${userMessage?.slice(0, 50)}...`);

    if (!userMessage) {
      return NextResponse.json(
        { success: false, error: '用户消息不能为空' },
        { status: 400 }
      );
    }

    // 获取会话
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
      log.error('[开放麦聊天] SQL 查询会话失败:', error);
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
      log.error('[开放麦聊天] SQL 查询参与者失败:', error);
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

    // 构建对话历史
    const dialogueHistory = conversationHistory.map((d: any) => ({
      speaker: d.sender || d.speaker || '学生',
      content: d.content || d.text || '',
    }));
    dialogueHistory.push({ speaker: '学生', content: userMessage });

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

        try {
          // 让1-2个AI角色回应学生
          const respondCount = Math.min(2, aiParticipants.length);
          
          for (let i = 0; i < respondCount; i++) {
            const agent = aiParticipants[i];
            
            // 跳过主持人，让其他角色先说
            if (agent.role === 'moderator' && i === 0) continue;

            log.info(`[开放麦聊天] ${agent.name} 回应学生`);

            sendEvent('thinking', {
              stage: 'responding',
              agentId: agent.id,
              agentName: agent.name,
            });

            const systemPrompt = buildAgentSystemPrompt({
              name: agent.name,
              role: agent.role,
              personality: agent.personality || '',
              perspective: agent.perspective || '',
            });

            // 构建用户提示词
            const userPrompt = `【讨论主题】
${session.topic || '通用话题'}

【之前的讨论】
${dialogueHistory.slice(-5).map((d: any) => `${d.speaker}：${d.content}`).join('\n\n')}

现在学生发表了自己的观点："${userMessage}"

请以${agent.name}的身份，回应学生的发言。要：
1. 具体评价学生的观点（哪里说得好，哪里可以深入）
2. 提出新的问题或角度
3. 引导讨论继续深入
4. 发言要有深度，200-400字，不要敷衍`;

            // 流式生成
            let fullContent = '';
            for await (const chunk of streamLLM(systemPrompt, userPrompt)) {
              fullContent += chunk;
              sendEvent('streaming', {
                participantId: agent.id,
                participantName: agent.name,
                content: chunk,
                isComplete: false,
              });
            }

            // 确保内容有意义
            if (!fullContent || fullContent.length < 30) {
              fullContent = `感谢${dialogueHistory[dialogueHistory.length - 1].speaker}的发言！你的观点很有意思。\n\n我认为${userMessage}这个话题确实值得深入探讨。从我的角度来看，我们可以从几个不同的层面来理解这个问题...`;
            }

            // 保存对话
            const dialogueId = `dialogue-${Date.now()}-${Math.random().toString(36).slice(2)}`;
            try {
              await executeRawSQL(
                `INSERT INTO open_mic_dialogues (id, session_id, participant_id, content, turn_order, metadata)
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [dialogueId, sessionId, agent.id, fullContent, dialogueHistory.length, '{}']
              );
            } catch (dbError) {
              log.warn('[开放麦聊天] 保存对话失败:', dbError);
            }

            dialogueHistory.push({ speaker: agent.name, content: fullContent });

            sendEvent('dialogue_complete', {
              id: dialogueId,
              participantId: agent.id,
              participantName: agent.name,
              participantColor: agent.metadata?.color || '#888',
              content: fullContent,
              turnOrder: dialogueHistory.length - 1,
              isHost: agent.role === 'moderator',
            });

            sendEvent('tts_ready', {
              participantId: agent.id,
              content: fullContent,
              voice: agent.metadata?.voice || 'zh_female_xiaohe_uranus_bigtts',
            });

            // 回应之间稍作停顿
            await new Promise(resolve => setTimeout(resolve, 300));
          }

          // 主持人总结（如果之前没有发言）
          const host = aiParticipants.find((p: any) => p.role === 'moderator');
          if (host && dialogueHistory.length <= 3) {
            log.info(`[开放麦聊天] 主持人 ${host.name} 总结`);

            sendEvent('thinking', {
              stage: 'summarizing',
              agentId: host.id,
              agentName: host.name,
            });

            const systemPrompt = buildAgentSystemPrompt({
              name: host.name,
              role: host.role,
              personality: host.personality || '',
              perspective: host.perspective || '',
            });

            const userPrompt = `【讨论主题】
${session.topic || '通用话题'}

【讨论内容】
${dialogueHistory.map((d: any) => `${d.speaker}：${d.content}`).join('\n\n')}

作为主持人，请对以上讨论进行总结和点评：
1. 总结各方观点的核心
2. 指出讨论的亮点
3. 提出进一步思考的问题
4. 引导讨论继续深入`;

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

            if (fullContent && fullContent.length > 30) {
              const dialogueId = `dialogue-${Date.now()}-${Math.random().toString(36).slice(2)}`;
              try {
                await executeRawSQL(
                  `INSERT INTO open_mic_dialogues (id, session_id, participant_id, content, turn_order, metadata)
                   VALUES ($1, $2, $3, $4, $5, $6)`,
                  [dialogueId, sessionId, host.id, fullContent, dialogueHistory.length, '{}']
                );
              } catch (dbError) {
                log.warn('[开放麦聊天] 保存主持人总结失败:', dbError);
              }

              sendEvent('dialogue_complete', {
                id: dialogueId,
                participantId: host.id,
                participantName: host.name,
                participantColor: host.metadata?.color || '#FF8C42',
                content: fullContent,
                turnOrder: dialogueHistory.length,
                isHost: true,
              });

              sendEvent('tts_ready', {
                participantId: host.id,
                content: fullContent,
                voice: host.metadata?.voice || 'zh_female_xiaohe_uranus_bigtts',
              });
            }
          }

          sendEvent('complete', {
            sessionId,
            waitingForUser: true,
          });

        } catch (error) {
          log.error('[开放麦聊天异常]', error);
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
    log.error('[开放麦聊天失败]', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '聊天失败' },
      { status: 500 }
    );
  }
}
