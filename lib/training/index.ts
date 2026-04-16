/**
 * 实训系统模块导出
 * 
 * 整合知识边界、视野隔离、世界状态三大 NPC 约束系统
 */

// 类型导出
export * from './types';
export * from './rgc-types';

// 知识边界系统
export {
  buildNPCKnowledgeBoundary,
  injectKnowledgeBoundaryToPrompt,
  validateNPCResponse,
  type NPCKnowledgeBoundary,
  type KnowledgeValidationResult,
} from './knowledge-boundary';

// 对话视野隔离系统
export {
  buildNPCDialogueHistory,
  getVisibleDialoguesForNPC,
  canNPCSeeDialogue,
  getVisionBlindSpotHint,
  markDialoguePrivacy,
  type DialoguePrivacy,
  type DialogueVisibility,
  type NPCVisionContext,
} from './dialogue-visibility';

// 世界状态管理系统
export {
  initializeWorldState,
  updateWorldStateFromDialogue,
  setPlotFlag,
  checkPlotFlag,
  updateRelationship,
  getNPCObservableFacts,
  getCharacterWorldSnapshot,
  serializeWorldState,
  deserializeWorldState,
  summarizeStateChanges,
  type WorldState,
  type CharacterWorldState,
  type ItemState,
  type WorldEvent,
} from './world-state';

// NPC 约束引擎（集成层）
export {
  buildConstrainedNPCPrompt,
  verifyNPCResponse,
  getOrCreateWorldState,
  updateWorldState,
  getWorldStateSummary,
  type NPCConstraintContext,
} from './npc-constraint-engine';

// 任务状态机与判定系统
export {
  createTaskStateMachine,
  createTaskJudge,
  judgeAndTransition,
  type TaskTransitionEvent,
  type TaskJudgmentResult,
  type TaskJudgmentContext,
  type TaskTransitionType,
} from './task-state-machine';

// ============================================
// RGC 驱动的场景生成系统
// ============================================

// 需求分析
export {
  demandAnalyzer,
  analyzeDemand,
  type DemandAnalysisInput,
  type DemandAnalysisResult,
  type ParsedIntent,
} from './demand-analyzer';

// RGC 约束生成
export {
  rgcConstraintBuilder,
  buildRGCText,
  type RGCCConstraintResult,
} from './rgc-constraint-builder';

// 世界书生成
export {
  worldbookGenerator,
  generateWorldbook,
  type Worldbook,
  type WorldbookMeta,
  type SceneFacts,
  type CharacterDefinition,
  type InteractionRules,
  type KnowledgeNode,
} from './worldbook-generator';

// 任务生成
export {
  taskGenerator,
  generateTasks,
  OBE_DIMENSIONS,
  type OBEDimension,
  type TaskOBEMapping,
  type TaskGenerationConfig,
} from './task-generator';

// RGC 场景生成器（入口）
export {
  rgcScenarioGenerator,
  generateRGCScenario,
  type RGCScenarioGenerateRequest,
  type RGCScenarioGenerateResult,
} from './rgc-scenario-generator';

// 简化版场景生成器（1 次 LLM + 规则引擎兜底，推荐使用）
export {
  generateSimpleScenario,
  type SimpleScenarioRequest,
  type SimpleScenarioResult,
} from './simple-scenario-generator';

// RGC 角色转换服务
export {
  transformCharacter,
  transformCharacters,
  transformRGCScenario,
  type CharacterTransformConfig,
} from './character-transformer';

