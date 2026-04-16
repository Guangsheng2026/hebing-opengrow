/**
 * 教师端成绩管理API
 * 统一数据入口：成绩录入、查询、导出
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/storage/database';
import { getCurrentUser } from '@/lib/auth/utils';
import { createLogger } from '@/lib/logger';

const log = createLogger('TeacherGradesAPI');

// 模块权重配置
const MODULE_WEIGHTS = {
  classroom: 25,
  homework: 15,
  quiz: 20,
  exam: 25,
  training: 15,
};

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
 * 计算等级
 */
function getGradeLevel(score: number): string {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

/**
 * GET /api/teacher/grades
 * 获取教师所教课程的学生成绩
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const courseId = searchParams.get('course_id');
    const semester = searchParams.get('semester') || getCurrentSemester();

    // 获取教师所教的班级
    const { data: teacherClasses } = await supabaseAdmin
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

    if (!teacherClasses || teacherClasses.length === 0) {
      return NextResponse.json({ 
        success: true, 
        data: { courses: [], students: [], stats: null } 
      });
    }

    const classIds = teacherClasses.map(tc => tc.class_id);

    // 获取班级关联的课程
    let courseQuery = supabaseAdmin
      .from('class_contents')
      .select(`
        course_id,
        courses (
          id,
          name,
          code
        )
      `)
      .in('class_id', classIds);

    if (courseId) {
      courseQuery = courseQuery.eq('course_id', courseId);
    }

    const { data: classCourses } = await courseQuery;
    
    // 去重获取课程列表
    const coursesMap = new Map();
    (classCourses || []).forEach(cc => {
      if (cc.courses && !coursesMap.has(cc.courses.id)) {
        coursesMap.set(cc.courses.id, cc.courses);
      }
    });
    const courses = Array.from(coursesMap.values());

    // 获取班级学生
    const { data: classStudents } = await supabaseAdmin
      .from('student_class_relations')
      .select(`
        student_id,
        users (
          id,
          name,
          email
        )
      `)
      .in('class_id', classIds)
      .eq('status', 'active');

    // 获取学生成绩
    let studentsWithScores: any[] = [];
    if (classStudents && classStudents.length > 0) {
      const studentIds = [...new Set(classStudents.map(cs => cs.student_id))];
      
      const { data: scores } = await supabaseAdmin
        .from('student_assessment_scores')
        .select('*')
        .in('student_id', studentIds)
        .eq('semester', semester);

      // 构建学生成绩映射
      const scoresByStudent: Record<string, any[]> = {};
      (scores || []).forEach(score => {
        if (!scoresByStudent[score.student_id]) {
          scoresByStudent[score.student_id] = [];
        }
        scoresByStudent[score.student_id].push(score);
      });

      // 组装学生数据
      studentsWithScores = classStudents
        .filter(cs => cs.users)
        .map(cs => {
          const studentScores = scoresByStudent[cs.student_id] || [];
          const scoresMap: Record<string, number> = {};
          
          studentScores.forEach(s => {
            scoresMap[s.module_type] = s.score;
          });

          // 计算总评
          let total = 0;
          Object.entries(MODULE_WEIGHTS).forEach(([type, weight]) => {
            if (scoresMap[type] !== undefined) {
              total += (scoresMap[type] / 100) * weight;
            }
          });

          return {
            student_id: cs.student_id,
            student_name: cs.users?.name || '未知',
            student_email: cs.users?.email,
            scores: scoresMap,
            total: Math.round(total * 100) / 100,
            grade_level: getGradeLevel(total),
          };
        });
    }

    // 计算统计信息
    const stats = calculateStats(studentsWithScores);

    return NextResponse.json({
      success: true,
      data: {
        courses,
        students: studentsWithScores,
        stats,
      },
    });
  } catch (error) {
    log.error('获取成绩失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

/**
 * 计算统计数据
 */
function calculateStats(students: any[]): any {
  if (students.length === 0) {
    return { avg: 0, pass_rate: 0, distribution: {} };
  }

  const totals = students.map(s => s.total).filter(t => t > 0);
  const avg = totals.length > 0 
    ? Math.round(totals.reduce((a, b) => a + b, 0) / totals.length * 100) / 100
    : 0;
  
  const passCount = totals.filter(t => t >= 60).length;
  const pass_rate = totals.length > 0 
    ? Math.round((passCount / totals.length) * 100)
    : 0;

  const distribution: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, F: 0 };
  students.forEach(s => {
    if (s.grade_level) {
      distribution[s.grade_level]++;
    }
  });

  return { avg, pass_rate, distribution };
}

/**
 * 获取教师所教课程列表
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const body = await request.json();
    const { action } = body;

    // 获取教师所教的班级
    const { data: teacherClasses } = await supabaseAdmin
      .from('teacher_class_relations')
      .select(`
        class_id,
        teaching_classes (
          id,
          name
        )
      `)
      .eq('teacher_id', user.id);

    if (!teacherClasses || teacherClasses.length === 0) {
      return NextResponse.json({ success: true, courses: [] });
    }

    const classIds = teacherClasses.map(tc => tc.class_id);

    // 获取班级关联的课程
    const { data: classCourses } = await supabaseAdmin
      .from('class_contents')
      .select(`
        course_id,
        courses (
          id,
          name,
          code
        )
      `)
      .in('class_id', classIds);

    // 去重获取课程列表
    const coursesMap = new Map();
    (classCourses || []).forEach(cc => {
      if (cc.courses && !coursesMap.has(cc.courses.id)) {
        coursesMap.set(cc.courses.id, cc.courses);
      }
    });

    return NextResponse.json({
      success: true,
      courses: Array.from(coursesMap.values()),
    });
  } catch (error) {
    log.error('获取课程失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
