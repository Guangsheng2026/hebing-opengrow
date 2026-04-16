/**
 * 知识图谱引擎 V2 - 类型定义
 * 
 * 设计理念：
 * 知识图谱是实训世界的"操作系统内核"，定义了：
 * 1. 领域知识体系 - 场景涉及的专业知识
 * 2. 能力工具边界 - 可用的技能和工具，以及它们能做什么/不能做什么
 * 3. 角色能力边界 - 每个角色能做什么、能要求什么
 * 4. 评价标准体系 - 如何从学生行为推断能力水平
 */

// ============================================================
// 第一层：领域知识层
// ============================================================

/**
 * 知识实体类型
 */
export type KnowledgeType = 
  | 'concept'      // 概念
  | 'principle'    // 原理
  | 'method'       // 方法
  | 'fact'         // 事实
  | 'rule';        // 规则

/**
 * 知识实体
 */
export interface KnowledgeEntity {
  id: string;
  name: string;
  type: KnowledgeType;
  description: string;
  
  // 层级结构
  domainId: string;          // 所属领域
  parentId?: string;         // 父知识点
  
  // 难度和重要性
  difficulty: 1 | 2 | 3 | 4 | 5;
  importance: 1 | 2 | 3 | 4 | 5;
  
  // 前置知识
  prerequisites: string[];   // 前置知识点 ID
  
  // 标签
  tags: string[];
  
  // 元数据
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * 知识领域
 */
export interface KnowledgeDomain {
  id: string;
  name: string;
  description: string;
  parentDomainId?: string;
  
  // 包含的知识点
  knowledgeIds: string[];
  
  createdAt: Date;
  updatedAt: Date;
}

/**
 * 知识关系类型
 */
export type KnowledgeRelationType = 
  | 'prerequisite'   // 前置关系
  | 'contains'       // 包含关系
  | 'related'        // 相关关系
  | 'applies'        // 应用关系
  | 'derives';       // 推导关系

/**
 * 知识关系
 */
export interface KnowledgeRelation {
  id: string;
  sourceId: string;
  targetId: string;
  type: KnowledgeRelationType;
  weight: number;  // 0-1
  description?: string;
}

// ============================================================
// 第二层：能力工具层（核心！）
// ============================================================

/**
 * 技能定义
 */
export interface SkillDefinition {
  id: string;
  name: string;
  description: string;
  
  // 关联的知识
  relatedKnowledge: string[];
  
  // 可观察行为（如何判断学生具备这个技能）
  observableBehaviors: string[];
  
  // 难度
  difficulty: 1 | 2 | 3 | 4 | 5;
  
  // 所属领域
  domainIds: string[];
  
  createdAt: Date;
  updatedAt: Date;
}

/**
 * 工具类型
 */
export type ToolType = 
  | 'reference'      // 参考类：文档查看器、知识库
  | 'manipulation'   // 操作类：代码编辑器、支付系统
  | 'communication'  // 通信类：邮件、聊天工具
  | 'analysis'       // 分析类：日志分析器、数据面板
  | 'creation';      // 创建类：文档编辑器、设计工具

/**
 * 工具能力边界（核心概念！）
 */
export interface ToolCapabilityBoundary {
  canDo: string[];      // 能做什么
  cannotDo: string[];   // 不能做什么
}

/**
 * 工具使用前提
 */
export interface ToolPrerequisite {
  type: 'data' | 'permission' | 'knowledge' | 'tool';
  description: string;
  requiredId?: string;  // 关联的数据/权限/知识/工具 ID
}

/**
 * 工具定义
 */
export interface ToolDefinition {
  id: string;
  name: string;
  type: ToolType;
  description: string;
  
  // 能力边界（关键！）
  capabilities: ToolCapabilityBoundary;
  
  // 使用前提
  prerequisites: ToolPrerequisite[];
  
  // 输出
  outputs: string[];
  
  // 关联的知识和技能
  relatedKnowledge: string[];
  relatedSkills: string[];
  
  // UI 渲染提示
  renderHint?: {
    icon?: string;
    color?: string;
    layout?: string;
  };
  
  createdAt: Date;
  updatedAt: Date;
}

// ============================================================
// 第三层：角色能力边界层
// ============================================================

/**
 * 角色类型
 */
export type CharacterRoleType = 
  | 'mentor'         // 导师
  | 'supervisor'     // 上级
  | 'colleague'      // 同事
  | 'stakeholder'    // 利益相关者（客户、用户等）
  | 'expert'         // 专家
  | 'assistant';     // 助手

/**
 * 角色可提出的请求
 */
export interface CharacterRequest {
  id: string;
  description: string;            // 请求描述
  requiresStudentTool: string;    // 学生需要的工具 ID
  requiresStudentSkill?: string;  // 学生需要的技能 ID（可选）
  isValid: boolean;               // 是否有效（学生有对应工具才能提出）
}

/**
 * 角色能力边界
 */
export interface CharacterCapabilityBoundary {
  id: string;
  characterId: string;
  scenarioId?: string;  // 场景特定的能力边界
  
