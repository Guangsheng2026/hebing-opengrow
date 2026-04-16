/**
 * 实训角色调度器
 * 
 * 解决多角色轮流发言问题，确保每个角色都有机会发言
 * 
 * ⭐ 新增：只选择在场的角色
 */

import {
  TrainingCharacter,
  TrainingScenario,
  DialogueMessage,
} from './types';
import { isCharacterInScene, getActiveCharacters } from './scene-presence-service';

/**
 * 调度结果
 */
export interface ScheduleResult {
  characterId: string;
  priority: number;
  reason: string;
}

/**
 * 角色调度器
 * 
 * 核心策略：
 * 1. ⭐ 只选择在场角色
 * 2. 强制交替：不同角色轮流发言
 * 3. 公平性：统计发言次数，优先发言少的
 * 4. 上下文相关性：根据最近对话内容判断谁应该回复
 */
export class CharacterScheduler {
  /**
   * 选择下一个应该发言的角色
   * 
   * @param characters 所有角色
   * @param dialogues 对话历史
   * @param userJustSpoke 用户是否刚发言
   * @param forceAlternate 是否强制交替（默认 true）
   * @param scenario 场景数据（用于判断在场状态）
   */
  selectNextCharacter(
    characters: TrainingCharacter[],
    dialogues: DialogueMessage[],
    userJustSpoke: boolean = false,
    forceAlternate: boolean = true,
    scenario?: TrainingScenario
  ): ScheduleResult {
    // ⭐ 过滤在场角色
    let activeCharacters = characters;
    if (scenario) {
      activeCharacters = getActiveCharacters(scenario);
      
      if (activeCharacters.length === 0) {
        throw new Error('没有在场角色');
      }
    }

    if (activeCharacters.length === 0) {
      throw new Error('没有可用角色');
    }

    if (activeCharacters.length === 1) {
      return {
        characterId: activeCharacters[0].id,
        priority: 10,
        reason: '唯一在场角色',
      };
    }

    // 1. 统计发言次数（只统计在场角色的发言）
    const speakCount: Record<string, number> = {};
    for (const char of activeCharacters) {
      speakCount[char.id] = 0;
    }
    
    for (const d of dialogues) {
      // ⭐ 只统计在场角色的发言
      if (speakCount[d.speakerId] !== undefined) {
        speakCount[d.speakerId]++;
      }
    }

    // 2. 获取最近发言的角色（只看在场角色）
    const recentSpeakers = dialogues
      .slice(-5)
      .map(d => d.speakerId)
      .filter(id => id !== 'student' && speakCount[id] !== undefined);

    const lastSpeakerId = dialogues.length > 0 ? dialogues[dialogues.length - 1].speakerId : null;

    // 3. 计算每个角色的优先级
    const candidates = activeCharacters.map(char => {
      let priority = 10; // 基础优先级
      const reasons: string[] = [];

      // 发言越少，优先级越高
      const count = speakCount[char.id] || 0;
      const minCount = Math.min(...Object.values(speakCount));
      if (count === minCount) {
        priority += 5;
        reasons.push('发言最少');
      }

      // 强制交替：如果刚发过言，降低优先级
      if (forceAlternate && lastSpeakerId === char.id) {
        priority -= 8;
        reasons.push('刚发过言，降低优先级');
      }

      // 最近发言次数
      const recentCount = recentSpeakers.filter(id => id === char.id).length;
      if (recentCount === 0) {
        priority += 3;
        reasons.push('最近未发言');
      } else if (recentCount >= 2) {
        priority -= 5;
        reasons.push('最近发言过多');
      }

      // 用户刚发言，优先回复
      if (userJustSpoke) {
        const hasReplied = recentSpeakers.includes(char.id);
        if (!hasReplied) {
          priority += 4;
          reasons.push('尚未回复用户');
        }
      }

      // 角色类型优先级
      if (char.role === 'stakeholder') {
        priority += 2;
        reasons.push('需求方角色');
      } else if (char.role === 'expert') {
        priority += 1;
        reasons.push('专家角色');
      }

      return {
        characterId: char.id,
        priority: Math.max(0, priority),
        reason: reasons.join('；') || '基础优先级',
      };
    });

    // 4. 选择优先级最高的角色
    candidates.sort((a, b) => b.priority - a.priority);

    return candidates[0];
  }

  /**
   * 选择多个角色依次发言
   * 
   * @param characters 所有角色
   * @param dialogues 对话历史
   * @param count 需要选择的角色数量
   * @param scenario 场景数据
   */
  selectMultipleCharacters(
    characters: TrainingCharacter[],
    dialogues: DialogueMessage[],
    count: number = 2,
    scenario?: TrainingScenario
  ): ScheduleResult[] {
    const results: ScheduleResult[] = [];
    let currentDialogues = [...dialogues];
    
    // ⭐ 获取在场角色
    let activeCharacters = characters;
    if (scenario) {
      activeCharacters = getActiveCharacters(scenario);
    }

    for (let i = 0; i < count && i < activeCharacters.length; i++) {
      const result = this.selectNextCharacter(
        activeCharacters.filter(c => !results.some(r => r.characterId === c.id)),
        currentDialogues,
        i === 0, // 只有第一个是响应用户
        true,
        scenario
      );
      results.push(result);

      // 模拟添加一条对话（用于计算下一个角色）
      currentDialogues.push({
        id: `sim-${result.characterId}`,
        speakerId: result.characterId,
        speakerName: '',
        content: '',
        type: 'dialogue',
        timestamp: new Date().toISOString(),
      });
    }

    return results;
  }
}

/**
 * 创建角色调度器实例
 */
export function createCharacterScheduler(): CharacterScheduler {
  return new CharacterScheduler();
}
