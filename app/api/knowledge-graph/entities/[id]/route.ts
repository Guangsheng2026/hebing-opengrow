/**
 * 知识图谱 API - 单个实体管理
 * 
 * GET    /api/knowledge-graph/entities/[id] - 获取实体详情
 * PUT    /api/knowledge-graph/entities/[id] - 更新实体
 * DELETE /api/knowledge-graph/entities/[id] - 删除实体
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  getEntity,
  getEntityWithRelations,
  updateEntity,
  deleteEntity,
} from '@/lib/knowledge-graph/knowledge-graph-service';

// GET /api/knowledge-graph/entities/[id] - 获取实体详情
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const searchParams = request.nextUrl.searchParams;
    const withRelations = searchParams.get('withRelations') === 'true';
    
    const entity = withRelations
      ? await getEntityWithRelations(id)
      : await getEntity(id);
    
    if (!entity) {
      return NextResponse.json(
        { success: false, error: '实体不存在' },
        { status: 404 }
      );
    }
    
    return NextResponse.json({
      success: true,
      data: entity,
    });
  } catch (error) {
    console.error('获取实体失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}

// PUT /api/knowledge-graph/entities/[id] - 更新实体
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    
    const entity = await updateEntity(id, body);
    
    return NextResponse.json({
      success: true,
      data: entity,
    });
  } catch (error) {
    console.error('更新实体失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '更新失败' },
      { status: 500 }
    );
  }
}

// DELETE /api/knowledge-graph/entities/[id] - 删除实体
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    
    await deleteEntity(id);
    
    return NextResponse.json({
      success: true,
      message: '删除成功',
    });
  } catch (error) {
    console.error('删除实体失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '删除失败' },
      { status: 500 }
    );
  }
}
