/**
 * PTC 实训校验层（Training Validator）
 *
 * 核心职责：实训专属硬规则自检，杜绝无效/矛盾内容
 * 不达标 → 自动修正（不是报错终止，而是补全缺失项）
 * 修正次数上限 2 次，超过则用规则引擎兜底
 *
 * 6 大硬规则：
 * 1. 基础材料必须标记开场发放
 * 2. 关键材料必须绑定 NPC
 * 3. 所有材料必有获取话术/条件
 * 4. 任务必须关联材料
 * 5. 过关规则必须量化
 * 6. 三图提示词缺一不可
 */

import { createLogger } from '@/lib/logger';
import type {
  PTC_RawScene,
  PTC_ValidatedScene,
  PTC_ValidationResult,
  PTC_ValidationError,
  PTC_MaterialDef,
  PTC_CharacterDef,
  PTC_TaskDef,
  PTC_ImagePrompts,
  PTC_PassCondition,
} from './ptc-types';

const log = createLogger('PTC-Validator');

// ============================================
// 主入口
// ============================================

/**
 * 校验 PTC 场景
 *
 * @param rawScene 原始生成数据
 * @param maxFixRounds 最大修正次数（默认 2）
 * @returns 校验后的场景数据（带修正元信息）
 */
export function validatePTCScene(
  rawScene: PTC_RawScene,
  maxFixRounds: number = 2,
): PTC_ValidatedScene {
  log.info('[PTC Validator] 开始校验', {
    characterCount: rawScene.characters.length,
    taskCount: rawScene.tasks.length,
    materialCount: rawScene.materials.length,
  });

  let current = structuredClone(rawScene);
  let allErrors: PTC_ValidationError[] = [];
  let fixRounds = 0;

  for (let round = 0; round <= maxFixRounds; round++) {
    const errors = runAllRules(current);

    if (errors.length === 0) {
      log.info('[PTC Validator] 校验通过', { round, fixRounds });
      return {
        ...current,
        _validation: {
          passed: true,
          score: calculateScore(current),
          errors: [],
          fixRounds,
        },
      };
    }

    if (round === maxFixRounds) {
      // 达到修正上限，记录剩余错误
      allErrors = errors;
      log.warn('[PTC Validator] 达到修正上限，仍有错误', {
        round,
        errorCount: errors.length,
      });
      break;
    }

    // 执行自动修正
    log.info('[PTC Validator] 执行自动修正', {
      round: round + 1,
      errorCount: errors.length,
    });
    current = autoFix(current, errors);
    fixRounds++;
  }

  // 修正后仍有错误，尝试最后一次补全
  const finalScene = forceComplete(current, allErrors);

  return {
    ...finalScene,
    _validation: {
      passed: allErrors.length === 0,
      score: calculateScore(finalScene),
      errors: allErrors,
      fixRounds,
    },
  };
}

// ============================================
// 6 大硬规则
// ============================================

function runAllRules(scene: PTC_RawScene): PTC_ValidationError[] {
  const errors: PTC_ValidationError[] = [];

  // 规则 1：基础材料必须标记开场发放
  errors.push(...rule1_BasicMaterialsDeliveredAtStart(scene));

  // 规则 2：关键材料必须绑定 NPC
  errors.push(...rule2_KeyMaterialsBoundToNPC(scene));

  // 规则 3：所有材料必有获取话术/条件
  errors.push(...rule3_MaterialsHaveAcquireCondition(scene));

  // 规则 4：任务必须关联材料
  errors.push(...rule4_TasksLinkedToMaterials(scene));

  // 规则 5：过关规则必须量化
  errors.push(...rule5_PassConditionsQuantified(scene));

  // 规则 6：三图提示词缺一不可
  errors.push(...rule6_ImagePromptsComplete(scene));

  return errors;
}

// ============================================
// 规则 1：基础材料必须标记开场发放
// ============================================

