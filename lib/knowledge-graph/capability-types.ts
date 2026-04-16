/**
 * 知识图谱引擎 - 能力边界扩展
 * 
 * 这是对现有知识图谱的扩展，新增：
 * 1. 工具能力边界定义（能做什么/不能做什么）
 * 2. 角色能力边界定义（能要求什么）
 * 3. 评价维度和行为映射
 * 
 * 整合策略：
 * - 保留现有的 knowledge_entities 和 knowledge_relations 表
 * - 新增 tool_capability_boundaries 表
 * - 新增 character_capability_boundaries 表
 * - 新增 evaluation_dimensions 和 behavior_mappings 表
 */

// ============================================================
// 类型扩展
// ============================================================

/**
 * 角色可提出的请求定义
 * 用于约束 NPC 只能提出学生有对应工具能完成的请求
 */
export interface CharacterRequestDefinition {
  id: string;
  
  // 请求描述
  description: string;
  
  // 学生需要的工具 ID
  requiresStudentToolId: string | string[];
  
  // 学生需要的技能（可选）
  requiresStudentSkill?: string;
  
  // 是否有效（学生有对应工具时为 true）
  isValid: boolean;
}

/**
 * 工具能力边界（核心新增）
 */
export interface ToolCapabilityBoundary {
  id: string;
  toolId: string;           // 关联到场景中的工具
  scenarioId: string;       // 所属场景
  
  // 能力边界（核心！）
  capabilities: {
    canDo: string[];        // 能做什么
    cannotDo: string[];     // 不能做什么
  };
  
  // 使用前提
  prerequisites: string[];
  
  // 关联的知识
  relatedKnowledgeIds: string[];
  
  createdAt: Date;
}

/**
 * 角色能力边界（核心新增）
 */
export interface CharacterCapabilityBoundary {
  id: string;
  characterId: string;      // 关联到场景中的角色
  scenarioId: string;       // 所属场景
  
  // 知识专长
  expertiseAreaIds: string[];
  
  // 可用工具
  availableToolIds: string[];
  
  // 可提出的请求（必须学生有对应工具！）
  canRequest: Array<{
    id: string;
    description: string;
    requiresStudentToolId: string;
    isValid: boolean;
  }>;
  
  // 能给予的帮助
  canProvide: string[];
  
  createdAt: Date;
}

/**
 * 评价维度
 */
export interface EvaluationDimensionV2 {
  id: string;
  name: string;
  description: string;
  weight: number;
  
  // 可观察行为
  observableBehaviors: string[];
  
  // 证据来源
  evidenceSources: Array<{
    type: 'dialogue' | 'tool_usage' | 'choice' | 'task_completion';
    description: string;
  }>;
  
  // 关联的知识/技能
  relatedKnowledgeIds: string[];
  relatedSkillIds: string[];
  
  createdAt: Date;
}

/**
 * 行为评价映射
 */
export interface BehaviorEvaluationMapping {
  id: string;
  
  // 行为定义
  behaviorType: 'dialogue' | 'tool_usage' | 'choice' | 'task_completion';
  behaviorPattern: string;
  
  // 映射到评价维度
  dimensionId: string;
  
  // 分数影响
  scoreImpact: number;
  
  // 证据描述
  evidenceDescription: string;
  
  createdAt: Date;
}

/**
 * 学生行为记录
 */
export interface StudentBehaviorRecord {
  id: string;
  studentId: string;
  scenarioId: string;
  
  // 行为类型
  behaviorType: 'dialogue' | 'tool_usage' | 'choice' | 'task_completion';
  
  // 行为内容
  content: string;
  
  // 元数据
  metadata: Record<string, unknown>;
  
  // 时间戳
  timestamp: Date;
  
  // 是否已评价
  evaluated: boolean;
}

/**
 * 评价结果
 */
export interface EvaluationResultV2 {
  id: string;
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
    relatedKnowledgeIds?: string[];
  }>;
  
  // 建议
  recommendations: string[];
  
  evaluatedAt: Date;
}

// ============================================================
// 场景创建时的扩展数据
// ============================================================

/**
 * 场景创建时的能力边界数据
 */
export interface ScenarioCapabilityData {
  scenarioId: string;
  
  // 工具能力边界
  toolCapabilities: ToolCapabilityBoundary[];
  
  // 角色能力边界
  characterCapabilities: CharacterCapabilityBoundary[];
  
  // 评价维度
  evaluationDimensions: string[];  // 使用预定义的维度 ID
}

/**
 * NPC 对话生成时的能力验证结果
 */
export interface NPCRequestValidation {
  isValid: boolean;
  reason: string;
  suggestion?: string;
}
