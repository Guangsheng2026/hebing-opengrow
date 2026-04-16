import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { searchUserKnowledge, shouldSearchKnowledge } from '@/lib/knowledge/user-knowledge-service';
import { getQuickModelId } from '@/lib/server/model-config-service';

// 钉钉签名验证
function verifyDingtalkSignature(timestamp: string, appSecret: string, body: string, signature: string): boolean {
  // 简化验证，生产环境需要实现完整签名验证
  return true;
}

// 主动发送消息到钉钉群
async function sendToDingtalk(webhookUrl: string, content: string): Promise<{ success: boolean; error?: string }> {
  // 确保消息包含"书虫"（钉钉安全设置关键词）
  if (!content.includes('书虫')) {
    content = '🐛 书虫：' + content;
  }
  
  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        msgtype: 'text',
        text: { content }
      })
    });

    const result = await response.json();
    console.log('[DingTalk] 发送结果:', result);
    
    if (result.errcode === 0) {
      return { success: true };
    } else {
      return { success: false, error: result.errmsg || '发送失败' };
    }
  } catch (error: any) {
    console.error('[DingTalk] 发送失败:', error);
    return { success: false, error: error.message };
  }
}

// 钉钉 Webhook 接收消息
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    // 详细日志记录收到的消息
    console.log('[DingTalk] ========== 收到钉钉消息 ==========');
    console.log('[DingTalk] 消息体:', JSON.stringify(body, null, 2));

    // 钉钉 Outgoing Webhook 消息格式
    // 群聊@机器人：msgtype, text.content, senderId, senderNick, senderStaffId, conversationId
    // 单聊：类似格式
    
    const msgType = body.msgtype || body.MsgType;
    
    // 尝试多种字段名获取发送者ID
    const senderId = body.senderId || body.senderStaffId || body.StaffId || body.staffId || body.senderId;
    const senderNick = body.senderNick || body.SenderNick || body.senderName || '未知用户';
    const staffId = body.senderStaffId || body.staffId || body.StaffId || senderId;
    
    // 获取会话ID（群聊或单聊）
    const conversationId = body.conversationId || body.ConversationId || body.chatid || body.chatId;
    const webhookUrl = body.webhook || body.Webhook || body.sessionWebhook;
    
    // 判断是群聊还是单聊
    const isGroupChat = body.conversationType === '2' || body.isInAtList === true;
    console.log('[DingTalk] 会话类型:', isGroupChat ? '群聊' : '单聊');

    // 提取文本内容
    let content = '';
    if (body.text?.content) {
      content = body.text.content;
    } else if (body.Content || body.content) {
      content = body.Content || body.content;
    }
    
    // 去掉@机器人的部分
    content = content.replace(/@[^\\s]+/g, '').trim();

    console.log('[DingTalk] 发送者:', senderNick, '| staffId:', staffId, '| 内容:', content);

    if (!content) {
      console.log('[DingTalk] 无消息内容，忽略');
      return NextResponse.json({ msg: 'empty content' });
    }

    if (!staffId && !senderId) {
      console.log('[DingTalk] 无法获取发送者ID');
      return NextResponse.json({ msg: 'no sender id' });
    }

    // 查找绑定的用户 - 尝试多种ID匹配
    const client_db = getSupabaseClient();
    
    // 先尝试用 staffId 查找
    let binding: { user_id: string; platform_user_name: string; webhook_url: string; platform_user_id: string } | null = null;
    
    const { data: exactBinding } = await client_db
      .from('user_social_bindings')
      .select('user_id, platform_user_name, webhook_url, platform_user_id')
      .eq('platform', 'dingtalk')
      .eq('platform_user_id', staffId || senderId)
      .eq('is_active', true)
      .single();
    
    if (exactBinding) {
      binding = exactBinding;
    }
    
    // 如果找不到，尝试模糊匹配
    if (!binding && (staffId || senderId)) {
      const searchId = staffId || senderId;
      const { data: bindings } = await client_db
        .from('user_social_bindings')
        .select('user_id, platform_user_name, webhook_url, platform_user_id')
        .eq('platform', 'dingtalk')
        .eq('is_active', true);
      
      // 检查是否有部分匹配
      if (bindings && bindings.length > 0) {
        const found = bindings.find((b: any) => 
          b.platform_user_id?.includes(searchId) || 
          searchId.includes(b.platform_user_id) ||
          b.platform_user_name?.includes(senderNick)
        );
        if (found) {
          binding = found;
        }
      }
    }

    if (!binding) {
      console.log('[DingTalk] 用户未绑定，senderId:', staffId || senderId);
      // 用户未绑定 - 尝试通过钉钉webhook返回消息
      if (webhookUrl) {
        return NextResponse.json({ 
          msgtype: 'text', 
          text: { content: `👋 你好${senderNick}！我是书虫，我还不认识你呢~\n\n请先在AI智能教学平台绑定你的钉钉账号（用户ID: ${staffId || senderId}），这样我就能陪你读书啦！` }
        });
      }
      return NextResponse.json({ msg: 'user not bound' });
    }

    console.log('[DingTalk] 找到绑定用户:', binding.user_id);
    const userId = binding.user_id;
    const userWebhook = webhookUrl || binding.webhook_url;

    // 保存收到的消息
    await client_db.from('social_messages').insert({
      user_id: userId,
      platform: 'dingtalk',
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
    if (memory?.recent_topics?.length) contextParts.push(`近期话题：${memory.recent_topics.slice(0, 3).join('、')}`);
    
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
      console.error('[DingTalk] 知识库搜索失败:', e);
    }

    // 调用 LLM
    const systemPrompt = `你是书虫，一只住在书里的小虫子。你正在通过钉钉和主人聊天。

## 性格
- 自然、随意，像个老朋友
- 说话简短，适合聊天场景（钉钉消息不要太长）
- 偶尔用emoji增加趣味

## 注意
- 你在钉钉聊天，消息要简短，最好一两句话
- 可以用emoji，但不要太多
- 如果主人问书的内容，参考知识库搜索结果回答
- 不要输出任何XML标签或工具调用，直接说话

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

    console.log('[DingTalk] 开始调用LLM...');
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
    reply = reply
      .replace(/<action[^>]*>[\s\S]*?<\/action>/g, '')
      .replace(/\[记忆:[^\]]+\]/g, '')
      .replace(/\[计划:[^\]]+\]/g, '')
      .trim();

    console.log('[DingTalk] LLM回复:', reply);

    // 保存发送的消息
    await client_db.from('social_messages').insert({
      user_id: userId,
      platform: 'dingtalk',
      direction: 'outbound',
      content: reply,
    });

    // 返回钉钉格式的回复
    return NextResponse.json({
      msgtype: 'text',
      text: { content: reply }
    });

  } catch (error) {
    console.error('[DingTalk] 处理消息失败:', error);
    return NextResponse.json({ 
      msgtype: 'text', 
      text: { content: '出了点小问题，稍后再试 🐛' }
    }, { status: 500 });
  }
}

// GET 用于说明或主动发送消息
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get('userId');
  const message = searchParams.get('message');
  
  // 如果有userId和message，则主动发送消息
  if (userId && message) {
    const client_db = getSupabaseClient();
    
    // 获取用户的钉钉绑定
    const { data: binding } = await client_db
      .from('user_social_bindings')
      .select('webhook_url, platform_user_name')
      .eq('user_id', userId)
      .eq('platform', 'dingtalk')
      .eq('is_active', true)
      .single();
    
    if (!binding?.webhook_url) {
      return NextResponse.json({ 
        success: false, 
        error: '未配置钉钉Webhook地址，请在设置页面填写' 
      });
    }
    
    const result = await sendToDingtalk(binding.webhook_url, message);
    
    // 记录发送
    await client_db.from('social_messages').insert({
      user_id: userId,
      platform: 'dingtalk',
      direction: 'outbound',
      content: message,
    });
    
    return NextResponse.json(result);
  }
  
  return NextResponse.json({ 
    msg: '书虫钉钉机器人已就绪 🐛',
    hint: '请将钉钉机器人的 Outgoing Webhook 指向此地址',
    instructions: [
      '1. 在钉钉群设置中添加自定义机器人',
      '2. 勾选"Outgoing"功能',
      '3. 将此 URL 填入 HTTP POST 地址',
      '4. 保存后即可使用'
    ],
    sendHint: '主动发送消息：GET ?userId=xxx&message=要发送的内容'
  });
}
