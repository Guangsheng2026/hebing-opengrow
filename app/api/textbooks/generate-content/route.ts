import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getQuickModelId } from '@/lib/server/model-config-service';

// AI 生成章节内容
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { chapter_id, generate_all, textbook_id } = body;

    const client_db = getSupabaseClient();
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const llmClient = new LLMClient(config, customHeaders);
    
    // 使用统一模型配置服务获取模型 ID
    const modelId = await getQuickModelId('llm');

    if (generate_all && textbook_id) {
      // 批量生成：生成教材中所有内容为空的章节
      const { data: chapters } = await client_db
        .from('chapters')
        .select('id, title, level')
        .eq('textbook_id', textbook_id)
        .eq('type', 'content')
        .is('content', null)
        .order('order_index');

      if (!chapters || chapters.length === 0) {
        return NextResponse.json({ 
          success: true, 
          generated: 0,
          message: '没有需要生成的章节' 
        });
      }

      let generatedCount = 0;
      const results: { id: string; title: string; success: boolean }[] = [];

      for (const chapter of chapters) {
        try {
          const prompt = `请为以下教材章节生成教学内容，以Markdown格式输出。

章节标题：${chapter.title}

要求：
1. 内容专业准确，适合教学
2. 结构清晰，使用Markdown格式
3. 包含概念解释、示例、要点总结
4. 字数约1000-2000字
5. 可使用标题(##)、列表(-)、代码块、公式等

直接输出内容，不要包裹在代码块中。`;

          const response = await llmClient.invoke(
            [{ role: 'user', content: prompt }],
            { model: modelId, temperature: 0.7 }
          );

          await client_db
            .from('chapters')
            .update({ content: response.content })
            .eq('id', chapter.id);

          results.push({ id: chapter.id, title: chapter.title, success: true });
          generatedCount++;
        } catch (error) {
          results.push({ id: chapter.id, title: chapter.title, success: false });
          console.error(`生成章节 ${chapter.title} 失败:`, error);
        }
      }

      return NextResponse.json({ 
        success: true, 
        generated: generatedCount,
        total: chapters.length,
        results 
      });
    } else if (chapter_id) {
      // 单章节生成
      const { data: chapter } = await client_db
        .from('chapters')
        .select('id, title, textbook_id')
        .eq('id', chapter_id)
        .single();

      if (!chapter) {
        return NextResponse.json({ error: '章节不存在' }, { status: 404 });
      }

      const prompt = `请为以下教材章节生成教学内容，以Markdown格式输出。

章节标题：${chapter.title}

要求：
1. 内容专业准确，适合教学
2. 结构清晰，使用Markdown格式
3. 包含概念解释、示例、要点总结
4. 字数约1000-2000字
5. 可使用标题(##)、列表(-)、代码块、公式等

直接输出内容，不要包裹在代码块中。`;

      const response = await llmClient.invoke(
        [{ role: 'user', content: prompt }],
        { model: modelId, temperature: 0.7 }
      );

      await client_db
        .from('chapters')
        .update({ content: response.content })
        .eq('id', chapter_id);

      return NextResponse.json({ 
        success: true, 
        content: response.content,
        message: '内容生成成功' 
      });
    } else {
      return NextResponse.json({ error: '请提供chapter_id或textbook_id' }, { status: 400 });
    }

  } catch (error) {
    console.error('生成内容失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '生成失败' },
      { status: 500 }
    );
  }
}