function rule1_BasicMaterialsDeliveredAtStart(scene: PTC_RawScene): PTC_ValidationError[] {
  const errors: PTC_ValidationError[] = [];
  const basicMaterials = scene.materials.filter(m => m.layer === 'basic');

  for (const mat of basicMaterials) {
    if (!mat.deliveredAtStart) {
      errors.push({
        ruleId: 'R1',
        message: `基础材料 "${mat.title}" 必须标记为开场发放`,
        target: `materials.${mat.id}.deliveredAtStart`,
        fix: '设置 deliveredAtStart = true',
      });
    }
  }

  // 如果没有基础材料，也要报错
  if (basicMaterials.length === 0) {
    errors.push({
      ruleId: 'R1',
      message: '缺少基础材料（至少需要1个开场发放的基础材料）',
      target: 'materials',
      fix: '添加一个基础材料（如操作手册、产品说明）',
    });
  }

  return errors;
}

// ============================================
// 规则 2：关键材料必须绑定 NPC
// ============================================

function rule2_KeyMaterialsBoundToNPC(scene: PTC_RawScene): PTC_ValidationError[] {
  const errors: PTC_ValidationError[] = [];
  const keyMaterials = scene.materials.filter(m => m.layer === 'key');

  for (const mat of keyMaterials) {
    if (!mat.heldByNPC) {
      errors.push({
        ruleId: 'R2',
        message: `关键材料 "${mat.title}" 必须绑定持有该材料的 NPC`,
        target: `materials.${mat.id}.heldByNPC`,
        fix: `指定一个 NPC 持有此材料`,
      });
    } else {
      // 验证 NPC 是否存在
      const npcExists = scene.characters.some(c => c.id === mat.heldByNPC || c.name === mat.heldByNPC);
      if (!npcExists) {
        errors.push({
          ruleId: 'R2',
          message: `关键材料 "${mat.title}" 绑定的 NPC "${mat.heldByNPC}" 不存在`,
          target: `materials.${mat.id}.heldByNPC`,
          fix: '修改为已有 NPC 的 ID 或名称',
        });
      }
    }
  }

  // 如果没有关键材料
  if (keyMaterials.length === 0) {
    errors.push({
      ruleId: 'R2',
      message: '缺少关键材料（至少需要1个NPC持有的关键材料，形成信息差）',
      target: 'materials',
      fix: '添加关键材料并绑定到 NPC',
    });
  }

  return errors;
}

// ============================================
// 规则 3：所有材料必有获取话术/条件
// ============================================

function rule3_MaterialsHaveAcquireCondition(scene: PTC_RawScene): PTC_ValidationError[] {
  const errors: PTC_ValidationError[] = [];

  for (const mat of scene.materials) {
    if (mat.layer === 'key') {
      if (!mat.acquireCondition) {
        errors.push({
          ruleId: 'R3',
          message: `关键材料 "${mat.title}" 缺少获取条件（学生如何获取此材料？）`,
          target: `materials.${mat.id}.acquireCondition`,
          fix: `添加获取条件（如：向 ${mat.heldByNPC || 'NPC'} 说明需要了解相关信息）`,
        });
      }
      if (!mat.acquireHint) {
        errors.push({
          ruleId: 'R3',
          message: `关键材料 "${mat.title}" 缺少获取提示`,
          target: `materials.${mat.id}.acquireHint`,
          fix: `添加获取提示（暗示学生可以从哪方面入手）`,
        });
      }
    }
  }

  return errors;
}

// ============================================
// 规则 4：任务必须关联材料
// ============================================

