import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getQuickModelId } from '@/lib/server/model-config-service';

// 生成练习题
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { chapter_id, textbook_id, chapter_title, question_types, difficulty, count = 5 } = body;

    if (!chapter_id && !textbook_id) {
      return NextResponse.json({ error: '缺少章节ID或教材ID' }, { status: 400 });
    }

    const client_db = getSupabaseClient();
    
    // 使用统一模型配置服务获取模型 ID
    const modelId = await getQuickModelId('llm');

    // 获取章节内容
    let chapterContent = '';
    let chapterTitle = chapter_title || '';
    
    if (chapter_id) {
      const { data: chapter } = await client_db
        .from('chapters')
        .select('title, raw_text')
        .eq('id', chapter_id)
        .single();
      
      chapterContent = chapter?.raw_text || '';
      chapterTitle = chapter?.title || chapterTitle;
    } else if (textbook_id) {
      const { data: chapters } = await client_db
        .from('chapters')
        .select('title, raw_text')
        .eq('textbook_id', textbook_id)
        .eq('type', 'content')
        .not('raw_text', 'is', null);
      
      chapterContent = chapters?.map(ch => `## ${ch.title}\n${ch.raw_text}`).join('\n\n') || '';
      chapterTitle = '综合练习';
    }

    // 获取教材标题
    let textbookTitle = '教材';
    if (textbook_id) {
      const { data: textbook } = await client_db
        .from('textbooks')
        .select('title')
        .eq('id', textbook_id)
        .single();
      textbookTitle = textbook?.title || '教材';
    }

    // 如果没有内容，基于章节标题生成通用习题
    if (!chapterContent && chapterTitle) {
      chapterContent = `本章节主题：${chapterTitle}\n\n请根据章节标题，生成相关的练习题。`;
    }

    if (!chapterContent) {
      return NextResponse.json({ error: '章节内容为空，请先生成内容' }, { status: 400 });
    }

    // 构建出题prompt
    const prompt = buildExercisePrompt({
      textbookTitle,
      chapterTitle,
      chapterContent,
      questionTypes: question_types || ['choice', 'fill', 'short'],
      difficulty: difficulty || 'medium',
      count
    });

    // 调用AI生成
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const llmClient = new LLMClient(config, customHeaders);

    let fullResponse = '';
    const stream = await llmClient.stream(
      [{ role: 'user', content: prompt }],
      { model: modelId, temperature: 0.5 }
    );

    for await (const chunk of stream) {
      if (chunk.content) {
        fullResponse += chunk.content.toString();
      }
    }

    // 解析JSON响应
    try {
      // 提取JSON部分
      const jsonMatch = fullResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const exercises = JSON.parse(jsonMatch[0]);
        
        // 保存到数据库
        if (exercises.questions && Array.isArray(exercises.questions)) {
          // 转换数据格式，确保字段名正确
          const formattedQuestions = exercises.questions.map((q: any, index: number) => ({
            id: `${chapter_id || textbook_id}_ex_${Date.now()}_${index}`,
            question_type: q.type || 'choice',
            question: q.question,
            options: q.options || null,
            answer: q.answer,
            explanation: q.explanation || '',
            difficulty: difficulty || 'medium',
            knowledge_points: q.knowledge_points || [],
          }));

          // 保存到数据库
          const { data: savedExercises, error } = await client_db
            .from('exercises')
            .insert(
              formattedQuestions.map((q: any) => ({
                chapter_id: chapter_id || null,
                textbook_id: textbook_id,
                question_type: q.question_type,
                question: q.question,
                options: q.options,
                answer: q.answer,
                explanation: q.explanation,
                difficulty: q.difficulty,
                knowledge_points: q.knowledge_points,
                order_index: parseInt(q.id.split('_').pop() || '0')
              }))
            )
            .select();

          if (error) {
            console.error('保存练习题失败:', error);
          }

          return NextResponse.json({ 
            exercises: savedExercises || formattedQuestions,
            chapterTitle 
          });
        }
      }
    } catch (parseError) {
      console.error('解析练习题失败:', parseError);
      // 返回原始响应
      return NextResponse.json({ 
        raw: fullResponse,
        error: '解析失败，请重试' 
      }, { status: 500 });
    }

    return NextResponse.json({ error: '生成失败' }, { status: 500 });

  } catch (error) {
    console.error('生成练习题失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '生成失败' },
      { status: 500 }
    );
  }
}

// 获取练习题
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const chapterId = searchParams.get('chapter_id');
    const textbookId = searchParams.get('textbook_id');

    const client_db = getSupabaseClient();
    let query = client_db.from('exercises').select('*');

    if (chapterId) {
      query = query.eq('chapter_id', chapterId);
    } else if (textbookId) {
      query = query.eq('textbook_id', textbookId);
    } else {
      return NextResponse.json({ error: '缺少参数' }, { status: 400 });
    }

    const { data, error } = await query.order('order_index');

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ exercises: data || [] });

  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}

// 构建出题prompt
function buildExercisePrompt(params: {
  textbookTitle: string;
  chapterTitle: string;
  chapterContent: string;
  questionTypes: string[];
  difficulty: string;
  count: number;
}): string {
  const { textbookTitle, chapterTitle, chapterContent, questionTypes, difficulty, count } = params;

  const typeNames: Record<string, string> = {
    choice: '选择题',
    fill: '填空题',
    short: '简答题',
    calculation: '计算题',
    proof: '证明题'
  };

  const difficultyDesc: Record<string, string> = {
    easy: '基础题，考查基本概念和简单应用',
    medium: '中等难度，考查综合理解和应用',
    hard: '较难题，考查深入理解和灵活运用'
  };

  return `你是一位专业的${textbookTitle}教师，请根据以下章节内容生成${count}道练习题。

## 章节内容

### ${chapterTitle}

${chapterContent.substring(0, 3000)}${chapterContent.length > 3000 ? '...(内容过长，已截断)' : ''}

## 出题要求

1. **题目类型**：${questionTypes.map(t => typeNames[t] || t).join('、')}
2. **难度等级**：${difficultyDesc[difficulty] || difficultyDesc.medium}
3. **题目数量**：共${count}道题
4. **覆盖知识点**：尽量覆盖本章节的主要知识点

## 输出格式

请严格按照以下JSON格式输出，不要有其他内容：

{
  "questions": [
    {
      "type": "choice",
      "question": "题干内容",
      "options": ["A. 选项1", "B. 选项2", "C. 选项3", "D. 选项4"],
      "answer": "A",
      "explanation": "详细解析...",
      "knowledge_points": ["知识点1", "知识点2"]
    },
    {
      "type": "fill",
      "question": "题干内容，____处填空",
      "answer": "答案",
      "explanation": "详细解析...",
      "knowledge_points": ["知识点"]
    },
    {
      "type": "short",
      "question": "简答题题干",
      "answer": "参考答案...",
      "explanation": "评分要点和解析...",
      "knowledge_points": ["知识点"]
    }
  ]
}

## 注意事项

1. 选择题要有4个选项，只有1个正确答案
2. 填空题用____表示填空位置
3. 简答题要提供完整的参考答案
4. 每道题都要有详细解析，帮助学生理解
5. 知识点要准确对应章节内容

请直接输出JSON，不要有其他文字。`;
}
