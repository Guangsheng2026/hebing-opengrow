/**
 * 知识图谱 API - 关系管理
 * 
 * GET  /api/knowledge-graph/relations  - 查询关系列表
 * POST /api/knowledge-graph/relations  - 创建关系
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  queryRelations,
  createRelation,
  createRelations,
} from '@/lib/knowledge-graph/knowledge-graph-service';
import type { KnowledgeRelationType } from '@/lib/knowledge-graph/types';

// GET /api/knowledge-graph/relations - 查询关系列表
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    
    const filter = {
      sourceId: searchParams.get('sourceId') || undefined,
      targetId: searchParams.get('targetId') || undefined,
      type: searchParams.get('type')?.split(',') as KnowledgeRelationType[] | undefined,
      minWeight: searchParams.get('minWeight') ? parseFloat(searchParams.get('minWeight')!) : undefined,
      limit: searchParams.get('limit') ? parseInt(searchParams.get('limit')!) : 100,
      offset: searchParams.get('offset') ? parseInt(searchParams.get('offset')!) : undefined,
    };
    
    const relations = await queryRelations(filter);
    
    return NextResponse.json({
      success: true,
      data: relations,
      count: relations.length,
    });
  } catch (error) {
    console.error('查询关系失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '查询失败' },
      { status: 500 }
    );
  }
}

// POST /api/knowledge-graph/relations - 创建关系
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    // 批量创建
    if (Array.isArray(body)) {
      const relations = await createRelations(body);
      return NextResponse.json({
        success: true,
        data: relations,
        count: relations.length,
      });
    }
    
    // 单个创建
    const relation = await createRelation(
      body.sourceId,
      body.targetId,
      body.type,
      {
        weight: body.weight,
        description: body.description,
        evidence: body.evidence,
        metadata: body.metadata,
      }
    );
    
    return NextResponse.json({
      success: true,
      data: relation,
    });
  } catch (error) {
    console.error('创建关系失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '创建失败' },
      { status: 500 }
    );
  }
}
