/**
 * 知识图谱 API - 前置知识链查询
 * 
 * GET /api/knowledge-graph/prerequisite-chain/[id] - 获取前置知识链
 */

import { NextRequest, NextResponse } from 'next/server';
import { getPrerequisiteChain } from '@/lib/knowledge-graph/knowledge-graph-service';

// GET /api/knowledge-graph/prerequisite-chain/[id] - 获取前置知识链
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const searchParams = request.nextUrl.searchParams;
    const maxDepth = searchParams.get('maxDepth')
      ? parseInt(searchParams.get('maxDepth')!)
      : 10;
    
    const paths = await getPrerequisiteChain(id, maxDepth);
    
    return NextResponse.json({
      success: true,
      data: paths,
      count: paths.length,
    });
  } catch (error) {
    console.error('获取前置知识链失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '查询失败' },
      { status: 500 }
    );
  }
}
