import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { searchUserKnowledge, shouldSearchKnowledge } from '@/lib/knowledge/user-knowledge-service';
import { getQuickModelId } from '@/lib/server/model-config-service';

// 飞书消息验证
function verifyFeishuSignature(timestamp: string, nonce: string, body: string, signature: string): boolean {
  // 简化验证，生产环境需要实现完整签名验证
  return true;
}

// 飞书 Webhook 接收消息
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    console.log('[Feishu] 收到消息:', JSON.stringify(body, null, 2));

    // 飞书事件类型
    const eventType = body.header?.event_type || body.type;
    
    // URL 验证
    if (body.type === 'url_verification') {
      return NextResponse.json({ challenge: body.challenge });
    }

    // 提取消息内容
    const event = body.event || body;
    const message = event.message;
    
    if (!message) {
      return NextResponse.json({ msg: 'no message' });
    }

    const openId = message.open_id || event.open_id || body.open_id;
    const chatId = message.chat_id || event.chat_id;
    const msgType = message.message_type || message.msg_type;
    
    let content = '';
    if (msgType === 'text') {
      const contentObj = JSON.parse(message.content);
      content = contentObj.text || '';
    }

    if (!content || !openId) {
      return NextResponse.json({ msg: 'invalid message' });
    }

    // 查找绑定的用户
    const client_db = getSupabaseClient();
    const { data: binding } = await client_db
      .from('user_social_bindings')
      .select('user_id, platform_user_name')
      .eq('platform', 'feishu')
      .eq('platform_user_id', openId)
      .eq('is_active', true)
      .single();

    if (!binding) {
      // 用户未绑定，提示绑定
      await sendFeishuMessage(openId, chatId, '👋 你好！我是书虫，我还不认识你呢~\n\n请先在AI智能教学平台绑定你的飞书账号，这样我就能陪你读书啦！');
      return NextResponse.json({ msg: 'user not bound' });
    }

    const userId = binding.user_id;
    const userName = binding.platform_user_name || '同学';

    // 保存收到的消息
    await client_db.from('social_messages').insert({
      user_id: userId,
      platform: 'feishu',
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
    if (memory?.weak_subjects?.length) contextParts.push(`薄弱：${memory.weak_subjects.join('、')}`);
    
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
      console.error('[Feishu] 知识库搜索失败:', e);
    }

    // 调用 LLM
    const systemPrompt = `你是书虫，一只住在书里的小虫子。你正在通过飞书和主人聊天。

## 性格
- 自然、随意，像个老朋友
- 说话简短，适合聊天场景
- 偶尔用emoji增加趣味

## 注意
- 你在飞书聊天，消息要简短
- 可以用emoji，但不要太多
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

    // 发送回复
    await sendFeishuMessage(openId, chatId, reply);

    // 保存发送的消息
    await client_db.from('social_messages').insert({
      user_id: userId,
      platform: 'feishu',
      direction: 'outbound',
      content: reply,
    });

    return NextResponse.json({ msg: 'ok' });

  } catch (error) {
    console.error('[Feishu] 处理消息失败:', error);
    return NextResponse.json({ error: '处理失败' }, { status: 500 });
  }
}

// 发送飞书消息
async function sendFeishuMessage(openId: string, chatId: string, content: string): Promise<void> {
  // 注意：实际使用需要配置飞书应用的 App ID 和 App Secret
  // 这里使用简化的 webhooks 方式
  
  const feishuWebhook = process.env.FEISHU_WEBHOOK_URL;
  
  if (!feishuWebhook) {
    console.log('[Feishu] 未配置 Webhook，跳过发送');
    return;
  }

  try {
    // 发送消息到飞书
    const response = await fetch(feishuWebhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        msg_type: 'text',
        content: { text: content }
      })
    });
    
    console.log('[Feishu] 消息发送结果:', await response.text());
  } catch (error) {
    console.error('[Feishu] 发送消息失败:', error);
  }
}

// GET 用于验证
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const challenge = searchParams.get('challenge');
  
  if (challenge) {
    return NextResponse.json({ challenge });
  }
  
  return NextResponse.json({ 
    msg: '书虫飞书机器人已就绪 🐛',
    hint: '请配置飞书应用的机器人，将此 URL 设为消息接收地址'
  });
}
