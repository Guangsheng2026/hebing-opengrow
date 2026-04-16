/**
 * 知识图谱引擎 - 类型定义
 * 
 * 设计理念：
 * - 支持层次结构：专业 → 课程 → 知识点 → 技能点
 * - 支持多类型实体：概念、原理、方法、工具、应用等
 * - 支持多类型关系：前置、包含、相关、应用等
 */

// ==================== 实体类型 ====================

/**
 * 知识实体类型
 */
export type KnowledgeEntityType =
  | 'major'        // 专业
  | 'course'       // 课程
  | 'knowledge'    // 知识点
  | 'skill'        // 技能点
  | 'concept'      // 概念
  | 'principle'    // 原理
  | 'method'       // 方法
  | 'tool'         // 工具
  | 'application'  // 应用场景
  | 'problem'      // 问题/难点
  | 'resource';    // 学习资源

/**
 * 知识关系类型
 */
export type KnowledgeRelationType =
  | 'prerequisite'   // 前置关系：A 是 B 的前置知识
  | 'contains'       // 包含关系：A 包含 B
  | 'related'        // 相关关系：A 与 B 相关
  | 'applies'        // 应用关系：A 应用于 B
  | 'derives'        // 推导关系：A 推导出 B
  | 'supports'       // 支撑关系：A 支撑 B
  | 'contradicts'    // 对立关系：A 与 B 对立
  | 'extends'        // 扩展关系：A 扩展 B
  | 'references';    // 引用关系：A 引用 B

// ==================== 实体定义 ====================

/**
 * 知识实体基础接口
 */
export interface KnowledgeEntityBase {
  id: string;
  type: KnowledgeEntityType;
  name: string;
  description?: string;
  parentId?: string;          // 父实体ID（支持层次结构）
  tags?: string[];            // 标签
  level?: number;             // 难度级别 (1-5)
  importance?: number;        // 重要性 (1-5)
  metadata?: Record<string, unknown>;  // 扩展属性
  createdAt: Date;
  updatedAt: Date;
}

// ==================== 角色关系定义 ====================

/**
 * 角色关系类型（用于 NPC 之间的关系）
 */
export type CharacterRelationType =
  | 'mentor'        // 导师关系：A 是 B 的导师
  | 'mentee'        // 学徒关系：A 是 B 的学徒
  | 'colleague'     // 同事关系：A 和 B 是同事
  | 'supervisor'    // 上级关系：A 是 B 的上级
  | 'subordinate'   // 下级关系：A 是 B 的下级
  | 'client'        // 客户关系：A 是 B 的客户
  | 'collaborator'  // 协作关系：A 和 B 协作
  | 'friend'        // 朋友关系
  | 'rival'         // 竞争关系
  | 'family';       // 家人关系

/**
 * 角色关系
 */
export interface CharacterRelation {
  id: string;
  sourceCharacterId: string;  // 角色 A
  targetCharacterId: string;  // 角色 B
  type: CharacterRelationType;
  description?: string;       // 关系描述
  scenarioId?: string;        // 所属场景ID（可选）
  metadata?: Record<string, unknown>;
  createdAt: Date;
  
  // 关联角色信息（查询时填充）
  sourceCharacter?: { id: string; name: string; role: string };
  targetCharacter?: { id: string; name: string; role: string };
}

/**
 * 知识实体（完整版，包含关联信息）
 */
export interface KnowledgeEntity extends KnowledgeEntityBase {
  // 父实体信息（查询时填充）
  parent?: KnowledgeEntity;
  // 子实体列表
  children?: KnowledgeEntity[];
  // 入边关系（指向此实体的关系）
  incomingRelations?: KnowledgeRelation[];
  // 出边关系（从此实体出发的关系）
  outgoingRelations?: KnowledgeRelation[];
  // 关联的教材
  textbooks?: EntityTextbookLink[];
  // 关联的章节
  chapters?: EntityChapterLink[];
  // 关联的实训场景
  scenarios?: EntityScenarioLink[];
}

/**
 * 知识关系
 */
export interface KnowledgeRelation {
  id: string;
  sourceId: string;
  targetId: string;
  type: KnowledgeRelationType;
  weight?: number;            // 关系权重 (0-1)
  description?: string;       // 关系描述
  evidence?: string;          // 关系依据/来源
  metadata?: Record<string, unknown>;
  createdAt: Date;
  
  // 关联实体（查询时填充）
  source?: KnowledgeEntity;
  target?: KnowledgeEntity;
}

// ==================== 实体关联 ====================

/**
 * 实体-教材关联
 */
export interface EntityTextbookLink {
  entityId: string;
  textbookId: string;
  relevance?: number;         // 相关度 (0-1)
  role?: 'primary' | 'secondary' | 'reference';  // 角色
}

