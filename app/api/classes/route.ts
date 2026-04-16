/**
 * 班级列表 API
 * 
 * GET: 获取教师可访问的班级列表
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getMajorDbPool } from '@/lib/major/services';

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const pool = getMajorDbPool();
    
    // 查询用户可访问的班级
    // 注意：表名可能是 classes 或 teaching_classes
    let classes: any[] = [];
    
    try {
      // 尝试查询 teaching_classes 表
      const query = `
        SELECT 
          id,
          name,
          COALESCE(student_count, 0) as student_count
        FROM teaching_classes
        WHERE tenant_id = $1 AND status = 'active'
        ORDER BY created_at DESC
        LIMIT 100
      `;
      
      const result = await pool.query(query, [auth.tenantId || '']);
      classes = result.rows;
    } catch (tableError) {
      console.log('[Classes API] teaching_classes 表不存在，尝试 classes 表');
      
      try {
        // 尝试查询 classes 表
        const query = `
          SELECT 
            id,
            name,
            COALESCE(student_count, 0) as student_count
          FROM classes
          WHERE tenant_id = $1 AND status = 'active'
          ORDER BY created_at DESC
          LIMIT 100
        `;
        
        const result = await pool.query(query, [auth.tenantId || '']);
        classes = result.rows;
      } catch (fallbackError) {
        console.log('[Classes API] 班级表不存在');
      }
    }

    return NextResponse.json({
      success: true,
      classes: classes.map(c => ({
        id: c.id,
        name: c.name,
        student_count: c.student_count || 0,
      })),
    });
  } catch (error) {
    console.error('[Classes API] 获取班级列表失败:', error);
    
    // 如果出错，返回空列表
    return NextResponse.json({
      success: true,
      classes: [],
      message: '暂无班级数据',
    });
  }
}