function rule4_TasksLinkedToMaterials(scene: PTC_RawScene): PTC_ValidationError[] {
  const errors: PTC_ValidationError[] = [];

  for (const task of scene.tasks) {
    if (!task.requiredMaterials || task.requiredMaterials.length === 0) {
      errors.push({
        ruleId: 'R4',
        message: `任务 "${task.title}" 没有关联任何材料`,
        target: `tasks.${task.id}.requiredMaterials`,
        fix: '添加完成此任务所需的材料 ID',
      });
    } else {
      // 验证材料 ID 是否存在
      for (const matId of task.requiredMaterials) {
        const matExists = scene.materials.some(m => m.id === matId);
        if (!matExists) {
          errors.push({
            ruleId: 'R4',
            message: `任务 "${task.title}" 引用的材料 "${matId}" 不存在`,
            target: `tasks.${task.id}.requiredMaterials`,
            fix: '修改为已有材料的 ID',
          });
        }
      }
    }

    // 后续任务应该关联 key 材料
    if (task.sequence > 1) {
      const hasKeyMaterial = task.requiredMaterials?.some(matId =>
        scene.materials.find(m => m.id === matId && m.layer === 'key')
      );
      if (!hasKeyMaterial && scene.materials.some(m => m.layer === 'key')) {
        errors.push({
          ruleId: 'R4',
          message: `任务 "${task.title}"（第${task.sequence}阶段）应关联至少1个关键材料`,
          target: `tasks.${task.id}.requiredMaterials`,
          fix: '添加后续阶段所需的关键材料，确保任务递进',
        });
      }
    }
  }

  return errors;
}

// ============================================
// 规则 5：过关规则必须量化
// ============================================

function rule5_PassConditionsQuantified(scene: PTC_RawScene): PTC_ValidationError[] {
  const errors: PTC_ValidationError[] = [];

  for (const task of scene.tasks) {
    // 检查 passScore
    if (task.passScore === undefined || task.passScore === null) {
      errors.push({
        ruleId: 'R5',
        message: `任务 "${task.title}" 缺少量化过关分数阈值`,
        target: `tasks.${task.id}.passScore`,
        fix: '设置 passScore（建议 60）',
      });
    }

    // 检查 passConditions
    if (!task.passConditions || task.passConditions.length === 0) {
      errors.push({
        ruleId: 'R5',
        message: `任务 "${task.title}" 缺少量化过关条件`,
        target: `tasks.${task.id}.passConditions`,
        fix: '添加可量化的过关条件（如 material_acquired/task_scored/dialogue_count）',
      });
    } else {
      // 检查每个条件的 target 是否量化
      for (const cond of task.passConditions) {
        if (cond.target === undefined || cond.target === null) {
          errors.push({
            ruleId: 'R5',
            message: `任务 "${task.title}" 的过关条件 "${cond.description}" 缺少量化目标值`,
            target: `tasks.${task.id}.passConditions`,
            fix: '为每个过关条件设置 target 值',
          });
        }
      }
    }

    // 检查 scoringDimensions
    if (!task.scoringDimensions || task.scoringDimensions.length === 0) {
      errors.push({
        ruleId: 'R5',
        message: `任务 "${task.title}" 缺少评分维度`,
        target: `tasks.${task.id}.scoringDimensions`,
        fix: '添加评分维度（如 专业知识/沟通能力/问题解决）',
      });
    } else {
      const totalWeight = task.scoringDimensions.reduce((sum, d) => sum + d.weight, 0);
      if (Math.abs(totalWeight - 1) > 0.05) {
        errors.push({
          ruleId: 'R5',
          message: `任务 "${task.title}" 评分维度权重总和为 ${totalWeight.toFixed(2)}，应为 1.0`,
          target: `tasks.${task.id}.scoringDimensions`,
          fix: '调整权重使总和为 1.0',
        });
      }
    }
  }

  return errors;
}

// ============================================
// 规则 6：三图提示词缺一不可
// ============================================

