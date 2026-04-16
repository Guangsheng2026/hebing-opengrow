/**
 * 知识图谱 API - 工具生成上下文
 * 
 * GET /api/knowledge-graph/tool-context - 获取工具生成上下文
 */

import { NextRequest, NextResponse } from 'next/server';
import { getToolGenerationContext } from '@/lib/knowledge-graph/knowledge-graph-service';

// GET /api/knowledge-graph/tool-context - 获取工具生成上下文
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const scenarioId = searchParams.get('scenarioId');
    
    if (!scenarioId) {
      return NextResponse.json(
        { success: false, error: '缺少 scenarioId 参数' },
        { status: 400 }
      );
    }
    
    const context = await getToolGenerationContext(scenarioId);
    
    return NextResponse.json({
      success: true,
      data: context,
    });
  } catch (error) {
    console.error('获取工具生成上下文失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '查询失败' },
      { status: 500 }
    );
  }
}
