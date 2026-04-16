/**
 * AI 自动评测主观题 API
 * 
 * POST: 使用 AI 评估主观题（填空题、简答题、论述题）
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAssignmentService } from '@/lib/modules/assignment';
import { emitEvent } from '@/lib/infrastructure';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import type { Question } from '@/lib/modules/assignment/types';
import { getQuickModelId } from '@/lib/server/model-config-service';

interface RouteParams {
  params: Promise<{ id: string }>;
}

// AI 评分提示词模板
function buildGradingPrompt(
  question: Question,
  studentAnswer: string,
  correctAnswer?: string | string[]
): string {
  const questionTypeNames: Record<string, string> = {
    fill_blank: '填空题',
    short_answer: '简答题',
    essay: '论述题',
    code: '编程题',
    single_choice: '单选题',
    multiple_choice: '多选题',
    true_false: '判断题',
  };
  const questionTypeName = questionTypeNames[question.type] || '主观题';

  let prompt = `你是一位专业的评分老师，请评估学生的答案。

## 题目类型
${questionTypeName}

## 题目内容
${question.content}

## 题目分值
满分 ${question.points} 分

## 学生答案
${studentAnswer || '（未作答）'}
`;

  if (correctAnswer) {
    const answerText = Array.isArray(correctAnswer) 
      ? correctAnswer.join(' 或 ') 
      : correctAnswer;
    prompt += `
## 参考答案
${answerText}
`;
  }

  if (question.explanation) {
    prompt += `
## 解析提示
${question.explanation}
`;
  }

  prompt += `
## 评分要求
1. 仔细对比学生答案与参考答案
2. 根据答案的准确性、完整性、逻辑性给出评分
3. 评分必须是 0 到 ${question.points} 之间的整数
4. 给出简短的点评，指出优点和不足

## 输出格式
请严格按照以下 JSON 格式输出，不要包含其他内容：
{
  "score": <评分>,
  "feedback": "<点评>",
  "isCorrect": <true|false，得分超过满分60%为true>
}
`;

  return prompt;
}

// 解析 AI 返回的 JSON
function parseGradingResult(text: string): { score: number; feedback: string; isCorrect: boolean } | null {
  try {
    // 尝试提取 JSON
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const result = JSON.parse(jsonMatch[0]);
      return {
        score: Math.max(0, Math.min(100, parseInt(result.score) || 0)),
        feedback: result.feedback || '',
        isCorrect: result.isCorrect || false,
      };
    }
  } catch (e) {
    console.error('解析 AI 返回失败:', e);
  }
  return null;
}

export async function POST(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id } = await params;
    const body = await request.json();
    const { questionIds } = body; // 指定要评测的题目 ID 列表，不传则评测所有主观题

    // 获取提交记录
    const service = getAssignmentService();
    
    // 先获取提交详情（需要从 submissions 表获取）
    const submissionsResult = await service.getSubmissions({ 
      assignmentId: '', // 这个需要从提交记录中获取
      page: 1, 
      pageSize: 1 
    });
    
    // 这里简化处理，实际应该有单独获取提交的方法
    // 由于当前 service 没有按 ID 获取提交的方法，我们暂时使用内存存储
    
    // 获取作业信息
    const assignment = await service.getAssignment(id);
    if (!assignment) {
      return NextResponse.json(
        { error: '作业不存在' },
        { status: 404 }
      );
    }

    // 初始化 LLM 客户端
    const config = new Config();
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const client = new LLMClient(config, customHeaders);

    // 评测结果
    const results: Array<{
      questionId: string;
      score: number;
      feedback: string;
      isCorrect: boolean;
    }> = [];

    // 筛选要评测的主观题
    const subjectiveTypes = ['fill_blank', 'short_answer', 'essay', 'code'];
    const questionsToGrade = assignment.questions.filter(q => 
      subjectiveTypes.includes(q.type) && 
      (!questionIds || questionIds.includes(q.id))
    );

    // 逐题评测
    for (const question of questionsToGrade) {
      // 这里需要从提交记录中获取学生答案
      // 由于当前 API 设计的限制，我们返回一个提示，让前端传递答案
      // 实际应该从提交记录中获取
    }

    // 返回需要评测的题目列表
    return NextResponse.json({
      success: true,
      message: '请提供学生答案进行评测',
      questions: questionsToGrade.map(q => ({
        id: q.id,
        type: q.type,
        content: q.content,
        points: q.points,
      })),
    });
  } catch (error) {
    console.error('AI 评测失败:', error);
    return NextResponse.json(
      { error: 'AI 评测失败' },
      { status: 500 }
    );
  }
}

/**
 * 评测单题的 API
 * POST: 评测单个主观题
 */
export async function PUT(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id } = await params;
    const body = await request.json();
    const { questionId, question, studentAnswer } = body;

    if (!questionId || !question || studentAnswer === undefined) {
      return NextResponse.json(
        { error: '缺少参数：questionId, question, studentAnswer' },
        { status: 400 }
      );
    }

    // 初始化 LLM 客户端
    const config = new Config();
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const client = new LLMClient(config, customHeaders);
    
    // 使用统一模型配置服务获取模型 ID
    const modelId = await getQuickModelId('llm');

    // 构建评测提示词
    const prompt = buildGradingPrompt(
      question as Question,
      studentAnswer,
      question.correctAnswer
    );

    // 调用 AI 评测
    const messages = [
      {
        role: 'system' as const,
        content: '你是一位专业的教育评分老师，请客观公正地评估学生的答案。',
      },
      {
        role: 'user' as const,
        content: prompt,
      },
    ];

    const response = await client.invoke(messages, {
      model: modelId,
      temperature: 0.3,
    });

    // 解析评测结果
    const result = parseGradingResult(response.content);

    if (!result) {
      // 如果解析失败，返回一个默认的评分
      return NextResponse.json({
        success: true,
        questionId,
        score: 0,
        feedback: 'AI 评测解析失败，请手动评分',
        isCorrect: false,
        rawResponse: response.content,
      });
    }

    return NextResponse.json({
      success: true,
      questionId,
      score: result.score,
      feedback: result.feedback,
      isCorrect: result.isCorrect,
    });
  } catch (error) {
    console.error('AI 评测失败:', error);
    return NextResponse.json(
      { error: 'AI 评测失败' },
      { status: 500 }
    );
  }
}
