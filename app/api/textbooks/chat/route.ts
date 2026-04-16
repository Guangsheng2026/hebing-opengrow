import { NextRequest, NextResponse } from 'next/server';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';
import { getQuickModelId } from '@/lib/server/model-config-service';

// POST /api/textbooks/chat - 智能助教对话
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { textbook_id, student_id, message } = body;

    if (!textbook_id || !student_id || !message) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const client = new LLMClient(config, customHeaders);
    const supabase = getSupabaseClient();
    
    // 使用统一模型配置服务获取模型 ID
    const modelId = await getQuickModelId('llm');

    // 获取教材的所有章节内容作为知识库
    const { data: chapters } = await supabase
      .from('chapters')
      .select('id, title, raw_text')
      .eq('textbook_id', textbook_id)
      .not('raw_text', 'is', null);

    // 构建知识库上下文
    const knowledgeBase = chapters
      ?.map((c) => `【${c.title}】\n${c.raw_text || ''}`)
      .join('\n\n---\n\n')
      .substring(0, 8000); // 限制上下文长度

    // 获取历史对话
    const { data: history } = await supabase
      .from('chat_messages')
      .select('role, content')
      .eq('textbook_id', textbook_id)
      .eq('student_id', student_id)
      .order('created_at', { ascending: false })
      .limit(10);

    // 构建消息
    const messages = [
      {
        role: 'system' as const,
        content: `你是一位友好的智能助教，专门帮助学生理解教材内容。
你的职责是：
1. 基于教材内容回答学生问题
2. 用通俗易懂的语言解释复杂概念
3. 引导学生思考和探索
4. 鼓励学生提出更多问题

教材知识库：
${knowledgeBase || '暂无教材内容'}`,
      },
      ...(history?.reverse().map((h) => ({
        role: h.role as 'user' | 'assistant',
        content: h.content,
      })) || []),
      {
        role: 'user' as const,
        content: message,
      },
    ];

    // 流式响应
    const stream = client.stream(messages, {
      model: modelId,
      temperature: 0.7,
    });

    let fullResponse = '';
    for await (const chunk of stream) {
      if (chunk.content) {
        fullResponse += chunk.content.toString();
      }
    }

    // 保存对话记录
    await supabase.from('chat_messages').insert([
      {
        textbook_id,
        student_id,
        role: 'user',
        content: message,
      },
      {
        textbook_id,
        student_id,
        role: 'assistant',
        content: fullResponse,
      },
    ]);

    return NextResponse.json({ response: fullResponse });
  } catch (error) {
    console.error('对话失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '对话失败' },
      { status: 500 }
    );
  }
}
