import { NextRequest, NextResponse } from 'next/server';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';
import { getQuickModelId } from '@/lib/server/model-config-service';

// POST /api/textbooks/generate-course - 生成章节课程
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { chapter_id, content, title } = body;

    if (!chapter_id || !content) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const client = new LLMClient(config, customHeaders);
    
    // 使用统一模型配置服务获取模型 ID
    const modelId = await getQuickModelId('llm');

    // 使用 LLM 生成课程大纲
    const messages = [
      {
        role: 'system' as const,
        content: `你是一位专业的教材讲解员。请根据提供的章节内容，生成一份简洁的课程讲解大纲。
输出格式要求（JSON）：
{
  "title": "课程标题",
  "sections": [
    {
      "title": "章节标题",
      "content": "讲解要点",
      "duration": 60
    }
  ],
  "keyPoints": ["知识点1", "知识点2"],
  "summary": "本节总结"
}`,
      },
      {
        role: 'user' as const,
        content: `章节标题：${title}\n\n章节内容：\n${content}`,
      },
    ];

    const response = await client.invoke(messages, {
      model: modelId,
      temperature: 0.7,
    });

    // 解析响应
    let lesson;
    try {
      // 尝试提取 JSON
      const jsonMatch = response.content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        lesson = JSON.parse(jsonMatch[0]);
      } else {
        lesson = {
          title: title,
          sections: [{ title: '讲解', content: response.content }],
        };
      }
    } catch {
      lesson = {
        title: title,
        sections: [{ title: '讲解', content: response.content }],
      };
    }

    // 保存到数据库
    const supabase = getSupabaseClient();
    await supabase
      .from('chapters')
      .update({ lesson_content: lesson })
      .eq('id', chapter_id);

    return NextResponse.json({ lesson });
  } catch (error) {
    console.error('生成课程失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '生成失败' },
      { status: 500 }
    );
  }
}
