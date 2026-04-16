/**
 * 作业考试系统模块导出
 * 
 * 统一导出类型、服务和工具函数
 */

// 类型导出
export type {
  // 枚举
  AssignmentType,
  AssignmentStatus,
  SubmissionStatus,
  QuestionType,
  
  // 题目
  Question,
  QuestionOption,
  QuestionGroup,
  
  // 作业
  Assignment,
  AssignmentSettings,
  AssignmentStats,
  
  // 提交
  Submission,
  Answer,
  GradingResult,
  QuestionResult,
  
  // API
  CreateAssignmentRequest,
  UpdateAssignmentRequest,
  SubmitAssignmentRequest,
  GradeSubmissionRequest,
  GetAssignmentsQuery,
  GetSubmissionsQuery,
} from './types';

// 服务导出
export {
  AssignmentService,
  getAssignmentService,
  createAssignment,
  getAssignment,
  getAssignments,
  submitAssignment,
} from './service';

// 常量
export const ASSIGNMENT_TYPES = {
  HOMEWORK: 'homework',
  EXAM: 'exam',
  QUIZ: 'quiz',
} as const;

export const ASSIGNMENT_STATUS = {
  DRAFT: 'draft',
  PUBLISHED: 'published',
  CLOSED: 'closed',
  ARCHIVED: 'archived',
} as const;

export const SUBMISSION_STATUS = {
  PENDING: 'pending',
  SUBMITTED: 'submitted',
  GRADING: 'grading',
  GRADED: 'graded',
  RETURNED: 'returned',
} as const;

export const QUESTION_TYPES = {
  SINGLE_CHOICE: 'single_choice',
  MULTIPLE_CHOICE: 'multiple_choice',
  TRUE_FALSE: 'true_false',
  FILL_BLANK: 'fill_blank',
  SHORT_ANSWER: 'short_answer',
  ESSAY: 'essay',
  CODE: 'code',
} as const;
