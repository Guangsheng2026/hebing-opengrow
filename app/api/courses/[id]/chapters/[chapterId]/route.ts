/**
 * 章节操作 API
 * DELETE /api/courses/[id]/chapters/[chapterId] - 删除章节
 */

import { NextRequest, NextResponse } from 'next/server';
import { getMajorDbPool } from '@/lib/major/services';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

interface RouteParams {
  params: Promise<{ id: string; chapterId: string }>;
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: courseId, chapterId } = await params;
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const pool = getMajorDbPool();

    // 删除章节（级联删除章节目标）
    await pool.query(
      `DELETE FROM course_chapters WHERE id = $1 AND course_id = $2`,
      [chapterId, courseId]
    );

    return NextResponse.json({
      success: true,
      message: '章节已删除',
    });
  } catch (error) {
    console.error('删除章节失败:', error);
    return NextResponse.json({ error: '删除章节失败' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: courseId, chapterId } = await params;
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const { title, orderIndex, description, hours } = body;

    const pool = getMajorDbPool();

    const updates: string[] = [];
    const values: (string | number)[] = [];
    let paramIndex = 1;

    if (title !== undefined) {
      updates.push(`title = $${paramIndex++}`);
      values.push(title);
    }
    if (orderIndex !== undefined) {
      updates.push(`order_index = $${paramIndex++}`);
      values.push(orderIndex);
    }
    if (description !== undefined) {
      updates.push(`description = $${paramIndex++}`);
      values.push(description);
    }
    if (hours !== undefined) {
      updates.push(`hours = $${paramIndex++}`);
      values.push(hours);
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: '没有要更新的内容' }, { status: 400 });
    }

    updates.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(chapterId, courseId);

    const result = await pool.query(
      `UPDATE course_chapters SET ${updates.join(', ')} WHERE id = $${paramIndex++} AND course_id = $${paramIndex} RETURNING *`,
      values
    );

    return NextResponse.json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error('更新章节失败:', error);
    return NextResponse.json({ error: '更新章节失败' }, { status: 500 });
  }
}
