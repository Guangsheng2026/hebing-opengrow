/**
 * 统一生成任务类型定义
 * 
 * 设计原则：
 * 1. 所有任务状态持久化到数据库
 * 2. 支持细粒度进度追踪
 * 3. 支持失败重试和恢复
 * 4. 支持任务依赖
 */

// ============ 任务类型 ============

export type GenerationJobType = 
  // 教材级别
  | 'textbook_full'          // 完整教材生成
  | 'textbook_outline'       // 大纲生成
  
  // 章节级别
  | 'chapter_content'        // 章节内容生成
  | 'chapter_images'         // 章节配图生成
  | 'chapter_exercises'      // 章节习题生成
  | 'chapter_graphs'         // 章节图谱生成（知识/问题/能力）
  | 'chapter_classroom'      // 章节互动课堂生成
  
  // 实训场景级别（严格按照 OpenMAIC 机制）
  | 'training_scenario'              // 实训场景完整生成（规划 + 生成）
  | 'training_scenario_ptc'          // PTC-Agent 实训场景生成（五层闭环）
  | 'training_scenario_planning'     // 实训场景规划阶段
  | 'training_scenario_generation'   // 实训场景生成阶段
  | 'training_scenario_resume'       // 实训场景后台续生成（工具生成失败后）
  | 'training_scenario_prop_resume'  // 实训场景道具后台续生成（道具生成失败后）
  | 'training_knowledge_graph'       // 实训知识图谱生成
  | 'training_characters'            // 实训角色生成
  | 'training_tasks'                 // 实训任务生成
  | 'training_tools'                 // 实训工具生成（基于知识图谱）
  | 'training_props'                 // 实训道具生成（基于知识图谱）
  | 'training_images'                // 实训图片生成
  | 'training_agents'                // 实训智能体派生
  
  // 资源级别
  | 'resource_image'         // 单个图片生成
  | 'resource_audio'         // 音频生成
  | 'resource_video';        // 视频生成

// ============ 任务状态 ============

export type JobStatus = 
  | 'queued'      // 排队中
  | 'running'     // 执行中
  | 'succeeded'   // 成功
  | 'failed'      // 失败
  | 'cancelled'   // 已取消
  | 'retrying';   // 重试中

export type JobStep =
  | 'initializing'   // 初始化
  | 'preparing'      // 准备数据
  | 'processing'     // 处理中
  | 'validating'     // 验证结果
  | 'persisting'     // 持久化
  | 'completed';     // 完成

// 实训系统专用步骤（用于细粒度进度追踪）
export type TrainingJobStep =
  | 'queued'              // 排队中
  | 'analyzing'           // 分析需求
  | 'rgc_analysis'       // R/G/C 元维度分析
  | 'planning'            // 生成大纲
  | 'planning_knowledge'  // 创建知识图谱
  | 'generating_outline'  // LLM生成场景
  | 'generating_knowledge'// 生成知识图谱
  | 'generating_characters' // 生成角色
  | 'generating_agents'   // 派生智能体
  | 'generating_tools'    // 生成工具
  | 'generating_props'    // 生成道具
  | 'generating_images'   // 生成图片
  | 'generating_tts'      // 生成语音
  | 'assigning_voices'    // 分配语音（按性别匹配）
  | 'generating_cover'    // 生成封面图
  | 'validating'          // 验证成果物
  | 'persisting'          // 保存数据库
  | 'completed';          // 完成

// ============ 错误码 ============

export enum GenerationErrorCode {
  // 输入错误（不可重试）
  INVALID_INPUT = 'INVALID_INPUT',
  ENTITY_NOT_FOUND = 'ENTITY_NOT_FOUND',
  CONTENT_TOO_SHORT = 'CONTENT_TOO_SHORT',
  VALIDATION_ERROR = 'VALIDATION_ERROR',

  // 资源限制（可重试）
  RATE_LIMIT = 'RATE_LIMIT',
  QUOTA_EXCEEDED = 'QUOTA_EXCEEDED',

  // 临时错误（可重试）
  LLM_ERROR = 'LLM_ERROR',
  NETWORK_ERROR = 'NETWORK_ERROR',
  TIMEOUT = 'TIMEOUT',
  TTS_ERROR = 'TTS_ERROR',
  IMAGE_GEN_ERROR = 'IMAGE_GEN_ERROR',

  // 系统错误
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  DEPENDENCY_FAILED = 'DEPENDENCY_FAILED',
  DATABASE_ERROR = 'DATABASE_ERROR',
  PERSISTENCE_ERROR = 'PERSISTENCE_ERROR',

