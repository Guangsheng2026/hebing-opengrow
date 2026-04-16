/**
 * 世界状态管理系统
 * 
 * 核心原理：
 * - 追踪场景中的所有客观事实（位置、时间、物品、关系）
 * - NPC 可以查询世界状态来获取客观信息
 * - 世界状态变化触发事件，驱动剧情发展
 */

import type { TrainingScenario, TrainingCharacter, DialogueMessage } from './types';

// ============================================
// 类型定义
// ============================================

/**
 * 世界状态
 */
export interface WorldState {
  /** 场景 ID */
  scenarioId: string;
  
  /** 会话 ID */
  sessionId: string;
  
  /** 位置信息 */
  location: {
    current: string;
    description: string;
    background?: string;
  };
  
  /** 时间信息 */
  time: {
    current: string;
    elapsed: number;  // 经过的时间（分钟）
    day: number;
  };
  
  /** 角色状态 */
  characters: {
    [characterId: string]: CharacterWorldState;
  };
  
  /** 物品状态 */
  items: {
    [itemId: string]: ItemState;
  };
  
  /** 剧情标志（用于分支判断） */
  plotFlags: {
    [flagName: string]: boolean | number | string;
  };
  
  /** 任务进度 */
  questProgress: {
    [questId: string]: {
      status: 'not_started' | 'in_progress' | 'completed' | 'failed';
      progress: number;  // 0-100
      checkpoints?: string[];
      currentCheckpoint?: string;
    };
  };
  
  /** 关系值（角色之间的关系） */
  relationships: {
    [pairKey: string]: number;  // "characterA_characterB": -100 到 100
  };
  
  /** 事件历史 */
  eventHistory: WorldEvent[];
  
  /** 最后更新时间 */
  lastUpdated: string;
}

/**
 * 角色在世界中的状态
 */
export interface CharacterWorldState {
  characterId: string;
  name: string;
  
  /** 位置 */
  position?: { x: number; y: number };
  
  /** 是否在场 */
  isPresent: boolean;
  
  /** 情绪状态 */
  emotion: string;
  
  /** 信任度（对学生） */
  trustLevel: number;  // 0-100
  
  /** 态度 */
  attitude: 'friendly' | 'neutral' | 'hostile' | 'suspicious';
  
  /** 已完成的行为 */
  actions: string[];
  
  /** 与学生的共识 */
  agreements: string[];
  
  /** 与学生的分歧 */
  disagreements: string[];
  
  /** 知道的秘密 */
  secrets: string[];
}

/**
 * 物品状态
 */
export interface ItemState {
  itemId: string;
  name: string;
  location: string;  // 位置或持有者
  status: 'available' | 'hidden' | 'destroyed' | 'used';
  description?: string;
}

/**
 * 世界事件
 */
export interface WorldEvent {
  id: string;
  timestamp: string;
  type: 'dialogue' | 'action' | 'item_change' | 'location_change' | 'plot_flag' | 'relationship_change';
  description: string;
  characterId?: string;
  data?: Record<string, any>;
}

// ============================================
// 世界状态初始化
// ============================================

/**
 * 从场景初始化世界状态
 */
