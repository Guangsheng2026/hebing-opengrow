/**
 * 教师端课程查询API
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/storage/database';
import { getCurrentUser } from '@/lib/auth/utils';
import { createLogger } from '@/lib/logger';

const log = createLogger('TeacherCoursesAPI');

/**
 * 获取当前学期
 */
function getCurrentSemester(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  
  if (month >= 9) return `${year}-1`;
  if (month >= 2) return `${year - 1}-2`;
  return `${year - 1}-2`;
}

/**
 * GET /api/teacher/courses
 * 获取教师所教的课程列表
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const semester = searchParams.get('semester') || getCurrentSemester();

    // 获取教师所教的班级
    const { data: teacherClasses, error: classError } = await supabaseAdmin
      .from('teacher_class_relations')
      .select(`
        class_id,
        role,
        teaching_classes (
          id,
          name
        )
      `)
      .eq('teacher_id', user.id);

    if (classError) {
      log.error('获取班级失败:', classError);
    }

    if (!teacherClasses || teacherClasses.length === 0) {
      return NextResponse.json({ 
        success: true, 
        data: { courses: [], classes: [] } 
      });
    }

    const classIds = teacherClasses.map(tc => tc.class_id);

    // 获取班级关联的课程
    const { data: classCourses, error: courseError } = await supabaseAdmin
      .from('class_contents')
      .select(`
        course_id,
        class_id,
        courses (
          id,
          name,
          code,
          major_id,
          majors (
            id,
            name
          )
        )
      `)
      .in('class_id', classIds);

    if (courseError) {
      log.error('获取课程失败:', courseError);
    }

    // 去重获取课程列表，同时保留班级信息
    const coursesMap = new Map();
    const classCourseMap: Record<string, any[]> = {};
    
    (classCourses || []).forEach(cc => {
      if (cc.courses) {
        if (!coursesMap.has(cc.courses.id)) {
          coursesMap.set(cc.courses.id, {
            ...cc.courses,
            class_ids: [],
          });
        }
        if (!classCourseMap[cc.courses.id]) {
          classCourseMap[cc.courses.id] = [];
        }
        classCourseMap[cc.courses.id].push({
          class_id: cc.class_id,
          class_name: teacherClasses.find(tc => tc.class_id === cc.class_id)?.teaching_classes?.name,
        });
      }
    });

    // 添加班级信息到课程
    const courses = Array.from(coursesMap.values()).map(course => ({
      ...course,
      classes: classCourseMap[course.id] || [],
    }));

    // 获取班级列表（去重）
    const classesMap = new Map();
    teacherClasses.forEach(tc => {
      if (tc.teaching_classes && !classesMap.has(tc.teaching_classes.id)) {
        classesMap.set(tc.teaching_classes.id, {
          id: tc.teaching_classes.id,
          name: tc.teaching_classes.name,
          role: tc.role,
        });
      }
    });

    return NextResponse.json({
      success: true,
      data: {
        courses,
        classes: Array.from(classesMap.values()),
      },
    });
  } catch (error) {
    log.error('获取课程列表失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
