/**
 * 统一成绩写入服务
 * 
 * 功能：
 * 1. 接收各模块（实训、作业、课堂、测验、考试）的评估数据
 * 2. 写入 student_assessment_scores 表
 * 3. 写入 learning_process_records 表（过程节点记录）
 * 4. 写入 capability_dimension_records 表（能力维度详细）
 * 5. 更新学生能力追踪表
 */

import { supabaseAdmin } from '@/storage/database';
import { createLogger } from '@/lib/logger';
import { 
  CAPABILITY_DIMENSIONS, 
  calculateCapabilityLevel 
} from '@/lib/capability-model';
import type { CapabilityDimensionId } from '@/lib/capability-model/types';

const log = createLogger('GradeRecorder');

// ============================================
// 类型定义
// ============================================

/** 活动类型 */
export type ActivityType = 'classroom' | 'homework' | 'quiz' | 'exam' | 'training' | 'textbook';

/** 能力得分映射 */
export interface CapabilityScoreMap {
  practical_operation?: number;     // 实践操作
  innovation_design?: number;       // 创新设计
  teamwork?: number;               // 团队协作
  project_management?: number;      // 项目管理
  communication?: number;          // 沟通表达
  engineering_cognition?: number;   // 工程认知
  problem_solving?: number;        // 问题解决
  engineering_ethics?: number;      // 工程伦理
  sustainability?: number;          // 社会可持续
  lifelong_learning?: number;       // 终身学习
}

/** 评估证据 */
export interface EvaluationEvidence {
  type: 'dialogue' | 'answer' | 'operation' | 'document';
  content: string;
  timestamp?: string;
  taskName?: string;
  isCorrect?: boolean;
}

/** 丢分原因 */
export interface DeductionReason {
  reason: string;
  impact: string;
  severity: 'low' | 'medium' | 'high';
}

/** 统一成绩记录请求 */
export interface UnifiedGradeRecord {
  // 学生信息
  studentId: string;
  studentName?: string;
  
  // 课程信息
  courseId?: string;
  courseName?: string;
  
  // 活动信息
  activityType: ActivityType;
  activityId: string;
  activityName: string;
  
  // 原始评分
  rawScore: number;
  maxScore: number;
  
  // 能力维度得分
  capabilityScores?: CapabilityScoreMap;
  
  // 评估详情
  evaluationDetails?: {
    strengths?: string[];
    weaknesses?: string[];
    improvements?: string[];
    evidence?: EvaluationEvidence[];
    deductions?: DeductionReason[];
    evaluationTags?: string[];
  };
  
  // 时间
  activityDate?: string;
  semester?: string;
  
  // 租户
  tenantId?: string;
}

/** 记录结果 */
export interface RecordResult {
  success: boolean;
  scoreId?: string;
  processRecordId?: string;
  error?: string;
}

// ============================================
// 辅助函数
// ============================================

/**
 * 计算等级
 */
