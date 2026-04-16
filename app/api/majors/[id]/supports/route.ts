/**
 * 课程目标支撑关系 API
 * GET /api/majors/[id]/supports - 获取支撑关系列表
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getSupabaseClient } from '@/storage/database';
import { STANDARD_INDICATORS, getIndicatorById } from '@/lib/major/constants';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: majorId } = await params;
    const auth = await getAuthFromRequest(request);

    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const client = getSupabaseClient();

    // 获取该专业的所有课程
    const { data: courses, error: coursesError } = await client
      .from('courses')
      .select('id, name, code')
      .eq('major_id', majorId);

    if (coursesError || !courses || courses.length === 0) {
      return NextResponse.json({ success: true, supports: [], indicators: STANDARD_INDICATORS });
    }

    const courseIds = courses.map(c => c.id);
    const courseMap = new Map(courses.map(c => [c.id, c]));

    // 获取这些课程的课程目标
    const { data: objectives } = await client
      .from('course_objectives')
      .select('id, course_id, content, order_index')
      .in('course_id', courseIds)
      .order('order_index');

    const objectiveIds = (objectives || []).map(o => o.id);
    const objectiveMap = new Map((objectives || []).map(o => [o.id, o]));

    // 获取支撑关系
    const { data: supports, error: supportsError } = await client
      .from('course_indicator_supports')
      .select('*')
      .in('objective_id', objectiveIds);

    if (supportsError) {
      console.error('获取支撑关系失败:', supportsError);
      return NextResponse.json({ success: true, supports: [], indicators: STANDARD_INDICATORS });
    }

    // 组装结果（使用常量获取指标点信息）
    const result = (supports || []).map(s => {
      const objective = objectiveMap.get(s.objective_id);
      const course = objective ? courseMap.get(objective.course_id) : null;
      // 使用常量获取指标点信息
      const indicator = getIndicatorById(Number(s.indicator_id));

      return {
        id: s.id,
        objectiveId: s.objective_id,
        indicatorId: s.indicator_id,
        courseId: s.course_id,
        level: s.level || 'M',
        weight: parseFloat(s.weight) || 0.2,
        objectiveContent: objective?.content || '',
        objectiveOrder: objective?.order_index || 0,
        indicatorCode: indicator?.code || '',
        indicatorName: indicator?.name || '',
        courseName: course?.name || '',
        courseCode: course?.code || '',
      };
    });

    // 返回固定指标点列表供前端使用
    return NextResponse.json({ 
      success: true, 
      supports: result,
      indicators: STANDARD_INDICATORS,
    });
  } catch (error) {
    console.error('获取支撑关系失败:', error);
    return NextResponse.json(
      { success: false, error: '获取支撑关系失败' },
      { status: 500 }
    );
  }
}
