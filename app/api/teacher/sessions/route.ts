/**
 * 授课会话 API
 * POST: 创建授课会话
 * GET: 获取教师的授课历史
 */

import { NextRequest, NextResponse } from 'next/server';
import { getMajorDbPool } from '@/lib/major/services';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

function generateId(prefix: string = ''): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `${prefix}${timestamp}${random}`;
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const { class_ids, title, description, session_type, location, features } = body;

    if (!class_ids || class_ids.length === 0) {
      return NextResponse.json({ error: '请选择至少一个班级' }, { status: 400 });
    }

    const pool = getMajorDbPool();
    const sessionId = generateId('sess_');
    const now = new Date().toISOString();

    // 获取班级学生总数
    let totalStudents = 0;
    for (const classId of class_ids) {
      const result = await pool.query(
        'SELECT student_count FROM teaching_classes WHERE id = $1',
        [classId]
      );
      if (result.rows[0]) {
        totalStudents += result.rows[0].student_count || 0;
      }
    }

    // 创建授课会话
    const query = `
      INSERT INTO class_sessions (
        id, tenant_id, class_ids, teacher_id, title, description,
        session_type, status, started_at, location, total_students, features
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'in_progress', $8, $9, $10, $11)
      RETURNING *
    `;

    const result = await pool.query(query, [
      sessionId,
      auth.tenantId || null,
      class_ids,
      auth.userId,
      title || null,
      description || null,
      session_type || 'offline',
      now,
      location || null,
      totalStudents,
      JSON.stringify(features || {
        checkin: true,
        vote: true,
        survey: true,
        quiz: true,
        group: true,
        discussion: true,
      }),
    ]);

    return NextResponse.json({
      success: true,
      session: result.rows[0],
    });
  } catch (error) {
    console.error('[Sessions API] 创建授课会话失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '创建失败' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status'); // in_progress | ended
    const limit = parseInt(searchParams.get('limit') || '20');

    const pool = getMajorDbPool();

    let query = `
      SELECT cs.*, 
        (SELECT json_agg(json_build_object('id', tc.id, 'name', tc.name))
         FROM teaching_classes tc
         WHERE tc.id = ANY(cs.class_ids)) as classes
      FROM class_sessions cs
      WHERE cs.teacher_id = $1
    `;
    const params: (string | number)[] = [auth.userId];
    let paramIndex = 2;

    if (status) {
      query += ` AND cs.status = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    }

    query += ` ORDER BY cs.created_at DESC LIMIT $${paramIndex}`;
    params.push(limit);

    const result = await pool.query(query, params);

    return NextResponse.json({
      success: true,
      sessions: result.rows,
    });
  } catch (error) {
    console.error('[Sessions API] 获取授课历史失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}
