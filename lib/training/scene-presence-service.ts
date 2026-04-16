/**
 * 角色进场/离场服务
 * 
 * 功能：
 * 1. 根据情节发展自动触发角色进场/离场
 * 2. 检查进场/离场条件
 * 3. 生成进场/离场事件
 * 4. 管理在场角色列表
 */

import { createLogger } from '@/lib/logger';
import type { 
  TrainingScenario, 
  TrainingCharacter,
  PresenceEvent,
  ScenePresenceCondition,
} from './types';

const log = createLogger('scene-presence');

// ==================== 在场状态检查 ====================

/**
 * 检查角色是否在场
 */
export function isCharacterInScene(
  characterId: string,
  scenario: TrainingScenario
): boolean {
  // 如果没有 activeCharacterIds，默认所有角色都在场
  if (!scenario.activeCharacterIds) {
    return true;
  }
  return scenario.activeCharacterIds.includes(characterId);
}

/**
 * 获取在场角色列表
 */
export function getActiveCharacters(scenario: TrainingScenario): TrainingCharacter[] {
  // ⭐ 排除学生角色（id === 'student' 或 isStudentRole === true），学生由真人扮演
  const npcCharacters = scenario.characters.filter(c => c.id !== 'student' && !(c as any).isStudentRole);
  
  if (!scenario.activeCharacterIds) {
    return npcCharacters;
  }
  return npcCharacters.filter(c => 
    scenario.activeCharacterIds!.includes(c.id)
  );
}

/**
 * 获取不在场角色列表
 */
export function getInactiveCharacters(scenario: TrainingScenario): TrainingCharacter[] {
  if (!scenario.activeCharacterIds) {
    return [];
  }
  return scenario.characters.filter(c => 
    !scenario.activeCharacterIds!.includes(c.id)
  );
}

// ==================== 进场/离场条件检查 ====================

/**
 * 检查进场/离场条件是否满足
 */
export function checkPresenceCondition(
  condition: ScenePresenceCondition,
  context: {
    scenario: TrainingScenario;
    currentTaskIndex: number;
    dialogueCount: number;
    recentEvents?: string[];
  }
): boolean {
  switch (condition.type) {
    case 'task_start':
      return context.currentTaskIndex === (condition.params?.taskIndex ?? 0);
    
    case 'task_end':
      return context.currentTaskIndex > (condition.params?.taskIndex ?? 0);
    
    case 'dialogue_count':
      return context.dialogueCount >= (condition.params?.dialogueCount ?? 0);
    
    case 'student_action':
      return context.recentEvents?.includes(condition.params?.studentAction ?? '') ?? false;
    
    case 'story_progress':
      // 由 LLM 判断剧情进度
      return false;
    
    case 'manual':
      return false;
    
    default:
      return false;
  }
}

// ==================== 离场意图检测 ====================

/**
 * 离场意图检测结果
 */
export interface PresenceIntentResult {
  /** 是否有离场意图 */
  hasIntent: boolean;
  /** 意图类型 */
  intentType: 'exclude_others' | 'self_exit' | 'include_specific' | 'none';
  /** 应该离场的角色 ID 列表 */
  charactersToExit: string[];
  /** 应该进场的角色 ID 列表 */
  charactersToEnter: string[];
  /** 原因描述 */
  reason: string;
}

/**
 * 检测对话中的离场意图
 * 
 * 支持的场景：
 * 1. 学生说"跟王佳单独谈谈" → 其他角色离场 (exclude_others)
 * 2. 学生说"请其他人回避一下" → 其他角色离场 (exclude_others)
 * 3. NPC 说"我先走了" → 该 NPC 离场 (self_exit)
 * 4. NPC 说"你们聊，我还有事" → 该 NPC 离场 (self_exit)
 */
