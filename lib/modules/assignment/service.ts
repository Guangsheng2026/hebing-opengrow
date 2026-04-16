/**
 * 作业考试系统服务层
 * 
 * 使用新架构：
 * - 核心类型和工具函数
 * - 事件总线进行模块通信
 * - 数据库持久化（无数据库时回退内存存储）
 */

import { 
  createLogger, 
  generateUUID, 
  EntityId,
  PaginatedResult,
  NotFoundError,
  ValidationError,
} from '@/lib/core';
import { emitEvent } from '@/lib/infrastructure';
import { getSupabaseClient } from '@/storage/database';
import type {
  Assignment,
  Submission,
  Question,
  CreateAssignmentRequest,
  UpdateAssignmentRequest,
  SubmitAssignmentRequest,
  GradeSubmissionRequest,
  GetAssignmentsQuery,
  GetSubmissionsQuery,
  AssignmentStats,
  QuestionResult,
} from './types';

const log = createLogger('AssignmentService');

// ==================== 内存存储（后备方案） ====================

const assignmentStore: Map<string, Assignment> = new Map();
const submissionStore: Map<string, Submission> = new Map();

// ==================== 数据库可用性检测 ====================

let useDatabase = false;
let databaseChecked = false;

async function checkDatabaseAvailable(): Promise<boolean> {
  if (databaseChecked) return useDatabase;
  
  try {
    const url = process.env.COZE_SUPABASE_URL;
    const key = process.env.COZE_SUPABASE_ANON_KEY;
    
    if (url && key) {
      const client = getSupabaseClient();
      const { error } = await client.from('assignments').select('id').limit(1);
      if (!error || error.code === 'PGRST116') {
        useDatabase = true;
        log.info('作业服务使用数据库存储');
      } else {
        log.warn('作业表不存在，使用内存存储', error.message);
      }
    } else {
      log.info('未配置数据库，使用内存存储');
    }
  } catch (error) {
    log.warn('数据库连接失败，使用内存存储', error);
  }
  
  databaseChecked = true;
  return useDatabase;
}

// ==================== 作业服务 ====================