function rule6_ImagePromptsComplete(scene: PTC_RawScene): PTC_ValidationError[] {
  const errors: PTC_ValidationError[] = [];
  const img = scene.imagePrompts;

  if (!img) {
    errors.push({
      ruleId: 'R6',
      message: '缺少三图提示词（cover + venue + portraits）',
      target: 'imagePrompts',
      fix: '添加完整的 imagePrompts 对象',
    });
    return errors;
  }

  if (!img.cover || img.cover.trim().length < 5) {
    errors.push({
      ruleId: 'R6',
      message: '缺少封面图提示词',
      target: 'imagePrompts.cover',
      fix: '添加封面图提示词（场景整体视觉，16:9）',
    });
  }

  if (!img.venue || img.venue.trim().length < 5) {
    errors.push({
      ruleId: 'R6',
      message: '缺少场地/背景图提示词',
      target: 'imagePrompts.venue',
      fix: '添加场地背景图提示词（场景环境，16:9）',
    });
  }

  if (!img.portraits || img.portraits.length === 0) {
    errors.push({
      ruleId: 'R6',
      message: '缺少 NPC 立绘提示词',
      target: 'imagePrompts.portraits',
      fix: '为每个 NPC 添加立绘提示词',
    });
  } else if (img.portraits.length !== scene.characters.length) {
    const missingNPCs = scene.characters.filter(
      c => !img.portraits.some(p => p.characterId === c.id || p.characterName === c.name)
    );
    if (missingNPCs.length > 0) {
      errors.push({
        ruleId: 'R6',
        message: `NPC ${missingNPCs.map(c => c.name).join('、')} 缺少立绘提示词`,
        target: 'imagePrompts.portraits',
        fix: '为每个 NPC 补充立绘提示词',
      });
    }
  }

  return errors;
}

// ============================================
// 自动修正
// ============================================