export function initializeWorldState(
  scenario: TrainingScenario,
  sessionId: string
): WorldState {
  const characters: WorldState['characters'] = {};
  
  // 初始化每个角色的状态
  for (const char of scenario.characters) {
    characters[char.id] = {
      characterId: char.id,
      name: char.name,
      position: char.position,
      isPresent: true,  // 默认都在场
      emotion: char.initialEmotion || 'calm',
      trustLevel: 50,  // 初始信任度 50%
      attitude: char.stance === 'friendly' ? 'friendly' : 
                char.stance === 'hostile' ? 'hostile' : 'neutral',
      actions: [],
      agreements: [],
      disagreements: [],
      secrets: [],
    };
  }
  
  // 从 FactList 加载初始状态（如果有）
  const factList = (scenario as any).factList;
  let initialTime = '第1天';
  let initialLocation = '场景';
  let initialDescription = scenario.description;
  
  if (factList?.sceneBase) {
    initialTime = factList.sceneBase.time || initialTime;
    initialLocation = factList.sceneBase.location || initialLocation;
    initialDescription = factList.sceneBase.background || initialDescription;
  }
  
  return {
    scenarioId: scenario.id,
    sessionId,
    location: {
      current: initialLocation,
      description: initialDescription,
      background: scenario.background?.description,
    },
    time: {
      current: initialTime,
      elapsed: 0,
      day: 1,
    },
    characters,
    items: {},
    plotFlags: {},
    questProgress: {},
    relationships: initializeRelationships(scenario.characters),
    eventHistory: [],
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * 初始化角色关系
 */
function initializeRelationships(characters: TrainingCharacter[]): Record<string, number> {
  const relationships: Record<string, number> = {};
  
  for (let i = 0; i < characters.length; i++) {
    for (let j = i + 1; j < characters.length; j++) {
      const charA = characters[i];
      const charB = characters[j];
      
      // 初始化关系值（默认中立）
      const key = `${charA.id}_${charB.id}`;
      relationships[key] = 0;
    }
  }
  
  // 初始化与学生的关系（假设学生对所有 NPC 初始关系为 0）
  for (const char of characters) {
    if (char.id !== 'student') {
      relationships[`student_${char.id}`] = 0;
    }
  }
  
  return relationships;
}

// ============================================
// 世界状态更新
// ============================================

/**
 * 从对话更新世界状态
 */
export function updateWorldStateFromDialogue(
  worldState: WorldState,
  dialogue: DialogueMessage,
  evaluation?: {
    behaviorType?: string;
    overallScore?: number;
  }
): WorldState {
  const newState = { ...worldState };
  newState.eventHistory = [...worldState.eventHistory];
  
  // 1. 记录对话事件
  newState.eventHistory.push({
    id: `event-${Date.now()}`,
    timestamp: new Date().toISOString(),
    type: 'dialogue',
    description: `${dialogue.speakerName}: ${dialogue.content.slice(0, 50)}...`,
    characterId: dialogue.speakerId,
  });
  
  // 2. 更新角色情绪和信任（如果学生发言）
  if (dialogue.speakerId === 'student' && evaluation) {
    for (const charId of Object.keys(newState.characters)) {
      if (charId === 'student') continue;
      
      const charState = newState.characters[charId];
      
      // 根据评估结果调整信任度
      if (evaluation.overallScore !== undefined) {
        const scoreDelta = (evaluation.overallScore - 50) / 10;  // -5 到 +5
        charState.trustLevel = Math.max(0, Math.min(100, 
          charState.trustLevel + scoreDelta
        ));
      }
      
      // 根据行为类型调整态度
      if (evaluation.behaviorType) {
        switch (evaluation.behaviorType) {
          case 'professional':
            charState.trustLevel += 5;
            break;
          case 'learning':
            charState.trustLevel += 2;
            break;
          case 'disruptive':
            charState.trustLevel -= 10;
            charState.attitude = 'hostile';
            break;
          case 'passive':
            charState.trustLevel -= 3;
            break;
        }
      }
    }
  }
  
  // 3. 更新时间
  newState.time = {
    ...newState.time,
    elapsed: newState.time.elapsed + 1,
  };
  
  newState.lastUpdated = new Date().toISOString();
  
  return newState;
}

/**
 * 设置剧情标志
 */
export function setPlotFlag(
  worldState: WorldState,
  flagName: string,
  value: boolean | number | string
): WorldState {
  return {
    ...worldState,
    plotFlags: {
      ...worldState.plotFlags,
      [flagName]: value,
    },
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * 检查剧情标志
 */
export function checkPlotFlag(
  worldState: WorldState,
  flagName: string,
  expectedValue?: boolean | number | string
): boolean {
  const value = worldState.plotFlags[flagName];
  
  if (expectedValue === undefined) {
    return !!value;
  }
  
  return value === expectedValue;
}

/**
 * 更新角色关系
 */
export function updateRelationship(
  worldState: WorldState,
  characterAId: string,
  characterBId: string,
  delta: number
): WorldState {
  const key = `${characterAId}_${characterBId}`;
  const reverseKey = `${characterBId}_${characterAId}`;
  
  const currentValue = worldState.relationships[key] ?? 
                       worldState.relationships[reverseKey] ?? 0;
  
  return {
    ...worldState,
    relationships: {
      ...worldState.relationships,
      [key]: Math.max(-100, Math.min(100, currentValue + delta)),
    },
    lastUpdated: new Date().toISOString(),
  };
}

// ============================================
// 世界状态查询
// ============================================

/**
 * 获取 NPC 可以查询的客观信息
 */
export function getNPCObservableFacts(worldState: WorldState): string {
  const facts: string[] = [];
  
  // 1. 位置信息
  facts.push(`当前地点：${worldState.location.current}`);
  facts.push(`时间：${worldState.time.current}`);
  
  // 2. 在场角色
  const presentChars = Object.values(worldState.characters)
    .filter(c => c.isPresent);
  
  if (presentChars.length > 0) {
    facts.push(`在场人员：${presentChars.map(c => c.name).join('、')}`);
  }
  
  // 3. 角色态度（基于关系）
  for (const char of presentChars) {
    if (char.characterId === 'student') continue;
    
    const relationKey = `student_${char.characterId}`;
    const relationship = worldState.relationships[relationKey] ?? 0;
    
    if (relationship > 20) {
      facts.push(`${char.name} 对你比较信任`);
    } else if (relationship < -20) {
      facts.push(`${char.name} 对你有些不满`);
    }
  }
  
  // 4. 任务进度（如果有）
  for (const [questId, progress] of Object.entries(worldState.questProgress)) {
    if (progress.status === 'in_progress') {
      facts.push(`任务"${questId}"进行中（${progress.progress}%）`);
    }
  }
  
  return facts.join('\n');
}

/**
 * 获取角色的世界状态快照
 */
export function getCharacterWorldSnapshot(
  worldState: WorldState,
  characterId: string
): {
  location: string;
  time: string;
  presentCharacters: string[];
  selfState: CharacterWorldState;
  recentEvents: WorldEvent[];
} {
  const presentChars = Object.values(worldState.characters)
    .filter(c => c.isPresent && c.characterId !== characterId);
  
  return {
    location: worldState.location.current,
    time: worldState.time.current,
    presentCharacters: presentChars.map(c => c.name),
    selfState: worldState.characters[characterId],
    recentEvents: worldState.eventHistory.slice(-5),
  };
}

// ============================================
// 世界状态持久化
// ============================================

/**
 * 序列化为 JSON（用于存储）
 */
export function serializeWorldState(worldState: WorldState): string {
  return JSON.stringify(worldState);
}

/**
 * 从 JSON 反序列化
 */
export function deserializeWorldState(json: string): WorldState {
  return JSON.parse(json);
}

/**
 * 计算状态变化摘要（用于提示词）
 */
export function summarizeStateChanges(
  oldState: WorldState,
  newState: WorldState
): string {
  const changes: string[] = [];
  
  // 位置变化
  if (oldState.location.current !== newState.location.current) {
    changes.push(`地点从"${oldState.location.current}"变为"${newState.location.current}"`);
  }
  
  // 时间变化
  if (oldState.time.elapsed !== newState.time.elapsed) {
    changes.push(`时间过去 ${newState.time.elapsed - oldState.time.elapsed} 分钟`);
  }
  
  // 角色情绪变化
  for (const [charId, newChar] of Object.entries(newState.characters)) {
    const oldChar = oldState.characters[charId];
    if (oldChar && oldChar.emotion !== newChar.emotion) {
      changes.push(`${newChar.name} 的情绪从"${oldChar.emotion}"变为"${newChar.emotion}"`);
    }
  }
  
  // 关系变化
  for (const [key, newValue] of Object.entries(newState.relationships)) {
    const oldValue = oldState.relationships[key] ?? 0;
    if (oldValue !== newValue) {
      const [charA, charB] = key.split('_');
      const charAName = newState.characters[charA]?.name || charA;
      const charBName = newState.characters[charB]?.name || charB;
      const change = newValue - oldValue;
      changes.push(`${charAName}和${charBName}的关系变化了 ${change > 0 ? '+' : ''}${change}`);
    }
  }
  
  // 剧情标志变化
  for (const [flag, value] of Object.entries(newState.plotFlags)) {
    if (oldState.plotFlags[flag] !== value) {
      changes.push(`剧情标志 "${flag}" 设置为 ${value}`);
    }
  }
  
  return changes.length > 0 
    ? `最近发生的变化：\n${changes.map(c => `- ${c}`).join('\n')}`
    : '';
}
