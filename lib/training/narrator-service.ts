/**
 * 旁白服务
 * 
 * 设计理念：
 * - 旁白只描述场景和状态，不替 NPC 发言
 * - 旁白在关键时刻出现，不频繁打断对话
 * - 借鉴 PBL 的旁白机制，但保持主项目的独立智能体优势
 */

import { createLogger } from '@/lib/logger';
import { buildNarratorPrompt, type NarratorTriggerType } from './prompts/prompt-builder';
import type { TrainingScenario, DialogueMessage, PresenceEvent } from './types';

const log = createLogger('narrator-service');

// ============================================
// 类型定义
// ============================================

/**
 * 旁白生成结果
 */
export interface NarrationResult {
  shouldNarrate: boolean;
  triggerType?: NarratorTriggerType;
  content?: string;
  characterActions?: CharacterAction[];
}

/**
 * 角色动作（旁白可以描述角色的可见动作）
 */
export interface CharacterAction {
  characterId: string;
  characterName: string;
  action: string;
  description: string;
}

/**
 * 旁白触发条件检查结果
 */
export interface NarratorTriggerCheck {
  shouldTrigger: boolean;
  triggerType: NarratorTriggerType;
  priority: number;
  context?: string;
}

/**
 * 旁白服务配置
 */
export interface NarratorServiceConfig {
  autoSceneStartNarration?: boolean;
  autoTaskSwitchNarration?: boolean;
  minDialogueInterval?: number;
  longSilenceThreshold?: number;
}

// ============================================
// 旁白服务工厂
// ============================================

export function createNarratorService(config: NarratorServiceConfig = {}) {
  const {
    autoSceneStartNarration = true,
    autoTaskSwitchNarration = true,
    minDialogueInterval = 5,
    longSilenceThreshold = 3,
  } = config;

  let lastNarrationDialogueCount = -minDialogueInterval;

  function checkTrigger(params: {
    scenario: TrainingScenario;
    dialogues: DialogueMessage[];
    previousTaskIndex?: number;
    currentTaskIndex?: number;
    presenceEvents?: PresenceEvent[];
    emotionShifts?: Array<{ characterId: string; characterName: string; from: string; to: string }>;
  }): NarratorTriggerCheck {
    const {
      scenario,
      dialogues,
      previousTaskIndex,
      currentTaskIndex,
      presenceEvents,
      emotionShifts,
    } = params;

    const dialogueCount = dialogues.length;
    const canNarrate = dialogueCount - lastNarrationDialogueCount >= minDialogueInterval;

    // 1. 场景开始（最高优先级）
    if (autoSceneStartNarration && dialogueCount === 0) {
      return {
        shouldTrigger: true,
        triggerType: 'scene_start',
        priority: 10,
        context: '场景开始，介绍场景背景和在场角色',
      };
    }

    // 2. 任务切换
    if (
      autoTaskSwitchNarration &&
      previousTaskIndex !== undefined &&
      currentTaskIndex !== undefined &&
      previousTaskIndex !== currentTaskIndex
    ) {
      return {
        shouldTrigger: true,
        triggerType: 'task_switch',
        priority: 9,
        context: `任务从第 ${previousTaskIndex + 1} 个切换到第 ${currentTaskIndex + 1} 个`,
      };
    }

    // 3. 角色进场/离场
    if (presenceEvents && presenceEvents.length > 0 && canNarrate) {
      return {
        shouldTrigger: true,
        triggerType: 'presence_change',
        priority: 8,
        context: presenceEvents.map(e => `${e.characterName}${e.type === 'enter' ? '进场' : '离场'}`).join('、'),
      };
    }

    // 4. 情绪明显变化
    if (emotionShifts && emotionShifts.length > 0 && canNarrate) {
      const significantShifts = emotionShifts.filter(s => 
        s.from !== s.to &&
        ['neutral', 'calm'].includes(s.from) &&
        ['angry', 'happy', 'sad', 'frustrated', 'excited'].includes(s.to)
      );

      if (significantShifts.length > 0) {
        return {
          shouldTrigger: true,
          triggerType: 'emotion_shift',
          priority: 7,
          context: significantShifts.map(s => `${s.characterName}的情绪变化`).join('、'),
        };
      }
    }

    // 5. 长时间无互动
    const recentDialogues = dialogues.slice(-longSilenceThreshold * 2);
    const recentStudentDialogues = recentDialogues.filter(d => d.speakerId === 'student');
    if (
      recentDialogues.length >= longSilenceThreshold * 2 &&
      recentStudentDialogues.length === 0 &&
      canNarrate
    ) {
      return {
        shouldTrigger: true,
        triggerType: 'long_silence',
        priority: 4,
        context: '学生长时间未发言',
      };
    }

    return {
      shouldTrigger: false,
      triggerType: 'atmosphere',
      priority: 0,
    };
  }

  function reset() {
    lastNarrationDialogueCount = -minDialogueInterval;
  }

  return {
    checkTrigger,
    reset,
  };
}

