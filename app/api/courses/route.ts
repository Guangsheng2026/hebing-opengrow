/**
 * 课程 API
 * GET /api/courses - 获取当前用户的课程列表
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

    const pool = getMajorDbPool();
    const { searchParams } = new URL(request.url);
    const majorId = searchParams.get('majorId');

    // 判断用户角色，决定查询逻辑
    const isAdmin = ['major_admin', 'college_admin', 'tenant_admin', 'platform_admin'].includes(auth.role || '');
    
    let query: string;
    const params: string[] = [];
    let paramIndex = 1;

    if (isAdmin && majorId) {
      // 管理员 + 指定专业：查看该专业所有课程
      query = `
        SELECT 
          c.*,
          m.name as major_name,
          m.code as major_code,
          (SELECT COUNT(*) FROM course_objectives co WHERE co.course_id = c.id) as objectives_count,
          (SELECT COUNT(*) FROM course_chapters ch WHERE ch.course_id = c.id) as chapters_count,
          (SELECT COUNT(DISTINCT t.id) FROM textbooks t WHERE t.course_id = c.id) as textbooks_count,
          (SELECT COUNT(DISTINCT tr.id) FROM training_scenarios tr WHERE tr.course_id = c.id) as trainings_count,
          (SELECT json_agg(json_build_object('teacher_id', ct.teacher_id, 'teacher_name', ua.name, 'role', ct.role))
           FROM course_teachers ct
           JOIN user_accounts ua ON ua.id = ct.teacher_id
           WHERE ct.course_id = c.id) as teachers
        FROM courses c
        LEFT JOIN majors m ON c.major_id = m.id
        WHERE c.major_id = $${paramIndex}
      `;
      params.push(majorId);
      paramIndex++;
    } else if (isAdmin) {
      // 管理员 + 未指定专业：查看租户所有课程
      query = `
        SELECT 
          c.*,
          m.name as major_name,
          m.code as major_code,
          (SELECT COUNT(*) FROM course_objectives co WHERE co.course_id = c.id) as objectives_count,
          (SELECT COUNT(*) FROM course_chapters ch WHERE ch.course_id = c.id) as chapters_count,
          (SELECT COUNT(DISTINCT t.id) FROM textbooks t WHERE t.course_id = c.id) as textbooks_count,
          (SELECT COUNT(DISTINCT tr.id) FROM training_scenarios tr WHERE tr.course_id = c.id) as trainings_count,
          (SELECT json_agg(json_build_object('teacher_id', ct.teacher_id, 'teacher_name', ua.name, 'role', ct.role))
           FROM course_teachers ct
           JOIN user_accounts ua ON ua.id = ct.teacher_id
           WHERE ct.course_id = c.id) as teachers
        FROM courses c
        LEFT JOIN majors m ON c.major_id = m.id
        WHERE c.tenant_id = $${paramIndex}
      `;
      params.push(auth.tenantId || '');
      paramIndex++;
    } else {
      // 普通老师：只查看被授权的课程
      query = `
        SELECT 
          c.*,
          m.name as major_name,
          m.code as major_code,
          (SELECT COUNT(*) FROM course_objectives co WHERE co.course_id = c.id) as objectives_count,
          (SELECT COUNT(*) FROM course_chapters ch WHERE ch.course_id = c.id) as chapters_count,
          (SELECT COUNT(DISTINCT t.id) FROM textbooks t WHERE t.course_id = c.id) as textbooks_count,
          (SELECT COUNT(DISTINCT tr.id) FROM training_scenarios tr WHERE tr.course_id = c.id) as trainings_count,
          ct.role as my_role
        FROM courses c
        JOIN course_teachers ct ON ct.course_id = c.id AND ct.teacher_id = $${paramIndex}
        LEFT JOIN majors m ON c.major_id = m.id
      `;
      params.push(auth.userId || '');
      paramIndex++;
    }
    
    query += ` ORDER BY c.semester, c.created_at DESC`;

    const result = await pool.query(query, params);
    
    // 获取每门课程的目标和支撑信息
    const coursesWithObe = await Promise.all(result.rows.map(async (course) => {
      // 获取课程目标
      const objectivesResult = await pool.query(`
        SELECT co.*, 
          (SELECT json_agg(json_build_object(
            'id', cis.id,
            'indicatorId', cis.indicator_id,
            'indicatorCode', i.code,
            'indicatorName', i.name,
            'level', cis.level,
            'weight', cis.weight
          )) 
          FROM course_indicator_supports cis
          JOIN indicators i ON i.id = cis.indicator_id
          WHERE cis.course_id = c.id AND co.id = cis.objective_id) as supports
        FROM course_objectives co
        WHERE co.course_id = $1
        ORDER BY co.order_index
      `, [course.id]);
      
      return {
        ...course,
        objectives: objectivesResult.rows,
        obeAlignment: calculateObeAlignment(objectivesResult.rows),
      };
    }));

    return NextResponse.json({
      success: true,
      data: coursesWithObe,
    });
  } catch (error) {
    console.error('获取课程列表失败:', error);
    return NextResponse.json({ error: '获取课程列表失败' }, { status: 500 });
  }
}

// 计算OBE对齐度
function calculateObeAlignment(objectives: any[]): number {
  if (objectives.length === 0) return 0;
  
  const withSupports = objectives.filter(obj => 
    obj.supports && obj.supports.length > 0
  );
  
  return Math.round((withSupports.length / objectives.length) * 100);
}
