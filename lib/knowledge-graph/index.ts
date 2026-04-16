/**
 * 知识图谱引擎 - 入口文件
 */

// 类型导出
export * from './types';

// 能力边界类型导出（新增）
export * from './capability-types';

// 数据库 Schema 导出
export * from './schema';

// 服务导出
export {
  KnowledgeGraphService,
  default as knowledgeGraphService,
  // 实体操作
  createEntity,
  createEntities,
  getEntity,
  queryEntities,
  updateEntity,
  deleteEntity,
  // 关系操作
  createRelation,
  createRelations,
  queryRelations,
  deleteRelation,
  // 复杂查询
  getEntityWithRelations,
  getPrerequisiteChain,
  getSubgraph,
  getNPCDialogueContext,
  getToolGenerationContext,
  // 可视化
  getGraphVisualizationData,
  // 导入导出
  exportKnowledgeGraph,
  importKnowledgeGraph,
  // NPC 配置
  upsertNPCKnowledgeConfig,
  getNPCKnowledgeConfig,
  // 角色关系
  createCharacterRelation,
  queryCharacterRelations,
  getCharacterRelationNetwork,
} from './knowledge-graph-service';

// 能力边界服务导出（新增）
export {
  ToolCapabilityService,
  CharacterCapabilityService,
  toolCapabilityService,
  characterCapabilityService,
} from './capability-service';

// 能力边界生成器导出（新增）
export {
  CapabilityBoundaryGenerator,
  createCapabilityBoundaryGenerator,
  type GeneratedToolCapability,
  type GeneratedCharacterCapability,
  type CapabilityGenerationRequest,
  type CapabilityGenerationResult,
} from './capability-generator';

// 实训系统集成导出
export {
  TrainingKnowledgeIntegration,
  default as trainingKnowledgeIntegration,
  createKnowledgeFromScenario,
  generateEnhancedNPCPrompt,
  generateEnhancedToolPrompt,
} from './training-integration';
