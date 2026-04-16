/**
 * 课程章节 API
 * POST /api/courses/[id]/chapters - 创建章节
 */

import { NextRequest, NextResponse } from 'next/server';
import { getMajorDbPool } from '@/lib/major/services';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: courseId } = await params;
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const { title, orderIndex, description, hours } = body;

    if (!title) {
      return NextResponse.json({ error: '章节标题不能为空' }, { status: 400 });
    }

    const pool = getMajorDbPool();

    const result = await pool.query(
      `INSERT INTO course_chapters (course_id, title, order_index, description, hours, tenant_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [courseId, title, orderIndex || 1, description || '', hours || 0, auth.tenantId]
    );

    return NextResponse.json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error('创建章节失败:', error);
    return NextResponse.json({ error: '创建章节失败' }, { status: 500 });
  }
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: courseId } = await params;
    const pool = getMajorDbPool();

    const result = await pool.query(
      `SELECT * FROM course_chapters WHERE course_id = $1 ORDER BY order_index`,
      [courseId]
    );

    return NextResponse.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error('获取章节失败:', error);
    return NextResponse.json({ error: '获取章节失败' }, { status: 500 });
  }
}
