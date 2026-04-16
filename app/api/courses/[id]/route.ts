/**
 * 课程详情 API
 * GET /api/courses/[id] - 获取课程详情及OBE信息
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { STANDARD_GRADUATE_REQUIREMENTS, STANDARD_INDICATORS } from '@/lib/major/constants';

interface RouteParams {
  params: Promise<{ id: string }>;
}

// 检查用户是否有权访问课程
async function checkCourseAccess(
  client: any,
  courseId: string,
  auth: { userId?: string; role?: string; tenantId?: string }
): Promise<boolean> {
  const userId = auth.userId;
  const role = auth.role;

  // 1. 平台管理员、学校管理员、学院管理员有全部权限
  if (['platform_admin', 'tenant_admin', 'college_admin'].includes(role || '')) {
    return true;
  }

  // 2. 专业负责人可以访问其负责专业的课程
  if (role === 'major_admin') {
    // 检查课程是否属于该专业负责人管理的专业
    const { data: course } = await client
      .from('courses')
      .select('major_id')
      .eq('id', courseId)
      .maybeSingle();
    
    console.log('[checkCourseAccess] course:', course);
    
    if (course?.major_id) {
      // 检查用户是否是该专业的负责人（从 major_managers 表查询）
      const { data: managerRecord } = await client
        .from('major_managers')
        .select('id')
        .eq('major_id', course.major_id)
        .eq('user_id', userId)
        .eq('status', 'active')
        .maybeSingle();
      
      console.log('[checkCourseAccess] managerRecord:', managerRecord, 'userId:', userId, 'major_id:', course.major_id);
      
      if (managerRecord) return true;
    }
  }

  // 3. 被授权的教师可以访问
  const { data: teacherAuth } = await client
    .from('course_teachers')
    .select('id')
    .eq('course_id', courseId)
    .eq('teacher_id', userId)
    .maybeSingle();
  
  if (teacherAuth) return true;

  // 4. 教师角色默认没有权限（需要被授权）
  return false;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: courseId } = await params;
    
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const client = getSupabaseClient();

    // 1. 获取课程基本信息
    const { data: courseData, error: courseError } = await client
      .from('courses')
      .select('*')
      .eq('id', courseId)
      .single();
    
    if (courseError || !courseData) {
      return NextResponse.json({ error: '课程不存在' }, { status: 404 });
    }

    // 2. 权限检查：用户是否有权访问该课程
    const hasAccess = await checkCourseAccess(client, courseId, auth);
    if (!hasAccess) {
      return NextResponse.json({ error: '您没有权限访问该课程' }, { status: 403 });
    }

    // 1.1 获取专业信息（单独查询，避免外键关系问题）
    let majorInfo = { name: null, code: null };
    if (courseData.major_id) {
      const { data: majorData } = await client
        .from('majors')
        .select('id, name, code')
        .eq('id', courseData.major_id)
        .single();
      if (majorData) {
        majorInfo = { name: majorData.name, code: majorData.code };
      }
    }

    // 转换课程数据格式
    const course = {
      ...courseData,
      major_name: majorInfo.name,
      major_code: majorInfo.code,
    };

    // 2. 获取课程目标
    const { data: objectivesData, error: objectivesError } = await client
      .from('course_objectives')
      .select('id, content, weight, order_index')
      .eq('course_id', courseId)
      .order('order_index');
    
    if (objectivesError) {
      console.error('[课程详情] 课程目标查询错误:', objectivesError);
    }

    // 3. 获取课程目标的支撑关系
    let objectives = objectivesData || [];
    if (objectives.length > 0) {
      const objectiveIds = objectives.map(o => o.id);
      
      // 查询支撑关系
      const { data: supportsData, error: supportsError } = await client
        .from('course_indicator_supports')
        .select('id, objective_id, indicator_id, level, weight')
        .in('objective_id', objectiveIds);
      
      if (supportsError) {
        console.error('[课程详情] 支撑关系查询错误:', supportsError);
      }
      
      if (supportsData && supportsData.length > 0) {
        // 获取指标点信息
        const indicatorIds = [...new Set(supportsData.map(s => s.indicator_id))];
        const { data: indicatorsData } = await client
          .from('indicators')
          .select('id, code, name, gr_id')
          .in('id', indicatorIds);
        
        // 获取毕业要求信息
        const grIds = [...new Set((indicatorsData || []).map((i: any) => i.gr_id))];
        const { data: grData } = await client
          .from('graduate_requirements')
          .select('id, code, name')
          .in('id', grIds);
        
        // 构建映射
        const grMap = new Map((grData || []).map((gr: any) => [gr.id, gr]));
        const indicatorMap = new Map((indicatorsData || []).map((ind: any) => [ind.id, {
          ...ind,
          grCode: grMap.get(ind.gr_id)?.code || '',
          grName: grMap.get(ind.gr_id)?.name || '',
        }]));
        
        // 按 objective_id 分组支撑关系
        const supportsByObjective = new Map<string, any[]>();
        for (const support of supportsData) {
          const ind = indicatorMap.get(support.indicator_id);
          if (!supportsByObjective.has(support.objective_id)) {
            supportsByObjective.set(support.objective_id, []);
          }
          supportsByObjective.get(support.objective_id)!.push({
            id: support.id,
            indicatorId: support.indicator_id,
            indicatorCode: ind?.code || '',
            indicatorName: ind?.name || '',
            grCode: ind?.grCode || '',
            grName: ind?.grName || '',
            level: support.level,
            weight: support.weight,
          });
        }
        
        // 组装课程目标数据
        objectives = objectives.map(obj => ({
          ...obj,
          supports: supportsByObjective.get(obj.id) || [],
        }));
      }
    }

    // 4. 获取章节
    const { data: chaptersData, error: chaptersError } = await client
      .from('course_chapters')
      .select('id, title, order_index, description, hours')
      .eq('course_id', courseId)
      .order('order_index');
    
    if (chaptersError) {
      console.error('[课程详情] 章节查询错误:', chaptersError);
    }

    // 5. 获取章节目标
    let chapters = chaptersData || [];
    if (chapters.length > 0) {
      const chapterIds = chapters.map(c => c.id);
      
      // 查询章节目标
      const { data: chapterObjectivesData } = await client
        .from('chapter_objectives')
        .select('id, content, weight, order_index, chapter_id')
        .in('chapter_id', chapterIds)
        .order('order_index');
      
      if (chapterObjectivesData && chapterObjectivesData.length > 0) {
        // 获取章节目标对课程目标的支撑
        const choIds = chapterObjectivesData.map(co => co.id);
        const { data: choSupportsData } = await client
          .from('chapter_objective_supports')
          .select('id, chapter_objective_id, course_objective_id, weight')
          .in('chapter_objective_id', choIds);
        
        // 获取课程目标内容
        const coIds = [...new Set((choSupportsData || []).map((s: any) => s.course_objective_id))];
        const coMap = new Map((objectives || []).map((o: any) => [o.id, o]));
        
        // 按章节目标分组支撑关系
        const choSupportsMap = new Map<string, any[]>();
        for (const support of (choSupportsData || [])) {
          if (!choSupportsMap.has(support.chapter_objective_id)) {
            choSupportsMap.set(support.chapter_objective_id, []);
          }
          const co = coMap.get(support.course_objective_id);
          choSupportsMap.get(support.chapter_objective_id)!.push({
            id: support.id,
            courseObjectiveId: support.course_objective_id,
            courseObjectiveContent: co?.content || '',
            weight: support.weight,
          });
        }
        
        // 按章节分组目标
        const objectivesByChapter = new Map<string, any[]>();
        for (const cho of chapterObjectivesData) {
          if (!objectivesByChapter.has(cho.chapter_id)) {
            objectivesByChapter.set(cho.chapter_id, []);
          }
          objectivesByChapter.get(cho.chapter_id)!.push({
            id: cho.id,
            content: cho.content,
            weight: cho.weight,
            orderIndex: cho.order_index,
            supports: choSupportsMap.get(cho.id) || [],
          });
        }
        
        // 组装章节数据
        chapters = chapters.map(ch => ({
          ...ch,
          objectives: objectivesByChapter.get(ch.id) || [],
        }));
      }
    }

    // 6. 使用固定常量构建毕业要求和指标点数据
    const graduateRequirements = STANDARD_GRADUATE_REQUIREMENTS.map(gr => ({
      ...gr,
      indicators: STANDARD_INDICATORS
        .filter(ind => ind.grId === gr.id)
        .map(ind => ({ id: ind.id, code: ind.code, name: ind.name }))
    }));

    // 7. 获取关联的教材
    const { data: textbooksData } = await client
      .from('textbooks')
      .select('id, title, status, created_at')
      .eq('course_id', courseId)
      .order('created_at', { ascending: false });

    // 8. 获取关联的实训
    const { data: trainingsData } = await client
      .from('training_scenarios')
      .select('id, title, status, created_at')
      .eq('course_id', courseId)
      .order('created_at', { ascending: false });

    return NextResponse.json({
      success: true,
      data: {
        course,
        objectives,
        chapters,
        graduateRequirements,
        textbooks: textbooksData || [],
        trainings: trainingsData || [],
      },
    });
  } catch (error) {
    console.error('[课程详情] 获取课程详情失败:', error);
    console.error('[课程详情] 错误堆栈:', error instanceof Error ? error.stack : '未知错误');
    return NextResponse.json({ 
      error: '获取课程详情失败',
      details: error instanceof Error ? error.message : '未知错误'
    }, { status: 500 });
  }
}
