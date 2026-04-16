/**
 * 状态同步器
 * 
 * 设计理念：
 * 1. 记录 NPC 的状态变化（情绪、在场/离场、态度）
 * 2. 生成状态快照注入到 NPC 提示词
 * 3. 计算场景氛围
 * 4. 让 NPC 知道彼此的状态，实现更真实的互动
 * 
 * 借鉴 PBL 的优势：
 * - PBL 的 AI 导演知道所有角色状态
 * - 主项目的独立智能体也需要知道其他角色的状态
 */

import { createLogger } from '@/lib/logger';
import type { TrainingScenario, TrainingCharacter } from './types';
import type { EmotionType, NPCEmotionState } from './npc-emotion-state';

const log = createLogger('state-sync');

// ============================================
// 类型定义
// ============================================

/**
 * 状态变化事件
 */
export interface StateChangeEvent {
  type: 'emotion_shift' | 'presence_change' | 'attitude_shift' | 'task_progress';
  timestamp: string;
  
  // 情绪变化
  emotionData?: {
    characterId: string;
    characterName: string;
    fromEmotion: EmotionType;
    toEmotion: EmotionType;
  };
  
  // 在场状态变化
  presenceData?: {
    characterId: string;
    characterName: string;
    action: 'enter' | 'exit';
    reason?: string;
  };
  
  // 态度变化
  attitudeData?: {
    characterId: string;
    characterName: string;
    fromAttitude: number;  // -1 到 1
    toAttitude: number;
  };
  
  // 任务进度
  taskData?: {
    taskIndex: number;
    taskTitle: string;
    status: 'completed' | 'failed' | 'in_progress';
  };
}

/**
 * 状态快照（注入到 NPC 提示词）
 */
export interface StateSnapshot {
  // 在场角色状态
  presentCharacters: Array<{
    id: string;
    name: string;
    role: string;
    emotion: EmotionType;
    attitude: number;  // 对学生的态度 -1 到 1
  }>;
  
  // 离场角色
  absentCharacters: Array<{
    id: string;
    name: string;
    role: string;
  }>;
  
  // 最近的状态变化（用于 NPC 响应）
  recentChanges: StateChangeEvent[];
  
  // 场景氛围
  atmosphere: {
    tension: number;       // 紧张度 0-1
    collaboration: number; // 合作程度 0-1
    progress: number;      // 进度感 0-1
  };
}

/**
 * 状态同步器配置
 */
export interface StateSyncConfig {
  // 情绪变化阈值（只有超过阈值才广播）
  emotionShiftThreshold?: number;
  // 态度变化阈值
  attitudeShiftThreshold?: number;
  // 保留最近多少条状态变化
  maxRecentChanges?: number;
}

// ============================================
// 状态同步器类
// ============================================

