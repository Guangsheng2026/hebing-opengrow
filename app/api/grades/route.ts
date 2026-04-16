/**
 * OBE成绩管理API - 学生端
 * 数据闭环核心：统一存储、统一查询、RLS权限控制
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/storage/database';
import { getCurrentUser } from '@/lib/auth/utils';
import { createLogger } from '@/lib/logger';

const log = createLogger('GradesAPI');

// 模块类型常量（与数据库一致）
export const MODULE_TYPES = {
  CLASSROOM: 'classroom',   // 课堂互动 25%
  HOMEWORK: 'homework',     // 作业 15%
  QUIZ: 'quiz',             // 测验 20%
  EXAM: 'exam',             // 期末考试 25%
  TRAINING: 'training',     // 实训 15%
} as const;

export type ModuleType = typeof MODULE_TYPES[keyof typeof MODULE_TYPES];

// 默认权重配置（OBE标准）
export const DEFAULT_WEIGHTS = {
  [MODULE_TYPES.CLASSROOM]: 25,
  [MODULE_TYPES.HOMEWORK]: 15,
  [MODULE_TYPES.QUIZ]: 20,
  [MODULE_TYPES.EXAM]: 25,
  [MODULE_TYPES.TRAINING]: 15,
};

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
function calculateGradeLevel(score: number): string {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

/**
 * GET /api/grades
 * 获取学生成绩列表
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const courseId = searchParams.get('course_id');
    const semester = searchParams.get('semester') || getCurrentSemester().semester;
    const includeAchievement = searchParams.get('include_achievement') === 'true';

    // 构建查询 - 学生只能查自己的成绩
    let query = supabaseAdmin
      .from('student_assessment_scores')
      .select(`
        id,
        course_id,
        module_id,
        module_type,
        module_name,
        score,
        max_score,
        grade_level,
        score_detail,
        evaluation,
        semester,
        academic_year,
        status,
        graded_at,
        created_at
      `)
      .eq('student_id', user.id)
      .eq('semester', semester);

    if (courseId) {
      query = query.eq('course_id', courseId);
    }

    const { data: scores, error } = await query.order('module_type');

    if (error) {
      log.error('查询成绩失败:', error);
      return NextResponse.json({ error: '查询失败' }, { status: 500 });
    }

    // 计算总评成绩
    const totalScore = calculateTotalScore(scores || []);

    // 获取关联的课程信息
    const courseIds = [...new Set((scores || []).map(s => s.course_id))];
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

    // 获取课程目标达成度
    let achievementData: any[] = [];
    if (includeAchievement && courseIds.length > 0) {
      const { data: achievements } = await supabaseAdmin
        .from('course_objective_achievement')
        .select('*')
        .eq('student_id', user.id)
        .eq('semester', semester)
        .in('course_id', courseIds);
      
      achievementData = achievements || [];
    }

    return NextResponse.json({
      success: true,
      data: {
        scores: scores || [],
        courses: coursesMap,
        totalScore,
        semester,
        achievementData,
      },
    });
  } catch (error) {
    log.error('获取成绩失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

/**
 * POST /api/grades
 * 录入成绩（教师用）或批量导入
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
    const { scores } = body;

    if (!scores || !Array.isArray(scores)) {
      return NextResponse.json({ error: '无效的成绩数据' }, { status: 400 });
    }

    const { semester } = getCurrentSemester();
    const results: any[] = [];

    for (const scoreItem of scores) {
      const {
        student_id,
        course_id,
        module_type,
        module_id,
        module_name,
        score,
        max_score = 100,
        score_detail = {},
        evaluation,
        source_type = 'manual',
        source_id,
      } = scoreItem;

      // 验证必填字段
      if (!student_id || !course_id || !module_type || score === undefined) {
        results.push({ error: '缺少必填字段', data: scoreItem });
        continue;
      }

      // 计算等级
      const percentage = (score / max_score) * 100;
      const grade_level = calculateGradeLevel(percentage);

      // 插入或更新成绩
      const { data, error } = await supabaseAdmin
        .from('student_assessment_scores')
        .upsert({
          student_id,
          course_id,
          module_id: module_id || null,
          module_type,
          module_name: module_name || getModuleName(module_type),
          score,
          max_score,
          grade_level,
          score_detail,
          evaluation,
          semester,
          academic_year: semester.split('-')[0] + '-' + (parseInt(semester.split('-')[0]) + 1).toString(),
          status: 'recorded',
          graded_by: user.id,
          graded_at: new Date().toISOString(),
          source_type,
          source_id,
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'student_id,course_id,module_id,semester',
        })
        .select()
        .single();

      if (error) {
        log.error('录入成绩失败:', error);
        results.push({ error: error.message, data: scoreItem });
      } else {
        results.push({ success: true, data });
      }
    }

    return NextResponse.json({
      success: true,
      results,
      total: scores.length,
      successCount: results.filter(r => r.success).length,
    });
  } catch (error) {
    log.error('录入成绩失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

/**
 * 计算总评成绩（按权重）
 */
function calculateTotalScore(scores: any[]): {
  total: number;
  breakdown: Record<string, number>;
  grade_level: string;
} {
  const breakdown: Record<string, number> = {};
  let total = 0;

  for (const [type, weight] of Object.entries(DEFAULT_WEIGHTS)) {
    const score = scores.find(s => s.module_type === type);
    if (score) {
      breakdown[type] = score.score;
      total += (score.score / 100) * weight;
    } else {
      breakdown[type] = 0;
    }
  }

  return {
    total: Math.round(total * 100) / 100,
    breakdown,
    grade_level: calculateGradeLevel(total),
  };
}

/**
 * 获取模块名称
 */
function getModuleName(moduleType: string): string {
  const names: Record<string, string> = {
    classroom: '课堂互动与过程学习',
    homework: '作业与章节习题',
    quiz: '单元测验与随堂测试',
    exam: '期末考试',
    training: '虚拟实训与综合实践',
  };
  return names[moduleType] || moduleType;
}
