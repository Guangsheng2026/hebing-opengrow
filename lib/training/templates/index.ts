/**
 * 实训模板系统导出
 */

// 变量系统
export {
  resolveVariables,
  getVariableDefinition,
  getRequiredVariables,
  validateVariables,
  VARIABLE_DEFINITIONS,
} from './variables';

export type {
  VariableDefinition,
  VariableSource,
  VariableResolutionContext,
} from './variables';

// 领域知识
export {
  getDomainKnowledge,
  getAllDomains,
  getKnowledgePoints,
  getSkillPoints,
  getCommonNPCRoles,
  getCommonTasks,
  getEvaluationDimensions,
} from './domains';

export type { DomainKnowledge } from './domains';

// 场景模板
export {
  getLocationTemplate,
  inferSceneType,
  generateSceneImagePrompt,
} from './location-templates';

// 道具组件
export {
  recommendPropsForTask,
  getPropComponentTemplate,
  generatePropContent,
} from './prop-components';

export type { PropComponentTemplate } from './prop-components';

// 创作工作流
export {
  createCreationWorkflow,
  TrainingCreationWorkflow,
} from './creation-workflow-v2';

export type {
  CreationRequest,
  CreationProgress,
  CreationResult,
  ProgressCallback,
} from './creation-workflow-v2';
