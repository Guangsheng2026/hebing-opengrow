/**
 * 用户搜索 API
 * GET /api/users/search - 搜索用户（老师）
 */

import { NextRequest, NextResponse } from 'next/server';
import { getMajorDbPool } from '@/lib/major/services';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);

    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 只有管理员可以搜索
    if (!['major_admin', 'college_admin', 'tenant_admin', 'platform_admin', 'teacher'].includes(auth.role || '')) {
      return NextResponse.json({ error: '无权搜索' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const keyword = searchParams.get('keyword') || searchParams.get('email') || '';
    const role = searchParams.get('role'); // 'teacher' | 'student'

    if (!keyword.trim()) {
      return NextResponse.json({
        success: true,
        users: [],
      });
    }

    const pool = getMajorDbPool();

    let query = `
      SELECT 
        id,
        name,
        email,
        phone,
        role
      FROM user_accounts
      WHERE tenant_id = $1
        AND status = 'approved'
    `;
    const params: string[] = [auth.tenantId || ''];
    let paramIndex = 2;

    // 角色过滤
    if (role === 'teacher') {
      query += ` AND role IN ('teacher', 'major_admin', 'college_admin')`;
    } else if (role === 'student') {
      query += ` AND role = 'student'`;
    }

    // 关键词搜索
    query += ` AND (name ILIKE $${paramIndex} OR email ILIKE $${paramIndex} OR phone ILIKE $${paramIndex})`;
    params.push(`%${keyword}%`);
    paramIndex++;

    query += ` ORDER BY name LIMIT 20`;

    const result = await pool.query(query, params);

    return NextResponse.json({
      success: true,
      users: result.rows,
    });
  } catch (error) {
    console.error('搜索用户失败:', error);
    return NextResponse.json(
      { error: '搜索失败' },
      { status: 500 }
    );
  }
}
