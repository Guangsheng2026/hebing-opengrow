/**
 * 能力追踪查询API
 * 
 * 提供学生能力追踪数据的查询接口
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/storage/database';
import { getCurrentUserId, getCurrentUserIdFromRequest } from '@/lib/auth/auth-utils';
import { createLogger } from '@/lib/logger';

const log = createLogger('CapabilityTrackingAPI');

// ============================================
// 类型定义
// ============================================

/** 能力维度名称映射 */
const DIMENSION_NAMES: Record<string, string> = {
  practical_operation: '实践操作能力',
  innovation_design: '创新设计能力',
  teamwork: '团队协作能力',
  project_management: '项目管理能力',
  communication: '沟通表达能力',
  engineering_cognition: '工程认知能力',
  problem_solving: '问题解决能力',
  engineering_ethics: '工程伦理素养',
  sustainability: '社会可持续意识',
  lifelong_learning: '终身学习能力',
};

/** 能力趋势映射 */
const TREND_NAMES: Record<string, string> = {
  improving: '提升中',
  stable: '稳定',
  declining: '下降',
};

/** 能力等级映射 */
const LEVEL_NAMES: Record<number, string> = {
  1: '入门',
  2: '基础',
  3: '熟练',
  4: '精通',
  5: '专家',
};

// ============================================
// GET: 获取能力追踪数据
// ============================================

/**
 * GET /api/grades/tracking
 * 
 * 查询参数：
 * - studentId: 学生ID（学生查询自己可不传，教师查询必填）
 * - semester: 学期（可选，默认当前学期）
 * - type: 数据类型（可选：overview|trend|process|radar）
 */
export async function GET(request: NextRequest) {
  try {
    const userId = await getCurrentUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const studentId = searchParams.get('studentId') || userId;
    const semester = searchParams.get('semester');
    const type = searchParams.get('type') || 'overview';

    log.info('[CapabilityTrackingAPI] 查询能力追踪', {
      userId,
      studentId,
      semester,
      type,
    });

    let result;

    switch (type) {
      case 'radar':
        result = await getCapabilityRadar(studentId, semester);
        break;
      case 'trend':
        result = await getCapabilityTrend(studentId);
        break;
      case 'process':
        result = await getLearningProcess(studentId, semester);
        break;
      default:
        result = await getCapabilityOverview(studentId, semester);
    }

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    log.error('[CapabilityTrackingAPI] 查询异常', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : '未知错误',
    }, { status: 500 });
  }
}

// ============================================
// 数据查询函数
// ============================================

/**
 * 获取能力概览
 */
async function getCapabilityOverview(studentId: string, semester?: string) {
  const currentSemester = semester || getCurrentSemester();

  // 查询最新能力追踪记录
  const { data: tracking, error: trackingError } = await supabaseAdmin
    .from('student_capability_tracking')
    .select('*')
    .eq('student_id', studentId)
    .eq('semester', currentSemester)
    .single();

  if (trackingError && trackingError.code !== 'PGRST116') {
    throw new Error(`查询能力追踪失败: ${trackingError.message}`);
  }

  // 格式化能力数据
  const capabilities = tracking ? formatCapabilities(tracking) : null;

  return {
    studentId,
    semester: currentSemester,
    overallScore: tracking?.overall_score || 0,
    gradeLevel: tracking?.grade_level || 'D',
    capabilities,
    strengths: tracking?.strengths || [],
    weaknesses: tracking?.weaknesses || [],
    analysisSummary: tracking?.analysis_summary || '暂无分析数据',
    recordDate: tracking?.record_date,
  };
}

/**
 * 获取能力雷达图数据
 */
async function getCapabilityRadar(studentId: string, semester?: string) {
  const currentSemester = semester || getCurrentSemester();

  const { data: tracking, error } = await supabaseAdmin
    .from('student_capability_tracking')
    .select('capability_scores, capability_levels, capability_trends')
    .eq('student_id', studentId)
    .eq('semester', currentSemester)
    .single();

  if (error && error.code !== 'PGRST116') {
    throw new Error(`查询雷达图数据失败: ${error.message}`);
  }

  const scores = tracking?.capability_scores || {};
  
  // 构建雷达图数据
  const radarData = Object.entries(DIMENSION_NAMES).map(([id, name]) => ({
    dimensionId: id,
    dimensionName: name,
    score: Math.round(scores[id] || 0),
    level: tracking?.capability_levels?.[id] || 1,
    levelName: LEVEL_NAMES[tracking?.capability_levels?.[id] || 1],
    trend: tracking?.capability_trends?.[id] || 'stable',
    trendName: TREND_NAMES[tracking?.capability_trends?.[id] || 'stable'],
  }));

  return {
    studentId,
    semester: currentSemester,
    radarData,
    maxScore: 100,
  };
}