export function detectPresenceIntent(
  speakerId: string,
  speakerName: string,
  content: string,
  scenario: TrainingScenario
): PresenceIntentResult {
  const activeCharacterIds = scenario.activeCharacterIds || scenario.characters.map(c => c.id);
  const npcCharacters = scenario.characters.filter(c => c.id !== 'student' && !(c as any).isStudentRole);
  
  // 默认结果
  const noIntent: PresenceIntentResult = {
    hasIntent: false,
    intentType: 'none',
    charactersToExit: [],
    charactersToEnter: [],
    reason: '',
  };
  
  if (!content || content.trim().length === 0) {
    return noIntent;
  }
  
  const lowerContent = content.toLowerCase();
  
  // ========================================
  // 场景 1：学生请求单独交谈（排除其他人）
  // ========================================
  if (speakerId === 'student' || (speakerId as any).isStudentRole) {
    // 检测"单独"相关意图
    const soloPatterns = [
      /单独.*谈|谈.*单独/,
      /私下.*谈|谈.*私下/,
      /跟(\S+).*单独|和(\S+).*单独/,
      /请其他.*回避/,
      /其他.*先.*出去/,
      /其他人.*离开/,
      /我们.*单独聊/,
      /单独聊/,
      /借一步/,
      /出去说/,
      /换个地方/,
      /单独了解/,
      /一对一/,
    ];
    
    for (const pattern of soloPatterns) {
      if (pattern.test(content)) {
        // 提取要保留的角色名（如果有）
        const nameMatch = content.match(/跟(\S+)|和(\S+)|与(\S+)|找(\S+)/);
        const targetName = nameMatch?.[1] || nameMatch?.[2] || nameMatch?.[3] || nameMatch?.[4];
        
        let keepCharacterIds: string[] = [];
        
        if (targetName) {
          // 找到目标角色，只保留该角色
          const targetChar = npcCharacters.find(c => 
            c.name.includes(targetName) || targetName.includes(c.name)
          );
          if (targetChar) {
            keepCharacterIds = [targetChar.id];
          }
        }
        
        // 计算需要离场的角色
        const charactersToExit = activeCharacterIds.filter(id => 
          id !== 'student' && 
          !keepCharacterIds.includes(id) &&
          npcCharacters.some(c => c.id === id)
        );
        
        if (charactersToExit.length > 0) {
          log.info('[离场意图] 检测到单独交谈意图', {
            speakerId,
            content: content.slice(0, 50),
            targetName,
            keepCharacterIds,
            charactersToExit,
          });
          
          return {
            hasIntent: true,
            intentType: 'exclude_others',
            charactersToExit,
            charactersToEnter: [],
            reason: `学生请求与${targetName || '特定角色'}单独交谈`,
          };
        }
      }
    }
    
    // 检测"叫某人过来"
    const callPatterns = [
      /叫(\S+).*过来|请(\S+).*过来/,
      /把(\S+).*叫来/,
      /让(\S+).*进来/,
      /叫(\S+)来/,
      /请(\S+).*/,

,
      /(\S+).*回来|叫(\S+).*回来/,
      /让(\S+).*回来/,
      /把(\S+).*叫回来/,
      /通知(\S+).*过来/,
      /喊(\S+).*过来/,
      /(\S+).*在哪|(\S+)在哪/,
      /找(\S+)/,
      /叫(\S+)|请(\S+)/,
    ];
    
    for (const pattern of callPatterns) {
      if (pattern && pattern.test(content)) {
        const nameMatch = content.match(pattern);
        const targetName = nameMatch?.[1] || nameMatch?.[2] || nameMatch?.[3] || nameMatch?.[4];
        
        if (targetName) {
          const targetChar = npcCharacters.find(c => 
            c.name.includes(targetName) || targetName.includes(c.name)
          );
          
          // ⭐ 目标角色存在且当前不在场
          if (targetChar && !activeCharacterIds.includes(targetChar.id)) {
            log.info('[进场意图] 检测到叫人意图', {
              speakerId,
              content: content.slice(0, 50),
              targetName,
              targetCharId: targetChar.id,
            });
            
            return {
              hasIntent: true,
              intentType: 'include_specific',
              charactersToExit: [],
              charactersToEnter: [targetChar.id],
              reason: `学生请求${targetName}到场`,
            };
          }
        }
      }
    }
  }
  
  // ========================================
  // 场景 2：NPC 主动离场
  // ========================================
  if (speakerId !== 'student' && !(speakerId as any).isStudentRole) {
    // 检测 NPC 离场意图
    const exitPatterns = [
      /我先.*走|我.*先走/,
      /我.*离开/,
      /我还有.*事/,
      /我.*忙/,
      /你们.*聊|你们谈/,
      /不打扰/,
      /先.*告辞/,
      /失陪/,
      /我.*出去/,
      /我.*回避/,
      /我.*先.*回去/,
      /那.*我.*先/,
    ];
    
    for (const pattern of exitPatterns) {
      if (pattern.test(content)) {
        log.info('[离场意图] 检测到 NPC 离场意图', {
          speakerId,
          speakerName,
          content: content.slice(0, 50),
        });
        
        return {
          hasIntent: true,
          intentType: 'self_exit',
          charactersToExit: [speakerId],
          charactersToEnter: [],
          reason: `${speakerName}主动离场`,
        };
      }
    }
  }
  
  // ========================================
  // 场景 3：离场角色主动返场（通过对话暗示）
  // ========================================
  // 注意：离场角色不会直接发言，这个场景用于：
  // - 学生说"XX回来了"时触发
  // - 或者在场景描述中提到角色返回
  
  // 检测学生描述的返场（扩展更多自然表达）
  if (speakerId === 'student' || (speakerId as any).isStudentRole) {
    const returnPatterns = [
      /(\S+).*回来了/,
      /(\S+).*处理完.*回来/,
      /(\S+).*忙完.*回来/,
      /(\S+).*回来了/,
    ];
    
    for (const pattern of returnPatterns) {
      if (pattern.test(content)) {
        const nameMatch = content.match(pattern);
        const targetName = nameMatch?.[1];
        
        if (targetName) {
          const targetChar = npcCharacters.find(c => 
            c.name.includes(targetName) || targetName.includes(c.name)
          );
          
          // ⭐ 目标角色存在且当前不在场
          if (targetChar && !activeCharacterIds.includes(targetChar.id)) {
            log.info('[进场意图] 检测到返场描述', {
              speakerId,
              content: content.slice(0, 50),
              targetName,
              targetCharId: targetChar.id,
            });
            
            return {
              hasIntent: true,
              intentType: 'include_specific',
              charactersToExit: [],
              charactersToEnter: [targetChar.id],
              reason: `${targetName}返回场景`,
            };
          }
        }
      }
    }
  }
  
  return noIntent;
}

