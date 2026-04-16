/**
 * 错误批量分析 API
 * 
 * POST /api/errors/batch-analyze - 批量分析错误
 */

import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@/lib/logger';
import { getSupabaseClient } from '@/storage/database';
import { verifyToken } from '@/lib/auth/auth-utils';
import { generateText } from 'ai';
import { getModel } from '@/lib/ai/providers';

const log = createLogger('BatchAnalyzeAPI');

/**
 * 批量分析错误
 */
export async function POST(request: NextRequest) {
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

    const body = await request.json();
    const { errorIds } = body;

    if (!errorIds || !Array.isArray(errorIds) || errorIds.length === 0) {
      return NextResponse.json({ error: '请提供错误 ID 列表' }, { status: 400 });
    }

    const client = getSupabaseClient();
    const results: Record<string, { success: boolean; analysis?: unknown; error?: string }> = {};

    // 逐个分析（可以优化为并行）
    for (const id of errorIds) {
      try {
        // 获取错误报告
        const { data: report } = await client
          .from('error_reports')
          .select('*')
          .eq('id', id)
          .single();

        if (!report) {
          results[id] = { success: false, error: '报告不存在' };
          continue;
        }

        // 更新状态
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
${report.stack ? `- **堆栈信息**:\n${report.stack.substring(0, 1000)}` : ''}

## 请输出 JSON 格式分析:
{
  "category": "重新分类",
  "rootCause": "根本原因",
  "suggestion": "解决方案",
  "confidence": 0.0-1.0
}
`;

        const { text: aiResponse } = await generateText({
          model: getModel('doubao'),
          system: '你是一个专业的错误分析助手。请用中文回答，只输出 JSON。',
          prompt: analysisPrompt,
          temperature: 0.3,
          maxOutputTokens: 300,
        });

        let analysis;
        try {
          const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            analysis = JSON.parse(jsonMatch[0]);
          } else {
            analysis = JSON.parse(aiResponse);
          }
        } catch {
          analysis = {
            category: report.category,
            rootCause: '无法自动分析',
            suggestion: '请手动检查',
            confidence: 0.3,
          };
        }

        // 更新数据库
        await client
          .from('error_reports')
          .update({
            status: 'resolved',
            ai_analysis: {
              ...analysis,
              analyzedAt: new Date().toISOString(),
            },
          })
          .eq('id', id);

        results[id] = { success: true, analysis };

      } catch (err) {
        log.error('[BatchAnalyze] Error analyzing:', id, err);
        results[id] = { success: false, error: String(err) };
        
        // 恢复状态
        await client
          .from('error_reports')
          .update({ status: 'new' })
          .eq('id', id);
      }
    }

    const successCount = Object.values(results).filter(r => r.success).length;

    return NextResponse.json({
      success: true,
      total: errorIds.length,
      successCount,
      failedCount: errorIds.length - successCount,
      results,
    });

  } catch (error) {
    log.error('[BatchAnalyze] Error:', error);
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}
