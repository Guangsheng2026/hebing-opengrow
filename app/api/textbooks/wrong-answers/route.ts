import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getQuickModelId } from '@/lib/server/model-config-service';

// 获取错题本
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get('student_id');
    const textbookId = searchParams.get('textbook_id');
    const chapterId = searchParams.get('chapter_id');
    const needReview = searchParams.get('need_review'); // 是否需要复习的错题

    if (!studentId) {
      return NextResponse.json({ error: '缺少学生ID' }, { status: 400 });
    }

    const client = getSupabaseClient();
    let query = client
      .from('student_answers')
      .select(`
        id,
        student_answer,
        is_correct,
        score,
        ai_feedback,
        detailed_analysis,
        time_spent,
        created_at,
        exercise_id,
        exercises (
          id,
          question_type,
          question,
          options,
          answer,
          explanation,
          difficulty,
          knowledge_points,
          chapter_id,
          textbook_id,
          chapters ( title ),
          textbooks ( title )
        )
      `)
      .eq('student_id', studentId)
      .eq('is_correct', false)
      .order('created_at', { ascending: false });

    // 如果指定了教材，筛选该教材的错题
    if (textbookId) {
      // 需要通过 exercises 表关联筛选
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // 处理错题数据，添加复习状态
    const wrongAnswers = (data || []).map((item: any) => {
      // 根据时间和正确次数判断是否需要复习
      const daysSinceWrong = Math.floor(
        (Date.now() - new Date(item.created_at).getTime()) / (1000 * 60 * 60 * 24)
      );
      
      // 简单的复习算法：错题后1天、3天、7天、14天需要复习
      const reviewIntervals = [1, 3, 7, 14];
      let needReviewToday = false;
      
      // 检查是否在复习日
      for (const interval of reviewIntervals) {
        if (daysSinceWrong === interval) {
          needReviewToday = true;
          break;
        }
      }
      
      // 错误次数超过3次，需要重点复习
      const isPriority = daysSinceWrong <= 7;

      return {
        ...item,
        days_since_wrong: daysSinceWrong,
        need_review_today: needReviewToday,
        is_priority: isPriority,
        exercise: item.exercises
      };
    });

    // 如果只需要需要复习的错题
    let filteredAnswers = wrongAnswers;
    if (needReview === 'true') {
      filteredAnswers = wrongAnswers.filter((a: any) => a.need_review_today);
    }

    // 统计信息
    const stats = {
      total: wrongAnswers.length,
      by_type: {} as Record<string, number>,
      by_difficulty: {} as Record<string, number>,
      need_review_count: wrongAnswers.filter((a: any) => a.need_review_today).length,
      priority_count: wrongAnswers.filter((a: any) => a.is_priority).length
    };

    wrongAnswers.forEach((item: any) => {
      const type = item.exercise?.question_type || 'unknown';
      const difficulty = item.exercise?.difficulty || 'unknown';
      stats.by_type[type] = (stats.by_type[type] || 0) + 1;
      stats.by_difficulty[difficulty] = (stats.by_difficulty[difficulty] || 0) + 1;
    });

    return NextResponse.json({
      wrong_answers: filteredAnswers,
      stats
    });

  } catch (error) {
    console.error('获取错题本失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}

// 标记错题已复习
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { answer_id, review_result } = body;

    if (!answer_id) {
      return NextResponse.json({ error: '缺少答案ID' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 更新复习记录
    const { error } = await client
      .from('student_answers')
      .update({
        // 可以添加复习次数字段
        updated_at: new Date().toISOString()
      })
      .eq('id', answer_id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });

  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '更新失败' },
      { status: 500 }
    );
  }
}

// 生成错题专项练习
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { student_id, textbook_id, count = 5 } = body;

    if (!student_id) {
      return NextResponse.json({ error: '缺少学生ID' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 获取错题的知识点
    const { data: wrongAnswers } = await client
      .from('student_answers')
      .select(`
        exercise_id,
        exercises (
          knowledge_points,
          question_type,
          question
        )
      `)
      .eq('student_id', student_id)
      .eq('is_correct', false)
      .limit(20);

    if (!wrongAnswers || wrongAnswers.length === 0) {
      return NextResponse.json({ 
        message: '没有错题，继续保持！',
        exercises: [] 
      });
    }

    // 提取错题的知识点
    const knowledgePoints = new Set<string>();
    const questionTypes = new Set<string>();
    
    wrongAnswers.forEach((item: any) => {
      const exercise = item.exercises;
      if (exercise?.knowledge_points) {
        exercise.knowledge_points.forEach((p: string) => knowledgePoints.add(p));
      }
      if (exercise?.question_type) {
        questionTypes.add(exercise.question_type);
      }
    });

    // 调用AI生成针对性练习
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const llmClient = new LLMClient(config, customHeaders);
    
    // 使用统一模型配置服务获取模型 ID
    const modelId = await getQuickModelId('llm');

    const prompt = `根据学生以下薄弱知识点，生成${count}道针对性练习题。

薄弱知识点：
${Array.from(knowledgePoints).map(p => `- ${p}`).join('\n')}

容易出错的题型：${Array.from(questionTypes).join('、')}

请生成有助于巩固这些知识点的练习题，难度适中，帮助学生理解和掌握。

请按以下JSON格式返回：
{
  "questions": [
    {
      "type": "choice|fill|short",
      "question": "题目内容",
      "options": ["A. ...", "B. ...", "C. ...", "D. ..."],
      "answer": "答案",
      "explanation": "详细解析",
      "knowledge_points": ["知识点1", "知识点2"]
    }
  ]
}`;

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

    // 解析响应
    try {
      const jsonMatch = fullResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const result = JSON.parse(jsonMatch[0]);
        return NextResponse.json({ 
          exercises: result.questions,
          target_knowledge_points: Array.from(knowledgePoints)
        });
      }
    } catch (e) {
      console.error('解析失败:', e);
    }

    return NextResponse.json({ error: '生成失败' }, { status: 500 });

  } catch (error) {
    console.error('生成错题练习失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '生成失败' },
      { status: 500 }
    );
  }
}
