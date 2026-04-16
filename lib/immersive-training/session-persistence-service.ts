/**
 * 沉浸式实训会话持久化服务
 * 
 * 核心功能：
 * 1. 会话创建 - 创建新的学习会话，保存场景快照
 * 2. 会话更新 - 实时保存对话、状态、进度
 * 3. 会话恢复 - 支持学生中断后继续学习
 * 4. 会话完成 - 生成评估报告，保存学习记录
 * 
 * 数据持久化策略：
 * - 对话实时保存（每条消息后）
 * - 状态批量保存（每5条消息或每分钟）
 * - 完成时保存完整快照
 */

import { getSupabaseClient } from '@/storage/database';
import { generateUUID } from '@/lib/core';
import type { DialogueMessage } from './types';
import type { ProfessionalEvaluationReport } from './evaluation-service';

// ============================================
// 类型定义
// ============================================

/** 会话状态 */
export interface SessionState {
  id: string;
  sceneId: string;
  studentId: string;
  studentName: string;
  
  // 状态
  status: 'pending' | 'in_progress' | 'paused' | 'completed' | 'failed';
  
  // 进度
  currentChallengeId: string | null;
  completedChallengeIds: string[];
  
  // 对话
  dialogues: DialogueMessage[];
  
  // 角色状态（满意度、情绪）
  characterStates: CharacterStateSnapshot[];
  
  // 评估报告
  evaluationReport?: ProfessionalEvaluationReport;
  
  // 时间
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  totalDuration?: number;  // 分钟
  
  // 元数据
  tenantId?: string;
  classId?: string;
}

/** 角色状态快照 */
export interface CharacterStateSnapshot {
  characterId: string;
  characterName: string;
  satisfaction: number;      // 0-100
  emotion: string;
  lastInteractionAt?: string;
}

/** 更新会话请求 */
export interface UpdateSessionRequest {
  dialogues?: DialogueMessage[];
  characterStates?: CharacterStateSnapshot[];
  currentChallengeId?: string;
  completedChallengeIds?: string[];
  status?: SessionState['status'];
}

/** 创建会话请求 */
export interface CreateSessionRequest {
  sceneId: string;
  studentId: string;
  studentName: string;
  sceneSnapshot: {
    id: string;
    title: string;
    description: string;
    setting?: any;
    characters: any[];
    challenges: any[];
    keyKnowledgePoints?: string[];
    successCriteria?: string[];
  };
  tenantId?: string;
  classId?: string;
}

// ============================================
// 会话服务
// ============================================

export class SessionPersistenceService {
  private supabase = getSupabaseClient();

  /**
   * 创建新会话
   */
  async createSession(request: CreateSessionRequest): Promise<SessionState> {
    const sessionId = generateUUID();
    const now = new Date().toISOString();

    const session: SessionState = {
      id: sessionId,
      sceneId: request.sceneId,
      studentId: request.studentId,
      studentName: request.studentName,
      status: 'pending',
      currentChallengeId: request.sceneSnapshot.challenges?.[0]?.id || null,
      completedChallengeIds: [],
      dialogues: [],
      characterStates: (request.sceneSnapshot.characters || []).map((char: any) => ({
        characterId: char.id || char.characterId,
        characterName: char.name || char.characterName,
        satisfaction: 50,
        emotion: 'neutral',
      })),
      createdAt: now,
      updatedAt: now,
      tenantId: request.tenantId,
      classId: request.classId,
    };

    try {
      // 保存到数据库
      const { error } = await this.supabase
        .from('immersive_sessions')
        .insert({
          id: sessionId,
          scene_id: request.sceneId,
          student_id: request.studentId,
          student_name: request.studentName,
          scene_snapshot: request.sceneSnapshot,
          status: session.status,
          current_challenge_id: session.currentChallengeId,
          completed_challenge_ids: session.completedChallengeIds,
          dialogues: session.dialogues,
          character_states: session.characterStates,
          tenant_id: request.tenantId,
          class_id: request.classId,
          created_at: now,
          updated_at: now,
        });

      if (error) {
        console.error('创建会话失败:', error);
        throw new Error('创建会话失败');
      }

      console.log('[SessionPersistence] 创建会话成功:', sessionId);
      return session;
    } catch (error) {
      console.error('会话创建异常:', error);
      throw error;
    }
  }

  /**
   * 获取会话
   */
  async getSession(sessionId: string): Promise<SessionState | null> {
    try {
      const { data, error } = await this.supabase
        .from('immersive_sessions')
        .select('*')
        .eq('id', sessionId)
        .single();

      if (error) {
        console.error('获取会话失败:', error);
        return null;
      }

      return this.mapToSessionState(data);
    } catch (error) {
      console.error('获取会话异常:', error);
      return null;
    }
  }