function calculateGrade(score: number): string {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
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

// ============================================
// 成绩记录服务
// ============================================

export class GradeRecorder {
  /**
   * 记录成绩和过程分析
   */
  async record(data: UnifiedGradeRecord): Promise<RecordResult> {
    try {
      log.info('[GradeRecorder] 开始记录成绩', {
        studentId: data.studentId,
        activityType: data.activityType,
        activityId: data.activityId,
        rawScore: data.rawScore,
      });

      const semester = data.semester || getCurrentSemester();
      const activityDate = data.activityDate || new Date().toISOString();
      const scorePercentage = (data.rawScore / data.maxScore) * 100;

      // 1. 写入成绩表
      const { data: scoreRecord, error: scoreError } = await supabaseAdmin
        .from('student_assessment_scores')
        .insert({
          student_id: data.studentId,
          course_id: data.courseId,
          module_type: data.activityType,
          module_name: data.activityName,
          score: data.rawScore,
          max_score: data.maxScore,
          grade_level: calculateGrade(scorePercentage),
          tenant_id: data.tenantId,
          semester,
          status: 'recorded',
          capability_scores: data.capabilityScores || {},
          evaluation_details: data.evaluationDetails || {},
          process_node: `${data.activityType}_${data.activityId}`,
        })
        .select('id')
        .single();

      if (scoreError) {
        log.error('[GradeRecorder] 写入成绩失败', scoreError);
        return { success: false, error: `写入成绩失败: ${scoreError.message}` };
      }

      // 2. 写入过程记录表
      const { data: processRecord, error: processError } = await supabaseAdmin
        .from('learning_process_records')
        .insert({
          tenant_id: data.tenantId,
          student_id: data.studentId,
          course_id: data.courseId,
          activity_id: data.activityId,
          activity_type: data.activityType,
          activity_name: data.activityName,
          analysis_data: {
            dimensionScores: data.capabilityScores || {},
            evaluationDetails: data.evaluationDetails || {},
          },
          raw_score: data.rawScore,
          max_score: data.maxScore,
          score_percentage: scorePercentage,
          evaluation_details: data.evaluationDetails || {},
          evaluation_tags: data.evaluationDetails?.evaluationTags || [],
          activity_date: activityDate,
        })
        .select('id')
        .single();

      if (processError) {
        log.error('[GradeRecorder] 写入过程记录失败', processError);
        // 成绩已写入，过程记录失败不影响主流程
      }

      // 3. 写入能力维度详细记录
      if (data.capabilityScores) {
        await this.recordCapabilityDimensions(
          scoreRecord.id,
          processRecord?.id,
          data.studentId,
          data.capabilityScores,
          data.evaluationDetails?.evidence || [],
          data.evaluationDetails?.deductions || [],
          data.evaluationDetails?.improvements || [],
          data.tenantId
        );

        // 4. 更新学生能力追踪表
        await this.updateCapabilityTracking(
          data.studentId,
          data.capabilityScores,
          scorePercentage,
          data.evaluationDetails,
          semester,
          data.tenantId
        );
      }

      log.info('[GradeRecorder] 成绩记录完成', {
        scoreId: scoreRecord.id,
        processRecordId: processRecord?.id,
      });

      return {
        success: true,
        scoreId: scoreRecord.id,
        processRecordId: processRecord?.id,
      };
    } catch (error) {
      log.error('[GradeRecorder] 记录异常', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : '未知错误',
      };
    }
  }

  /**
   * 记录能力维度详细
   */
  private async recordCapabilityDimensions(
    trackingId: string,
    processRecordId: string | undefined,
    studentId: string,
    scores: CapabilityScoreMap,
    evidence: EvaluationEvidence[],
    deductions: DeductionReason[],
    improvements: string[],
    tenantId?: string
  ): Promise<void> {
    const records = [];

    for (const [dimensionId, score] of Object.entries(scores)) {
      if (typeof score !== 'number') continue;

      const dimensionInfo = CAPABILITY_DIMENSIONS.find(d => d.id === dimensionId);
      
      records.push({
        tenant_id: tenantId,
        tracking_id: trackingId,
        process_record_id: processRecordId,
        dimension_id: dimensionId,
        dimension_name: dimensionInfo?.name || dimensionId,
        score,
        max_score: 100,
        level: calculateCapabilityLevel(score),
        evidence: evidence.filter(e => e.type !== undefined).slice(0, 5),
        deductions: deductions.slice(0, 3),
        improvements: improvements.slice(0, 3),
      });
    }

    if (records.length > 0) {
      const { error } = await supabaseAdmin
        .from('capability_dimension_records')
        .insert(records);

      if (error) {
        log.error('[GradeRecorder] 写入能力维度记录失败', error);
      }
    }
  }

  /**
   * 更新学生能力追踪表
   */
  private async updateCapabilityTracking(
    studentId: string,
    scores: CapabilityScoreMap,
    latestOverallScore: number,
    evaluationDetails?: UnifiedGradeRecord['evaluationDetails'],
    semester?: string,
    tenantId?: string
  ): Promise<void> {
    const currentSemester = semester || getCurrentSemester();

    // 查询现有记录
    const { data: existing } = await supabaseAdmin
      .from('student_capability_tracking')
      .select('*')
      .eq('student_id', studentId)
      .eq('semester', currentSemester)
      .single();

    // 计算新的能力得分（取平均或最新）
    let newCapabilityScores = { ...scores };
    let newCapabilityLevels: Record<string, number> = {};
    let newTrends: Record<string, string> = {};

    if (existing) {
      // 合并现有得分（取平均）
      const existingScores = existing.capability_scores || {};
      for (const [dimId, score] of Object.entries(scores)) {
        if (typeof score === 'number') {
          const existingScore = existingScores[dimId] || score;
          newCapabilityScores[dimId as CapabilityDimensionId] = Math.round(
            (existingScore + score) / 2
          );
        }
      }
      
      // 计算等级
      for (const [dimId, score] of Object.entries(newCapabilityScores)) {
        if (typeof score === 'number') {
          newCapabilityLevels[dimId] = calculateCapabilityLevel(score);
          
          // 判断趋势
          const oldScore = existingScores[dimId] || score;
          if (score > oldScore + 5) {
            newTrends[dimId] = 'improving';
          } else if (score < oldScore - 5) {
            newTrends[dimId] = 'declining';
          } else {
            newTrends[dimId] = 'stable';
          }
        }
      }
    } else {
      // 新记录
      for (const [dimId, score] of Object.entries(newCapabilityScores)) {
        if (typeof score === 'number') {
          newCapabilityLevels[dimId] = calculateCapabilityLevel(score);
          newTrends[dimId] = 'stable';
        }
      }
    }

    // 计算综合得分
    const overallScore = Object.values(newCapabilityScores)
      .filter(v => typeof v === 'number')
      .reduce((sum, v, _, arr) => sum + (v as number) / arr.length, 0);

    if (existing) {
      // 更新
      await supabaseAdmin
        .from('student_capability_tracking')
        .update({
          capability_scores: newCapabilityScores,
          capability_levels: newCapabilityLevels,
          capability_trends: newTrends,
          overall_score: overallScore,
          grade_level: calculateGrade(overallScore),
          strengths: evaluationDetails?.strengths || existing.strengths || [],
          weaknesses: evaluationDetails?.weaknesses || existing.weaknesses || [],
          analysis_summary: evaluationDetails?.improvements?.join('；') || existing.analysis_summary,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id);
    } else {
      // 新建
      await supabaseAdmin
        .from('student_capability_tracking')
        .insert({
          tenant_id: tenantId,
          student_id: studentId,
          capability_scores: newCapabilityScores,
          capability_levels: newCapabilityLevels,
          capability_trends: newTrends,
          overall_score: overallScore,
          grade_level: calculateGrade(overallScore),
          strengths: evaluationDetails?.strengths || [],
          weaknesses: evaluationDetails?.weaknesses || [],
          analysis_summary: evaluationDetails?.improvements?.join('；'),
          semester: currentSemester,
          record_date: new Date().toISOString().split('T')[0],
        });
    }
  }

  /**
   * 批量记录成绩
   */
  async batchRecord(records: UnifiedGradeRecord[]): Promise<RecordResult[]> {
    const results: RecordResult[] = [];
    
    for (const record of records) {
      const result = await this.record(record);
      results.push(result);
    }
    
    return results;
  }
}

// 导出单例
export const gradeRecorder = new GradeRecorder();
