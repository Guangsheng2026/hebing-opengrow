/**
 * POST /api/training/analyze-demand
 * 
 * 需求分析 API（非流式）
 * 
 * 分析用户需求，返回 R/G/C 配置和 FactList
 * 用于预览分析结果，用户确认后再创建场景
 */

import { NextRequest } from 'next/server';
import { DemandAnalyzerService } from '@/lib/training/demand-analyzer';

export const dynamic = 'force-dynamic';

/**
 * 分析需求
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    const { topic, userRole, difficulty } = body;
    
    // 验证必填字段
    if (!topic) {
      return Response.json(
        { error: '请提供场景主题' },
        { status: 400 }
      );
    }
    
    // 创建分析器
    const analyzer = new DemandAnalyzerService();
    
    // 执行分析
    const result = analyzer.analyze({
      userDemand: topic,
      userRole: userRole || '学员',
    });
    
    return Response.json({
      success: true,
      data: {
        // 是否为用户显式提供（此 API 总是自动推断）
        isUserProvided: false,
        // R/G/C 配置
        config: {
          rCode: result.rCode,
          gCodes: result.gCodes,
          cCode: result.cCode,
          majorTag: result.majorTag,
          cognitiveLevel: result.cognitiveLevel,
        },
        // 基本事实清单框架
        factListFrame: result.factListFrame,
        // 道具建议
        toolSuggest: result.toolSuggest,
        // 范式ID
        paradigmId: result.paradigmId,
      },
    });
    
  } catch (error) {
    console.error('需求分析失败:', error);
    return Response.json(
      { error: '需求分析失败', message: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}
