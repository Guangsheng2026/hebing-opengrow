/**
 * PTC-Agent 类型定义（Practical Training Creator Agent）
 *
 * 核心原则：
 * 1. 五层严格分层，每层有明确输入/输出接口
 * 2. 领域无关：不绑定任何专业，适配全品类实训
 * 3. 标准强制：必生成三图、必分层材料、必量化考核、必绑定NPC
 * 4. 运行就绪：生成结果直接对接实训运行时，无需二次加工
 *
 * 五层架构：
 * ① 需求解析层 → ② 全域生成层 → ③ 实训校验层 → ④ 运行适配层 → ⑤ 持久化输出层
 */

// ============================================
// ① 需求解析层（Intent Parser）
// ============================================

/**
 * 教师输入（一句话自然语言）
 */
export interface PTC_DemandInput {
  /** 教师的一句话需求 */
  userInput: string;
  /** 学生角色（可选，自动推断） */
  userRole?: string;
  /** 专业标签（可选，自动推断） */
  majorTag?: string;
  /** 专业标签详情 */
  majorTagId?: string;
  majorTagName?: string;
  majorTagPath?: string;
  /** 任务数量（默认4） */
  taskCount?: number;
  /** 自定义请求头 */
  customHeaders?: Record<string, string>;
}

/**
 * 需求解构输出（标准化实训创作指令）
 *
 * 硬规则：
 * - requireImages 永久为 true
 * - 难度未指定默认 medium
 * - 自动推断领域、学生角色、教学目标
 */
export interface PTC_DemandOutput {
  /** 推断的领域 */
  domain: string;
  /** 推断的学生角色 */
  studentRole: string;
  /** 学生角色职务名称 */
  studentRoleTitle: string;
  /** 教学目标列表 */
  objectives: string[];
  /** 考察重点列表 */
  focusPoints: string[];
  /** NPC 角色列表（名称+职务） */
  npcRoles: Array<{ name: string; roleTitle: string; roleType: string }>;
  /** 难度 */
  difficulty: 'easy' | 'medium' | 'hard';
  /** 强制生成三图 */
  requireImages: true;
  /** 意图置信度 */
  confidence: number;
}

// ============================================
// ② 全域生成层（Full Content Generator）
// ============================================

/**
 * 分层材料定义
 *
 * 核心设计：
 * - basic 材料开场自动发放
 * - key 材料由 NPC 持有，学生需通过交互获取
 */
export interface PTC_MaterialDef {
  /** 材料唯一 ID */
  id: string;
  /** 材料标题 */
  title: string;
  /** 材料类型（文档/合同/政策/表格/报告/手册等） */
  type: string;
  /** 材料完整内容（Markdown 格式） */
  content: string;
  /** 关键要点 */
  keyPoints: string[];
  /** 材料分层：basic（开场发放）or key（NPC持有） */
  layer: 'basic' | 'key';
  /** 是否开场自动发放（basic 材料强制为 true） */
  deliveredAtStart: boolean;
  /** 持有该材料的 NPC ID（key 材料必填） */
  heldByNPC?: string;
  /** 获取条件/话术（key 材料必填：学生说什么/做什么才能获取） */
  acquireCondition?: string;
  /** 获取话术提示（学生可以从哪方面入手） */
  acquireHint?: string;
}

/**
 * NPC 角色定义（含立绘提示词 + 材料交付规则）
 */
export interface PTC_CharacterDef {
  /** 角色 ID */
  id: string;
  /** 角色姓名 */
  name: string;
  /** 职务名称 */
  roleTitle: string;
  /** 角色类型 */
  roleType: 'stakeholder' | 'expert' | 'collaborator' | 'mentor';
  /** 性别 */
  gender: 'male' | 'female';
  /** 角色描述 */
  description: string;
  /** 性格特点 */
  personality: string;
  /** 角色目标 */
  goal: string;
  /** 说话风格 */
  speakingStyle: string;
  /** 初始情绪 */
  initialEmotion: string;
  /** 初始表情（如：皱眉、微笑、板脸、冷笑）— 影响立绘展示 */
  initialExpression: string;
  /** 立绘生成提示词（强制！格式：外貌+穿着+表情+姿态） */
  portraitPrompt: string;
  /** 持有的关键材料 ID 列表 */
  heldMaterials: string[];
  /** 材料交付规则（每个材料对应一个交付条件） */
  materialDeliveryRules: Array<{
    materialId: string;
    deliveryCondition: string;   // NPC 在什么条件下交付
    deliveryDialogue: string;     // NPC 交付时的台词
  }>;
  /** 专属知识（该角色知道什么） */
  exclusiveKnowledge: string[];
  /** 知识盲区（该角色不知道什么） */
  unknownTopics: string[];
  /** 底线（绝不让步的条件） */
  bottomLine?: string;
}

/**
 * 量化过关条件
 */
