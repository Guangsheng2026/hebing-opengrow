/**
 * OBE达成度API - 计算课程目标和毕业要求达成度
 * 数据闭环：成绩 → 达成度计算 → 雷达图展示
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/storage/database';
import { getCurrentUser } from '@/lib/auth/utils';
import { createLogger } from '@/lib/logger';

const log = createLogger('OBEAchievementAPI');

// OBE 10维毕业要求（与数据库一致）
export const OBE_DIMENSIONS = [
  { code: 'GR-1', name: '工程知识', name_cn: '工程知识' },
  { code: 'GR-2', name: '问题分析', name_cn: '问题分析' },
  { code: 'GR-3', name: '设计/开发解决方案', name_cn: '设计/开发' },
  { code: 'GR-4', name: '研究能力', name_cn: '研究能力' },
  { code: 'GR-5', name: '使用现代工具', name_cn: '现代工具' },
  { code: 'GR-6', name: '工程与社会', name_cn: '工程与社会' },
  { code: 'GR-7', name: '环境与可持续发展', name_cn: '环境可持续' },
  { code: 'GR-8', name: '职业规范', name_cn: '职业规范' },
  { code: 'GR-9', name: '个人与团队', name_cn: '团队协作' },
  { code: 'GR-10', name: '沟通与终身学习', name_cn: '沟通学习' },
] as const;

/**
 * 获取当前学期
 */
function getCurrentSemester(): { semester: string; academic_year: string } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  
  if (month >= 9) {
    return { semester: `${year}-1`, academic_year: `${year}-${year + 1}` };
  } else if (month >= 2) {
    return { semester: `${year - 1}-2`, academic_year: `${year - 1}-${year}` };
  } else {
    return { semester: `${year - 1}-2`, academic_year: `${year - 1}-${year}` };
  }
}

/**
 * 根据分数计算等级
 */
function calculateGradeLevel(rate: number): string {
  if (rate >= 0.9) return 'A';
  if (rate >= 0.8) return 'B';
  if (rate >= 0.7) return 'C';
  if (rate >= 0.6) return 'D';
  return 'F';
}

/**
 * GET /api/grades/achievement
 * 获取达成度数据（课程目标 + 毕业要求）
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const type = searchParams.get('type') || 'all'; // 'course' | 'graduate' | 'all'
    const courseId = searchParams.get('course_id');
    const majorId = searchParams.get('major_id');
    const semester = searchParams.get('semester') || getCurrentSemester().semester;
    const refresh = searchParams.get('refresh') === 'true'; // 强制重新计算

    let result: any = {};

    // 1. 获取课程目标达成度
    if (type === 'course' || type === 'all') {
      let courseQuery = supabaseAdmin
        .from('course_objective_achievement')
        .select(`
          id,
          course_id,
          objective_id,
          objective_content,
          achievement_rate,
          score_detail,
          grade_level,
          semester
        `)
        .eq('student_id', user.id)
        .eq('semester', semester);

      if (courseId) {
        courseQuery = courseQuery.eq('course_id', courseId);
      }

      const { data: courseAchievements, error: courseError } = await courseQuery;

      if (courseError) {
        log.error('查询课程达成度失败:', courseError);
      }

      // 获取课程信息
      const courseIds = [...new Set((courseAchievements || []).map(a => a.course_id))];
      let coursesMap: Record<string, any> = {};
      
      if (courseIds.length > 0) {
        const { data: courses } = await supabaseAdmin
          .from('courses')
          .select('id, name, code, major_id')
          .in('id', courseIds);
        
        coursesMap = (courses || []).reduce((acc, c) => {
          acc[c.id] = c;
          return acc;
        }, {} as Record<string, any>);
      }

      result.courseAchievement = {
        data: courseAchievements || [],
        courses: coursesMap,
        summary: calculateCourseSummary(courseAchievements || []),
      };
    }

    // 2. 获取毕业要求达成度（OBE 10维）
    if (type === 'graduate' || type === 'all') {
      let gradQuery = supabaseAdmin
        .from('graduate_requirement_achievement')
        .select(`
          id,
          major_id,
          gr_code,
          gr_name,
          achievement_rate,
          dimension_scores,
          course_contributions,
          grade_level,
          semester
        `)
        .eq('student_id', user.id)
        .eq('semester', semester);

      if (majorId) {
        gradQuery = gradQuery.eq('major_id', majorId);
      }

      const { data: gradAchievements, error: gradError } = await gradQuery;

      if (gradError) {
        log.error('查询毕业要求达成度失败:', gradError);
      }

      // 构建雷达图数据
      const radarData = buildRadarData(gradAchievements || []);

      result.graduateAchievement = {
        data: gradAchievements || [],
        radarData,
        summary: calculateGradSummary(gradAchievements || []),
      };
    }

    return NextResponse.json({
      success: true,
      data: result,
      meta: {
        student_id: user.id,
        semester,
        dimensions: OBE_DIMENSIONS,
      },
    });
  } catch (error) {
    log.error('获取达成度失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

/**
 * POST /api/grades/achievement/calculate
 * 触发达成度重新计算
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    // 检查权限（教师或管理员）
    if (!['teacher', 'platform_admin', 'tenant_admin'].includes(user.role || '')) {
      return NextResponse.json({ error: '无权限' }, { status: 403 });
    }

    const body = await request.json();
    const { 
      type = 'all', // 'course' | 'graduate' | 'all'
      student_ids,   // 可选，指定学生
      course_id,     // 可选，指定课程
      major_id,      // 可选，指定专业
      semester = getCurrentSemester().semester,
    } = body;

    const results: any = { type, semester };

    // 计算课程目标达成度
    if (type === 'course' || type === 'all') {
      results.courseCalculation = await calculateCourseAchievement(
        student_ids,
        course_id,
        semester
      );
    }

    // 计算毕业要求达成度
    if (type === 'graduate' || type === 'all') {
      results.graduateCalculation = await calculateGraduateAchievement(
        student_ids,
        major_id,
        semester
      );
    }

    return NextResponse.json({
      success: true,
      results,
    });
  } catch (error) {
    log.error('计算达成度失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

/**
 * 构建雷达图数据
 */