/**
 * 使用 LLM 分析复杂的离场意图
 * 
 * 当关键词匹配无法判断时，使用 LLM 进行语义分析
 */
export async function detectPresenceIntentWithLLM(
  speakerId: string,
  speakerName: string,
  content: string,
  scenario: TrainingScenario,
  aiCallFn: (systemPrompt: string, userPrompt: string) => Promise<string>
): Promise<PresenceIntentResult> {
  const npcCharacters = scenario.characters.filter(c => c.id !== 'student' && !(c as any).isStudentRole);
  const activeCharacterIds = scenario.activeCharacterIds || scenario.characters.map(c => c.id);
  
  const systemPrompt = `你是一个对话意图分析专家。请分析对话中是否包含角色进场/离场的意图。

在场角色：${activeCharacterIds.map(id => {
  const char = scenario.characters.find(c => c.id === id);
  return char ? `${char.name}(${char.id})` : id;
}).join('、')}

所有角色：${npcCharacters.map(c => `${c.name}(${c.id})`).join('、')}`;

  const userPrompt = `分析以下对话中是否包含角色进场/离场的意图。

说话人：${speakerName}(${speakerId})
内容：${content}

请判断：
1. 是否有角色要离场？如果有，是哪些角色？
2. 是否有角色要进场？如果有，是哪些角色？

返回 JSON 格式：
{
  "hasIntent": boolean,
  "charactersToExit": ["角色ID"],
  "charactersToEnter": ["角色ID"],
  "reason": "原因描述"
}

如果没有任何进场/离场意图，返回 {"hasIntent": false, "charactersToExit": [], "charactersToEnter": [], "reason": ""}`;

  try {
    const response = await aiCallFn(systemPrompt, userPrompt);
    
    // 解析 JSON
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const result = JSON.parse(jsonMatch[0]);
      
      // 验证角色 ID
      const validExitIds = (result.charactersToExit || []).filter((id: string) => 
        npcCharacters.some(c => c.id === id)
      );
      const validEnterIds = (result.charactersToEnter || []).filter((id: string) => 
        npcCharacters.some(c => c.id === id)
      );
      
      if (result.hasIntent && (validExitIds.length > 0 || validEnterIds.length > 0)) {
        log.info('[LLM离场意图] 检测到意图', {
          speakerId,
          content: content.slice(0, 50),
          charactersToExit: validExitIds,
          charactersToEnter: validEnterIds,
          reason: result.reason,
        });
        
        return {
          hasIntent: true,
          intentType: validExitIds.length > 0 ? 'exclude_others' : 'include_specific',
          charactersToExit: validExitIds,
          charactersToEnter: validEnterIds,
          reason: result.reason,
        };
      }
    }
  } catch (error) {
    log.error('[LLM离场意图] 分析失败', { error });
  }
  
  return {
    hasIntent: false,
    intentType: 'none',
    charactersToExit: [],
    charactersToEnter: [],
    reason: '',
  };
}

