/**
 * 错误 AI 分析 API
 * 
 * POST /api/errors/[id]/analyze - AI 分析错误原因
 */

import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@/lib/logger';
import { getSupabaseClient } from '@/storage/database';
import { verifyToken } from '@/lib/auth/auth-utils';
import { generateText } from 'ai';
import { getModel } from '@/lib/ai/providers';

const log = createLogger('ErrorAnalyzeAPI');

/**
 * 分析单个错误
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // 验证权限
    const token = request.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const tokenResult = verifyToken(token);
    if (!tokenResult.valid) {
      return NextResponse.json({ error: '无效的 token' }, { status: 401 });
    }

    const { id } = await params;

    const client = getSupabaseClient();

    // 获取错误报告
    const { data: report, error: fetchError } = await client
      .from('error_reports')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !report) {
      return NextResponse.json({ error: '错误报告不存在' }, { status: 404 });
    }

    // 更新状态为分析中
    await client
      .from('error_reports')
      .update({ status: 'analyzing' })
      .eq('id', id);

    // 调用 AI 分析
    const analysisPrompt = `
# 错误分析任务

你是一个资深的全栈开发工程师，擅长分析前端和后端错误。请分析以下错误并给出专业的解决方案。

## 错误信息
- **错误名称**: ${report.name}
- **错误消息**: ${report.message}
- **错误类型**: ${report.category}
- **严重程度**: ${report.severity}
- **发生页面**: ${report.page_url}
${report.stack ? `- **堆栈信息**:\n\`\`\`\n${report.stack.substring(0, 2000)}\n\`\`\`` : ''}

## 请分析并输出以下内容（JSON 格式）:
{
  "category": "重新分类错误类型，如: 前端渲染错误/网络请求错误/认证错误等",
  "rootCause": "分析根本原因，用中文简洁说明",
  "suggestion": "给出具体可执行的解决方案，用中文",
  "confidence": 0.0-1.0之间的置信度分数
}

请只输出 JSON，不要输出其他内容。
`;

    try {
      const { text: aiResponse } = await generateText({
        model: getModel('doubao'),
        system: '你是一个专业的错误分析助手。请用中文回答，只输出 JSON。',
        prompt: analysisPrompt,
        temperature: 0.3,
        maxOutputTokens: 500,
      });

      // 解析 AI 返回
      let analysis;
      try {
        // 尝试提取 JSON
        const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          analysis = JSON.parse(jsonMatch[0]);
        } else {
          analysis = JSON.parse(aiResponse);
        }
      } catch {
        // 解析失败，使用默认分析
        analysis = {
          category: report.category,
          rootCause: '无法自动分析，请人工检查',
          suggestion: '请查看错误堆栈信息手动分析',
          confidence: 0.3,
        };
      }

      // 更新数据库
      await client
        .from('error_reports')
        .update({
          status: 'resolved',
          ai_analysis: {
            category: analysis.category,
            rootCause: analysis.rootCause,
            suggestion: analysis.suggestion,
            confidence: analysis.confidence,
            analyzedAt: new Date().toISOString(),
          },
        })
        .eq('id', id);

      log.info('[ErrorAnalyze] Analysis completed for:', id);

      return NextResponse.json({
        success: true,
        analysis,
      });

    } catch (aiError) {
      log.error('[ErrorAnalyze] AI analysis failed:', aiError);
      
      // AI 分析失败，标记为新错误
      await client
        .from('error_reports')
        .update({ status: 'new' })
        .eq('id', id);

      return NextResponse.json({
        success: false,
        error: 'AI 分析失败',
      });
    }

  } catch (error) {
    log.error('[ErrorAnalyze] Error:', error);
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}
