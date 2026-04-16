/**
 * 成果物验证模块
 * 
 * 参考 OpenMAIC 的 outline fallback 机制，
 * 对生成流程每一步的成果物进行验证，确保质量。
 * 
 * 验证规则：
 * 1. 需求解构：RGC 合规性、角色完整性
 * 2. 世界书：场景事实完整性、角色定义完整性
 * 3. 任务列表：任务数量、内涵数据完整性
 * 
 * 当验证失败时，提供修复建议，而不是直接拒绝。
 */

import { createLogger } from '@/lib/logger';
import type { DemandAnalysisResult } from './demand-analyzer';
import type { Worldbook } from './worldbook-generator';
import type { TrainingTask } from './types';

const log = createLogger('GenerationValidator');

// ============================================
// 验证结果
// ============================================

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  /** 自动修复后的数据（如果可能） */
  fixed?: unknown;
}

export interface ValidationError {
  step: string;
  field: string;
  message: string;
  /** 建议的修复方式 */
  fix?: string;
}

export interface ValidationWarning {
  step: string;
  field: string;
  message: string;
}

// ============================================
// 需求解构验证
// ============================================

export function validateDemandAnalysis(result: DemandAnalysisResult): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];
  
  // 1. RGC 验证
  if (!result.isValid) {
    errors.push({
      step: 'demand-analysis',
      field: 'rgc',
      message: result.errorMsg || 'R/G/C 组合不合规',
      fix: '系统已自动调整为合规组合',
    });
  }
  
  // 2. 学生角色验证
  if (!result.studentRole || result.studentRole === '学员') {
    warnings.push({
      step: 'demand-analysis',
      field: 'studentRole',
      message: '学生角色未明确指定，使用默认值"学员"',
    });
  }
  
  // 3. NPC 角色验证
  if (!result.npcRoles || result.npcRoles.length === 0) {
    errors.push({
      step: 'demand-analysis',
      field: 'npcRoles',
      message: '缺少 NPC 角色，至少需要 1 个',
      fix: '添加默认 NPC 角色',
    });
  }
  
  // 4. 意图解析置信度
  if (result.parsedIntent && result.parsedIntent.confidence < 0.5) {
    warnings.push({
      step: 'demand-analysis',
      field: 'confidence',
      message: `意图解析置信度较低 (${result.parsedIntent.confidence})，可能需要更多上下文`,
    });
  }
  
  // 5. 专业标签验证
  if (!result.majorTag || result.majorTag === '通用') {
    warnings.push({
      step: 'demand-analysis',
      field: 'majorTag',
      message: '专业标签未确定',
    });
  }
  
  const valid = errors.length === 0;
  if (!valid) {
    log.warn('[validateDemandAnalysis] 验证失败', { errors });
  }
  if (warnings.length > 0) {
    log.info('[validateDemandAnalysis] 验证警告', { warnings });
  }
  
  return { valid, errors, warnings };
}

// ============================================
// 世界书验证
// ============================================

export function validateWorldbook(worldbook: Worldbook): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];
  
  // 1. 场景事实验证
  if (!worldbook.sceneFacts?.background) {
    errors.push({
      step: 'worldbook',
      field: 'sceneFacts.background',
      message: '缺少场景背景描述',
      fix: '使用需求描述作为背景',
    });
  }
  
  if (!worldbook.sceneFacts?.location || worldbook.sceneFacts.location === '待定') {
    warnings.push({
      step: 'worldbook',
      field: 'sceneFacts.location',
      message: '场景地点未确定',
    });
  }
  
  // 2. 角色验证
  const studentChar = worldbook.characters?.find(c => c.roleType === 'student');
  if (!studentChar) {
    errors.push({
      step: 'worldbook',
      field: 'characters.student',
      message: '缺少学生角色定义',
      fix: '添加默认学生角色',
    });
  }
  
  const npcChars = worldbook.characters?.filter(c => c.roleType === 'npc') || [];
  if (npcChars.length === 0) {
    errors.push({
      step: 'worldbook',
      field: 'characters.npc',
      message: '缺少 NPC 角色定义',
      fix: '至少添加 1 个 NPC 角色',
    });
  }
  
  // 3. NPC 完整性验证
  for (const npc of npcChars) {
    if (!npc.knowledgeBoundary?.knownFacts?.length && !npc.knowledgeBoundary?.unknownFacts?.length) {
      warnings.push({
        step: 'worldbook',
        field: `characters.${npc.characterId}.knowledgeBoundary`,
        message: `NPC "${npc.characterName}" 缺少知识边界定义`,
      });
    }
    
    if (!npc.goal) {
      warnings.push({
        step: 'worldbook',
        field: `characters.${npc.characterId}.goal`,
        message: `NPC "${npc.characterName}" 缺少核心诉求`,
      });
    }
    
    // ⭐ 性别验证（影响立绘和 TTS）
    if (!npc.gender) {
      warnings.push({
        step: 'worldbook',
        field: `characters.${npc.characterId}.gender`,
        message: `NPC "${npc.characterName}" 缺少性别信息，可能影响立绘和语音合成`,
      });
    }
  }
  
  // 4. 互动规则验证
  if (!worldbook.interactionRules?.forbiddenContent?.length) {
    warnings.push({
      step: 'worldbook',
      field: 'interactionRules.forbiddenContent',
      message: '缺少禁止内容规则',
    });
  }
  
  // 5. 知识图谱验证
  if (!worldbook.knowledgeGraph?.length) {
    warnings.push({
      step: 'worldbook',
      field: 'knowledgeGraph',
      message: '缺少知识图谱定义',
    });
  }
  
  const valid = errors.length === 0;
  if (!valid) {
    log.warn('[validateWorldbook] 验证失败', { errors });
  }
  if (warnings.length > 0) {
    log.info('[validateWorldbook] 验证警告', { warnings });
  }
  
  return { valid, errors, warnings };
}