/**
 * 获取能力趋势变化
 */
async function getCapabilityTrend(studentId: string) {
  const { data: history, error } = await supabaseAdmin
    .from('student_capability_tracking')
    .select('semester, record_date, capability_scores, overall_score, grade_level, capability_trends')
    .eq('student_id', studentId)
    .order('record_date', { ascending: true });

  if (error) {
    throw new Error(`查询能力趋势失败: ${error.message}`);
  }

  // 按学期聚合
  const semesterData = history?.reduce((acc, record) => {
    const semester = record.semester;
    if (!acc[semester]) {
      acc[semester] = {
        semester,
        records: [],
        avgScores: {},
      };
    }
    
    acc[semester].records.push({
      date: record.record_date,
      overallScore: record.overall_score,
      gradeLevel: record.grade_level,
    });

    // 计算维度平均
    const scores = record.capability_scores || {};
    for (const [dimId, score] of Object.entries(scores)) {
      if (typeof score === 'number') {
        acc[semester].avgScores[dimId] = acc[semester].avgScores[dimId] || [];
        acc[semester].avgScores[dimId].push(score);
      }
    }

    return acc;
  }, {} as Record<string, any>);

  // 计算各维度平均趋势
  const trendData = Object.entries(semesterData || {}).map(([semester, data]: [string, any]) => ({
    semester,
    overallScore: data.records[data.records.length - 1]?.overall_score || 0,
    dimensionScores: Object.entries(data.avgScores).reduce((acc, [dimId, scores]) => {
      acc[dimId] = Math.round(
        (scores as number[]).reduce((a, b) => a + b, 0) / (scores as number[]).length
      );
      return acc;
    }, {} as Record<string, number>),
  }));

  return {
    studentId,
    trendData,
    totalRecords: history?.length || 0,
  };
}

/**
 * 获取学习过程记录
 */
async function getLearningProcess(studentId: string, semester?: string) {
  const currentSemester = semester || getCurrentSemester();

  // 查询过程记录
  let query = supabaseAdmin
    .from('learning_process_records')
    .select('*')
    .eq('student_id', studentId)
    .order('activity_date', { ascending: false })
    .limit(50);

  if (semester) {
    // 按学期筛选
    const startDate = `${semester.split('-')[0]}-${semester.includes('-1') ? '02-01' : '08-01'}`;
    const endDate = semester.includes('-1') 
      ? `${semester.split('-')[0]}-07-31` 
      : `${parseInt(semester.split('-')[0]) + 1}-01-31`;
    
    query = query
      .gte('activity_date', startDate)
      .lte('activity_date', endDate);
  }

  const { data: processes, error } = await query;

  if (error) {
    throw new Error(`查询学习过程失败: ${error.message}`);
  }

  // 按活动类型分组
  const groupedByType = processes?.reduce((acc, record) => {
    const type = record.activity_type;
    if (!acc[type]) {
      acc[type] = {
        type,
        typeName: getActivityTypeName(type),
        count: 0,
        totalScore: 0,
        records: [],
      };
    }
    acc[type].count++;
    acc[type].totalScore += record.score_percentage || 0;
    acc[type].records.push({
      id: record.id,
      activityId: record.activity_id,
      activityName: record.activity_name,
      score: record.raw_score,
      maxScore: record.max_score,
      percentage: record.score_percentage,
      gradeLevel: calculateGrade(record.score_percentage),
      activityDate: record.activity_date,
      evaluationTags: record.evaluation_tags,
    });
    return acc;
  }, {} as Record<string, any>);

  // 计算各类型平均分
  Object.values(groupedByType || {}).forEach((group: any) => {
    group.avgScore = Math.round(group.totalScore / group.count);
  });

  return {
    studentId,
    semester: currentSemester,
    processes: Object.values(groupedByType || {}),
    totalRecords: processes?.length || 0,
  };
}

// ============================================
// 辅助函数
// ============================================

function formatCapabilities(tracking: any) {
  const scores = tracking.capability_scores || {};
  const levels = tracking.capability_levels || {};
  const trends = tracking.capability_trends || {};

  return Object.entries(DIMENSION_NAMES).map(([id, name]) => ({
    dimensionId: id,
    dimensionName: name,
    score: Math.round(scores[id] || 0),
    level: levels[id] || 1,
    levelName: LEVEL_NAMES[levels[id] || 1],
    trend: trends[id] || 'stable',
    trendName: TREND_NAMES[trends[id] || 'stable'],
  }));
}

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

function calculateGrade(score: number): string {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

function getCurrentSemester(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  
  if (month >= 9) return `${year}-1`;
  if (month >= 2) return `${year - 1}-2`;
  return `${year - 1}-2`;
}