/**
 * 检查角色是否应该进场
 */
export function shouldCharacterEnter(
  character: TrainingCharacter,
  context: {
    scenario: TrainingScenario;
    currentTaskIndex: number;
    dialogueCount: number;
    recentEvents?: string[];
  }
): boolean {
  // 如果已经进场，不需要再进场
  if (isCharacterInScene(character.id, context.scenario)) {
    return false;
  }
  
  // 检查进场条件
  const presence = character.scenePresence;
  if (!presence?.enterCondition) {
    // 没有进场条件，默认进场
    return true;
  }
  
  return checkPresenceCondition(presence.enterCondition, context);
}

/**
 * 检查角色是否应该离场
 */
export function shouldCharacterExit(
  character: TrainingCharacter,
  context: {
    scenario: TrainingScenario;
    currentTaskIndex: number;
    dialogueCount: number;
    recentEvents?: string[];
  }
): boolean {
  // 如果已经不在场，不需要离场
  if (!isCharacterInScene(character.id, context.scenario)) {
    return false;
  }
  
  // 检查离场条件
  const presence = character.scenePresence;
  if (!presence?.exitCondition) {
    // 没有离场条件，不离场
    return false;
  }
  
  return checkPresenceCondition(presence.exitCondition, context);
}

// ==================== 进场/离场操作 ====================

/**
 * 让角色进场
 */
export function enterCharacter(
  characterId: string,
  scenario: TrainingScenario,
  reason: string = '剧情发展'
): {
  scenario: TrainingScenario;
  event: PresenceEvent;
} {
  const character = scenario.characters.find(c => c.id === characterId);
  
  // 更新在场角色列表
  const activeCharacterIds = scenario.activeCharacterIds || 
    scenario.characters.map(c => c.id);
  
  if (activeCharacterIds.includes(characterId)) {
    log.warn('[角色已在场]', { characterId });
    return {
      scenario,
      event: {
        characterId,
        characterName: character?.name,
        type: 'enter',
        reason: '角色已在场',
        timestamp: new Date().toISOString(),
      },
    };
  }
  
  const newActiveCharacterIds = [...activeCharacterIds, characterId];
  
  // 创建进场事件
  const event: PresenceEvent = {
    characterId,
    characterName: character?.name,
    type: 'enter',
    reason,
    timestamp: new Date().toISOString(),
    dialogue: character?.scenePresence?.enterDialogue,
  };
  
  // 更新进场/离场历史
  const presenceHistory = [...(scenario.presenceHistory || []), event];
  
  return {
    scenario: {
      ...scenario,
      activeCharacterIds: newActiveCharacterIds,
      presenceHistory,
    },
    event,
  };
}

