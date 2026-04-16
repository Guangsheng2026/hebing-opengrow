/**
 * 学生能力模型类型定义
 * 
 * 基于工程教育认证标准的10维能力体系
 * 用于实训评估和学生能力画像
 */

// ============================================
// 核心类型定义
// ============================================

/**
 * 能力维度ID
 */
export type CapabilityDimensionId = 
  | 'practical_operation'    // 实践操作能力
  | 'innovation_design'      // 创新设计能力
  | 'teamwork'               // 团队协作能力
  | 'project_management'     // 项目管理能力
  | 'communication'          // 沟通表达能力
  | 'engineering_cognition'  // 工程认知能力
  | 'problem_solving'        // 问题解决能力
  | 'engineering_ethics'     // 工程伦理素养
  | 'sustainability'         // 社会可持续意识
  | 'lifelong_learning';     // 终身学习能力

/**
 * 能力等级（1-5级）
 */
export type CapabilityLevel = 1 | 2 | 3 | 4 | 5;

/**
 * 能力趋势
 */
export type CapabilityTrend = 'improving' | 'stable' | 'declining';

/**
 * 能力指标定义
 */
export interface CapabilityIndicator {
  /** 指标ID */
  id: string;
  /** 指标名称 */
  name: string;
  /** 指标描述 */
  description: string;
  /** 评分标准（每个等级的描述） */
  levelDescriptions?: Record<CapabilityLevel, string>;
}

/**
 * 能力维度定义
 */
export interface CapabilityDimension {
  /** 维度ID */
  id: CapabilityDimensionId;
  /** 维度名称 */
  name: string;
  /** 维度描述 */
  description: string;
  /** 在实训中的默认权重（0-1） */
  defaultWeightInTraining: number;
  /** 是否为实训重点评估维度 */
  isTrainingFocus: boolean;
  /** 具体指标列表 */
  indicators: CapabilityIndicator[];
  /** 评估方法建议 */
  assessmentMethods: string[];
  /** 等级描述（每个等级的整体描述） */
  levelDescriptions: Record<CapabilityLevel, string>;
}

/**
 * 能力维度得分详情（用于评估结果）
 */
export interface CapabilityScoreDetail {
  /** 维度ID */
  dimensionId: CapabilityDimensionId;
  /** 得分（0-100） */
  score: number;
  /** 等级（1-5） */
  level: CapabilityLevel;
  /** 各指标得分 */
  indicatorScores: Record<string, number>;
  /** 得分依据 */
  evidence: CapabilityEvidence[];
  /** 丢分原因 */
  deductions: CapabilityDeduction[];
  /** 优势 */
  strengths: string[];
  /** 改进建议 */
  improvements: string[];
}

/**
 * 能力得分依据
 */
export interface CapabilityEvidence {
  /** 来源类型 */
  sourceType: 'dialogue' | 'operation' | 'output' | 'document';
  /** 来源ID（对话ID/操作ID等） */
  sourceId: string;
  /** 具体内容 */
  content: string;
  /** 分析说明（为什么这段内容证明了该能力） */
  analysis: string;
  /** 得分贡献 */
  scoreContribution: number;
  /** 时间戳 */
  timestamp: string;
}

/**
 * 能力丢分原因
 */
export interface CapabilityDeduction {
  /** 丢分原因 */
  reason: string;
  /** 丢分值 */
  points: number;
  /** 改进建议 */
  improvement: string;
  /** 相关证据ID */
  relatedEvidenceId?: string;
}

/**
 * 学生能力画像中的单个能力维度状态
 */
export interface CapabilityProfileEntry {
  /** 当前得分（0-100） */
  score: number;
  /** 当前等级（1-5） */
  level: CapabilityLevel;
  /** 趋势 */
  trend: CapabilityTrend;
  /** 最后更新时间 */
  lastUpdated: string;
  /** 评估次数 */
  assessmentCount: number;
  /** 历史平均分 */
  averageScore: number;
  /** 最高分 */
  highestScore: number;
  /** 最低分 */
  lowestScore: number;
}

