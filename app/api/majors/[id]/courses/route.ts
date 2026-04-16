/**
 * 课程体系 API
 * GET: 获取专业的课程列表和统计信息
 */

import { NextRequest } from 'next/server';
import { courseService } from '@/lib/major/services';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getSupabaseClient } from '@/storage/database';

// 转换数据库字段为前端期望的格式
function transformCourse(course: any) {
  return {
    ...course,
    credit: course.credits || 0,           // 前端用 credit
    hour: course.total_hours || 0,         // 前端用 hour
    semester: parseInt(course.semester) || 1, // 转为数字
  };
}

// GET /api/majors/[id]/courses
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: majorId } = await params;
  
  const auth = await getAuthFromRequest(request);
  if (!auth.success) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const courses = await courseService.listByMajor(majorId);
    const client = getSupabaseClient();
    
    console.log(`[API /courses] majorId=${majorId}, courses count=${courses.length}`);
    if (courses.length > 0) {
      console.log(`[API /courses] 第一个课程 id=${courses[0].id}, name=${courses[0].name}`);
    }
    
    // 获取所有课程目标
    const courseIds = courses.map(c => c.id);
    console.log(`[API /courses] courseIds 样例:`, courseIds.slice(0, 3));
    
    let objectivesMap: Record<string, any[]> = {};
    
    if (courseIds.length > 0) {
      const { data: objectives, error: objError } = await client
        .from('course_objectives')
        .select('*')
        .in('course_id', courseIds)
        .order('order_index');
      
      if (objError) {
        console.error(`[API /courses] 查询课程目标失败:`, objError);
      } else {
        console.log(`[API /courses] 查询到 ${objectives?.length || 0} 个课程目标`);
        if (objectives && objectives.length > 0) {
          console.log(`[API /courses] 第一个目标 course_id=${objectives[0].course_id}`);
        }
      }
      
      // 按课程分组
      if (objectives) {
        for (const obj of objectives) {
          if (!objectivesMap[obj.course_id]) {
            objectivesMap[obj.course_id] = [];
          }
          objectivesMap[obj.course_id].push({
            id: obj.id,
            content: obj.content,
            weight: obj.weight,
            orderIndex: obj.order_index,
          });
        }
      }
    }
    
    console.log(`[API /courses] objectivesMap keys:`, Object.keys(objectivesMap));
    
    // 转换字段名并附加课程目标
    const transformedCourses = courses.map(course => {
      const objectives = objectivesMap[course.id] || [];
      if (objectives.length > 0) {
        console.log(`[API /courses] 课程 ${course.name} id=${course.id} 有 ${objectives.length} 个目标`);
      }
      return {
        ...transformCourse(course),
        objectives,
      };
    });
    
    // 计算统计信息
    const statistics = {
      totalCourses: transformedCourses.length,
      totalCredits: transformedCourses.reduce((sum, c) => sum + (c.credit || 0), 0),
      byType: transformedCourses.reduce((acc, c) => {
        const type = c.type || '未分类';
        acc[type] = (acc[type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      bySemester: transformedCourses.reduce((acc, c) => {
        const semester = String(c.semester || '1');
        acc[semester] = (acc[semester] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      // 按类型统计学分（前端使用）
      creditByType: transformedCourses.reduce((acc, c) => {
        const type = c.type || '未分类';
        acc[type] = (acc[type] || 0) + (c.credit || 0);
        return acc;
      }, {} as Record<string, number>),
      // 课程目标统计
      totalObjectives: Object.values(objectivesMap).reduce((sum, arr) => sum + arr.length, 0),
      coursesWithObjectives: Object.keys(objectivesMap).length,
    };

    return Response.json({ 
      courses: transformedCourses,
      statistics,
    });
  } catch (error) {
    console.error('[API] 获取课程列表失败:', error);
    return Response.json({ 
      error: '获取课程列表失败',
      courses: [],
      statistics: null,
    }, { status: 500 });
  }
}
