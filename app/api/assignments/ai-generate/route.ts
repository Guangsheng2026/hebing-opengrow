/**
 * AI 智能生成题目 API
 * 
 * 支持基于知识库或主题生成题目
 */

import { NextRequest, NextResponse } from 'next/server';
import { callLLM } from '@/lib/ai/llm';
import { resolveModel } from '@/lib/server/resolve-model';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { searchUserKnowledge } from '@/lib/knowledge/user-knowledge-service';
import { getSupabaseClient } from '@/storage/database';
import type { Question, QuestionType } from '@/lib/modules/assignment/types';
import { generateUUID } from '@/lib/core';

// 题型分布配置
const QUESTION_TYPE_DISTRIBUTION: QuestionType[] = [
  'single_choice',
  'multiple_choice',
  'true_false',
  'fill_blank',
  'short_answer',
];

interface GenerateRequest {
  type: 'homework' | 'exam' | 'quiz';
  bookId?: string;
  topic?: string;
  questionCount: number;
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body: GenerateRequest = await request.json();
    const { type, bookId, topic, questionCount = 10 } = body;

    if (!bookId && !topic) {
      return NextResponse.json(
        { error: '请选择知识库或输入主题' },
        { status: 400 }
      );
    }

    // 获取知识库内容
    let knowledgeContent = '';
    
    if (bookId) {
      // 从书架知识库获取内容
      console.log('[AI Generate] 从知识库获取内容, bookId:', bookId);
      
      // 1. 先获取书籍信息，提取关键知识点作为搜索查询
      const client_db = getSupabaseClient();
      const { data: bookInfo } = await client_db
        .from('user_bookshelf')
        .select('id, book_title, description')
        .eq('id', bookId)
        .single();
      
      if (bookInfo) {
        // 2. 使用书籍标题和描述作为搜索查询
        const searchQuery = topic || bookInfo.book_title || '核心概念';
        
        // 3. 搜索知识库
        const searchResult = await searchUserKnowledge({
          userId: auth.userId,
          query: searchQuery,
          topK: 10,
          minScore: 0.3,
          bookIds: [bookId],
        });
        
        if (searchResult.success && searchResult.chunks && searchResult.chunks.length > 0) {
          // 拼接知识库内容
          knowledgeContent = searchResult.chunks
            .map(chunk => chunk.content)
            .join('\n\n');
          console.log('[AI Generate] 知识库内容长度:', knowledgeContent.length);
        } else {
          console.log('[AI Generate] 知识库搜索无结果，使用主题');
          knowledgeContent = topic || bookInfo.book_title || '';
        }
      } else {
        console.log('[AI Generate] 未找到书籍信息');
        knowledgeContent = topic || '';
      }
    } else {
      // 使用主题作为知识内容
      knowledgeContent = topic || '';
    }

    if (!knowledgeContent) {
      return NextResponse.json(
        { error: '无法获取知识内容，请确保书架中有相关书籍或输入主题' },
        { status: 400 }
      );
    }

    // 根据作业类型调整题型分布
    let typeDistribution: QuestionType[] = [];
    if (type === 'quiz') {
      // 测验：主要是选择题和判断题
      typeDistribution = ['single_choice', 'true_false', 'multiple_choice'];
    } else if (type === 'exam') {
      // 考试：各类型均衡
      typeDistribution = ['single_choice', 'multiple_choice', 'fill_blank', 'short_answer', 'true_false'];
    } else {
      // 作业：多样化
      typeDistribution = ['single_choice', 'multiple_choice', 'fill_blank', 'short_answer'];
    }

    // 构建 prompt
    const systemPrompt = `你是一位专业的教育工作者和出题专家。
你的任务是根据给定的知识内容，生成高质量的作业题目。

要求：
1. 题目内容必须准确、专业
2. 题目难度适中，符合教学目标
3. 选择题选项要有合理的干扰项
4. 必须提供正确答案和解析
5. 返回 JSON 格式，不要包含其他文字

题型说明：
- single_choice: 单选题，4个选项
- multiple_choice: 多选题，4个选项，正确答案为字符串数组
- true_false: 判断题，正确答案为 "true" 或 "false"
- fill_blank: 填空题，正确答案为字符串
- short_answer: 简答题，正确答案为参考答案`;

    const userPrompt = `请基于以下知识内容生成 ${questionCount} 道题目。

知识内容：
${knowledgeContent}

要求：
1. 总共生成 ${questionCount} 道题目
2. 题型分布：${typeDistribution.join('、')} 各类型混合
3. 每题分值 5-20 分

请严格按照以下 JSON 格式返回，不要包含任何其他内容：
{
  "questions": [
    {
      "type": "single_choice",
      "content": "题目内容",
      "options": [
        {"id": "A", "content": "选项A"},
        {"id": "B", "content": "选项B"},
        {"id": "C", "content": "选项C"},
        {"id": "D", "content": "选项D"}
      ],
      "correctAnswer": "A",
      "explanation": "答案解析",
      "points": 10
    }
  ]
}`;

    // 调用 LLM
    const { model } = resolveModel({});
    const result = await callLLM(
      {
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        maxOutputTokens: 4000,
      },
      'assignment-ai-generate'
    );

    // 解析结果
    let questions: Question[] = [];
    try {
      // 尝试提取 JSON
      let jsonStr = result.text;
      
      // 移除可能的 markdown 代码块标记
      if (jsonStr.includes('```json')) {
        jsonStr = jsonStr.replace(/```json\n?/g, '').replace(/```\n?/g, '');
      } else if (jsonStr.includes('```')) {
        jsonStr = jsonStr.replace(/```\n?/g, '');
      }
      
      // 解析 JSON
      const parsed = JSON.parse(jsonStr.trim());
      
      if (parsed.questions && Array.isArray(parsed.questions)) {
        questions = parsed.questions.map((q: any, index: number) => ({
          id: `q-${generateUUID()}`,
          type: q.type as QuestionType,
          content: q.content,
          options: q.options?.map((opt: any) => ({
            id: opt.id || String.fromCharCode(65 + index),
            content: opt.content,
          })),
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          points: q.points || 10,
          order: index + 1,
        }));
      }
    } catch (parseError) {
      console.error('[AI生成题目解析失败]', parseError);
      console.error('[原始响应]', result.text);
      
      // 返回错误，让用户重试
      return NextResponse.json(
        { error: 'AI生成的内容格式有误，请重试' },
        { status: 500 }
      );
    }

    if (questions.length === 0) {
      return NextResponse.json(
        { error: '未能生成题目，请重试' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      questions,
      count: questions.length,
    });
  } catch (error) {
    console.error('[AI生成题目失败]', error);
    return NextResponse.json(
      { error: '生成失败，请稍后重试' },
      { status: 500 }
    );
  }
}
