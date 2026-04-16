/**
 * 授课会话详情 API
 * GET: 获取授课会话详情
 * PUT: 更新授课会话（结束授课等）
 */

import { NextRequest, NextResponse } from 'next/server';
import { getMajorDbPool } from '@/lib/major/services';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id: sessionId } = await params;
    const pool = getMajorDbPool();

    // 获取授课会话详情
    const sessionQuery = `
      SELECT cs.*,
        (SELECT json_agg(json_build_object('id', tc.id, 'name', tc.name, 'student_count', tc.student_count))
         FROM teaching_classes tc
         WHERE tc.id = ANY(cs.class_ids)) as classes,
        (SELECT json_build_object('id', ua.id, 'nickname', ua.nickname, 'real_name', ua.real_name, 'avatar', ua.avatar)
         FROM user_accounts ua WHERE ua.id = cs.teacher_id) as teacher
      FROM class_sessions cs
      WHERE cs.id = $1
    `;
    const sessionResult = await pool.query(sessionQuery, [sessionId]);

    if (sessionResult.rows.length === 0) {
      return NextResponse.json({ error: '授课会话不存在' }, { status: 404 });
    }

    // 获取参与学生列表
    const studentsQuery = `
      SELECT DISTINCT ua.id, ua.nickname, ua.real_name, ua.avatar, ua.identity_number,
        COALESCE(cc.status, 'absent') as checkin_status
      FROM class_students cs
      JOIN user_accounts ua ON ua.id = cs.student_id
      LEFT JOIN class_checkins cc ON cc.student_id = ua.id AND cc.session_id = $1
      WHERE cs.class_id = ANY($2::varchar[]) AND cs.status = 'enrolled'
      ORDER BY ua.real_name, ua.nickname
    `;
    const session = sessionResult.rows[0];
    const studentsResult = await pool.query(studentsQuery, [sessionId, session.class_ids]);

    // 获取统计数据
    const statsQuery = `
      SELECT
        (SELECT COUNT(*) FROM class_checkins WHERE session_id = $1 AND status IN ('present', 'late')) as checkin_count,
        (SELECT COUNT(*) FROM class_votes WHERE session_id = $1) as vote_count,
        (SELECT COUNT(*) FROM class_surveys WHERE session_id = $1) as survey_count,
        (SELECT COUNT(*) FROM class_quizzes WHERE session_id = $1) as quiz_count,
        (SELECT COUNT(*) FROM class_discussions WHERE session_id = $1 AND status = 'active') as message_count
    `;
    const statsResult = await pool.query(statsQuery, [sessionId]);

    return NextResponse.json({
      success: true,
      session: {
        ...session,
        students: studentsResult.rows,
        statistics: statsResult.rows[0],
      },
    });
  } catch (error) {
    console.error('[Session Detail API] 获取授课会话失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id: sessionId } = await params;
    const body = await request.json();
    const { status, title, description, location } = body;

    const pool = getMajorDbPool();

    // 检查权限
    const checkQuery = 'SELECT teacher_id FROM class_sessions WHERE id = $1';
    const checkResult = await pool.query(checkQuery, [sessionId]);

    if (checkResult.rows.length === 0) {
      return NextResponse.json({ error: '授课会话不存在' }, { status: 404 });
    }

    if (checkResult.rows[0].teacher_id !== auth.userId) {
      return NextResponse.json({ error: '没有权限修改此授课会话' }, { status: 403 });
    }

    // 结束授课
    if (status === 'ended') {
      const now = new Date().toISOString();
      const updateQuery = `
        UPDATE class_sessions 
        SET status = 'ended', ended_at = $2, 
            duration = EXTRACT(EPOCH FROM ($2::timestamp - started_at)) / 60,
            updated_at = $2
        WHERE id = $1
        RETURNING *
      `;
      const result = await pool.query(updateQuery, [sessionId, now]);

      return NextResponse.json({
        success: true,
        session: result.rows[0],
      });
    }

    // 更新其他字段
    const updates: string[] = [];
    const values: (string | undefined)[] = [];
    let paramIndex = 1;

    if (title !== undefined) {
      updates.push(`title = $${paramIndex}`);
      values.push(title);
      paramIndex++;
    }
    if (description !== undefined) {
      updates.push(`description = $${paramIndex}`);
      values.push(description);
      paramIndex++;
    }
    if (location !== undefined) {
      updates.push(`location = $${paramIndex}`);
      values.push(location);
      paramIndex++;
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: '没有要更新的内容' }, { status: 400 });
    }

    updates.push(`updated_at = NOW()`);
    values.push(sessionId);

    const updateQuery = `UPDATE class_sessions SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`;
    const result = await pool.query(updateQuery, values);

    return NextResponse.json({
      success: true,
      session: result.rows[0],
    });
  } catch (error) {
    console.error('[Session Detail API] 更新授课会话失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '更新失败' },
      { status: 500 }
    );
  }
}