/**
 * 实体-章节关联
 */
export interface EntityChapterLink {
  entityId: string;
  chapterId: string;
  relevance?: number;
  position?: string;          // 在章节中的位置
}

/**
 * 实体-实训场景关联
 */
export interface EntityScenarioLink {
  entityId: string;
  scenarioId: string;
  role?: 'objective' | 'context' | 'skill';  // 在场景中的角色
  relevance?: number;
}

// ==================== 查询相关 ====================

/**
 * 实体查询过滤器
 */
export interface EntityQueryFilter {
  type?: KnowledgeEntityType | KnowledgeEntityType[];
  parentId?: string;
  nameContains?: string;
  tags?: string[];
  levelRange?: [number, number];
  importanceRange?: [number, number];
  limit?: number;
  offset?: number;
}

/**
 * 关系查询过滤器
 */
export interface RelationQueryFilter {
  sourceId?: string;
  targetId?: string;
  type?: KnowledgeRelationType | KnowledgeRelationType[];
  minWeight?: number;
  limit?: number;
  offset?: number;
}

/**
 * 知识路径（用于前置知识链）
 */
export interface KnowledgePath {
  entities: KnowledgeEntity[];
  relations: KnowledgeRelation[];
  totalDistance: number;      // 路径总距离（权重之和）
}

/**
 * 知识子图
 */
export interface KnowledgeSubgraph {
  entities: KnowledgeEntity[];
  relations: KnowledgeRelation[];
  centerEntityId?: string;    // 中心实体ID
  depth?: number;             // 深度
}

// ==================== NPC对话上下文 ====================

/**
 * NPC 对话上下文
 * 用于为 NPC 提供知识背景
 */
export interface NPCDialogueContext {
  // 当前场景关联的知识实体
  relevantEntities: KnowledgeEntity[];
  // 前置知识链
  prerequisiteChain: KnowledgeEntity[];
  // 相关技能点
  relatedSkills: KnowledgeEntity[];
  // 可用工具/方法
  availableTools: KnowledgeEntity[];
  // 可能遇到的问题/难点
  potentialProblems: KnowledgeEntity[];
  // 学习资源推荐
  recommendedResources: KnowledgeEntity[];
}

/**
 * NPC 角色与知识图谱的关联配置
 */
export interface NPCKnowledgeConfig {
  id?: string;
  roleId: string;
  scenarioId?: string;         // 场景ID（可选，如果角色是场景特定的）
  // 角色专长的知识领域
  expertiseAreas: string[];   // 知识实体ID列表
  // 角色可以讨论的话题
  discussableTopics: string[];
  // 角色可以使用的工具
  usableTools: string[];
  // 角色可以解答的问题类型
  answerableQuestions: KnowledgeEntityType[];
}

// ==================== 工具生成上下文 ====================

/**
 * 工具生成上下文
 * 用于根据知识图谱生成实训工具
 */
export interface ToolGenerationContext {
  // 场景关联的知识实体
  scenarioEntities: KnowledgeEntity[];
  // 任务需要的技能
  requiredSkills: KnowledgeEntity[];
  // 可参考的方法
  availableMethods: KnowledgeEntity[];
  // 相关工具
  relatedTools: KnowledgeEntity[];
  // 应用场景
  applicationScenarios: KnowledgeEntity[];
}

// ==================== 图谱可视化 ====================

/**
 * 图谱可视化节点
 */
export interface GraphVisualizationNode {
  id: string;
  label: string;
  type: KnowledgeEntityType;
  level?: number;
  importance?: number;
  parentId?: string;
  // 可视化属性
  size?: number;
  color?: string;
  x?: number;
  y?: number;
}

/**
 * 图谱可视化边
 */
export interface GraphVisualizationEdge {
  id: string;
  source: string;
  target: string;
  type: KnowledgeRelationType;
  label?: string;
  weight?: number;
  // 可视化属性
  color?: string;
  width?: number;
}

/**
 * 图谱可视化数据
 */
export interface GraphVisualizationData {
  nodes: GraphVisualizationNode[];
  edges: GraphVisualizationEdge[];
}

// ==================== 导入导出 ====================

/**
 * 知识图谱导出格式
 */
export interface KnowledgeGraphExport {
  version: string;
  exportedAt: Date;
  entities: KnowledgeEntityBase[];
  relations: Omit<KnowledgeRelation, 'source' | 'target'>[];
  // 关联信息
  textbookLinks?: EntityTextbookLink[];
  chapterLinks?: EntityChapterLink[];
  scenarioLinks?: EntityScenarioLink[];
}

/**
 * 知识图谱导入结果
 */
export interface KnowledgeGraphImportResult {
  success: boolean;
  importedEntities: number;
  importedRelations: number;
  errors: Array<{
    row: number;
    message: string;
  }>;
}