// ============================================
// 独立导出的旁白生成函数
// ============================================

/**
 * 生成旁白内容（独立函数，可在外部调用）
 */
export async function generateNarration(params: {
  scenario: TrainingScenario;
  dialogues: DialogueMessage[];
  triggerType: NarratorTriggerType;
  triggerContext?: string;
  presenceEvents?: PresenceEvent[];
  emotionShifts?: Array<{ characterId: string; characterName: string; from: string; to: string }>;
  aiCallFn: (prompt: string) => Promise<string>;
}): Promise<NarrationResult> {
  const {
    scenario,
    dialogues,
    triggerType,
    triggerContext,
    presenceEvents,
    emotionShifts,
    aiCallFn,
  } = params;

  // 构建提示词
  const prompt = buildNarratorPrompt({
    scenario,
    currentTask: scenario.tasks[scenario.currentTaskIndex] || null,
    presentCharacterIds: scenario.activeCharacterIds || scenario.characters.map(c => c.id),
    recentDialogues: dialogues,
    triggerType,
    triggerContext: triggerContext || '',
    presenceEvents,
    emotionShifts,
  });

  log.info('[生成旁白]', { triggerType, triggerContext });

  try {
    const response = await aiCallFn(prompt);
    const result = parseNarrationResponse(response);

    log.info('[旁白生成完成]', {
      contentLength: result.content?.length,
      hasActions: !!result.characterActions?.length,
    });

    return result;
  } catch (error) {
    log.error('[旁白生成失败]', { error });
    return {
      shouldNarrate: false,
    };
  }
}

/**
 * 解析旁白响应
 */
function parseNarrationResponse(response: string): NarrationResult {
  try {
    let cleaned = response.trim();

    if (cleaned.startsWith('```json')) {
      cleaned = cleaned.slice(7);
    } else if (cleaned.startsWith('```')) {
      cleaned = cleaned.slice(3);
    }
    if (cleaned.endsWith('```')) {
      cleaned = cleaned.slice(0, -3);
    }
    cleaned = cleaned.trim();

    const parsed = JSON.parse(cleaned);

    if (Array.isArray(parsed)) {
      const narrations = parsed.filter((item: any) => item.type === 'narration');
      const actions = parsed.filter((item: any) => item.type === 'character_action');

      const content = narrations.map((n: any) => n.content).join(' ');
      const characterActions: CharacterAction[] = actions.map((a: any) => ({
        characterId: a.characterId,
        characterName: a.characterId,
        action: a.action,
        description: a.description,
      }));

      return {
        shouldNarrate: content.length > 0,
        content: content || undefined,
        characterActions: characterActions.length > 0 ? characterActions : undefined,
      };
    }

    if (parsed.content) {
      return {
        shouldNarrate: true,
        content: parsed.content,
        characterActions: parsed.characterActions,
      };
    }

    return {
      shouldNarrate: false,
    };
  } catch (error) {
    log.warn('[旁白响应解析失败，使用纯文本]', { response: response.slice(0, 100) });

    if (response.length > 10 && !response.includes('undefined')) {
      return {
        shouldNarrate: true,
        content: response,
      };
    }

    return {
      shouldNarrate: false,
    };
  }
}

// ============================================
// 快捷方法
// ============================================

/**
 * 检查是否应该触发旁白（快捷方法）
 */
export function shouldTriggerNarration(
  scenario: TrainingScenario,
  dialogues: DialogueMessage[],
  options: {
    previousTaskIndex?: number;
    currentTaskIndex?: number;
    presenceEvents?: PresenceEvent[];
    emotionShifts?: Array<{ characterId: string; characterName: string; from: string; to: string }>;
  } = {}
): NarratorTriggerCheck {
  const service = createNarratorService();
  return service.checkTrigger({
    scenario,
    dialogues,
    ...options,
  });
}