  // 实训系统专用错误
  TOOL_GENERATION_FAILED_WITH_RESUME = 'TOOL_GENERATION_FAILED_WITH_RESUME', // 工具生成失败，已创建续生成任务
}

// 判断错误是否可重试
export function isRetryableError(code: GenerationErrorCode): boolean {
  return [
    GenerationErrorCode.RATE_LIMIT,
    GenerationErrorCode.QUOTA_EXCEEDED,
    GenerationErrorCode.LLM_ERROR,
    GenerationErrorCode.NETWORK_ERROR,
    GenerationErrorCode.TIMEOUT,
    GenerationErrorCode.TTS_ERROR,
    GenerationErrorCode.IMAGE_GEN_ERROR,
  ].includes(code);
}

// ============ 任务输入类型 ============

export interface TextbookFullInput {
  textbookId: string;
  options: {
    content?: boolean;
    images?: boolean;
    exercises?: boolean;
    graphs?: boolean;
    classroom?: boolean;
  };
}

export interface ChapterContentInput {
  textbookId: string;
  chapterId: string;
  style?: string;
  language?: string;
}

export interface ChapterClassroomInput {
  textbookId: string;
  chapterId: string;
  enableTTS?: boolean;
  enableImages?: boolean;
}

export interface ChapterExercisesInput {
  textbookId: string;
  chapterId: string;
  count?: number;
  types?: ('choice' | 'fill' | 'short_answer')[];
  difficulty?: 'easy' | 'medium' | 'hard';
}

export interface ChapterGraphsInput {
  textbookId: string;
  chapterId: string;
  types?: ('knowledge' | 'problem' | 'ability')[];
}

// ============ 任务结果类型 ============

export interface JobResult {
  success: boolean;
  data?: Record<string, any>;
  error?: {
    code: GenerationErrorCode;
    message: string;
    retryable: boolean;
    details?: Record<string, any>; // 错误详情
  };
}

// ============ 任务定义 ============

export interface GenerationJob {
  id: string;
  
  // 类型与目标
  job_type: GenerationJobType;
  entity_type: 'textbook' | 'chapter' | 'classroom' | 'training_scenario';
  entity_id: string;
  
  // 状态
  status: JobStatus;
  step: JobStep | TrainingJobStep;
  progress: number;  // 0-100
  message: string;
  
  // 输入输出
  input: Record<string, any>;
  result?: Record<string, any>;
  
  // 错误信息
  error?: string;
  error_code?: GenerationErrorCode;
  retry_count: number;
  max_retries: number;
  
  // 依赖
  depends_on: string[];
  
  // 时间戳
  created_at: string;
  updated_at: string;
  started_at?: string;
  completed_at?: string;
  
  // 优先级
  priority: number;
  
  // 创建者
  created_by?: string;
}

// ============ 进度更新 ============

export interface JobProgress {
  step: JobStep | TrainingJobStep;
  progress: number;
  message: string;
  details?: Record<string, any>;
}

// ============ 任务配置 ============

