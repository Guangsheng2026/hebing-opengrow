/**
 * PTC 材料解锁检测服务
 *
 * 核心职责：检测学生发言是否触发了关键材料的解锁条件
 *
 * 解锁规则类型：
 * - auto: 开场自动发放（不在聊天中检测）
 * - dialogue_keyword: 学生发言包含关键词
 * - npc_deliver: NPC 主动交付（NPC 对话后触发）
 * - task_complete: 任务完成后解锁（由任务评估触发）
 */

import type { PTC_UnlockRule, PTC_ValidatedScene, PTC_MaterialDef } from './ptc-types';

/**
 * 材料解锁检测结果
 */
export interface MaterialUnlockResult {
  /** 本次解锁的材料列表 */
  unlockedMaterials: PTC_MaterialDef[];
  /** NPC 交付台词（如果有） */
  npcDeliveryDialogue?: string;
  /** 解锁原因 */
  reason: string;
}

/**
 * 检测学生发言是否触发了材料解锁
 *
 * @param studentMessage 学生的发言内容
 * @param unlockRules 材料解锁规则列表
 * @param scene PTC 校验通过的场景数据
 * @param alreadyUnlockedMaterialIds 已经解锁的材料 ID 集合
 */
export function checkMaterialUnlock(
  studentMessage: string,
  unlockRules: PTC_UnlockRule[],
  scene: PTC_ValidatedScene,
  alreadyUnlockedMaterialIds?: Set<string>,
): MaterialUnlockResult {
  const unlocked: PTC_MaterialDef[] = [];
  let npcDeliveryDialogue: string | undefined;
  let reason = '';

  const unlockedSet = alreadyUnlockedMaterialIds || new Set<string>();

  for (const rule of unlockRules) {
    // 跳过已解锁的材料
    if (unlockedSet.has(rule.materialId)) continue;

    // 跳过开场自动发放和任务完成类型（不在聊天中检测）
    if (rule.unlockType === 'auto' || rule.unlockType === 'task_complete') continue;

    let isTriggered = false;

    switch (rule.unlockType) {
      case 'dialogue_keyword':
        // 关键词触发：学生发言包含关键词
        if (rule.keywords && rule.keywords.length > 0) {
          const msgLower = studentMessage.toLowerCase();
          isTriggered = rule.keywords.some(kw =>
            msgLower.includes(kw.toLowerCase())
          );
        }
        break;

      case 'npc_deliver':
        // NPC 交付触发：学生发言与获取条件相关
        // 使用模糊匹配：学生发言中包含材料标题的关键部分
        const mat = scene.materials.find(m => m.id === rule.materialId);
        if (mat && mat.acquireCondition) {
          isTriggered = isConditionMet(studentMessage, mat.acquireCondition, mat.title);
        }
        // 额外检查：学生提及了 NPC 名字 + 相关话题
        if (!isTriggered && rule.npcId) {
          const npc = scene.characters.find(c => c.id === rule.npcId);
          if (npc) {
            const msgLower = studentMessage.toLowerCase();
            const npcNameMentioned = msgLower.includes(npc.name.toLowerCase());
            const topicMentioned = npc.exclusiveKnowledge.some(k =>
              msgLower.includes(k.toLowerCase().substring(0, 4))
            );
            isTriggered = npcNameMentioned && topicMentioned;
          }
        }
        break;
    }

    if (isTriggered) {
      const material = scene.materials.find(m => m.id === rule.materialId);
      if (material) {
        unlocked.push(material);
        if (rule.deliveryDialogue) {
          npcDeliveryDialogue = rule.deliveryDialogue;
        }
        reason = rule.condition;
      }
    }
  }

  return {
    unlockedMaterials: unlocked,
    npcDeliveryDialogue,
    reason,
  };
}

/**
 * 模糊判断学生发言是否满足获取条件
 *
 * 不做精确匹配，而是检查发言是否表达了"需要"或"请求"的意图
 */
function isConditionMet(
  studentMessage: string,
  acquireCondition: string,
  materialTitle: string,
): boolean {
  const msgLower = studentMessage.toLowerCase();
  const condLower = acquireCondition.toLowerCase();

  // 1. 直接提及材料标题
  if (msgLower.includes(materialTitle.toLowerCase())) {
    return true;
  }

  // 2. 从获取条件中提取关键词
  const conditionKeywords = extractConditionKeywords(condLower);
  if (conditionKeywords.length > 0) {
    const matchCount = conditionKeywords.filter(kw => msgLower.includes(kw)).length;
    // 至少匹配一半的关键词
    if (matchCount >= Math.ceil(conditionKeywords.length / 2)) {
      return true;
    }
  }

  // 3. 意图词检测：学生表达了"需要"、"想要"、"了解"等意图
  const intentWords = ['需要', '想要', '了解', '知道', '能否', '可以', '有没有', '请问', '帮忙', '获取', '查看', '看看', '给我', '介绍一下', '告诉我'];
  const hasIntent = intentWords.some(w => msgLower.includes(w));
  const hasTopic = msgLower.includes(materialTitle.toLowerCase().substring(0, 2)) ||
    conditionKeywords.some(kw => msgLower.includes(kw));

  return hasIntent && hasTopic;
}

/**
 * 从获取条件文本中提取关键词
 */
function extractConditionKeywords(condition: string): string[] {
  // 移除常见连接词
  const stopWords = ['的', '了', '在', '是', '和', '与', '或', '要', '向', '说明', '关于'];
  const words: string[] = [];

  // 按空格和标点分割
  const segments = condition.split(/[\s,，、；;。！!？?]+/);
  for (const seg of segments) {
    if (seg.length < 2) continue;
    if (stopWords.some(sw => seg === sw)) continue;
    // 取2-4字的子串作为关键词
    for (let len = Math.min(seg.length, 4); len >= 2; len--) {
      for (let i = 0; i <= seg.length - len; i++) {
        const sub = seg.substring(i, i + len);
        if (!stopWords.some(sw => sub === sw)) {
          words.push(sub.toLowerCase());
        }
      }
    }
  }

  // 去重
  return [...new Set(words)].slice(0, 10);
}
