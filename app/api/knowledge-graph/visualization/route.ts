/**
 * 知识图谱 API - 可视化数据
 * 
 * GET /api/knowledge-graph/visualization - 获取图谱可视化数据
 */

import { NextRequest, NextResponse } from 'next/server';
import { getGraphVisualizationData } from '@/lib/knowledge-graph/knowledge-graph-service';

// GET /api/knowledge-graph/visualization - 获取图谱可视化数据
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const centerId = searchParams.get('centerId') || undefined;
    const depth = searchParams.get('depth')
      ? parseInt(searchParams.get('depth')!)
      : 2;
    
    const visualizationData = await getGraphVisualizationData(centerId, depth);
    
    return NextResponse.json({
      success: true,
      data: visualizationData,
    });
  } catch (error) {
    console.error('获取可视化数据失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '查询失败' },
      { status: 500 }
    );
  }
}