  // 角色基本信息
  characterName: string;
  characterRole: CharacterRoleType;
  
  // 知识专长（能讨论什么）
  expertiseAreas: string[];   // 知识点 ID 列表
  
  // 可用工具（能操作什么）
  availableTools: string[];   // 工具 ID 列表
  
  // 可提出的请求（必须学生有对应工具能完成！）
  canRequest: CharacterRequest[];
  
  // 能给予的帮助
  canProvide: string[];
  
  // 性格特征
  personality?: string;
  
  // 背景故事
  background?: string;
  
  createdAt: Date;
  updatedAt: Date;
}

/**
 * 角色关系类型
 */
export type CharacterRelationType = 
  | 'mentor'        // 导师关系
  | 'supervisor'    // 上级关系
  | 'colleague'     // 同事关系
  | 'client'        // 客户关系
  | 'collaborator'  // 协作关系
  | 'friend'        // 朋友关系
  | 'rival';        // 竞争关系

/**
 * 角色关系
 */
export interface CharacterRelation {
  id: string;
  sourceCharacterId: string;
  targetCharacterId: string;
  type: CharacterRelationType;
  description?: string;
  scenarioId?: string;
}

// ============================================================
// 第四层：任务需求映射层
// ============================================================

/**
 * 子任务定义
 */
export interface SubTaskDefinition {
  id: string;
  name: string;
  description: string;
  
  // 所需工具
  requiredTools: string[];
  
  // 所需技能
  requiredSkills: string[];
  
  // 所需知识
  requiredKnowledge: string[];
  
  // 预计时间（分钟）
  estimatedTime?: number;
  
  // 完成条件
  completionCriteria: string[];
}

/**
 * 任务阻碍因素
 */
export interface TaskObstacle {
  id: string;
  description: string;
  missingTool?: string;      // 缺少的工具
  missingKnowledge?: string; // 缺少的知识
  suggestedWorkaround?: string; // 建议的绕过方式
}

/**
 * 任务需求定义
 */
export interface TaskRequirements {
  id: string;
  taskId: string;
  
  // 所需知识
  requiredKnowledge: string[];
  
  // 所需技能
  requiredSkills: string[];
  
  // 必需工具（关键！没有这些工具，任务无法完成）
  requiredTools: string[];
  
  // 可选工具（有帮助但非必需）
  optionalTools: string[];
  
  // 子任务分解
  subTasks: SubTaskDefinition[];
  
  // 可能的阻碍因素
  obstacles: TaskObstacle[];
  
  // 与其他任务的依赖关系
  dependsOn: string[];  // 依赖的任务 ID
  
  createdAt: Date;
  updatedAt: Date;
}

// ============================================================
// 第五层：评价标准层
// ============================================================

/**
 * 证据来源类型
 */
export type EvidenceSourceType = 
  | 'dialogue'       // 对话内容
  | 'tool_usage'     // 工具使用
  | 'choice'         // 选择决策
  | 'time'           // 时间表现
  | 'task_result';   // 任务结果

/**
 * 证据来源
 */
export interface EvidenceSource {
  type: EvidenceSourceType;
  description: string;
  extractionMethod: string;  // 如何提取证据
}

/**
 * 评分标准
 */
export interface ScoringCriteria {
  score: number;       // 分数
  description: string; // 描述
  indicators: string[]; // 指标
}

/**
 * 评价维度
 */
export interface EvaluationDimension {
  id: string;
  name: string;
  description: string;
  weight: number;  // 权重 0-100
  
  // 可观察行为
  observableBehaviors: string[];
  
  // 证据来源
  evidenceSources: EvidenceSource[];
  
  // 评分标准
  scoringCriteria: ScoringCriteria[];
  
  // 关联的知识/技能
  relatedKnowledge: string[];
  relatedSkills: string[];
  
  createdAt: Date;
  updatedAt: Date;
}

/**
 * 行为评价映射
 */
export interface BehaviorEvaluationMapping {
  id: string;
  
  // 行为定义
  behaviorType: 'dialogue' | 'tool_usage' | 'choice' | 'task_completion';
  behaviorPattern: string;  // 行为模式（可以是正则或关键词）
  
  // 映射到评价维度
  dimensionId: string;
  
  // 分数影响
  scoreImpact: number;  // -10 到 +10
  
  // 证据描述
  evidenceDescription: string;
  
  // 触发条件
  triggerConditions?: string[];
}

// ============================================================
// 实训场景实例
// ============================================================

/**
 * 实训场景定义
 */
export interface TrainingScenarioDefinition {
  id: string;
  title: string;
  description: string;
  
  // 场景类型
  scenarioType: string;  // 如：软件开发、客户服务、项目管理等
  
