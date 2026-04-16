/**
 * PBL 服务层类型定义
 * 与主项目数据库表结构对齐
 */

// ============ 场景/剧本 ============
export interface PBLScenario {
  id: string;
  tenant_id?: string;
  creator_id?: string;
  author_id?: string;
  title: string;
  description?: string;
  category?: string;
  world_rules?: string;
  student_role?: {
    role_name: string;
    role_description: string;
  };
  evaluation_criteria?: Record<string, any>;
  cover_image?: string;
  cover_url?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  status?: 'draft' | 'published' | 'archived';
  publish_type?: 'private' | 'class' | 'public';
  publish_to_square?: boolean;
  materials?: Record<string, any>;
  tags?: string[];
  config?: Record<string, any>;
  access_code?: string;
  rating_average?: number;
  rating_count?: number;
  completion_count?: number;
  created_at?: string;
  updated_at?: string;
  published_at?: string;
}

export interface PBLScenarioWithStats extends PBLScenario {
  rating_average: number;
  rating_count: number;
  completion_count: number;
  author?: {
    id: string;
    nickname: string;
    avatar?: string;
  };
}

// ============ 章节 ============
export interface PBLChapter {
  id: string;
  scenario_id: string;
  order_index: number;
  title: string;
  background?: string;
  task_description?: string;
  completion_criteria?: string;
  config?: Record<string, any>;
  created_at?: string;
  updated_at?: string;
}

// ============ NPC 角色 ============
export interface PBLNPCCharacter {
  id: string;
  scenario_id: string;
  name: string;
  avatar_url?: string;
  avatar?: string;
  personality?: string;
  initial_goal?: string;
  language_style?: string;
  knowledge_boundary?: Record<string, any>;
  created_at?: string;
  updated_at?: string;
}

// ============ 实训会话 ============
export interface PBLSession {
  id: string;
  scenario_id: string;
  student_id: string;
  user_id?: string;
  tenant_id?: string;
  current_task_index: number;
  current_chapter_id?: string;
  current_dialogue_id?: string;
  dialogues: PBLDialogue[];
  task_states?: Record<string, any>;
  state: 'in_progress' | 'completed' | 'failed' | 'paused';
  overall_feedback?: string;
  scores?: Record<string, any>;
  class_id?: string;
  started_at?: string;
  completed_at?: string;
  failed_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PBLSessionWithScenario extends PBLSession {
  scenario?: PBLScenario;
}

// ============ 对话消息 ============
export interface PBLDialogue {
  id?: string;
  role: 'system' | 'user' | 'assistant' | 'narrator' | 'evaluator';
  content: string;
  name?: string;
  avatar?: string;
  timestamp?: string;
  meta?: Record<string, any>;
}

// ============ 评分 ============
export interface PBLRating {
  id: string;
  session_id: string;
  student_id: string;
  scenario_id: string;
  overall_score: number;
  feedback?: string;
  strengths?: string[];
  improvements?: string[];
  dimension_scores?: Record<string, number>;
  created_at?: string;
}

// ============ 查询参数 ============
export interface PBLScenarioQuery {
  category?: string;
  difficulty?: string;
  search?: string;
  page?: number;
  pageSize?: number;
  status?: string;
  author_id?: string;
}

export interface PBLSessionQuery {
  student_id?: string;
  scenario_id?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}

// ============ API 响应 ============
export interface PBLApiResponse<T> {
  data: T;
  total?: number;
  page?: number;
  pageSize?: number;
  totalPages?: number;
  error?: string;
}

// ============ PBL 场景生成器专用类型 ============

// PBL 工作模式（生成器状态机模式）
export type PBLMode = 'project_info' | 'agent' | 'issueboard' | 'idle';

// 角色分工
export type PBLRoleDivision = 'development' | 'research' | 'presentation' | 'coordination' | 'management';

// 智能体角色
export interface PBLAgent {
  name: string;
  actor_role?: string;
  role_division?: PBLRoleDivision;
  system_prompt: string;
  default_mode: string;
  delay_time?: number;
  env?: {
    chat: {
      max_tokens: number;
      system_prompt: string;
    };
  };
  is_user_role?: boolean;
  is_active?: boolean;
  is_system_agent?: boolean;
}

// 问题/任务
export interface PBLIssue {
  id: string;
  title: string;
  description: string;
  person_in_charge: string;
  participants?: string[];
  notes?: string;
  parent_issue?: string | null;
  index?: number;
  is_done: boolean;
  is_active: boolean;
  generated_questions?: string;
  generated_judge_prompt?: string;
  question_agent_name?: string;
  judge_agent_name?: string;
}

// 问题板
export interface PBLIssueboard {
  agent_ids: string[];
  issues: PBLIssue[];
  current_issue_id: string | null;
}

// 工具返回结果
export interface PBLToolResult {
  success: boolean;
  error?: string;
  message?: string;
  agents?: PBLAgent[];
  agent?: PBLAgent;
  issueboard?: PBLIssueboard;
  issues?: PBLIssue[];
  issue?: PBLIssue;
  agent_ids?: string[];
}

// 聊天消息（场景渲染器用）
export interface PBLChatMessage {
  id?: string;
  role: 'user' | 'assistant' | 'system' | 'narrator';
  content: string;
  name?: string;
  avatar?: string;
  timestamp?: string;
  agent_name?: string;
  message?: string;
}

// 项目信息
export interface PBLProjectInfo {
  title: string;
  description: string;
}

// 项目配置（场景生成器核心数据结构）
export interface PBLProjectConfig {
  scenario_id?: string;
  title?: string;
  description?: string;
  language?: string;
  projectInfo?: PBLProjectInfo;
  agents: PBLAgent[];
  issueboard: PBLIssueboard;
  chat?: {
    messages: PBLChatMessage[];
  };
  selectedRole?: string;
  [key: string]: any;
}
