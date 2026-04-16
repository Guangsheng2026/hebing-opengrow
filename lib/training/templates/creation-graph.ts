/**
 * 实训模板解析 Graph - 已弃用
 * 
 * 该文件已被 creation-workflow-v2.ts 替代
 * 保留此文件仅用于兼容性
 */

import { createCreationWorkflow, TrainingCreationWorkflow } from './creation-workflow-v2';

export {
  createCreationWorkflow,
  TrainingCreationWorkflow,
};

// 兼容性导出
export function createTemplateResolverGraph() {
  console.warn('createTemplateResolverGraph is deprecated, use createCreationWorkflow instead');
  return null;
}
