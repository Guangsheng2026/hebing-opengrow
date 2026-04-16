/**
 * AI 修复助手对话 API
 * 支持流式输出，结合代码上下文给出修复建议
 */

import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@/lib/logger';
import { getRelatedCode } from '@/lib/server/code-context';
import { resolveModel } from '@/lib/server/resolve-model';
import { streamText } from 'ai';

const log = createLogger('FixAssistant');

// 系统提示词
const SYSTEM_PROMPT = `你是「AI智能教学平台」的代码修复助手，拥有查看项目全部源代码的权限。

你的职责是：
1. 分析错误信息和堆栈跟踪
2. 结合项目真实代码进行根因分析
3. 给出具体的修复方案和代码示例
4. 解释问题背后的原理和最佳实践

回答要求：
- 简洁专业，直接指出问题所在
- 给出可运行的修复代码
- 对于复杂问题，分步骤解释
- 如果需要修改多个文件，明确说明
- 结合项目的实际代码结构给出建议

项目背景：
- 使用 Next.js 16 App Router
- 使用 TypeScript + React 19
- 使用 Tailwind CSS 样式
- 使用 Supabase PostgreSQL 数据库
- 使用 Coze 内置 AI 模型

回答格式：
\`\`\`
## 问题分析
[简要描述问题所在]

## 根因定位
[详细分析为什么会发生这个错误]

## 修复方案
\`\`\`typescript
// 修复代码
\`\`\`

## 预防建议
[如何避免类似问题]
\`\`\``;

/**
 * 处理用户消息并流式返回
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { messages, errorInfo } = body;

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json({ error: 'Invalid messages format' }, { status: 400 });
    }

    // 获取代码上下文
    let codeContext = '';
    if (errorInfo) {
      codeContext = getRelatedCode(
        errorInfo.message || errorInfo.errorMessage || '',
        errorInfo.category || ''
      );
    }

    // 构建用户提示
    const lastMessage = messages[messages.length - 1];
    const userPrompt = lastMessage?.content || '';

    // 构建完整的提示词
    const fullPrompt = codeContext
      ? `${SYSTEM_PROMPT}\n\n=== 当前错误的上下文 ===\n错误信息: ${errorInfo?.message || 'N/A'}\n错误类型: ${errorInfo?.type || 'N/A'}\n错误分类: ${errorInfo?.category || 'N/A'}\n堆栈信息: ${errorInfo?.stack || 'N/A'}\n\n相关代码:\n${codeContext}\n\n=== 用户问题 ===\n${userPrompt}`
      : `${SYSTEM_PROMPT}\n\n=== 用户问题 ===\n${userPrompt}`;

    // 获取模型
    const resolvedModel = resolveModel({});
    const modelConfig = resolvedModel.model as any;
    log.info('[FixAssistant] Using model:', resolvedModel.modelString);

    // 创建流式响应
    const { textStream } = await streamText({
      model: modelConfig,
      system: SYSTEM_PROMPT,
      messages: [
        ...messages.slice(0, -1).map((m: any) => ({
          role: m.role,
          content: m.content
        })),
        {
          role: 'user',
          content: fullPrompt
        }
      ],
    });

    // 返回流式响应
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of textStream) {
            controller.enqueue(encoder.encode(chunk));
          }
        } finally {
          controller.close();
        }
      }
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Transfer-Encoding': 'chunked',
      },
    });
  } catch (error) {
    log.error('[FixAssistant] API error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * 获取对话历史
 */
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const sessionId = searchParams.get('sessionId');

  if (!sessionId) {
    return NextResponse.json({ history: [] });
  }

  // TODO: 从数据库加载历史记录
  return NextResponse.json({ history: [] });
}
