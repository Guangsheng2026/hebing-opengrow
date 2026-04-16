/**
 * 沉浸式实训系统类型定义
 * 
 * 核心原则：扩展现有 TrainingScenario，增加场景角色语义
 * 
 * 与现有实训系统的关系：
 * - 复用 DialogueMessage、TrainingCharacter 等基础类型
 * - 扩展 SceneCharacter 增加场景角色语义
 * - 独立实现 ImmersiveScene + SceneChallenge
 */

import type { 
  DialogueMessage as BaseDialogueMessage, 
  TrainingCharacter, 
  VoiceConfig,
  TrainingTool,
} from '../training/types';

// 复用基础类型
export type DialogueMessage = BaseDialogueMessage;

// ============================================
// 场景角色类型（核心扩展）
// ============================================

export type SceneRoleType = 'client' | 'customer' | 'evaluator' | 'collaborator' | 'expert' | 'mentor';

export interface EmotionState {
  name: string;
  intensity: number; // 0-1
  displayName: string;
  icon: string;
}

export const DEFAULT_EMOTIONS: Record<string, EmotionState> = {
  neutral: { name: 'neutral', intensity: 0.5, displayName: '平静', icon: '😐' },
  happy: { name: 'happy', intensity: 0.8, displayName: '开心', icon: '😊' },
  satisfied: { name: 'satisfied', intensity: 0.9, displayName: '满意', icon: '😄' },
  curious: { name: 'curious', intensity: 0.6, displayName: '好奇', icon: '🤔' },
  thinking: { name: 'thinking', intensity: 0.5, displayName: '思考中', icon: '🤨' },
  dissatisfied: { name: 'dissatisfied', intensity: 0.6, displayName: '不满意', icon: '😕' },
  angry: { name: 'angry', intensity: 0.9, displayName: '生气', icon: '😠' },
  anxious: { name: 'anxious', intensity: 0.7, displayName: '焦虑', icon: '😰' },
};

export interface SceneCharacter extends TrainingCharacter {
  // 场景角色语义
  roleType: SceneRoleType;
  
  // 场景特定属性
  satisfaction?: number; // 满意度 0-100
  emotion?: EmotionState;
  impressionScore?: number; // 印象分
  
  // 能力边界
  expertise?: string[];
  canRequest?: string[];
  knows?: string[];
  doesNotKnow?: string[];
  
  // 剧情设定
  backstory?: string;
  goals?: string[];
  constraints?: string[];
}

// ============================================
// 场景类型
// ============================================

export interface SceneSetting {
  name: string;
  description: string;
  backgroundImage?: string;
  time?: string;
  location?: string;
  atmosphere?: 'tense' | 'relaxed' | 'neutral';
}

export type ChallengeStatus = 'locked' | 'available' | 'active' | 'completed' | 'failed';
export type SessionStatus = 'pending' | 'in_progress' | 'completed' | 'failed';

export interface SceneChallenge {
  id: string;
  title: string;
  description: string;
  status: ChallengeStatus;
  
  // 评估标准
  successConditions?: string[];
  failureConditions?: string[];
  
  // 进度跟踪
  progress?: number;
  checkpoints?: string[];
  
  // 提示
  hints?: string[];
  maxHints?: number;
  
  // 评估
  minScore?: number;
  maxAttempts?: number;
}

export interface ImmersiveScene {
  id: string;
  tenantId?: string;
  title: string;
  description: string;
  
  // 场景内容
  setting?: SceneSetting;
  characters: SceneCharacter[];
  challenges: SceneChallenge[];
  props?: TrainingTool[];
  
  // 元数据
  meta?: {
    difficulty?: 'easy' | 'medium' | 'hard';
    estimatedTime?: number; // 分钟
    tags?: string[];
    category?: string;
  };
  
  // 状态
  status: 'draft' | 'published' | 'archived';
  
  // 访问控制
  accessCode?: string;
  
  // 关联
  createdBy?: string;
  textbookId?: string;
  classId?: string;
  
  // 时间戳
  createdAt?: string;
  updatedAt?: string;
  publishedAt?: string;
}

// ============================================
// 会话类型
// ============================================

export interface CharacterStateSnapshot {
  characterId: string;
  characterName: string;
  satisfaction: number;
  emotion: string;
  impressionScore: number;
}

export interface TrainingSession {
  id: string;
  sceneId: string;
  
  // 参与者
  studentId: string;
  studentName: string;
  
  // 状态
  status: SessionStatus;
  currentChallengeId?: string;
  completedChallengeIds: string[];
  
