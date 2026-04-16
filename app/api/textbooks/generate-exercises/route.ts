import { NextRequest, NextResponse } from 'next/server';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { nanoid } from 'nanoid';
import { getQuickModelId } from '@/lib/server/model-config-service';

const OPENMAIC_URL = process.env.OPENMAIC_URL || 'https://open.maic.chat';
const OPENMAIC_ACCESS_CODE = process.env.OPENMAIC_ACCESS_CODE || '';

/**
 * POST /api/textbooks/generate-exercises
 * 为教材章节生成习题
 * 
 * 两种模式：
 * 1. 调用 OpenMAIC API（如果可用）
 * 2. 使用本地 LLM 生成习题
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { 
      chapterId, 
      chapterTitle, 
      content, 
      subject,
      count = 5,
      types = ['choice', 'fill'],
      difficulty = 'medium',
      useOpenMAIC = true
    } = body;

    if (!chapterTitle || !content) {
      return NextResponse.json({ 
        error: '缺少章节标题或内容' 
      }, { status: 400 });
    }

    // 尝试使用 OpenMAIC
    if (useOpenMAIC && OPENMAIC_URL) {
      try {
        const openmaicResult = await callOpenMAIC({
          subject: subject || '通用学科',
          topic: chapterTitle,
          content: content.slice(0, 2000),
          count,
          types,
          difficulty,
        });

        if (openmaicResult.exercises && openmaicResult.exercises.length > 0) {
          return NextResponse.json({
            success: true,
            source: 'openmaic',
            exercises: openmaicResult.exercises,
          });
        }
      } catch (error) {
        console.warn('OpenMAIC 调用失败，使用本地生成:', error);
      }
    }

    // 本地 LLM 生成习题
    const exercises = await generateExercisesLocally(
      chapterTitle,
      content,
      count,
      types,
      difficulty,
      request.headers
    );

    return NextResponse.json({
      success: true,
      source: 'local',
      exercises,
    });

  } catch (error) {
    console.error('习题生成失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '生成失败' },
      { status: 500 }
    );
  }
}

/**
 * 调用 OpenMAIC 生成习题
 */
async function callOpenMAIC(params: {
  subject: string;
  topic: string;
  content: string;
  count: number;
  types: string[];
  difficulty: string;
}): Promise<{ exercises: Array<{
  id: string;
  type: string;
  question: string;
  options?: string[];
  answer: string;
  explanation?: string;
  difficulty: string;
}> }> {
  const response = await fetch(`${OPENMAIC_URL}/api/generate-exercises`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(OPENMAIC_ACCESS_CODE && { Authorization: `Bearer ${OPENMAIC_ACCESS_CODE}` }),
    },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    throw new Error(`OpenMAIC 请求失败: ${response.status}`);
  }

  const data = await response.json();
  return {
    exercises: (data.exercises || []).map((ex: Record<string, unknown>, i: number) => ({
      id: `openmaic-${nanoid(6)}`,
      type: ex.type || 'choice',
      question: ex.question || '',
      options: ex.options as string[] | undefined,
      answer: ex.answer || '',
      explanation: ex.explanation as string | undefined,
      difficulty: ex.difficulty as string || params.difficulty,
    })),
  };
}

/**
 * 本地 LLM 生成习题
 */
async function generateExercisesLocally(
  chapterTitle: string,
  content: string,
  count: number,
  types: string[],
  difficulty: string,
  headers: Headers
): Promise<Array<{
  id: string;
  type: string;
  question: string;
  options?: string[];
  answer: string;
  explanation?: string;
  difficulty: string;
}>> {
  const config = new Config();
  const customHeaders = HeaderUtils.extractForwardHeaders(headers);
  const llmClient = new LLMClient(config, customHeaders);
  
  // 使用统一模型配置服务获取模型 ID
  const modelId = await getQuickModelId('llm');

  const typeNames: Record<string, string> = {
    choice: '选择题',
    fill: '填空题',
    short_answer: '简答题',
    calculation: '计算题',
  };

  const requestedTypes = types.map(t => typeNames[t] || t).join('、');

  const prompt = `你是专业的教材习题编写专家。请根据以下章节内容生成 ${count} 道习题。

## 章节标题
${chapterTitle}

## 章节内容
${content.slice(0, 3000)}

## 要求
1. 习题类型：${requestedTypes}
2. 难度：${difficulty === 'easy' ? '基础' : difficulty === 'hard' ? '挑战' : '中等'}
3. 覆盖本章核心知识点
4. 每道题必须有标准答案
5. 选择题需提供4个选项和答案解析

## 输出格式
请严格按照以下 JSON 格式输出，不要添加任何其他内容：

\`\`\`json
{
  "exercises": [
    {
      "type": "choice",
      "question": "题目内容",
      "options": ["A. 选项1", "B. 选项2", "C. 选项3", "D. 选项4"],
      "answer": "A",
      "explanation": "答案解析",
      "difficulty": "medium"
    },
    {
      "type": "fill",
      "question": "题目内容，用____表示填空处",
      "answer": "标准答案",
      "explanation": "答案解析",
      "difficulty": "medium"
    }
  ]
}
\`\`\`

请生成 ${count} 道习题：`;

  const stream = await llmClient.stream(
    [{ role: 'user', content: prompt }],
    { model: modelId, temperature: 0.7 }
  );

  let responseText = '';
  for await (const chunk of stream) {
    if (chunk.content) {
      responseText += chunk.content.toString();
    }
  }

  // 解析 JSON
  const jsonMatch = responseText.match(/```json\s*([\s\S]*?)\s*```/);
  if (!jsonMatch) {
    throw new Error('LLM 响应格式错误');
  }

  const parsed = JSON.parse(jsonMatch[1]);
  
  return (parsed.exercises || []).map((ex: Record<string, unknown>, i: number) => ({
    id: `local-${nanoid(6)}`,
    type: ex.type as string || 'choice',
    question: ex.question as string || '',
    options: ex.options as string[] | undefined,
    answer: ex.answer as string || '',
    explanation: ex.explanation as string | undefined,
    difficulty: ex.difficulty as string || difficulty,
  }));
}
