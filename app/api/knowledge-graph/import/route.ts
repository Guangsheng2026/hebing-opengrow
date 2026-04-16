/**
 * 知识图谱 API - 导入导出
 * 
 * GET  /api/knowledge-graph/export  - 导出知识图谱
 * POST /api/knowledge-graph/import  - 导入知识图谱
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  exportKnowledgeGraph,
  importKnowledgeGraph,
} from '@/lib/knowledge-graph/knowledge-graph-service';
import type { KnowledgeGraphExport } from '@/lib/knowledge-graph/types';

// GET /api/knowledge-graph/export - 导出知识图谱
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const entityIds = searchParams.get('entityIds')?.split(',');
    
    const exportData = await exportKnowledgeGraph(entityIds);
    
    return NextResponse.json({
      success: true,
      data: exportData,
    });
  } catch (error) {
    console.error('导出知识图谱失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '导出失败' },
      { status: 500 }
    );
  }
}

// POST /api/knowledge-graph/import - 导入知识图谱
export async function POST(request: NextRequest) {
  try {
    const body: KnowledgeGraphExport = await request.json();
    
    // 验证版本
    if (!body.version) {
      return NextResponse.json(
        { success: false, error: '缺少版本信息' },
        { status: 400 }
      );
    }
    
    const result = await importKnowledgeGraph(body);
    
    return NextResponse.json({
      success: result.success,
      data: result,
    });
  } catch (error) {
    console.error('导入知识图谱失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '导入失败' },
      { status: 500 }
    );
  }
}