export interface PTC_PassCondition {
  /** 条件类型 */
  type: 'material_acquired' | 'task_scored' | 'npc_interacted' | 'dialogue_count';
  /** 条件描述 */
  description: string;
  /** 目标值（量化！） */
  target: number | string | boolean;
  /** 当前值（运行时填充） */
  current?: number | string | boolean;
  /** 是否满足 */
  met?: boolean;
}

/**
 * 阶梯任务定义（含量化过关条件 + 材料关联）
 */
export interface PTC_TaskDef {
  /** 任务 ID */
  id: string;
  /** 任务标题 */
  title: string;
  /** 任务描述 */
  description: string;
  /** 任务类型（⚠️ operation 已弃用，会降级为 discussion） */
  type: 'choice' | 'input' | 'discussion' | 'operation' | 'analysis';
  /** 任务目标 */
  objective: string;
  /** 关键要点 */
  keyPoints: string[];
  /** 任务序号（从1开始） */
  sequence: number;
  /** 前置任务 ID（可选） */
  prerequisiteTaskId?: string;
  /** 必需材料 ID 列表（完成任务必须先获取这些材料） */
  requiredMaterials: string[];
  /** 过关条件列表（量化！系统可自动判定） */
  passConditions: PTC_PassCondition[];
  /** 过关分数阈值（0-100） */
  passScore: number;
  /** 成功条件描述（用于 AI 评估参考） */
  successConditions: string[];
  /** 失败条件描述 */
  failureConditions: string[];
  /** 评分维度 */
  scoringDimensions: Array<{
    name: string;
    description: string;
    maxScore: number;
    weight: number;
  }>;
  /** 评估的能力维度（OBE 映射） */
  assessesCapabilities: Array<{
    dimensionId: string;
    weight: number;
  }>;
}

/**
 * 三图提示词（强制！缺一不可）
 */
export interface PTC_ImagePrompts {
  /** 封面图提示词 */
  cover: string;
  /** 场地/背景图提示词 */
  venue: string;
  /** NPC 立绘提示词（每个 NPC 一个） */
  portraits: Array<{
    characterId: string;
    characterName: string;
    prompt: string;
  }>;
}

/**
 * 量化考核标准
 */
export interface PTC_ScoringDef {
  /** 知识点列表 */
  knowledgePoints: string[];
  /** 能力维度评分（OBE 10维） */
  capabilityDimensions: Array<{
    dimensionId: string;
    dimensionName: string;
    weight: number;
    maxScore: number;
    passingScore: number;
  }>;
  /** 总分及格线 */
  totalPassingScore: number;
  /** 等级划分 */
  gradeThresholds: {
    excellent: number;
    good: number;
    pass: number;
  };
}

/**
 * 全域生成层输出（全量原始数据）
 *
 * 核心绑定规则：
 * - NPC ↔ 持有材料 ↔ 交付规则
 * - 任务 ↔ 所需材料 ↔ 过关条件
 * - 三图提示词缺一不可
 */
export interface PTC_RawScene {
  /** 基础信息 */
  scene: {
    title: string;
    background: string;
    time: string;
    location: string;
    atmosphere: string;
  };
  /** 学生角色 */
  studentRole: {
    name: string;
    roleTitle: string;
    description: string;
    goal: string;
    gender?: 'male' | 'female';
  };
  /** NPC 角色（含立绘提示词 + 材料交付规则） */
  characters: PTC_CharacterDef[];
  /** 阶梯任务（含量化过关条件 + 材料关联） */
  tasks: PTC_TaskDef[];
  /** 分层材料（basic 开场发放 + key NPC 持有） */
  materials: PTC_MaterialDef[];
  /** 量化考核标准 */
  scoring: PTC_ScoringDef;
  /** 三图提示词（强制） */
  imagePrompts: PTC_ImagePrompts;
  /** 难度 */
  difficulty: 'easy' | 'medium' | 'hard';
  /** 领域 */
  domain: string;
}

// ============================================
// ③ 实训校验层（Training Validator）
// ============================================

/**
 * 校验错误
 */
export interface PTC_ValidationError {
  /** 规则编号 */
  ruleId: string;
  /** 错误描述 */
  message: string;
  /** 涉及的字段/元素 */
  target: string;
  /** 自动修正方式 */
  fix?: string;
  /** 是否已自动修正 */
  fixed?: boolean;
}

/**
 * 校验结果
 */
export interface PTC_ValidationResult {
  /** 是否通过 */
  passed: boolean;
  /** 校验分数（0-100） */
  score: number;
  /** 错误列表 */
  errors: PTC_ValidationError[];
  /** 修正次数 */
  fixRounds: number;
}

/**
 * 校验通过的场景数据（带校验元信息）
 */
export interface PTC_ValidatedScene extends PTC_RawScene {
  /** 校验结果 */
  _validation: PTC_ValidationResult;
}

// ============================================
// ④ 运行适配层（Runtime Adapter）
// ============================================

/**
 * 材料解锁规则
 */