function buildRadarData(achievements: any[]): any[] {
  return OBE_DIMENSIONS.map(dim => {
    const achievement = achievements.find(a => a.gr_code === dim.code);
    return {
      dimension: dim.code,
      name: dim.name_cn,
      value: achievement ? Math.round(achievement.achievement_rate * 100) : 0,
      grade: achievement?.grade_level || 'F',
      detail: achievement?.dimension_scores || {},
    };
  });
}

/**
 * 计算课程达成度汇总
 */
function calculateCourseSummary(achievements: any[]): any {
  if (achievements.length === 0) {
    return { avg_rate: 0, count: 0, grade_distribution: {} };
  }

  const avg_rate = achievements.reduce((sum, a) => sum + a.achievement_rate, 0) / achievements.length;
  const grade_distribution: Record<string, number> = {};
  
  achievements.forEach(a => {
    grade_distribution[a.grade_level] = (grade_distribution[a.grade_level] || 0) + 1;
  });

  return {
    avg_rate: Math.round(avg_rate * 100) / 100,
    count: achievements.length,
    grade_distribution,
  };
}

/**
 * 计算毕业要求达成度汇总
 */
function calculateGradSummary(achievements: any[]): any {
  if (achievements.length === 0) {
    return { avg_rate: 0, count: 0, weak_dimensions: [], strong_dimensions: [] };
  }

  const avg_rate = achievements.reduce((sum, a) => sum + a.achievement_rate, 0) / achievements.length;
  
  // 找出薄弱和强项维度
  const sorted = [...achievements].sort((a, b) => a.achievement_rate - b.achievement_rate);
  const weak_dimensions = sorted.filter(a => a.achievement_rate < 0.7).map(a => ({
    code: a.gr_code,
    name: OBE_DIMENSIONS.find(d => d.code === a.gr_code)?.name_cn,
    rate: Math.round(a.achievement_rate * 100),
  }));
  const strong_dimensions = sorted.filter(a => a.achievement_rate >= 0.85).map(a => ({
    code: a.gr_code,
    name: OBE_DIMENSIONS.find(d => d.code === a.gr_code)?.name_cn,
    rate: Math.round(a.achievement_rate * 100),
  }));

  return {
    avg_rate: Math.round(avg_rate * 100) / 100,
    count: achievements.length,
    weak_dimensions,
    strong_dimensions,
  };
}

/**
 * 计算课程目标达成度
 */
async function calculateCourseAchievement(
  studentIds?: string[],
  courseId?: string,
  semester?: string
): Promise<any> {
  const { semester: currentSemester } = getCurrentSemester();
  const targetSemester = semester || currentSemester;

  // 获取学生列表
  let studentQuery = supabaseAdmin.from('users').select('id, tenant_id');
  if (studentIds && studentIds.length > 0) {
    studentQuery = studentQuery.in('id', studentIds);
  }
  const { data: students } = await studentQuery;

  if (!students || students.length === 0) {
    return { calculated: 0, errors: ['没有找到学生'] };
  }

  let calculated = 0;
  const errors: string[] = [];

  for (const student of students) {
    try {
      // 获取该学生的所有成绩
      let scoreQuery = supabaseAdmin
        .from('student_assessment_scores')
        .select('course_id, module_type, score, weight')
        .eq('student_id', student.id)
        .eq('semester', targetSemester);

      if (courseId) {
        scoreQuery = scoreQuery.eq('course_id', courseId);
      }

      const { data: scores } = await scoreQuery;

      // 按课程分组计算
      const courseScores = groupBy(scores || [], 'course_id');

      for (const [cId, courseScoreList] of Object.entries(courseScores)) {
        // 获取该课程的课程目标
        const { data: objectives } = await supabaseAdmin
          .from('course_objectives')
          .select('id, content')
          .eq('course_id', cId);

        if (!objectives || objectives.length === 0) continue;

        for (const obj of objectives) {
          // 计算该课程目标对该学生的达成度
          const rate = calculateObjectiveRate(courseScoreList as any[], obj.id);
          const grade_level = calculateGradeLevel(rate);

          // 存储到数据库
          await supabaseAdmin
            .from('course_objective_achievement')
            .upsert({
              student_id: student.id,
              course_id: cId,
              objective_id: obj.id,
              objective_content: obj.content,
              achievement_rate: rate,
              grade_level,
              semester: targetSemester,
              calculated_at: new Date().toISOString(),
            }, {
              onConflict: 'student_id,course_id,objective_id,semester',
            });

          calculated++;
        }
      }
    } catch (error: any) {
      errors.push(`学生 ${student.id}: ${error.message}`);
    }
  }

  return { calculated, errors, semester: targetSemester };
}

