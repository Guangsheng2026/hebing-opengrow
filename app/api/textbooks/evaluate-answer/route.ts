import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getQuickModelId } from '@/lib/server/model-config-service';

// AI 评价学生答案
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { exercise_id, student_answer, time_spent } = body;

    if (!exercise_id || student_answer === undefined) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const client_db = getSupabaseClient();
    
    // 使用统一模型配置服务获取模型 ID
    const modelId = await getQuickModelId('llm');

    // 获取题目信息
    const { data: exercise, error: fetchError } = await client_db
      .from('exercises')
      .select('*')
      .eq('id', exercise_id)
      .single();

    if (fetchError || !exercise) {
      return NextResponse.json({ error: '题目不存在' }, { status: 404 });
    }

    // 调用AI评价
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const llmClient = new LLMClient(config, customHeaders);

    const prompt = buildEvaluationPrompt({
      question: exercise.question,
      questionType: exercise.question_type,
      options: exercise.options,
      standardAnswer: exercise.answer,
      studentAnswer: student_answer,
      explanation: exercise.explanation
    });

    let fullResponse = '';
    const stream = await llmClient.stream(
      [{ role: 'user', content: prompt }],
      { model: modelId, temperature: 0.3 }
    );

    for await (const chunk of stream) {
      if (chunk.content) {
        fullResponse += chunk.content.toString();
      }
    }

    // 解析评价结果
    try {
      const jsonMatch = fullResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const evaluation = JSON.parse(jsonMatch[0]);

        // 保存答题记录
        const { data: answerRecord, error: saveError } = await client_db
          .from('student_answers')
          .insert({
            exercise_id,
            student_answer,
            is_correct: evaluation.is_correct,
            score: evaluation.score,
            ai_feedback: evaluation.feedback,
            detailed_analysis: evaluation.analysis,
            time_spent: time_spent || null
          })
          .select()
          .single();

        if (saveError) {
          console.error('保存答题记录失败:', saveError);
        }

        return NextResponse.json({
          evaluation,
          answerRecord
        });
      }
    } catch (parseError) {
      console.error('解析评价结果失败:', parseError);
    }

    // 如果解析失败，返回基本评价
    const isChoice = exercise.question_type === 'choice';
    const isCorrect = isChoice && student_answer === exercise.answer;

    return NextResponse.json({
      evaluation: {
        is_correct: isCorrect,
        score: isCorrect ? 100 : 0,
        feedback: isCorrect ? '回答正确！' : '回答错误，请查看解析。',
        analysis: exercise.explanation
      }
    });

  } catch (error) {
    console.error('评价答案失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '评价失败' },
      { status: 500 }
    );
  }
}

// 构建评价prompt
function buildEvaluationPrompt(params: {
  question: string;
  questionType: string;
  options: string[] | null;
  standardAnswer: string;
  studentAnswer: string;
  explanation: string;
}): string {
  const { question, questionType, options, standardAnswer, studentAnswer, explanation } = params;

  const typeGuidance: Record<string, string> = {
    choice: '选择题，学生答案应该是选项字母（如A、B、C、D）',
    fill: '填空题，评价学生填空是否正确',
    short: '简答题，需要评价学生答案的完整性和准确性',
    calculation: '计算题，评价计算过程和结果',
    proof: '证明题，评价证明逻辑的严密性'
  };

  return `你是一位专业的教师，请评价学生的答案。

## 题目信息

**题目类型**：${typeGuidance[questionType] || questionType}

**题目**：
${question}

${options ? `**选项**：\n${options.join('\n')}` : ''}

**标准答案**：
${standardAnswer}

**参考解析**：
${explanation}

## 学生答案

${studentAnswer}

## 评价要求

请根据以下标准评价学生的答案，并以JSON格式返回：

{
  "is_correct": true/false,
  "score": 0-100,
  "feedback": "简短的评价反馈（50字以内）",
  "analysis": "详细分析学生答案的优点和不足，指出需要改进的地方（200字以内）"
}

## 评价标准

- **选择题**：完全匹配得100分，否则0分
- **填空题**：答案正确得100分，部分正确酌情给分
- **简答题**：根据答案的完整性、准确性和逻辑性综合评分
- **计算题**：过程正确但结果有误可给部分分数

请直接输出JSON，不要有其他文字。`;
}
