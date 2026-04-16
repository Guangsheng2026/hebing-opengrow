/**
 * 作业考试系统类型定义
 * 
 * 支持作业和考试两种类型，包含题目、提交、评分等功能
 */

import type { EntityId, TimestampFields, WithTenantId } from '@/lib/core';

// ==================== 枚举类型 ====================

/** 作业类型 */
export type AssignmentType = 'homework' | 'exam' | 'quiz';

/** 作业状态 */
export type AssignmentStatus = 'draft' | 'published' | 'closed' | 'archived';

/** 提交状态 */
export type SubmissionStatus = 'pending' | 'submitted' | 'grading' | 'graded' | 'returned';

/** 题目类型 */
export type QuestionType = 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_blank' | 'short_answer' | 'essay' | 'code';

// ==================== 题目相关类型 ====================

/** 选择题选项 */
export interface QuestionOption {
  id: string;
  content: string;
  isCorrect?: boolean;
}

/** 题目 */
export interface Question {
  id: EntityId;
  type: QuestionType;
  content: string;
  description?: string;
  options?: QuestionOption[];
  correctAnswer?: string | string[];
  explanation?: string;
  points: number;
  order: number;
  attachments?: string[];
}

/** 题目组（用于随机抽题） */
export interface QuestionGroup {
  id: EntityId;
  name: string;
  description?: string;
  questions: Question[];
  randomize?: boolean;
  selectCount?: number; // 随机抽取数量
}

// ==================== 作业相关类型 ====================

/** 作业设置 */
export interface AssignmentSettings {
  /** 允许迟交 */
  allowLateSubmission: boolean;
  /** 迟交扣分比例 */
  latePenalty?: number;
  /** 允许多次提交 */
  allowResubmission: boolean;
  /** 最大提交次数 */
  maxAttempts?: number;
  /** 时间限制（分钟） */
  timeLimit?: number;
  /** 显示答案时间 */
  showAnswersAt?: string;
  /** 显示分数 */
  showScore: boolean;
  /** 显示排名 */
  showRanking: boolean;
  /** 防作弊设置 */
  antiCheat?: {
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    preventCopy: boolean;
    preventPaste: boolean;
    webcamRequired: boolean;
  };
}

/** 作业基础信息 */
export interface Assignment extends TimestampFields, WithTenantId {
  id: EntityId;
  title: string;
  description?: string;
  type: AssignmentType;
  status: AssignmentStatus;
  
  // 课程关联
  courseId?: EntityId;
  textbookId?: EntityId;
  chapterId?: EntityId;
  
  // 题目
  questions: Question[];
  questionGroups?: QuestionGroup[];
  totalPoints: number;
  
  // 时间设置
  startTime?: string;
  endTime?: string;
  duration?: number; // 考试时长（分钟）
  
  // 设置
  settings: AssignmentSettings;
  
  // 统计
  stats?: AssignmentStats;
  
  // 创建者
  creatorId: EntityId;
}

/** 作业统计 */
export interface AssignmentStats {
  totalStudents: number;
  submittedCount: number;
  gradedCount: number;
  averageScore: number;
  highestScore: number;
  lowestScore: number;
  passRate: number;
}

// ==================== 提交相关类型 ====================

/** 答题记录 */
export interface Answer {
  questionId: EntityId;
  type: QuestionType;
  answer: string | string[];
  attachments?: string[];
  submittedAt: string;
  timeSpent?: number; // 答题时间（秒）
}

/** 提交记录 */
export interface Submission extends TimestampFields, WithTenantId {
  id: EntityId;
  assignmentId: EntityId;
  studentId: EntityId;
  
  // 状态
  status: SubmissionStatus;
  attemptNumber: number;
  
  // 答题
  answers: Answer[];
  
  // 评分
  score?: number;
  totalPoints: number;
  percentage?: number;
  
  // 评分详情
  grading?: GradingResult;
  
  // 时间
  startedAt: string;
  submittedAt?: string;
  gradedAt?: string;
  timeSpent?: number; // 总用时（秒）
  
  // 评语
  feedback?: string;
  graderId?: EntityId;
}

/** 评分结果 */
export interface GradingResult {
  autoGraded: boolean;
  questionResults: QuestionResult[];
  totalScore: number;
  gradedAt: string;
  graderId?: EntityId;
}

/** 单题评分 */
export interface QuestionResult {
  questionId: EntityId;
  isCorrect: boolean;
  score: number;
  maxScore: number;
  feedback?: string;
  aiGenerated?: boolean;
}

// ==================== API 请求/响应类型 ====================

/** 创建作业请求 */
export interface CreateAssignmentRequest {
  title: string;
  description?: string;
  type: AssignmentType;
  courseId?: EntityId;
  textbookId?: EntityId;
  chapterId?: EntityId;
  questions: Omit<Question, 'id'>[];
  startTime?: string;
  endTime?: string;
  duration?: number;
  settings?: Partial<AssignmentSettings>;
}

/** 更新作业请求 */
export interface UpdateAssignmentRequest {
  title?: string;
  description?: string;
  status?: AssignmentStatus;
  questions?: Question[];
  startTime?: string;
  endTime?: string;
  settings?: Partial<AssignmentSettings>;
}

/** 提交作业请求 */
export interface SubmitAssignmentRequest {
  assignmentId: EntityId;
  studentId: EntityId;
  answers: Omit<Answer, 'submittedAt'>[];
  timeSpent?: number;
}

/** 评分请求 */
export interface GradeSubmissionRequest {
  submissionId: EntityId;
  graderId: EntityId;
  scores: Array<{
    questionId: EntityId;
    score: number;
    feedback?: string;
  }>;
  overallFeedback?: string;
}

/** 查询作业列表参数 */
export interface GetAssignmentsQuery {
  courseId?: EntityId;
  textbookId?: EntityId;
  type?: AssignmentType;
  status?: AssignmentStatus;
  creatorId?: EntityId;
  page?: number;
  pageSize?: number;
}

/** 查询提交列表参数 */
export interface GetSubmissionsQuery {
  assignmentId: EntityId;
  studentId?: EntityId;
  status?: SubmissionStatus;
  page?: number;
  pageSize?: number;
}
