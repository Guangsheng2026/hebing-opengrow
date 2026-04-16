/**
 * 教师被授权课程 API
 * GET /api/teacher/authorized-courses - 获取教师被授权管理的课程列表
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

/**
 * 获取教师被授权的课程列表
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);

    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const client = getSupabaseClient();
    const userId = auth.userId;

    console.log('[授权课程] 获取教师授权课程, userId:', userId);

    // 查询教师被授权的课程
    const { data: authorizedCourses, error } = await client
      .from('course_teachers')
      .select(`
        id,
        course_id,
        role,
        assigned_at,
        courses(
          id,
          name,
          code,
          credits,
          type,
          major_id,
          description
        )
      `)
      .eq('teacher_id', userId);

    if (error) {
      console.error('[授权课程] 查询失败:', error);
      return NextResponse.json({ error: '查询失败' }, { status: 500 });
    }

    // 获取专业信息
    const majorIds = Array.from(new Set(
      (authorizedCourses || [])
        .map((ac: any) => ac.courses?.major_id)
        .filter(Boolean)
    ));

    let majorMap = new Map();
    if (majorIds.length > 0) {
      const { data: majors } = await client
        .from('majors')
        .select('id, name, code')
        .in('id', majorIds);
      
      majorMap = new Map((majors || []).map((m: any) => [m.id, m]));
    }

    // 转换数据格式
    const data = (authorizedCourses || []).map((ac: any) => {
      const course = ac.courses;
      const major = course ? majorMap.get(course.major_id) : null;
      
      return {
        id: course?.id,
        name: course?.name,
        code: course?.code,
        credits: course?.credits,
        type: course?.type,
        description: course?.description,
        major_id: course?.major_id,
        major_name: major?.name || '',
        major_code: major?.code || '',
        authorization: {
          role: ac.role,
          assigned_at: ac.assigned_at,
        },
      };
    }).filter((d: any) => d.id); // 过滤掉课程已被删除的记录

    console.log('[授权课程] 查询成功，数量:', data.length);

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (error) {
    console.error('[授权课程] 获取授权课程失败:', error);
    return NextResponse.json(
      { error: '获取授权课程失败' },
      { status: 500 }
    );
  }
}