export class AssignmentService {
  /**
   * 创建作业
   */
  async createAssignment(
    creatorId: EntityId,
    data: CreateAssignmentRequest,
    tenantId?: string
  ): Promise<Assignment> {
    const id = generateUUID();
    const now = new Date().toISOString();

    // 生成题目 ID
    const questions: Question[] = data.questions.map((q, index) => ({
      ...q,
      id: generateUUID(),
      order: index + 1,
    }));

    // 计算总分
    const totalPoints = questions.reduce((sum, q) => sum + q.points, 0);

    const assignment: Assignment = {
      id,
      title: data.title,
      description: data.description,
      type: data.type,
      status: 'draft',
      courseId: data.courseId,
      textbookId: data.textbookId,
      chapterId: data.chapterId,
      questions,
      totalPoints,
      startTime: data.startTime,
      endTime: data.endTime,
      duration: data.duration,
      settings: {
        allowLateSubmission: data.settings?.allowLateSubmission ?? false,
        allowResubmission: data.settings?.allowResubmission ?? false,
        showScore: data.settings?.showScore ?? true,
        showRanking: data.settings?.showRanking ?? false,
        ...data.settings,
      },
      creatorId,
      tenantId,
      createdAt: now,
    };

    // 存储作业
    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        const { error } = await client.from('assignments').insert({
          id,
          title: data.title,
          description: data.description,
          type: data.type,
          status: 'draft',
          course_id: data.courseId,
          textbook_id: data.textbookId,
          chapter_id: data.chapterId,
          questions: questions,
          total_points: totalPoints,
          start_time: data.startTime,
          end_time: data.endTime,
          duration: data.duration,
          settings: assignment.settings,
          creator_id: creatorId,
          tenant_id: tenantId,
          created_at: now,
        });

        if (error) {
          log.error('数据库插入失败，回退到内存存储', error);
          assignmentStore.set(id, assignment);
        }
      } catch (error) {
        log.error('数据库操作失败，回退到内存存储', error);
        assignmentStore.set(id, assignment);
      }
    } else {
      assignmentStore.set(id, assignment);
    }

    // 发布事件
    emitEvent({
      type: 'course.created', // 复用现有事件类型
      payload: {
        courseId: id,
        name: data.title,
        teacherId: creatorId,
        tenantId,
      },
      timestamp: now,
    });

    log.info(`创建作业: ${id} - ${data.title}`);
    return assignment;
  }

  /**
   * 获取作业详情
   */
  async getAssignment(id: EntityId): Promise<Assignment | null> {
    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        const { data, error } = await client
          .from('assignments')
          .select('*')
          .eq('id', id)
          .single();

        if (error) {
          log.error('数据库查询失败', error);
        } else if (data) {
          return this.dbToAssignment(data);
        }
      } catch (error) {
        log.error('数据库操作失败', error);
      }
    }

    return assignmentStore.get(id) || null;
  }

  /**
   * 获取作业列表
   */
  async getAssignments(query: GetAssignmentsQuery): Promise<PaginatedResult<Assignment>> {
    const { courseId, textbookId, type, status, creatorId, page = 1, pageSize = 20 } = query;

    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        let request = client
          .from('assignments')
          .select('*', { count: 'exact' })
          .order('created_at', { ascending: false });

        if (courseId) request = request.eq('course_id', courseId);
        if (textbookId) request = request.eq('textbook_id', textbookId);
        if (type) request = request.eq('type', type);
        if (status) request = request.eq('status', status);
        if (creatorId) request = request.eq('creator_id', creatorId);

        const from = (page - 1) * pageSize;
        const to = from + pageSize - 1;
        request = request.range(from, to);

        const { data, count, error } = await request;

        if (error) {
          log.error('数据库查询失败', error);
        } else if (data) {
          return {
            data: data.map(this.dbToAssignment),
            total: count || 0,
            page,
            pageSize,
            hasMore: (count || 0) > page * pageSize,
          };
        }
      } catch (error) {
        log.error('数据库操作失败', error);
      }
    }

    // 内存存储查询
    let list = Array.from(assignmentStore.values());
    if (courseId) list = list.filter(a => a.courseId === courseId);
    if (textbookId) list = list.filter(a => a.textbookId === textbookId);
    if (type) list = list.filter(a => a.type === type);
    if (status) list = list.filter(a => a.status === status);
    if (creatorId) list = list.filter(a => a.creatorId === creatorId);

    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const total = list.length;
    const start = (page - 1) * pageSize;
    const data = list.slice(start, start + pageSize);

    return { data, total, page, pageSize, hasMore: total > page * pageSize };
  }

  /**
   * 更新作业
   */
  async updateAssignment(id: EntityId, data: UpdateAssignmentRequest): Promise<Assignment | null> {
    const assignment = await this.getAssignment(id);
    if (!assignment) {
      throw new NotFoundError('作业', id);
    }

    const now = new Date().toISOString();
    
    // 更新字段
    if (data.title) assignment.title = data.title;
    if (data.description !== undefined) assignment.description = data.description;
    if (data.status) assignment.status = data.status;
    if (data.questions) {
      assignment.questions = data.questions;
      assignment.totalPoints = data.questions.reduce((sum, q) => sum + q.points, 0);
    }
    if (data.startTime) assignment.startTime = data.startTime;
    if (data.endTime) assignment.endTime = data.endTime;
    if (data.settings) {
      assignment.settings = { ...assignment.settings, ...data.settings };
    }
    assignment.updatedAt = now;

    // 存储
    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        await client.from('assignments').update({
          title: assignment.title,
          description: assignment.description,
          status: assignment.status,
          questions: assignment.questions,
          total_points: assignment.totalPoints,
          start_time: assignment.startTime,
          end_time: assignment.endTime,
          settings: assignment.settings,
          updated_at: now,
        }).eq('id', id);
      } catch (error) {
        log.error('数据库更新失败', error);
        assignmentStore.set(id, assignment);
      }
    } else {
      assignmentStore.set(id, assignment);
    }

    log.info(`更新作业: ${id}`);
    return assignment;
  }

  /**
   * 删除作业
   */
  async deleteAssignment(id: EntityId): Promise<boolean> {
    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        const { error } = await client.from('assignments').delete().eq('id', id);
        if (error) {
          log.error('数据库删除失败', error);
          return false;
        }
      } catch (error) {
        log.error('数据库操作失败', error);
        return false;
      }
    }

    assignmentStore.delete(id);
    log.info(`删除作业: ${id}`);
    return true;
  }

  // ==================== 提交相关 ====================

  /**
   * 提交作业
   */
  async submitAssignment(data: SubmitAssignmentRequest, tenantId?: string): Promise<Submission> {
    const assignment = await this.getAssignment(data.assignmentId);
    if (!assignment) {
      throw new NotFoundError('作业', data.assignmentId);
    }

    const id = generateUUID();
    const now = new Date().toISOString();

    // 自动评分（选择题、判断题）
    const questionResults: QuestionResult[] = [];
    let autoScore = 0;

    for (const answer of data.answers) {
      const question = assignment.questions.find(q => q.id === answer.questionId);
      if (!question) continue;

      let isCorrect = false;
      let score = 0;

      // 自动评分逻辑
      if (['single_choice', 'multiple_choice', 'true_false'].includes(question.type)) {
        const correctAnswer = question.correctAnswer;
        const studentAnswer = Array.isArray(answer.answer) ? answer.answer : [answer.answer];
        const correct = Array.isArray(correctAnswer) ? correctAnswer : [correctAnswer];

        isCorrect = JSON.stringify(studentAnswer.sort()) === JSON.stringify(correct.sort());
        score = isCorrect ? question.points : 0;
        autoScore += score;
      }

      questionResults.push({
        questionId: answer.questionId,
        isCorrect,
        score,
        maxScore: question.points,
        aiGenerated: false,
      });
    }

    const submission: Submission = {
      id,
      assignmentId: data.assignmentId,
      studentId: data.studentId,
      status: 'submitted',
      attemptNumber: 1,
      answers: data.answers.map(a => ({
        ...a,
        submittedAt: now,
      })),
      score: autoScore,
      totalPoints: assignment.totalPoints,
      percentage: assignment.totalPoints > 0 ? (autoScore / assignment.totalPoints) * 100 : 0,
      grading: {
        autoGraded: true,
        questionResults,
        totalScore: autoScore,
        gradedAt: now,
      },
      startedAt: now,
      submittedAt: now,
      timeSpent: data.timeSpent,
      tenantId,
      createdAt: now,
    };

    // 存储
    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        await client.from('submissions').insert({
          id,
          assignment_id: data.assignmentId,
          student_id: data.studentId,
          status: 'submitted',
          attempt_number: 1,
          answers: submission.answers,
          score: autoScore,
          total_points: assignment.totalPoints,
          grading: submission.grading,
          started_at: now,
          submitted_at: now,
          time_spent: data.timeSpent,
          tenant_id: tenantId,
          created_at: now,
        });
      } catch (error) {
        log.error('数据库插入失败', error);
        submissionStore.set(id, submission);
      }
    } else {
      submissionStore.set(id, submission);
    }

    // 发布事件
    emitEvent({
      type: 'training.task_completed', // 复用现有事件类型
      payload: {
        sessionId: id,
        scenarioId: data.assignmentId,
        taskId: data.assignmentId,
        studentId: data.studentId,
        score: autoScore,
        completedAt: now,
      },
      timestamp: now,
    });

    log.info(`提交作业: ${id} - 得分: ${autoScore}/${assignment.totalPoints}`);
    return submission;
  }

  /**
   * 获取学生提交记录
   */
  async getSubmission(assignmentId: EntityId, studentId: EntityId): Promise<Submission | null> {
    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        const { data, error } = await client
          .from('submissions')
          .select('*')
          .eq('assignment_id', assignmentId)
          .eq('student_id', studentId)
          .order('created_at', { ascending: false })
          .limit(1)
          .single();

        if (error) {
          log.error('数据库查询失败', error);
        } else if (data) {
          return this.dbToSubmission(data);
        }
      } catch (error) {
        log.error('数据库操作失败', error);
      }
    }

    // 内存存储
    for (const submission of submissionStore.values()) {
      if (submission.assignmentId === assignmentId && submission.studentId === studentId) {
        return submission;
      }
    }
    return null;
  }

  /**
   * 获取作业的所有提交
   */
  async getSubmissions(query: GetSubmissionsQuery): Promise<PaginatedResult<Submission>> {
    const { assignmentId, studentId, status, page = 1, pageSize = 20 } = query;

    if (await checkDatabaseAvailable()) {
      try {
        const client = getSupabaseClient();
        let request = client
          .from('submissions')
          .select('*', { count: 'exact' })
          .eq('assignment_id', assignmentId)
          .order('submitted_at', { ascending: false });

        if (studentId) request = request.eq('student_id', studentId);
        if (status) request = request.eq('status', status);

        const from = (page - 1) * pageSize;
        const to = from + pageSize - 1;
        request = request.range(from, to);

        const { data, count, error } = await request;

        if (error) {
          log.error('数据库查询失败', error);
        } else if (data) {
          return {
            data: data.map(this.dbToSubmission),
            total: count || 0,
            page,
            pageSize,
            hasMore: (count || 0) > page * pageSize,
          };
        }
      } catch (error) {
        log.error('数据库操作失败', error);
      }
    }

    // 内存存储
    let list = Array.from(submissionStore.values()).filter(s => s.assignmentId === assignmentId);
    if (studentId) list = list.filter(s => s.studentId === studentId);
    if (status) list = list.filter(s => s.status === status);

    list.sort((a, b) => 
      (b.submittedAt || '').localeCompare(a.submittedAt || '')
    );

    const total = list.length;
    const start = (page - 1) * pageSize;
    const data = list.slice(start, start + pageSize);

    return { data, total, page, pageSize, hasMore: total > page * pageSize };
  }

  /**
   * 人工评分
   */
  async gradeSubmission(data: GradeSubmissionRequest): Promise<Submission | null> {
    const submission = submissionStore.get(data.submissionId);
    if (!submission) {
      throw new NotFoundError('提交记录', data.submissionId);
    }

    const now = new Date().toISOString();
    
    // 更新评分
    let totalScore = 0;
    for (const score of data.scores) {
      const result = submission.grading?.questionResults.find(
        r => r.questionId === score.questionId
      );
      if (result) {
        result.score = score.score;
        result.feedback = score.feedback;
      }
      totalScore += score.score;
    }

    submission.score = totalScore;
    submission.percentage = submission.totalPoints > 0 
      ? (totalScore / submission.totalPoints) * 100 
      : 0;
    submission.status = 'graded';
    submission.feedback = data.overallFeedback;
    submission.graderId = data.graderId;
    submission.gradedAt = now;
    submission.updatedAt = now;

    if (submission.grading) {
      submission.grading.totalScore = totalScore;
      submission.grading.gradedAt = now;
      submission.grading.graderId = data.graderId;
    }

    // 存储
    submissionStore.set(data.submissionId, submission);

    log.info(`评分完成: ${data.submissionId} - 得分: ${totalScore}/${submission.totalPoints}`);
    return submission;
  }

  // ==================== 统计 ====================

  /**
   * 获取作业统计
   */
  async getAssignmentStats(id: EntityId): Promise<AssignmentStats> {
    const submissions = Array.from(submissionStore.values())
      .filter(s => s.assignmentId === id && s.status === 'graded');

    const scores = submissions.map(s => s.score || 0).filter(s => s > 0);

    return {
      totalStudents: 0, // 需要从课程获取
      submittedCount: submissions.length,
      gradedCount: submissions.length,
      averageScore: scores.length > 0 
        ? scores.reduce((a, b) => a + b, 0) / scores.length 
        : 0,
      highestScore: scores.length > 0 ? Math.max(...scores) : 0,
      lowestScore: scores.length > 0 ? Math.min(...scores) : 0,
      passRate: 0, // 需要根据及格线计算
    };
  }

  // ==================== 辅助方法 ====================

  private dbToAssignment(data: Record<string, unknown>): Assignment {
    return {
      id: data.id as string,
      title: data.title as string,
      description: data.description as string | undefined,
      type: data.type as Assignment['type'],
      status: data.status as Assignment['status'],
      courseId: data.course_id as string | undefined,
      textbookId: data.textbook_id as string | undefined,
      chapterId: data.chapter_id as string | undefined,
      questions: (data.questions as Question[]) || [],
      totalPoints: (data.total_points as number) || 0,
      startTime: data.start_time as string | undefined,
      endTime: data.end_time as string | undefined,
      duration: data.duration as number | undefined,
      settings: (data.settings as Assignment['settings']) || {},
      creatorId: data.creator_id as string,
      tenantId: data.tenant_id as string | undefined,
      createdAt: data.created_at as string,
      updatedAt: data.updated_at as string | undefined,
    };
  }

  private dbToSubmission(data: Record<string, unknown>): Submission {
    return {
      id: data.id as string,
      assignmentId: data.assignment_id as string,
      studentId: data.student_id as string,
      status: data.status as Submission['status'],
      attemptNumber: (data.attempt_number as number) || 1,
      answers: (data.answers as Submission['answers']) || [],
      score: data.score as number | undefined,
      totalPoints: (data.total_points as number) || 0,
      percentage: data.percentage as number | undefined,
      grading: data.grading as Submission['grading'] | undefined,
      startedAt: data.started_at as string,
      submittedAt: data.submitted_at as string | undefined,
      gradedAt: data.graded_at as string | undefined,
      timeSpent: data.time_spent as number | undefined,
      feedback: data.feedback as string | undefined,
      graderId: data.grader_id as string | undefined,
      tenantId: data.tenant_id as string | undefined,
      createdAt: data.created_at as string,
      updatedAt: data.updated_at as string | undefined,
    };
  }
}

// 单例
let assignmentServiceInstance: AssignmentService | null = null;

export function getAssignmentService(): AssignmentService {
  if (!assignmentServiceInstance) {
    assignmentServiceInstance = new AssignmentService();
  }
  return assignmentServiceInstance;
}

// 便捷函数
export const createAssignment = (creatorId: EntityId, data: CreateAssignmentRequest, tenantId?: string) =>
  getAssignmentService().createAssignment(creatorId, data, tenantId);

export const getAssignment = (id: EntityId) =>
  getAssignmentService().getAssignment(id);

export const getAssignments = (query: GetAssignmentsQuery) =>
  getAssignmentService().getAssignments(query);

export const submitAssignment = (data: SubmitAssignmentRequest, tenantId?: string) =>
  getAssignmentService().submitAssignment(data, tenantId);