/**
 * 计算毕业要求达成度
 */
async function calculateGraduateAchievement(
  studentIds?: string[],
  majorId?: string,
  semester?: string
): Promise<any> {
  const { semester: currentSemester } = getCurrentSemester();
  const targetSemester = semester || currentSemester;

  // 获取学生列表及其专业
  let studentQuery = supabaseAdmin
    .from('users')
    .select('id, tenant_id, major_id')
    .eq('role', 'student');
  
  if (studentIds && studentIds.length > 0) {
    studentQuery = studentQuery.in('id', studentIds);
  }
  if (majorId) {
    studentQuery = studentQuery.eq('major_id', majorId);
  }

  const { data: students } = await studentQuery;

  if (!students || students.length === 0) {
    return { calculated: 0, errors: ['没有找到学生'] };
  }

  let calculated = 0;
  const errors: string[] = [];

  // 获取所有毕业要求
  const { data: gradReqs } = await supabaseAdmin
    .from('graduate_requirements')
    .select('id, code, name');

  for (const student of students) {
    try {
      for (const gr of gradReqs || []) {
        // 计算该学生对每个毕业要求的达成度
        const rate = await calculateGradRate(student.id, gr.id, targetSemester);
        const grade_level = calculateGradeLevel(rate);

        // 存储到数据库
        await supabaseAdmin
          .from('graduate_requirement_achievement')
          .upsert({
            student_id: student.id,
            major_id: student.major_id,
            gr_code: gr.code,
            gr_name: gr.name,
            achievement_rate: rate,
            grade_level,
            semester: targetSemester,
            calculated_at: new Date().toISOString(),
          }, {
            onConflict: 'student_id,major_id,gr_code,semester',
          });

        calculated++;
      }
    } catch (error: any) {
      errors.push(`学生 ${student.id}: ${error.message}`);
    }
  }

  return { calculated, errors, semester: targetSemester };
}

/**
 * 计算单个课程目标的达成度
 */
function calculateObjectiveRate(scores: any[], objectiveId: number): number {
  // 这里应该根据考核模块与课程目标的绑定关系计算
  // 简化版本：取所有模块成绩的平均值
  if (scores.length === 0) return 0;
  
  const total = scores.reduce((sum, s) => sum + (s.score || 0), 0);
  return total / (scores.length * 100);
}

/**
 * 计算单个毕业要求的达成度
 */
async function calculateGradRate(
  studentId: string,
  gradReqId: string,
  semester: string
): Promise<number> {
  // 获取该毕业要求下的指标点
  const { data: indicators } = await supabaseAdmin
    .from('indicators')
    .select('id, code')
    .eq('gr_id', gradReqId);

  if (!indicators || indicators.length === 0) return 0;

  let totalRate = 0;
  let count = 0;

  for (const indicator of indicators) {
    // 获取支撑该指标点的课程目标
    const { data: supports } = await supabaseAdmin
      .from('course_indicator_supports')
      .select('objective_id, weight')
      .eq('indicator_id', indicator.id);

    for (const support of supports || []) {
      // 获取该学生的课程目标达成度
      const { data: achievement } = await supabaseAdmin
        .from('course_objective_achievement')
        .select('achievement_rate')
        .eq('student_id', studentId)
        .eq('objective_id', support.objective_id)
        .eq('semester', semester)
        .single();

      if (achievement) {
        totalRate += achievement.achievement_rate * (support.weight || 1);
        count++;
      }
    }
  }

  return count > 0 ? totalRate / count : 0;
}

/**
 * 按key分组
 */
function groupBy<T>(array: T[], key: keyof T): Record<string, T[]> {
  return array.reduce((result, item) => {
    const groupKey = String(item[key]);
    if (!result[groupKey]) {
      result[groupKey] = [];
    }
    result[groupKey].push(item);
    return result;
  }, {} as Record<string, T[]>);
}