  // 所属领域
  domainIds: string[];
  
  // 涉及的知识切片
  knowledgeSlice: string[];
  
  // 可用工具集合
  availableTools: string[];
  
  // 角色列表及其能力边界
  characters: string[] | CharacterCapabilityBoundary[];  // 支持 ID 数组或完整对象
  
  // 任务列表
  tasks: string[] | TaskRequirements[];  // 支持 ID 数组或完整对象
  
  // 评价标准
  evaluationDimensions: string[];  // 评价维度 ID
  
  // 场景配置
  config: {
    duration?: number;       // 预计时长（分钟）
    difficulty?: 1 | 2 | 3 | 4 | 5;
    passingScore?: number;   // 及格分数
  };
  
  createdAt: Date;
  updatedAt: Date;
}

/**
 * 场景生成请求
 */
export interface ScenarioGenerationRequest {
  // 主题描述
  topic: string;
  description?: string;
  
  // 约束条件
  constraints?: {
    domainIds?: string[];       // 限制领域
    toolIds?: string[];         // 指定可用工具
    difficulty?: 1 | 2 | 3 | 4 | 5;
    duration?: number;
  };
  
  // 生成选项
  options?: {
    includeEvaluation?: boolean;  // 是否生成评价标准
    taskCount?: number;           // 任务数量
    characterCount?: number;      // 角色数量
  };
}

/**
 * 场景验证结果
 */
export interface ScenarioValidationResult {
  isValid: boolean;
  errors: Array<{
    type: 'missing_tool' | 'invalid_request' | 'incomplete_task' | 'inconsistent_knowledge';
    message: string;
    affectedEntity: string;
  }>;
  warnings: Array<{
    type: 'tool_redundancy' | 'knowledge_gap' | 'difficulty_mismatch';
    message: string;
    suggestion: string;
  }>;
}

// ============================================================
// 运行时上下文
// ============================================================

/**
 * NPC 对话生成上下文
 */
export interface NPCDialogueContext {
  // 场景信息
  scenarioId: string;
  taskId: string;
  
  // 角色信息
  characterId: string;
  characterName: string;
  characterRole: CharacterRoleType;
  
  // 能力边界（约束 NPC 能说什么）
  capabilityBoundary: CharacterCapabilityBoundary;
  
  // 当前任务需求
  taskRequirements: TaskRequirements;
  
  // 学生当前可用的工具
  studentAvailableTools: string[];
  
  // 对话历史
  dialogueHistory: Array<{
    speakerId: string;
    speakerName: string;
    content: string;
    timestamp: Date;
  }>;
  
  // 知识背景
  relevantKnowledge: KnowledgeEntity[];
}

/**
 * 工具内容生成上下文
 */
export interface ToolContentContext {
  toolId: string;
  toolDefinition: ToolDefinition;
  
  // 场景信息
  scenarioId: string;
  taskId?: string;
  
  // 关联的知识
  relatedKnowledge: KnowledgeEntity[];
  
  // 任务需求
  taskRequirements?: TaskRequirements;
  
  // 内容要求
  contentRequirements?: {
    mustInclude?: string[];    // 必须包含的内容
    mustNotInclude?: string[]; // 不能包含的内容
    format?: string;           // 格式要求
  };
}

/**
 * 学生行为评价上下文
 */
export interface StudentEvaluationContext {
  scenarioId: string;
  studentId: string;
  
  // 学生行为记录
  behaviors: Array<{
    type: 'dialogue' | 'tool_usage' | 'choice' | 'task_completion';
    timestamp: Date;
    content: string;
    metadata?: Record<string, unknown>;
  }>;
  
  // 评价维度
  evaluationDimensions: EvaluationDimension[];
  
  // 行为映射规则
  behaviorMappings: BehaviorEvaluationMapping[];
  
  // 知识图谱引用
  knowledgeGraph: {
    knowledge: Map<string, KnowledgeEntity>;
    skills: Map<string, SkillDefinition>;
    tools: Map<string, ToolDefinition>;
  };
}

/**
 * 评价结果
 */
export interface EvaluationResult {
  studentId: string;
  scenarioId: string;
  
  // 各维度得分
  dimensionScores: Array<{
    dimensionId: string;
    dimensionName: string;
    score: number;
    maxScore: number;
    weight: number;
    evidence: Array<{
      behavior: string;
      scoreImpact: number;
      timestamp: Date;
    }>;
  }>;
  
  // 总分
  totalScore: number;
  maxTotalScore: number;
  
  // 优势
  strengths: string[];
  
  // 待改进
  improvements: Array<{
    area: string;
    currentLevel: string;
    suggestion: string;
    relatedKnowledge?: string[];
    relatedSkills?: string[];
  }>;
  
  // 建议
  recommendations: string[];
  
  // 生成时间
  evaluatedAt: Date;
}