  // 数据快照
  dialogues: DialogueMessage[];
  characterStates: CharacterStateSnapshot[];
  sceneSnapshot?: ImmersiveScene;
  
  // 时间戳
  createdAt: string;
  updatedAt?: string;
  completedAt?: string;
  
  // 评估报告
  evaluationReport?: EvaluationReport;
}

export interface EvaluationReport {
  id: string;
  sessionId: string;
  
  // 总分
  overallScore: number;
  
  // 维度评分
  dimensionScores: {
    knowledge?: number;
    communication?: number;
    professionalism?: number;
    problemSolving?: number;
    taskCompletion?: number;
  };
  
  // 反馈
  strengths: string[];
  improvements: string[];
  feedback: string;
  
  // 行为分析
  behaviorType?: 'professional' | 'learning' | 'casual' | 'passive' | 'disruptive' | 'avoidant';
  
  createdAt: string;
}

// ============================================
// 运行时类型
// ============================================

export interface SceneJudgmentResult {
  // 角色状态更新
  characterUpdates?: CharacterStateSnapshot[];
  
  // 挑战状态更新
  challengeUpdate?: {
    id: string;
    status: ChallengeStatus;
    progress?: number;
  };
  
  // 任务完成判断
  taskCompletion?: {
    isCompleted: boolean;
    score?: number;
    feedback?: string;
  };
  
  // 事件触发
  events?: RuntimeEvent[];
  
  // 下一轮提示
  nextHint?: string;
  
  // 新生成的问题（Question Agent）
  newQuestions?: Array<{
    id: string;
    content: string;
    type: string;
    priority: number;
  }>;
  
  // 判定结果（Judge Agent）
  judgment?: {
    verdict: 'COMPLETE' | 'NEEDS_REVISION' | 'CONTINUE';
    overallScore: number;
    passingScore: number;
    passed: boolean;
    progress: number;
    reasons: string[];
    feedback: string;
    strengths: string[];
    improvements: string[];
    nextSuggestions: string[];
  };
}

/**
 * 场景评判上下文
 */
export interface SceneJudgmentContext {
  /** 挑战信息 */
  challenge: SceneChallenge;
  
  /** 对话历史 */
  dialogues: DialogueMessage[];
  
  /** 学生ID */
  studentId: string;
  
  /** 学生名称 */
  studentName: string;
  
  /** 角色列表 */
  characters: SceneCharacter[];
  
  /** 当前轮次 */
  turnCount: number;
  
  /** 发言统计 */
  speakCount: {
    student: number;
    npcs: Record<string, number>;
  };
}

export interface JudgeContext {
  // 当前任务
  task: SceneChallenge;
  
  // 对话历史
  dialogues: DialogueMessage[];
  
  // 学生状态
  studentId: string;
  studentName: string;
  
  // 角色状态
  characters: SceneCharacter[];
  
  // 当前轮次
  turnCount: number;
  
  // 发言统计
  speakCount: {
    student: number;
    npcs: Record<string, number>;
  };
}

export interface StateUpdateResult {
  // 角色状态
  characters: CharacterStateSnapshot[];
  
  // 挑战状态
  challenge?: {
    id: string;
    status: ChallengeStatus;
    progress?: number;
  };
  
  // 下一个挑战
  nextChallenge?: SceneChallenge;
  
  // 场景完成
  isSceneCompleted: boolean;
  
  // 评估报告
  evaluation?: EvaluationReport;
}

// ============================================
// 运行时事件
// ============================================

export type RuntimeEventType = 
  | 'character_speaks'
  | 'character_emotion_change'
  | 'character_satisfaction_change'
  | 'challenge_started'
  | 'challenge_progress'
  | 'challenge_completed'
  | 'challenge_failed'
  | 'hint_requested'
  | 'scene_completed'
  | 'evaluation_ready';

export interface RuntimeEvent {
  type: RuntimeEventType;
  timestamp: number;
  data: Record<string, any>;
}

// ============================================
// API 请求/响应类型
// ============================================

export interface CreateSceneRequest {
  title: string;
  description: string;
  setting?: SceneSetting;
  characters?: SceneCharacter[];
  challenges?: SceneChallenge[];
  meta?: ImmersiveScene['meta'];
}

export interface GenerateSceneRequest {
  title: string;
  description?: string;
  category?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  taskCount?: number;
  includeChallengeTask?: boolean;
}

export interface TurnRequest {
  sessionId: string;
  message: string;
  action?: 'submit' | 'hint' | 'skip';
}

export type TurnResponseEvent = {
  type: 'user_message' | 'npc_message' | 'typing' | 'character_update' | 'challenge_update' | 'hint' | 'done';
  data: Record<string, any>;
};