  /**
   * 更新会话（增量更新）
   */
  async updateSession(
    sessionId: string,
    updates: UpdateSessionRequest
  ): Promise<SessionState | null> {
    const now = new Date().toISOString();

    try {
      // 构建更新数据
      const updateData: Record<string, any> = {
        updated_at: now,
      };

      if (updates.dialogues !== undefined) {
        updateData.dialogues = updates.dialogues;
      }

      if (updates.characterStates !== undefined) {
        updateData.character_states = updates.characterStates;
      }

      if (updates.currentChallengeId !== undefined) {
        updateData.current_challenge_id = updates.currentChallengeId;
      }

      if (updates.completedChallengeIds !== undefined) {
        updateData.completed_challenge_ids = updates.completedChallengeIds;
      }

      if (updates.status !== undefined) {
        updateData.status = updates.status;

        // 设置时间
        if (updates.status === 'in_progress') {
          updateData.started_at = now;
        } else if (updates.status === 'completed' || updates.status === 'failed') {
          updateData.completed_at = now;

          // 计算时长
          const session = await this.getSession(sessionId);
          if (session?.startedAt) {
            const start = new Date(session.startedAt);
            const end = new Date(now);
            updateData.total_duration = Math.round((end.getTime() - start.getTime()) / 60000);
          }
        }
      }

      const { data, error } = await this.supabase
        .from('immersive_sessions')
        .update(updateData)
        .eq('id', sessionId)
        .select()
        .single();

      if (error) {
        console.error('更新会话失败:', error);
        return null;
      }

      console.log('[SessionPersistence] 更新会话成功:', sessionId);
      return this.mapToSessionState(data);
    } catch (error) {
      console.error('更新会话异常:', error);
      return null;
    }
  }

  /**
   * 保存对话（追加单条）
   */
  async appendDialogue(
    sessionId: string,
    dialogue: DialogueMessage
  ): Promise<boolean> {
    try {
      const session = await this.getSession(sessionId);
      if (!session) {
        console.error('会话不存在:', sessionId);
        return false;
      }

      const dialogues = [...session.dialogues, dialogue];

      const { error } = await this.supabase
        .from('immersive_sessions')
        .update({
          dialogues,
          updated_at: new Date().toISOString(),
        })
        .eq('id', sessionId);

      if (error) {
        console.error('保存对话失败:', error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('保存对话异常:', error);
      return false;
    }
  }

  /**
   * 更新角色状态
   */
  async updateCharacterStates(
    sessionId: string,
    characterStates: CharacterStateSnapshot[]
  ): Promise<boolean> {
    try {
      const { error } = await this.supabase
        .from('immersive_sessions')
        .update({
          character_states: characterStates,
          updated_at: new Date().toISOString(),
        })
        .eq('id', sessionId);

      if (error) {
        console.error('更新角色状态失败:', error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('更新角色状态异常:', error);
      return false;
    }
  }

  /**
   * 保存评估报告
   */
  async saveEvaluationReport(
    sessionId: string,
    report: ProfessionalEvaluationReport
  ): Promise<boolean> {
    try {
      const { error } = await this.supabase
        .from('immersive_sessions')
        .update({
          evaluation_report: report,
          status: 'completed',
          completed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', sessionId);

      if (error) {
        console.error('保存评估报告失败:', error);
        return false;
      }

      console.log('[SessionPersistence] 保存评估报告成功:', sessionId);
      return true;
    } catch (error) {
      console.error('保存评估报告异常:', error);
      return false;
    }
  }

  /**
   * 获取学生的所有会话
   */
  async getStudentSessions(studentId: string): Promise<SessionState[]> {
    try {
      const { data, error } = await this.supabase
        .from('immersive_sessions')
        .select('*')
        .eq('student_id', studentId)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('获取学生会话列表失败:', error);
        return [];
      }

      return (data || []).map(d => this.mapToSessionState(d));
    } catch (error) {
      console.error('获取学生会话列表异常:', error);
      return [];
    }
  }

  /**
   * 获取场景的所有会话（用于教师查看）
   */
  async getSceneSessions(sceneId: string): Promise<SessionState[]> {
    try {
      const { data, error } = await this.supabase
        .from('immersive_sessions')
        .select('*')
        .eq('scene_id', sceneId)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('获取场景会话列表失败:', error);
        return [];
      }

      return (data || []).map(d => this.mapToSessionState(d));
    } catch (error) {
      console.error('获取场景会话列表异常:', error);
      return [];
    }
  }

  /**
   * 映射数据库记录到 SessionState
   */
  private mapToSessionState(data: any): SessionState {
    return {
      id: data.id,
      sceneId: data.scene_id,
      studentId: data.student_id,
      studentName: data.student_name,
      status: data.status,
      currentChallengeId: data.current_challenge_id,
      completedChallengeIds: data.completed_challenge_ids || [],
      dialogues: data.dialogues || [],
      characterStates: data.character_states || [],
      evaluationReport: data.evaluation_report,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
      startedAt: data.started_at,
      completedAt: data.completed_at,
      totalDuration: data.total_duration,
      tenantId: data.tenant_id,
      classId: data.class_id,
    };
  }
}

// ============================================
// 导出单例
// ============================================

let sessionService: SessionPersistenceService | null = null;

export function getSessionPersistenceService(): SessionPersistenceService {
  if (!sessionService) {
    sessionService = new SessionPersistenceService();
  }
  return sessionService;
}