export const JOB_CONFIG: Record<GenerationJobType, {
  maxRetries: number;
  timeoutMs: number;
  priority: number;
}> = {
  // 教材级别 - 高优先级
  textbook_full: { maxRetries: 2, timeoutMs: 60 * 60 * 1000, priority: 10 },
  textbook_outline: { maxRetries: 3, timeoutMs: 10 * 60 * 1000, priority: 10 },
  
  // 章节级别 - 中优先级
  chapter_content: { maxRetries: 3, timeoutMs: 10 * 60 * 1000, priority: 5 },
  chapter_images: { maxRetries: 3, timeoutMs: 15 * 60 * 1000, priority: 4 },
  chapter_exercises: { maxRetries: 3, timeoutMs: 5 * 60 * 1000, priority: 3 },
  chapter_graphs: { maxRetries: 3, timeoutMs: 5 * 60 * 1000, priority: 3 },
  chapter_classroom: { maxRetries: 2, timeoutMs: 30 * 60 * 1000, priority: 5 },
  
  // 实训场景级别 - 高优先级（严格按照 OpenMAIC 机制）
  training_scenario: { maxRetries: 2, timeoutMs: 30 * 60 * 1000, priority: 10 },
  training_scenario_ptc: { maxRetries: 2, timeoutMs: 30 * 60 * 1000, priority: 10 }, // PTC-Agent 五层闭环
  training_scenario_planning: { maxRetries: 3, timeoutMs: 5 * 60 * 1000, priority: 9 },
  training_scenario_generation: { maxRetries: 2, timeoutMs: 25 * 60 * 1000, priority: 8 },
  training_scenario_resume: { maxRetries: 3, timeoutMs: 10 * 60 * 1000, priority: 7 }, // 后台续生成
  training_scenario_prop_resume: { maxRetries: 3, timeoutMs: 10 * 60 * 1000, priority: 7 }, // 道具续生成
  training_knowledge_graph: { maxRetries: 3, timeoutMs: 5 * 60 * 1000, priority: 7 },
  training_characters: { maxRetries: 3, timeoutMs: 10 * 60 * 1000, priority: 7 },
  training_tasks: { maxRetries: 3, timeoutMs: 5 * 60 * 1000, priority: 6 },
  training_tools: { maxRetries: 3, timeoutMs: 5 * 60 * 1000, priority: 6 },
  training_props: { maxRetries: 3, timeoutMs: 5 * 60 * 1000, priority: 5 },
  training_images: { maxRetries: 3, timeoutMs: 15 * 60 * 1000, priority: 6 },
  training_agents: { maxRetries: 3, timeoutMs: 5 * 60 * 1000, priority: 5 },
  
  // 资源级别 - 低优先级
  resource_image: { maxRetries: 3, timeoutMs: 2 * 60 * 1000, priority: 2 },
  resource_audio: { maxRetries: 3, timeoutMs: 5 * 60 * 1000, priority: 2 },
  resource_video: { maxRetries: 2, timeoutMs: 15 * 60 * 1000, priority: 1 },
};

// ============ 实体状态映射 ============

export const ENTITY_STATUS_FIELD: Record<string, Record<GenerationJobType, string>> = {
  chapter: {
    textbook_full: 'generation_status',
    textbook_outline: 'generation_status',
    chapter_content: 'content_status',
    chapter_images: 'images_status',
    chapter_exercises: 'exercises_status',
    chapter_graphs: 'graphs_status',
    chapter_classroom: 'classroom_status',
    resource_image: 'images_status',
    resource_audio: 'content_status',
    resource_video: 'content_status',
    // 实训场景（严格按照 OpenMAIC 机制）
    training_scenario: 'status',
    training_scenario_ptc: 'status',
    training_scenario_planning: 'status',
    training_scenario_generation: 'status',
    training_scenario_resume: 'status',
    training_scenario_prop_resume: 'status',
    training_knowledge_graph: 'status',
    training_characters: 'status',
    training_tasks: 'status',
    training_tools: 'status',
    training_props: 'status',
    training_images: 'status',
    training_agents: 'status',
  },
  textbook: {
    textbook_full: 'generation_status',
    textbook_outline: 'generation_status',
    chapter_content: 'generation_status',
    chapter_images: 'generation_status',
    chapter_exercises: 'generation_status',
    chapter_graphs: 'generation_status',
    chapter_classroom: 'generation_status',
    resource_image: 'generation_status',
    resource_audio: 'generation_status',
    resource_video: 'generation_status',
    // 实训场景
    training_scenario: 'status',
    training_scenario_ptc: 'status',
    training_scenario_planning: 'status',
    training_scenario_generation: 'status',
    training_scenario_resume: 'status',
    training_scenario_prop_resume: 'status',
    training_knowledge_graph: 'status',
    training_characters: 'status',
    training_tasks: 'status',
    training_tools: 'status',
    training_props: 'status',
    training_images: 'status',
    training_agents: 'status',
  },
  training_scenario: {
    textbook_full: 'status',
    textbook_outline: 'status',
    chapter_content: 'status',
    chapter_images: 'status',
    chapter_exercises: 'status',
    chapter_graphs: 'status',
    chapter_classroom: 'status',
    resource_image: 'status',
    resource_audio: 'status',
    resource_video: 'status',
    // 实训场景（严格按照 OpenMAIC 机制）
    training_scenario: 'status',
    training_scenario_ptc: 'status',
    training_scenario_planning: 'status',
    training_scenario_generation: 'status',
    training_scenario_resume: 'status',
    training_scenario_prop_resume: 'status',
    training_knowledge_graph: 'status',
    training_characters: 'status',
    training_tasks: 'status',
    training_tools: 'status',
    training_props: 'status',
    training_images: 'status',
    training_agents: 'status',
  },
};