export function createStateSyncService(config: StateSyncConfig = {}) {
  const {
    emotionShiftThreshold = 0.3,
    attitudeShiftThreshold = 0.2,
    maxRecentChanges = 10,
  } = config;

  // 状态变化历史
  const stateChangeHistory: StateChangeEvent[] = [];

  /**
   * 记录状态变化
   */
  function recordStateChange(event: StateChangeEvent) {
    stateChangeHistory.push(event);
    
    // 保持历史记录不超过最大值
    if (stateChangeHistory.length > maxRecentChanges) {
      stateChangeHistory.shift();
    }
    
    log.info('[状态变化]', { type: event.type });
  }

  /**
   * 检测并记录情绪变化
   */
  function detectEmotionShift(params: {
    characterId: string;
    characterName: string;
    previousState: NPCEmotionState;
    currentState: NPCEmotionState;
  }): StateChangeEvent | null {
    const { characterId, characterName, previousState, currentState } = params;
    
    // 检查主导情绪是否变化
    if (previousState.primaryEmotion !== currentState.primaryEmotion) {
      // 计算变化强度
      const intensity = Math.abs(
        currentState.pad.arousal - previousState.pad.arousal
      ) + Math.abs(
        currentState.pad.pleasure - previousState.pad.pleasure
      ) / 2;
      
      // 只有超过阈值才记录
      if (intensity >= emotionShiftThreshold) {
        const event: StateChangeEvent = {
          type: 'emotion_shift',
          timestamp: new Date().toISOString(),
          emotionData: {
            characterId,
            characterName,
            fromEmotion: previousState.primaryEmotion,
            toEmotion: currentState.primaryEmotion,
          },
        };
        
        recordStateChange(event);
        return event;
      }
    }
    
    return null;
  }

  /**
   * 检测并记录态度变化
   */
  function detectAttitudeShift(params: {
    characterId: string;
    characterName: string;
    previousAttitude: number;
    currentAttitude: number;
  }): StateChangeEvent | null {
    const { characterId, characterName, previousAttitude, currentAttitude } = params;
    
    const delta = Math.abs(currentAttitude - previousAttitude);
    
    if (delta >= attitudeShiftThreshold) {
      const event: StateChangeEvent = {
        type: 'attitude_shift',
        timestamp: new Date().toISOString(),
        attitudeData: {
          characterId,
          characterName,
          fromAttitude: previousAttitude,
          toAttitude: currentAttitude,
        },
      };
      
      recordStateChange(event);
      return event;
    }
    
    return null;
  }

  /**
   * 记录进场/离场事件
   */
  function recordPresenceChange(params: {
    characterId: string;
    characterName: string;
    action: 'enter' | 'exit';
    reason?: string;
  }): StateChangeEvent {
    const { characterId, characterName, action, reason } = params;
    
    const event: StateChangeEvent = {
      type: 'presence_change',
      timestamp: new Date().toISOString(),
      presenceData: {
        characterId,
        characterName,
        action,
        reason,
      },
    };
    
    recordStateChange(event);
    return event;
  }

  /**
   * 记录任务进度变化
   */
  function recordTaskProgress(params: {
    taskIndex: number;
    taskTitle: string;
    status: 'completed' | 'failed' | 'in_progress';
  }): StateChangeEvent {
    const { taskIndex, taskTitle, status } = params;
    
    const event: StateChangeEvent = {
      type: 'task_progress',
      timestamp: new Date().toISOString(),
      taskData: {
        taskIndex,
        taskTitle,
        status,
      },
    };
    
    recordStateChange(event);
    return event;
  }

  /**
   * 生成状态快照（注入到 NPC 提示词）
   */
  function generateSnapshot(params: {
    scenario: TrainingScenario;
    emotionStates: Map<string, NPCEmotionState>;
  }): StateSnapshot {
    const { scenario, emotionStates } = params;
    
    // 在场角色
    const presentCharacterIds = scenario.activeCharacterIds || scenario.characters.map(c => c.id);
    const presentCharacters = scenario.characters
      .filter(c => presentCharacterIds.includes(c.id))
      .map(c => {
        const emotionState = emotionStates.get(c.id);
        return {
          id: c.id,
          name: c.name,
          role: c.role || '角色',
          emotion: emotionState?.primaryEmotion || 'neutral' as EmotionType,
          attitude: emotionState?.attitudeTowardStudent || 0,
        };
      });
    
    // 离场角色
    const absentCharacters = scenario.characters
      .filter(c => !presentCharacterIds.includes(c.id))
      .map(c => ({
        id: c.id,
        name: c.name,
        role: c.role || '角色',
      }));
    
    // 最近变化
    const recentChanges = stateChangeHistory.slice(-5);
    
    // 氛围
    const atmosphere = calculateAtmosphere(presentCharacters, recentChanges);
    
    return {
      presentCharacters,
      absentCharacters,
      recentChanges,
      atmosphere,
    };
  }

  /**
   * 计算场景氛围
   */
  function calculateAtmosphere(
    presentCharacters: StateSnapshot['presentCharacters'],
    recentChanges: StateChangeEvent[]
  ): StateSnapshot['atmosphere'] {
    // 紧张度：基于负面情绪
    const negativeEmotions = presentCharacters.filter(c => 
      ['anger', 'fear', 'disgust', 'sadness', 'frustration'].includes(c.emotion)
    ).length;
    const tension = Math.min(1, negativeEmotions / Math.max(1, presentCharacters.length) * 1.5);
    
    // 合作程度：基于正面态度
    const avgAttitude = presentCharacters.length > 0
      ? presentCharacters.reduce((sum, c) => sum + c.attitude, 0) / presentCharacters.length
      : 0;
    const collaboration = (avgAttitude + 1) / 2;  // -1~1 转换为 0~1
    
    // 进度感：基于任务完成
    const completedTasks = recentChanges.filter(e => 
      e.type === 'task_progress' && e.taskData?.status === 'completed'
    ).length;
    const progress = Math.min(1, completedTasks * 0.2);
    
    return {
      tension,
      collaboration,
      progress,
    };
  }

  /**
   * 生成状态文本（注入到 NPC 提示词）
   */
  function generateStateText(snapshot: StateSnapshot): string {
    const lines: string[] = [];
    
    // 在场角色状态
    if (snapshot.presentCharacters.length > 0) {
      lines.push('## 在场角色状态');
      snapshot.presentCharacters.forEach(c => {
        const emotionText = getEmotionText(c.emotion);
        const attitudeText = c.attitude > 0.3 ? '友好' : c.attitude < -0.3 ? '冷淡' : '中立';
        lines.push(`- ${c.name}（${c.role}）：情绪${emotionText}，对学生${attitudeText}`);
      });
    }
    
    // 离场角色
    if (snapshot.absentCharacters.length > 0) {
      lines.push('\n## 离场角色');
      snapshot.absentCharacters.forEach(c => {
        lines.push(`- ${c.name}（${c.role}）：已离场`);
      });
    }
    
    // 最近变化
    if (snapshot.recentChanges.length > 0) {
      lines.push('\n## 最近发生');
      snapshot.recentChanges.slice(-3).forEach(change => {
        if (change.type === 'emotion_shift' && change.emotionData) {
          lines.push(`- ${change.emotionData.characterName}的情绪从${getEmotionText(change.emotionData.fromEmotion)}变为${getEmotionText(change.emotionData.toEmotion)}`);
        } else if (change.type === 'presence_change' && change.presenceData) {
          const action = change.presenceData.action === 'enter' ? '进入场景' : '离开场景';
          lines.push(`- ${change.presenceData.characterName}${action}`);
        } else if (change.type === 'task_progress' && change.taskData) {
          const statusText = change.taskData.status === 'completed' ? '已完成' : 
                             change.taskData.status === 'failed' ? '失败' : '进行中';
          lines.push(`- 任务"${change.taskData.taskTitle}"${statusText}`);
        }
      });
    }
    
    // 氛围
    lines.push('\n## 场景氛围');
    if (snapshot.atmosphere.tension > 0.6) {
      lines.push('气氛紧张，存在冲突或压力');
    } else if (snapshot.atmosphere.collaboration > 0.6) {
      lines.push('气氛和谐，各方积极合作');
    } else {
      lines.push('气氛一般，各方保持距离');
    }
    
    return lines.join('\n');
  }

  /**
   * 获取最近的状态变化
   */
  function getRecentChanges(count: number = 5): StateChangeEvent[] {
    return stateChangeHistory.slice(-count);
  }

  /**
   * 清空历史记录
   */
  function clearHistory() {
    stateChangeHistory.length = 0;
  }

  return {
    recordStateChange,
    detectEmotionShift,
    detectAttitudeShift,
    recordPresenceChange,
    recordTaskProgress,
    generateSnapshot,
    generateStateText,
    getRecentChanges,
    clearHistory,
  };
}

// ============================================
// 辅助函数
// ============================================

/**
 * 情绪类型转文字
 */
function getEmotionText(emotion: EmotionType): string {
  const emotionMap: Record<string, string> = {
    joy: '愉悦',
    trust: '信任',
    fear: '恐惧',
    surprise: '惊讶',
    sadness: '悲伤',
    disgust: '厌恶',
    anger: '愤怒',
    anticipation: '期待',
    neutral: '平静',
    frustrated: '沮丧',
    excited: '兴奋',
    calm: '冷静',
  };
  return emotionMap[emotion] || emotion;
}
