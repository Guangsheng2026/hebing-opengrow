/**
 * 知识图谱 API - 知识子图查询
 * 
 * GET /api/knowledge-graph/subgraph/[id] - 获取知识子图
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSubgraph } from '@/lib/knowledge-graph/knowledge-graph-service';
import type { KnowledgeEntityType, KnowledgeRelationType } from '@/lib/knowledge-graph/types';

// GET /api/knowledge-graph/subgraph/[id] - 获取知识子图
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const searchParams = request.nextUrl.searchParams;
    
    const depth = searchParams.get('depth')
      ? parseInt(searchParams.get('depth')!)
      : 2;
    
    const relationTypes = searchParams.get('relationTypes')?.split(',') as KnowledgeRelationType[] | undefined;
    const entityTypes = searchParams.get('entityTypes')?.split(',') as KnowledgeEntityType[] | undefined;
    
    const subgraph = await getSubgraph(id, depth, {
      relationTypes,
      entityTypes,
    });
    
    return NextResponse.json({
      success: true,
      data: subgraph,
    });
  } catch (error) {
    console.error('获取知识子图失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '查询失败' },
      { status: 500 }
    );
  }
}