/**
 * 让角色离场
 */
export function exitCharacter(
  characterId: string,
  scenario: TrainingScenario,
  reason: string = '剧情发展'
): {
  scenario: TrainingScenario;
  event: PresenceEvent;
} {
  const character = scenario.characters.find(c => c.id === characterId);
  
  // 更新在场角色列表
  const activeCharacterIds = scenario.activeCharacterIds || 
    scenario.characters.map(c => c.id);
  
  if (!activeCharacterIds.includes(characterId)) {
    log.warn('[角色不在场]', { characterId });
    return {
      scenario,
      event: {
        characterId,
        characterName: character?.name,
        type: 'exit',
        reason: '角色不在场',
        timestamp: new Date().toISOString(),
      },
    };
  }
  
  const newActiveCharacterIds = activeCharacterIds.filter(id => id !== characterId);
  
  // 创建离场事件
  const event: PresenceEvent = {
    characterId,
    characterName: character?.name,
    type: 'exit',
    reason,
    timestamp: new Date().toISOString(),
    dialogue: character?.scenePresence?.exitDialogue,
  };
  
  // 更新进场/离场历史
  const presenceHistory = [...(scenario.presenceHistory || []), event];
  
  return {
    scenario: {
      ...scenario,
      activeCharacterIds: newActiveCharacterIds,
      presenceHistory,
    },
    event,
  };
}

// ==================== 自动检查和执行 ====================

/**
 * 自动检查并执行进场/离场
 */
export function autoCheckPresence(
  scenario: TrainingScenario,
  context: {
    currentTaskIndex: number;
    dialogueCount: number;
    recentEvents?: string[];
  }
): {
  scenario: TrainingScenario;
  events: PresenceEvent[];
} {
  let updatedScenario = { ...scenario };
  const events: PresenceEvent[] = [];
  
  // 检查每个角色
  for (const character of scenario.characters) {
    // 检查进场
    if (shouldCharacterEnter(character, { ...context, scenario: updatedScenario })) {
      const result = enterCharacter(
        character.id, 
        updatedScenario, 
        `条件满足：${character.scenePresence?.enterCondition?.description || '自动进场'}`
      );
      updatedScenario = result.scenario;
      events.push(result.event);
      log.info('[角色进场]', { 
        characterId: character.id, 
        characterName: character.name 
      });
    }
    
    // 检查离场
    if (shouldCharacterExit(character, { ...context, scenario: updatedScenario })) {
      const result = exitCharacter(
        character.id, 
        updatedScenario, 
        `条件满足：${character.scenePresence?.exitCondition?.description || '自动离场'}`
      );
      updatedScenario = result.scenario;
      events.push(result.event);
      log.info('[角色离场]', { 
        characterId: character.id, 
        characterName: character.name 
      });
    }
  }
  
  return { scenario: updatedScenario, events };
}

// ==================== 初始化 ====================

/**
 * 初始化在场角色列表
 * 
 * 根据角色的进场条件，设置初始在场角色
 */
export function initializeActiveCharacters(
  scenario: TrainingScenario
): TrainingScenario {
  const activeCharacterIds: string[] = [];
  
  for (const character of scenario.characters) {
    // ⭐ 学生角色不需要在场标记（由真人扮演）
    if (character.id === 'student' || (character as any).isStudentRole) {
      continue;
    }
    
    const presence = character.scenePresence;
    
    // 如果没有进场条件，或者进场条件是"任务开始"且是第一个任务，则默认在场
    if (!presence?.enterCondition || 
        presence.enterCondition.type === 'task_start' && 
        presence.enterCondition.params?.taskIndex === 0) {
      activeCharacterIds.push(character.id);
    }
  }
  
  log.info('[初始化在场角色]', { 
    total: scenario.characters.length,
    active: activeCharacterIds.length,
    characterIds: activeCharacterIds,
  });
  
  return {
    ...scenario,
    activeCharacterIds,
    presenceHistory: [],
  };
}

// ==================== 导出 ====================

export type { PresenceEvent, ScenePresenceCondition };