/**
 * 学生能力画像
 */
export interface StudentCapabilityProfile {
  /** 画像ID */
  id: string;
  /** 学生ID */
  studentId: string;
  
  /** 专业（可选） */
  major?: string;
  /** 年级（可选） */
  grade?: number;
  
  /** 10维能力状态 */
  capabilities: Record<CapabilityDimensionId, CapabilityProfileEntry>;
  
  /** 薄弱能力维度（需要加强） */
  weaknesses: CapabilityDimensionId[];
  /** 优势能力维度 */
  strengths: CapabilityDimensionId[];
  
  /** 历史记录（用于生成成长曲线） */
  history: CapabilityHistoryEntry[];
  
  /** 创建时间 */
  createdAt: string;
  /** 更新时间 */
  updatedAt: string;
}

/**
 * 能力历史记录条目
 */
export interface CapabilityHistoryEntry {
  /** 记录时间 */
  date: string;
  /** 来源类型 */
  sourceType: 'training' | 'course' | 'exam';
  /** 来源ID */
  sourceId: string;
  /** 来源名称 */
  sourceName: string;
  /** 各维度得分 */
  capabilities: Record<CapabilityDimensionId, number>;
  /** 综合得分 */
  overallScore: number;
}

/**
 * 能力评估报告
 */
export interface CapabilityEvaluationReport {
  /** 报告ID */
  id: string;
  /** 实训场景ID */
  scenarioId: string;
  /** 会话ID */
  sessionId: string;
  /** 学生ID */
  studentId: string;
  /** 任务ID（阶段性评估时） */
  taskId?: string;
  
  /** 评估类型 */
  evaluationType: 'task' | 'checkpoint' | 'final';
  
  /** 各维度评估详情 */
  capabilityDetails: CapabilityScoreDetail[];
  
  /** 综合得分 */
  overallScore: number;
  /** 综合等级 */
  overallLevel: CapabilityLevel;
  
  /** 综合评价 */
  summary: string;
  /** 总体优势 */
  strengths: string[];
  /** 总体改进建议 */
  improvements: string[];
  
  /** 是否通过 */
  passed: boolean;
  
  /** 评估时间 */
  evaluatedAt: string;
}

/**
 * 任务能力指标关联配置
 */
export interface TaskCapabilityMapping {
  /** 能力维度ID */
  dimensionId: CapabilityDimensionId;
  /** 具体指标ID */
  indicatorId: string;
  /** 权重（该指标在任务中的权重，总和为1） */
  weight: number;
}

/**
 * 任务达成条件
 */
export interface TaskCompletionCriterion {
  /** 条件类型 */
  type: 'interaction' | 'output' | 'quality' | 'time';
  /** 条件描述 */
  description: string;
  /** 评分规则 */
  scoringRules: TaskScoringRule[];
}

/**
 * 任务评分规则
 */
export interface TaskScoringRule {
  /** 条件描述 */
  condition: string;
  /** 满足条件获得的分数 */
  score: number;
  /** 评估方式（自动/人工） */
  assessmentMethod: 'auto' | 'ai' | 'manual';
  /** 条件检测提示词（用于AI评估） */
  detectionPrompt?: string;
}

/**
 * 实训评估配置
 */
export interface TrainingEvaluationConfig {
  /** 重点评估的能力维度 */
  focusDimensions: Array<{
    dimensionId: CapabilityDimensionId;
    weight: number;  // 权重，总和为1
  }>;
  
  /** 评估触发时机 */
  triggers: {
    /** 最少互动轮次才触发评估 */
    minInteractionRounds: number;
    /** 检查点任务ID列表 */
    checkpointTasks: string[];
    /** 是否进行最终评估 */
    finalEvaluation: boolean;
  };
  
  /** 及格标准 */
  passingScore: number;
  
  /** 评估等级划分 */
  gradeThresholds: {
    excellent: number;  // 优秀
    good: number;       // 良好
    pass: number;       // 及格
  };
}
