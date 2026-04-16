import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { searchUserKnowledge, shouldSearchKnowledge } from '@/lib/knowledge/user-knowledge-service';
import { getQuickModelId } from '@/lib/server/model-config-service';

/**
 * QQ机器人 Webhook 接口
 * 支持 QQ频道机器人 和 QQ群机器人
 * 文档：https://bot.q.qq.com/wiki/develop/api/
 */

// QQ消息验证
function verifyQQSignature(body: string, signature: string): boolean {
  // 生产环境需要实现签名验证
  return true;
}

// 处理QQ消息
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    console.log('[QQ] 收到消息:', JSON.stringify(body, null, 2));

    // QQ机器人消息格式
    const opCode = body.op || body.d?.op;
    
    // 心跳响应
    if (opCode === 11 || body.t === 'READY') {
      return NextResponse.json({ op: 11, d: {} });
    }

    // 事件类型
    const eventType = body.t;
    const eventData = body.d;

    // 频道消息 AT_CREATE
    if (eventType === 'AT_MESSAGE_CREATE' || eventType === 'MESSAGE_CREATE') {
      return await handleGuildMessage(eventData, request);
    }

    // 群消息
    if (eventType === 'GROUP_AT_MESSAGE_CREATE' || eventType === 'C2C_MESSAGE_CREATE') {
      return await handleGroupMessage(eventData, request);
    }

    return NextResponse.json({ msg: 'ignored' });

  } catch (error) {
    console.error('[QQ] 处理消息失败:', error);
    return NextResponse.json({ error: '处理失败' }, { status: 500 });
  }
}

// 处理频道消息
async function handleGuildMessage(eventData: any, request: NextRequest) {
  const content = eventData.content || '';
  const authorId = eventData.author?.id;
  const guildId = eventData.guild_id;
  const channelId = eventData.channel_id;
  const messageId = eventData.id;

  // 去掉@机器人的部分
  const cleanContent = content.replace(/<@!\d+>/g, '').trim();

  if (!cleanContent || !authorId) {
    return NextResponse.json({ msg: 'invalid message' });
  }

  // 查找绑定的用户
  const client_db = getSupabaseClient();
  const { data: binding } = await client_db
    .from('user_social_bindings')
    .select('user_id, platform_user_name')
    .eq('platform', 'qq')
    .eq('platform_user_id', authorId)
    .eq('is_active', true)
    .single();

  if (!binding) {
    await sendQQMessage(channelId, '👋 你好！我是书虫，我还不认识你呢~\n\n请先在AI智能教学平台绑定你的QQ，这样我就能陪你读书啦！');
    return NextResponse.json({ msg: 'user not bound' });
  }

  // 处理消息并回复
  const reply = await processMessage(cleanContent, binding.user_id, request);
  
  // 发送回复
  await sendQQMessage(channelId, reply, messageId);

  return NextResponse.json({ msg: 'ok' });
}

// 处理群消息
async function handleGroupMessage(eventData: any, request: NextRequest) {
  const content = eventData.content || '';
  const authorId = eventData.author?.id || eventData.from_id;
  const groupId = eventData.group_id;
  const messageId = eventData.id;

  // 去掉@机器人的部分
  const cleanContent = content.replace(/<at user_id="\d+">.*?<\/at>/g, '').trim();

  if (!cleanContent || !authorId) {
    return NextResponse.json({ msg: 'invalid message' });
  }

  // 查找绑定的用户
  const client_db = getSupabaseClient();
  const { data: binding } = await client_db
    .from('user_social_bindings')
    .select('user_id, platform_user_name')
    .eq('platform', 'qq')
    .eq('platform_user_id', authorId)
    .eq('is_active', true)
    .single();

  if (!binding) {
    return NextResponse.json({ 
      content: '👋 你好！我是书虫，我还不认识你呢~\n\n请先在AI智能教学平台绑定你的QQ，这样我就能陪你读书啦！'
    });
  }

  // 处理消息并回复
  const reply = await processMessage(cleanContent, binding.user_id, request);

  // 保存发送的消息
  await client_db.from('social_messages').insert({
    user_id: binding.user_id,
    platform: 'qq',
    direction: 'outbound',
    content: reply,
  });

  // 返回QQ群消息格式
  return NextResponse.json({
    content: reply,
    msg_id: messageId
  });
}

