/**
 * 教师端班级统计分析API
 * 
 * GET /api/teacher/analytics/class - 获取班级统计数据
 * GET /api/teacher/analytics/students - 获取学生列表
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/storage/database';
import { getCurrentUserId } from '@/lib/auth/auth-utils';
import { createLogger } from '@/lib/logger';

const log = createLogger('TeacherAnalyticsAPI');

// 能力维度配置
const DIMENSION_IDS = [
  'practical_operation', 'innovation_design', 'teamwork', 
  'project_management', 'communication', 'engineering_cognition',
  'problem_solving', 'engineering_ethics', 'sustainability', 'lifelong_learning'
];

// 维度名称映射
const DIMENSION_NAMES: Record<string, string> = {
  practical_operation: '实践操作',
  innovation_design: '创新设计',
  teamwork: '团队协作',
  project_management: '项目管理',
  communication: '沟通表达',
  engineering_cognition: '工程认知',
  problem_solving: '问题解决',
  engineering_ethics: '工程伦理',
  sustainability: '社会可持续',
  lifelong_learning: '终身学习',
};

/**
 * GET /api/teacher/analytics/class
 * 
 * 查询参数：
 * - courseId: 课程ID（可选）
 * - semester: 学期（可选）
 */
export async function GET(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const courseId = searchParams.get('courseId');
    const semester = searchParams.get('semester') || getCurrentSemester();

    log.info('[TeacherAnalyticsAPI] 查询班级统计', { userId, courseId, semester });

    // 1. 获取班级学生成绩
    let query = supabaseAdmin
      .from('student_assessment_scores')
      .select('*')
      .eq('semester', semester);

    if (courseId) {
      query = query.eq('course_id', courseId);
    }

    const { data: scores, error: scoresError } = await query;

    if (scoresError) {
      throw new Error(`查询成绩失败: ${scoresError.message}`);
    }

    // 2. 计算统计数据
    const studentIds = [...new Set((scores || []).map(s => s.student_id))];
    const studentCount = studentIds.length;

    if (studentCount === 0) {
      return NextResponse.json({
        success: true,
        classData: {
          studentCount: 0,
          avgScore: 0,
          passRate: 0,
          excellentRate: 0,
        },
        dimensionAvg: [],
        activityDistribution: [],
        warningStudents: [],
      });
    }

    // 按学生聚合成绩
    const studentScores = studentIds.map(studentId => {
      const studentGradeRecords = (scores || []).filter(s => s.student_id === studentId);
      const totalScore = studentGradeRecords.reduce((sum, r) => sum + r.score, 0);
      const totalMax = studentGradeRecords.reduce((sum, r) => sum + r.max_score, 0);
      const avgScore = totalMax > 0 ? (totalScore / totalMax) * 100 : 0;

      // 聚合能力维度得分
      const capabilityScores: Record<string, number[]> = {};
      studentGradeRecords.forEach(record => {
        const caps = record.capability_scores || {};
        Object.entries(caps).forEach(([dimId, score]) => {
          if (typeof score === 'number') {
            capabilityScores[dimId] = capabilityScores[dimId] || [];
            capabilityScores[dimId].push(score);
          }
        });
      });

      // 计算各维度平均
      const avgCapabilities: Record<string, number> = {};
      Object.entries(capabilityScores).forEach(([dimId, scores]) => {
        avgCapabilities[dimId] = Math.round(
          scores.reduce((a, b) => a + b, 0) / scores.length
        );
      });

      // 获取学生信息
      const firstRecord = studentGradeRecords[0];

      return {
        id: studentId,
        name: firstRecord.student_name || `学生${studentId.slice(0, 6)}`,
        overallScore: Math.round(avgScore),
        capabilityScores: avgCapabilities,
        activityCount: studentGradeRecords.length,
        gradeLevel: getGradeLevel(avgScore),
      };
    });

    // 计算班级平均分
    const classAvgScore = Math.round(
      studentScores.reduce((sum, s) => sum + s.overallScore, 0) / studentCount
    );

    // 计算及格率和优秀率
    const passCount = studentScores.filter(s => s.overallScore >= 60).length;
    const excellentCount = studentScores.filter(s => s.overallScore >= 90).length;
    const passRate = Math.round((passCount / studentCount) * 100);
    const excellentRate = Math.round((excellentCount / studentCount) * 100);

    // 3. 计算各维度班级平均
    const dimensionAvg = DIMENSION_IDS.map(dimId => {
      const scores = studentScores
        .map(s => s.capabilityScores[dimId])
        .filter(s => typeof s === 'number');

      const avgScore = scores.length > 0 
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : 0;

      return {
        id: dimId,
        name: DIMENSION_NAMES[dimId],
        avgScore,
        count: scores.length,
      };
    }).sort((a, b) => b.avgScore - a.avgScore)
      .map((d, idx) => ({ ...d, rank: idx + 1 }));

    // 4. 计算活动类型分布
    const activityStats: Record<string, { count: number, totalScore: number, maxScore: number }> = {};
    (scores || []).forEach(record => {
      const type = record.module_type;
      if (!activityStats[type]) {
        activityStats[type] = { count: 0, totalScore: 0, maxScore: 0 };
      }
      activityStats[type].count++;
      activityStats[type].totalScore += record.score;
      activityStats[type].maxScore += record.max_score;
    });

    const activityDistribution = Object.entries(activityStats)
      .map(([type, stats]) => ({
        type,
        typeName: getActivityTypeName(type),
        count: stats.count,
        totalScore: stats.totalScore,
        avgScore: Math.round((stats.totalScore / stats.maxScore) * 100),
        maxScore: 100,
      }))
      .sort((a, b) => b.count - a.count);

    // 5. 筛选预警学生
    const warningStudents = studentScores
      .filter(s => s.overallScore < 70)
      .sort((a, b) => a.overallScore - b.overallScore)
      .slice(0, 10);

    return NextResponse.json({
      success: true,
      classData: {
        studentCount,
        avgScore: classAvgScore,
        passRate,
        excellentRate,
      },
      dimensionAvg,
      activityDistribution,
      warningStudents,
    });

  } catch (error) {
    log.error('[TeacherAnalyticsAPI] 查询异常', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : '未知错误',
    }, { status: 500 });
  }
}

/**
 * 获取等级
 */
function getGradeLevel(score: number): string {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

/**
 * 获取活动类型名称
 */
function getActivityTypeName(type: string): string {
  const names: Record<string, string> = {
    classroom: '互动课堂',
    homework: '作业',
    quiz: '测验',
    exam: '考试',
    training: '实训',
    textbook: '教材学习',
  };
  return names[type] || type;
}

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