export interface PTC_UnlockRule {
  /** 材料ID */
  materialId: string;
  /** 材料标题 */
  materialTitle: string;
  /** 解锁类型 */
  unlockType: 'auto' | 'dialogue_keyword' | 'npc_deliver' | 'task_complete';
  /** 解锁条件描述 */
  condition: string;
  /** 触发关键词（dialogue_keyword 类型） */
  keywords?: string[];
  /** 持有该材料的 NPC ID（npc_deliver 类型） */
  npcId?: string;
  /** NPC 交付台词 */
  deliveryDialogue?: string;
  /** 解锁后是否自动通知学生 */
  notifyStudent: boolean;
}

/**
 * 任务进度监听
 */
export interface PTC_ProgressMonitor {
  /** 任务 ID */
  taskId: string;
  /** 任务标题 */
  taskTitle: string;
  /** 进度指标列表 */
  indicators: Array<{
    name: string;
    type: 'material' | 'score' | 'dialogue' | 'condition';
    target: number | string | boolean;
    current?: number | string | boolean;
    achieved?: boolean;
  }>;
  /** 整体进度百分比 */
  progressPercent: number;
  /** 是否可判定完成 */
  canJudge: boolean;
}

/**
 * 判分引擎规则
 */
export interface PTC_ScoringEngine {
  /** 总分 */
  totalScore: number;
  /** 及格分 */
  passingScore: number;
  /** 得分规则列表 */
  scoreRules: Array<{
    ruleId: string;
    description: string;
    condition: string;
    score: number;
    type: 'add' | 'subtract';
    autoJudge: boolean;  // 是否可自动判定
  }>;
  /** 过关判定逻辑 */
  passLogic: 'all_pass' | 'score_threshold' | 'custom';
  /** 自定义判定描述（当 passLogic 为 custom） */
  customLogic?: string;
}

/**
 * NPC 对话系统提示词配置
 */
export interface PTC_NPCDialogueConfig {
  /** NPC ID */
  npcId: string;
  /** NPC 名称 */
  npcName: string;
  /** 完整系统提示词 */
  systemPrompt: string;
  /** 性格约束 */
  personalityConstraints: string[];
  /** 材料交付话术映射 */
  materialDeliveryDialogues: Record<string, string>;
  /** 知识边界（知道什么/不知道什么） */
  knowledgeBoundary: {
    knows: string[];
    doesNotKnow: string[];
  };
}

/**
 * 运行适配层输出（实训运行时配置）
 */
export interface PTC_RuntimeConfig {
  /** NPC 对话提示词配置 */
  npcDialogueConfigs: PTC_NPCDialogueConfig[];
  /** 材料解锁规则 */
  materialUnlockRules: PTC_UnlockRule[];
  /** 任务进度监听 */
  taskProgressMonitors: PTC_ProgressMonitor[];
  /** 判分引擎规则 */
  scoringEngine: PTC_ScoringEngine;
  /** 学生提示词 */
  studentPrompt: string;
  /** 开场介绍配置 */
  introductionConfig: {
    basicMaterials: string[];    // 开场发放的材料 ID
    initialNPCDialogues: Array<{
      npcId: string;
      dialogue: string;
    }>;
  };
}

// ============================================
// ⑤ 持久化 & 输出层
// ============================================

/**
 * 图片生成结果
 */
export interface PTC_ImageResult {
  /** 图片类型 */
  type: 'cover' | 'venue' | 'portrait';
  /** 关联 ID（portrait 类型为 NPC ID） */
  refId?: string;
  /** 图片 URL */
  url: string;
  /** OSS Key */
  ossKey?: string;
  /** 是否使用占位图 */
  isPlaceholder: boolean;
}

/**
 * PTC 完整实训包（输出物）
 */
export interface PTC_TrainingPackage {
  /** 场景 ID */
  scenarioId: string;
  /** 校验通过的场景数据 */
  validatedScene: PTC_ValidatedScene;
  /** 运行时配置 */
  runtimeConfig: PTC_RuntimeConfig;
  /** 图片结果 */
  images: PTC_ImageResult[];
  /** 所有图片是否生成成功（非占位图） */
  allImagesReady: boolean;
  /** 生成元数据 */
  meta: {
    generationTime: number;
    generationMode: 'ai' | 'rule';
    validationScore: number;
    fixRounds: number;
  };
}

// ============================================
// 生成请求/响应
// ============================================

/**
 * PTC 生成请求
 */
export interface PTC_GenerateRequest {
  /** 教师输入 */
  userInput: string;
  /** 学生角色（可选） */
  userRole?: string;
  /** 专业标签（可选） */
  majorTag?: string;
  majorTagId?: string;
  majorTagName?: string;
  majorTagPath?: string;
  /** 任务数量（默认4） */
  taskCount?: number;
  /** 自定义请求头 */
  customHeaders?: Record<string, string>;
}

/**
 * PTC 生成响应
 */
export interface PTC_GenerateResponse {
  success: boolean;
  data?: PTC_TrainingPackage;
  error?: {
    code: string;
    message: string;
    retryable: boolean;
  };
}