// ============================================
// 任务列表验证
// ============================================

export function validateTasks(tasks: TrainingTask[]): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];
  
  // 1. 任务数量
  if (!tasks || tasks.length === 0) {
    errors.push({
      step: 'task-generation',
      field: 'tasks',
      message: '任务列表为空',
      fix: '至少生成 1 个任务',
    });
  } else if (tasks.length < 2) {
    warnings.push({
      step: 'task-generation',
      field: 'tasks',
      message: '任务数量过少，建议至少 2 个',
    });
  }
  
  // 2. 逐任务验证
  for (const task of tasks) {
    // 标题验证
    if (!task.title || /核心任务\d|任务\d/.test(task.title)) {
      warnings.push({
        step: 'task-generation',
        field: `tasks.${task.id}.title`,
        message: `任务 "${task.id}" 标题过于通用，建议更具体`,
      });
    }
    
    // 描述验证
    if (!task.description) {
      errors.push({
        step: 'task-generation',
        field: `tasks.${task.id}.description`,
        message: `任务 "${task.id}" 缺少描述`,
      });
    }
    
    // 完成条件验证
    if (!task.completionCriteria) {
      warnings.push({
        step: 'task-generation',
        field: `tasks.${task.id}.completionCriteria`,
        message: `任务 "${task.id}" 缺少完成条件`,
      });
    }
    
    // 评分维度验证
    if (!task.scoringDimensions?.length) {
      warnings.push({
        step: 'task-generation',
        field: `tasks.${task.id}.scoringDimensions`,
        message: `任务 "${task.id}" 缺少评分维度`,
      });
    }
    
    // 成功条件验证
    if (!task.successConditions?.length) {
      warnings.push({
        step: 'task-generation',
        field: `tasks.${task.id}.successConditions`,
        message: `任务 "${task.id}" 缺少成功条件`,
      });
    }
    
    // 内涵数据验证
    if (!task.objective?.immediate) {
      warnings.push({
        step: 'task-generation',
        field: `tasks.${task.id}.objective`,
        message: `任务 "${task.id}" 缺少即时目标`,
      });
    }
    
    if (!task.motivation?.importance) {
      warnings.push({
        step: 'task-generation',
        field: `tasks.${task.id}.motivation`,
        message: `任务 "${task.id}" 缺少动机描述`,
      });
    }
  }
  
  // 3. 第一个任务应为 available
  if (tasks.length > 0 && tasks[0].status !== 'available') {
    warnings.push({
      step: 'task-generation',
      field: 'tasks[0].status',
      message: '第一个任务应为 available 状态',
    });
  }
  
  const valid = errors.length === 0;
  if (!valid) {
    log.warn('[validateTasks] 验证失败', { errors });
  }
  if (warnings.length > 0) {
    log.info('[validateTasks] 验证警告', { warnings });
  }
  
  return { valid, errors, warnings };
}

// ============================================
// 综合验证
// ============================================

export interface FullValidationResult {
  demandAnalysis: ValidationResult;
  worldbook: ValidationResult;
  tasks: ValidationResult;
  overall: {
    valid: boolean;
    totalErrors: number;
    totalWarnings: number;
  };
}

/**
 * 对整个生成流程的成果物进行综合验证
 */
export function validateGenerationResult(
  demandResult: DemandAnalysisResult,
  worldbook: Worldbook,
  tasks: TrainingTask[],
): FullValidationResult {
  const demandValidation = validateDemandAnalysis(demandResult);
  const worldbookValidation = validateWorldbook(worldbook);
  const taskValidation = validateTasks(tasks);
  
  const totalErrors = demandValidation.errors.length + worldbookValidation.errors.length + taskValidation.errors.length;
  const totalWarnings = demandValidation.warnings.length + worldbookValidation.warnings.length + taskValidation.warnings.length;
  
  const overall = {
    valid: totalErrors === 0,
    totalErrors,
    totalWarnings,
  };
  
  log.info('[validateGenerationResult] 综合验证完成', overall);
  
  return {
    demandAnalysis: demandValidation,
    worldbook: worldbookValidation,
    tasks: taskValidation,
    overall,
  };
}