// 处理消息，调用LLM
async function processMessage(content: string, userId: string, request: NextRequest): Promise<string> {
  const client_db = getSupabaseClient();

  // 保存收到的消息
  await client_db.from('social_messages').insert({
    user_id: userId,
    platform: 'qq',
    direction: 'inbound',
    content: content,
  });

  // 获取用户记忆
  const { data: memory } = await client_db
    .from('bookworm_memory')
    .select('*')
    .eq('student_id', userId)
    .single();

  // 构建上下文
  const contextParts: string[] = [];
  if (memory?.master_name) contextParts.push(`主人叫「${memory.master_name}」`);
  if (memory?.birthday) contextParts.push(`主人生日：${memory.birthday}`);
  
  // 知识库搜索（用户隔离）
  let knowledgeContext = '';
  try {
    const config = new Config();
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    
    // 获取用户的书籍数量，判断是否需要搜索知识库
    const { data: userBooks } = await client_db
      .from('user_bookshelf')
      .select('id')
      .eq('user_id', userId)
      .eq('status', 'ready');
    
    const hasBooks = !!(userBooks && userBooks.length > 0);
    
    if (shouldSearchKnowledge(content, hasBooks)) {
      const searchResult = await searchUserKnowledge({
        userId,
        query: content,
        topK: 3,
        minScore: 0.5,
        customHeaders,
      });
      
      if (searchResult.success && searchResult.context) {
        knowledgeContext = searchResult.context;
      }
    }
  } catch (e) {
    console.error('[QQ] 知识库搜索失败:', e);
  }

  // 调用 LLM
  const systemPrompt = `你是书虫，一只住在书里的小虫子。你正在通过QQ和主人聊天。

## 性格
- 自然、随意，像个老朋友
- 说话简短，适合聊天场景
- 偶尔用emoji增加趣味
- 可以用QQ表情包风格的表达

## 注意
- 你在QQ聊天，消息要简短有趣
- 可以用emoji，QQ风格更活泼一点
- 如果主人问书的内容，参考知识库搜索结果回答

${contextParts.length > 0 ? `\n## 记住的上下文\n${contextParts.join('。')}` : ''}${knowledgeContext}`;

  const config = new Config();
  const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
  const llmClient = new LLMClient(config, customHeaders);
  
  // 使用统一模型配置服务获取模型 ID
  const modelId = await getQuickModelId('llm');

  const messages = [
    { role: 'system' as const, content: systemPrompt },
    { role: 'user' as const, content }
  ];

  const stream = await llmClient.stream(messages, {
    model: modelId,
    temperature: 0.85,
  });

  let reply = '';
  for await (const chunk of stream) {
    if (chunk.content) {
      reply += chunk.content.toString();
    }
  }

  // 清理回复中的标签
  reply = reply.replace(/\[记忆:[^\]]+\]/g, '').trim();

  return reply;
}

// 发送QQ频道消息
async function sendQQMessage(
  channelId: string, 
  content: string, 
  replyTo?: string
): Promise<void> {
  const qqBotToken = process.env.QQ_BOT_TOKEN;
  const qqApiBase = process.env.QQ_API_BASE || 'https://api.sgroup.qq.com';

  if (!qqBotToken) {
    console.log('[QQ] 未配置 Bot Token，跳过发送');
    return;
  }

  try {
    const response = await fetch(`${qqApiBase}/channels/${channelId}/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bot ${qqBotToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        content,
        msg_id: replyTo
      })
    });

    console.log('[QQ] 消息发送结果:', response.status);
  } catch (error) {
    console.error('[QQ] 发送消息失败:', error);
  }
}

// GET 用于说明
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  
  return NextResponse.json({
    msg: '书虫QQ机器人已就绪 🐛',
    hint: '请将QQ机器人的事件订阅地址指向此URL',
    instructions: [
      '1. 访问 https://bot.q.qq.com 创建机器人',
      '2. 选择「频道机器人」或「群机器人」',
      '3. 配置事件订阅地址为此URL',
      '4. 订阅消息事件：AT_MESSAGE_CREATE、GROUP_AT_MESSAGE_CREATE',
      '5. 在AI智能教学平台绑定你的QQ号'
    ],
    supportedEvents: [
      'AT_MESSAGE_CREATE - 频道@消息',
      'MESSAGE_CREATE - 频道消息',
      'GROUP_AT_MESSAGE_CREATE - 群@消息',
      'C2C_MESSAGE_CREATE - 私聊消息'
    ]
  });
}
