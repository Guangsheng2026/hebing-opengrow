/**
 * 提示词系统导出
 */

// 模板定义
export {
  PROMPT_TEMPLATES,
  SCENARIO_DESIGNER_TEMPLATE,
  NPC_ROLE_TEMPLATE,
  TASK_EVALUATION_TEMPLATE,
  FULL_EVALUATION_TEMPLATE,
  DIALOGUE_SCHEDULER_TEMPLATE,
  NARRATOR_TEMPLATE,
  renderPromptTemplate,
  getRequiredVariables,
  validateTemplateVariables,
  type PromptTemplateId,
} from './templates';

// 动态提示词生成器
export {
  buildScenarioDesignerPrompt,
  buildNPCPrompt,
  buildTaskEvaluationPrompt,
  buildFullEvaluationPrompt,
  buildDialogueSchedulerPrompt,
  buildNarratorPrompt,
  type ScenarioDesignerPromptParams,
  type NPCPromptParams,
  type TaskEvaluationPromptParams,
  type FullEvaluationPromptParams,
  type DialogueSchedulerPromptParams,
  type NarratorPromptParams,
  type NarratorTriggerType,
} from './prompt-builder';
