/**
 * 知识图谱 API - 实体管理
 * 
 * GET  /api/knowledge-graph/entities  - 查询实体列表
 * POST /api/knowledge-graph/entities  - 创建实体
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  queryEntities,
  createEntity,
  createEntities,
} from '@/lib/knowledge-graph/knowledge-graph-service';
import type { KnowledgeEntityType } from '@/lib/knowledge-graph/types';

// GET /api/knowledge-graph/entities - 查询实体列表
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    
    const filter = {
      type: searchParams.get('type')?.split(',') as KnowledgeEntityType[] | undefined,
      parentId: searchParams.get('parentId') || undefined,
      nameContains: searchParams.get('nameContains') || undefined,
      tags: searchParams.get('tags')?.split(','),
      levelRange: searchParams.get('levelMin') && searchParams.get('levelMax')
        ? [parseInt(searchParams.get('levelMin')!), parseInt(searchParams.get('levelMax')!)] as [number, number]
        : undefined,
      limit: searchParams.get('limit') ? parseInt(searchParams.get('limit')!) : 50,
      offset: searchParams.get('offset') ? parseInt(searchParams.get('offset')!) : undefined,
    };
    
    const entities = await queryEntities(filter);
    
    return NextResponse.json({
      success: true,
      data: entities,
      count: entities.length,
    });
  } catch (error) {
    console.error('查询实体失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '查询失败' },
      { status: 500 }
    );
  }
}

// POST /api/knowledge-graph/entities - 创建实体
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    // 批量创建
    if (Array.isArray(body)) {
      const entities = await createEntities(body);
      return NextResponse.json({
        success: true,
        data: entities,
        count: entities.length,
      });
    }
    
    // 单个创建
    const entity = await createEntity(body);
    
    return NextResponse.json({
      success: true,
      data: entity,
    });
  } catch (error) {
    console.error('创建实体失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '创建失败' },
      { status: 500 }
    );
  }
}