function autoFix(scene: PTC_RawScene, errors: PTC_ValidationError[]): PTC_RawScene {
  const fixed = structuredClone(scene);

  for (const error of errors) {
    try {
      switch (error.ruleId) {
        case 'R1':
          fixR1(fixed, error);
          break;
        case 'R2':
          fixR2(fixed, error);
          break;
        case 'R3':
          fixR3(fixed, error);
          break;
        case 'R4':
          fixR4(fixed, error);
          break;
        case 'R5':
          fixR5(fixed, error);
          break;
        case 'R6':
          fixR6(fixed, error);
          break;
      }
      error.fixed = true;
    } catch (err) {
      log.warn(`[PTC Validator] 自动修正失败: ${error.ruleId} - ${error.message}`, {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return fixed;
}

// R1 修正：基础材料标记为开场发放
function fixR1(scene: PTC_RawScene, error: PTC_ValidationError): void {
  if (error.target === 'materials') {
    // 添加默认基础材料
    scene.materials.unshift({
      id: 'material-basic-auto',
      title: `${scene.domain}基础操作手册`,
      type: '手册',
      content: `# ${scene.domain}基础操作手册\n\n本手册包含${scene.domain}领域的基础知识和操作规范。`,
      keyPoints: scene.scoring.knowledgePoints.slice(0, 3),
      layer: 'basic',
      deliveredAtStart: true,
    });
  } else {
    const mat = scene.materials.find(m => m.layer === 'basic' && !m.deliveredAtStart);
    if (mat) mat.deliveredAtStart = true;
  }
}

// R2 修正：关键材料绑定到第一个没有材料的 NPC
function fixR2(scene: PTC_RawScene, error: PTC_ValidationError): void {
  if (error.target === 'materials') {
    // 添加关键材料
    if (scene.characters.length > 0) {
      const npc = scene.characters.find(c => c.heldMaterials.length === 0) || scene.characters[0];
      const newMatId = `material-key-auto-${Date.now()}`;
      scene.materials.push({
        id: newMatId,
        title: `${npc.roleTitle}内部资料`,
        type: '文档',
        content: `# ${npc.roleTitle}内部资料\n\n这是${npc.name}持有的关键信息。`,
        keyPoints: npc.exclusiveKnowledge.slice(0, 2),
        layer: 'key',
        deliveredAtStart: false,
        heldByNPC: npc.id,
        acquireCondition: `向${npc.name}说明需要了解相关信息`,
        acquireHint: `可以尝试向${npc.name}询问专业问题`,
      });
      npc.heldMaterials.push(newMatId);
      npc.materialDeliveryRules.push({
        materialId: newMatId,
        deliveryCondition: `向${npc.name}说明需要了解相关信息`,
        deliveryDialogue: `好的，我这里有相关资料，你可以看看。`,
      });
    }
  } else {
    // 绑定到 NPC
    const mat = scene.materials.find(m => m.layer === 'key' && !m.heldByNPC);
    if (mat && scene.characters.length > 0) {
      const npc = scene.characters.find(c => c.heldMaterials.length === 0) || scene.characters[0];
      mat.heldByNPC = npc.id;
      npc.heldMaterials.push(mat.id);
      npc.materialDeliveryRules.push({
        materialId: mat.id,
        deliveryCondition: `向${npc.name}询问关于${mat.title}的信息`,
        deliveryDialogue: `好的，我这里有${mat.title}，你可以看看。`,
      });
    }
  }
}

// R3 修正：补全获取话术/条件
function fixR3(scene: PTC_RawScene, error: PTC_ValidationError): void {
  for (const mat of scene.materials) {
    if (mat.layer === 'key') {
      if (!mat.acquireCondition) {
        const npcName = scene.characters.find(c => c.id === mat.heldByNPC)?.name || 'NPC';
        mat.acquireCondition = `向${npcName}说明需要了解${mat.title}相关的信息`;
      }
      if (!mat.acquireHint) {
        const npcName = scene.characters.find(c => c.id === mat.heldByNPC)?.name || 'NPC';
        mat.acquireHint = `可以尝试向${npcName}询问关于${mat.title}的问题`;
      }
    }
  }
}

// R4 修正：任务关联材料
function fixR4(scene: PTC_RawScene, error: PTC_ValidationError): void {
  const allMatIds = scene.materials.map(m => m.id);
  const basicMatIds = scene.materials.filter(m => m.layer === 'basic').map(m => m.id);
  const keyMatIds = scene.materials.filter(m => m.layer === 'key').map(m => m.id);

  for (const task of scene.tasks) {
    if (!task.requiredMaterials || task.requiredMaterials.length === 0) {
      // 第一个任务关联基础材料，后续任务额外关联关键材料
      if (task.sequence <= 1) {
        task.requiredMaterials = basicMatIds.slice(0, 2);
      } else {
        const keyIdx = Math.min(task.sequence - 2, keyMatIds.length - 1);
        task.requiredMaterials = [...basicMatIds.slice(0, 1), keyMatIds[keyIdx]].filter(Boolean);
      }
    }
  }
}

// R5 修正：补全量化过关条件
function fixR5(scene: PTC_RawScene, error: PTC_ValidationError): void {
  for (const task of scene.tasks) {
    if (!task.passScore) {
      task.passScore = 60;
    }
    if (!task.passConditions || task.passConditions.length === 0) {
      task.passConditions = [
        { type: 'dialogue_count', description: `与至少1个NPC交互`, target: 1 },
        { type: 'task_scored', description: `任务得分≥${task.passScore}分`, target: task.passScore },
      ];
    }
    if (!task.scoringDimensions || task.scoringDimensions.length === 0) {
      task.scoringDimensions = [
        { name: '专业知识', description: '知识掌握程度', maxScore: 40, weight: 0.4 },
        { name: '沟通能力', description: '沟通效率', maxScore: 30, weight: 0.3 },
        { name: '问题解决', description: '解决方案', maxScore: 30, weight: 0.3 },
      ];
    }
  }
}

// R6 修正：补全三图提示词
function fixR6(scene: PTC_RawScene, error: PTC_ValidationError): void {
  if (!scene.imagePrompts) {
    scene.imagePrompts = {
      cover: '',
      venue: '',
      portraits: [],
    };
  }

  if (!scene.imagePrompts.cover || scene.imagePrompts.cover.trim().length < 5) {
    scene.imagePrompts.cover = `${scene.scene.title}，专业教材封面风格，16:9`;
  }

  if (!scene.imagePrompts.venue || scene.imagePrompts.venue.trim().length < 5) {
    scene.imagePrompts.venue = `${scene.scene.location}，${scene.scene.atmosphere}，16:9`;
  }

  if (!scene.imagePrompts.portraits) {
    scene.imagePrompts.portraits = [];
  }

  // 补全缺失的 NPC 立绘
  for (const char of scene.characters) {
    const exists = scene.imagePrompts.portraits.some(
      p => p.characterId === char.id || p.characterName === char.name
    );
    if (!exists) {
      scene.imagePrompts.portraits.push({
        characterId: char.id,
        characterName: char.name,
        prompt: char.portraitPrompt || `${char.gender === 'female' ? '女性' : '男性'}，${char.roleTitle}，专业形象，上半身腰以下到头顶，平视正面，9:16竖版`,
      });
    }
  }
}

// ============================================
// 强制补全（修正上限后的兜底）
// ============================================

function forceComplete(scene: PTC_RawScene, errors: PTC_ValidationError[]): PTC_RawScene {
  const result = structuredClone(scene);

  // 确保至少有基础结构
  if (!result.materials || result.materials.length === 0) {
    result.materials = [{
      id: 'material-basic-fallback',
      title: '基础知识手册',
      type: '手册',
      content: '# 基础知识手册\n\n请参考本手册完成实训任务。',
      keyPoints: ['按规范操作', '注意细节'],
      layer: 'basic',
      deliveredAtStart: true,
    }];
  }

  if (!result.tasks || result.tasks.length === 0) {
    result.tasks = [{
      id: 'task-fallback',
      title: '完成实训',
      description: '完成实训任务',
      type: 'discussion',
      objective: '完成实训',
      keyPoints: ['认真参与'],
      sequence: 1,
      requiredMaterials: result.materials.map(m => m.id),
      passConditions: [{ type: 'dialogue_count', description: '与NPC交互', target: 1 }],
      passScore: 60,
      successConditions: ['完成实训任务'],
      failureConditions: ['未完成'],
      scoringDimensions: [
        { name: '专业知识', description: '知识掌握', maxScore: 40, weight: 0.4 },
        { name: '沟通能力', description: '沟通效率', maxScore: 30, weight: 0.3 },
        { name: '问题解决', description: '解决能力', maxScore: 30, weight: 0.3 },
      ],
      assessesCapabilities: [
        { dimensionId: 'practical_operation', weight: 0.5 },
        { dimensionId: 'communication', weight: 0.5 },
      ],
    }];
  }

  return result;
}

// ============================================
// 校验评分
// ============================================

function calculateScore(scene: PTC_RawScene): number {
  let score = 100;

  // 基础材料开场发放
  const basicMatCount = scene.materials.filter(m => m.layer === 'basic' && m.deliveredAtStart).length;
  const totalBasicMat = scene.materials.filter(m => m.layer === 'basic').length;
  if (totalBasicMat > 0 && basicMatCount < totalBasicMat) score -= 10;

  // 关键材料绑定 NPC
  const keyMatWithNPC = scene.materials.filter(m => m.layer === 'key' && m.heldByNPC).length;
  const totalKeyMat = scene.materials.filter(m => m.layer === 'key').length;
  if (totalKeyMat > 0 && keyMatWithNPC < totalKeyMat) score -= 15;

  // 材料获取条件
  const keyMatWithCondition = scene.materials.filter(m => m.layer === 'key' && m.acquireCondition).length;
  if (totalKeyMat > 0 && keyMatWithCondition < totalKeyMat) score -= 10;

  // 任务关联材料
  const tasksWithMaterials = scene.tasks.filter(t => t.requiredMaterials?.length > 0).length;
  if (tasksWithMaterials < scene.tasks.length) score -= 15;

  // 过关量化
  const tasksWithPassScore = scene.tasks.filter(t => t.passScore > 0).length;
  if (tasksWithPassScore < scene.tasks.length) score -= 15;

  // 三图
  const hasCover = scene.imagePrompts?.cover?.length > 0;
  const hasVenue = scene.imagePrompts?.venue?.length > 0;
  const hasPortraits = scene.imagePrompts?.portraits?.length > 0;
  if (!hasCover) score -= 10;
  if (!hasVenue) score -= 10;
  if (!hasPortraits) score -= 15;

  return Math.max(0, score);
}
