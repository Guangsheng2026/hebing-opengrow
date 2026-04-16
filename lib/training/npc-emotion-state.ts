/**
 * NPC 情绪状态系统
 * 
 * 设计理念：
 * 1. NPC 有初始情绪（由人设决定）
 * 2. 情绪会根据学生行为动态变化
 * 3. 情绪影响 NPC 的回复风格
 * 
 * 情绪维度（PAD 模型）：
 * - Pleasure（愉悦度）：愉快 vs 不愉快
 * - Arousal（激活度）：激动 vs 平静
 * - Dominance（主导度）：掌控 vs 被动
 */

import { createLogger } from '@/lib/logger';

const log = createLogger('npc-emotion');

// ==================== 类型定义 ====================

/**
 * 情绪类型
 */
export type EmotionType = 
  | 'joy'        // 愉悦
  | 'trust'      // 信任
  | 'fear'       // 恐惧
  | 'surprise'   // 惊讶
  | 'sadness'    // 悲伤
  | 'disgust'    // 厌恶
  | 'anger'      // 愤怒
  | 'anticipation'; // 期待

/**
 * PAD 情绪维度
 */
export interface PADDimensions {
  pleasure: number;   // -1 到 1：不愉快到愉快
  arousal: number;    // -1 到 1：平静到激动
  dominance: number;  // -1 到 1：被动到掌控
}

/**
 * NPC 情绪状态
 */
export interface NPCEmotionState {
  // 当前主导情绪
  primaryEmotion: EmotionType;
  
  // PAD 维度值
  pad: PADDimensions;
  
  // 对学生的态度 (-1 到 1：敌意到友好)
  attitudeTowardStudent: number;
  
  // 信任度 (0 到 1)
  trustLevel: number;
  
  // 挫败感 (0 到 1)
  frustrationLevel: number;
  
  // 情绪历史（最近的变化）
  emotionHistory: Array<{
    timestamp: string;
    emotion: EmotionType;
    trigger: string;
    intensity: number;
  }>;
  
  // 最后更新时间
  lastUpdated: string;
}

/**
 * 情绪触发事件
 */
export interface EmotionEvent {
  type: 'student_positive' | 'student_negative' | 'student_neutral' 
      | 'student_aggressive' | 'student_avoidant' | 'task_completed' 
      | 'task_failed' | 'knowledge_correct' | 'knowledge_wrong';
  description: string;
  intensity: number;  // 0 到 1
}

/**
 * 人设到初始情绪的映射
 */
export interface PersonaEmotionConfig {
  // 性格关键词 -> 初始情绪
  initialEmotion: EmotionType;
  initialPAD: PADDimensions;
  initialAttitude: number;
  initialTrust: number;
  
  // 情绪稳定性 (0-1)，值越高情绪越稳定
  emotionalStability: number;
  
  // 情绪敏感度 (0-1)，值越高越容易受影响
  emotionalSensitivity: number;
}

// ==================== 预设配置 ====================

/**
 * 根据角色类型获取默认情绪配置
 */
export function getEmotionConfigByRole(role: string): PersonaEmotionConfig {
  const configs: Record<string, PersonaEmotionConfig> = {
    // 导师：友好、支持、稳定
    mentor: {
      initialEmotion: 'trust',
      initialPAD: { pleasure: 0.5, arousal: 0.2, dominance: 0.3 },
      initialAttitude: 0.7,
      initialTrust: 0.6,
      emotionalStability: 0.8,
      emotionalSensitivity: 0.3,
    },
    
    // 专家：中立、专业
    expert: {
      initialEmotion: 'trust',
      initialPAD: { pleasure: 0.3, arousal: 0.0, dominance: 0.4 },
      initialAttitude: 0.5,
      initialTrust: 0.5,
      emotionalStability: 0.9,
      emotionalSensitivity: 0.2,
    },
    
    // 利益相关方：可能有敌意或期待
    stakeholder: {
      initialEmotion: 'anticipation',
      initialPAD: { pleasure: 0.1, arousal: 0.3, dominance: 0.2 },
      initialAttitude: 0.3,
      initialTrust: 0.4,
      emotionalStability: 0.5,
      emotionalSensitivity: 0.6,
    },
    
    // 合作方：友好、支持
    collaborator: {
      initialEmotion: 'joy',
      initialPAD: { pleasure: 0.6, arousal: 0.3, dominance: 0.1 },
      initialAttitude: 0.6,
      initialTrust: 0.5,
      emotionalStability: 0.6,
      emotionalSensitivity: 0.5,
    },
    
    // 对手：敌意、怀疑
    opponent: {
      initialEmotion: 'anger',
      initialPAD: { pleasure: -0.3, arousal: 0.4, dominance: 0.5 },
      initialAttitude: -0.4,
      initialTrust: 0.2,
      emotionalStability: 0.4,
      emotionalSensitivity: 0.7,
    },
  };
  
  return configs[role] || configs.stakeholder;
}

/**
 * 根据性格描述调整情绪配置
 */
export function adjustEmotionConfigByPersonality(
  baseConfig: PersonaEmotionConfig,
  personality: string
): PersonaEmotionConfig {
  const config = { ...baseConfig };
  const lowerPersonality = personality.toLowerCase();
  
  // 友好/热情
  if (lowerPersonality.includes('友好') || lowerPersonality.includes('热情')) {
    config.initialPAD.pleasure += 0.3;
    config.initialAttitude += 0.2;
    config.initialTrust += 0.1;
  }
  
  // 冷漠/严肃
  if (lowerPersonality.includes('冷漠') || lowerPersonality.includes('严肃')) {
    config.initialPAD.pleasure -= 0.2;
    config.initialAttitude -= 0.1;
    config.emotionalSensitivity -= 0.2;
  }
  
  // 情绪化/敏感
  if (lowerPersonality.includes('情绪化') || lowerPersonality.includes('敏感')) {
    config.emotionalSensitivity += 0.3;
    config.emotionalStability -= 0.2;
  }
  
  // 稳重/冷静
  if (lowerPersonality.includes('稳重') || lowerPersonality.includes('冷静')) {
    config.emotionalStability += 0.3;
    config.initialPAD.arousal -= 0.2;
  }
  
  // 激进/冲动
  if (lowerPersonality.includes('激进') || lowerPersonality.includes('冲动')) {
    config.initialPAD.arousal += 0.3;
    config.emotionalStability -= 0.2;
  }
  
  // 限制范围
  config.initialPAD.pleasure = Math.max(-1, Math.min(1, config.initialPAD.pleasure));
  config.initialPAD.arousal = Math.max(-1, Math.min(1, config.initialPAD.arousal));
  config.initialAttitude = Math.max(-1, Math.min(1, config.initialAttitude));
  config.initialTrust = Math.max(0, Math.min(1, config.initialTrust));
  config.emotionalStability = Math.max(0, Math.min(1, config.emotionalStability));
  config.emotionalSensitivity = Math.max(0, Math.min(1, config.emotionalSensitivity));
  
  return config;
}

// ==================== 情绪状态管理 ====================

/**
 * 创建初始情绪状态
 */
export function createInitialEmotionState(
  role: string,
  personality: string = ''
): NPCEmotionState {
  let config = getEmotionConfigByRole(role);
  config = adjustEmotionConfigByPersonality(config, personality);
  
  return {
    primaryEmotion: config.initialEmotion,
    pad: { ...config.initialPAD },
    attitudeTowardStudent: config.initialAttitude,
    trustLevel: config.initialTrust,
    frustrationLevel: 0,
    emotionHistory: [],
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * 情绪变化规则
 */
const EMOTION_CHANGE_RULES: Record<EmotionEvent['type'], {
  pleasureDelta: number;
  arousalDelta: number;
  attitudeDelta: number;
  trustDelta: number;
  frustrationDelta: number;
  likelyEmotion: EmotionType;
}> = {
  student_positive: {
    pleasureDelta: 0.2,
    arousalDelta: 0.1,
    attitudeDelta: 0.15,
    trustDelta: 0.1,
    frustrationDelta: -0.2,
    likelyEmotion: 'joy',
  },
  student_negative: {
    pleasureDelta: -0.15,
    arousalDelta: 0.05,
    attitudeDelta: -0.1,
    trustDelta: -0.05,
    frustrationDelta: 0.15,
    likelyEmotion: 'sadness',
  },
  student_neutral: {
    pleasureDelta: 0,
    arousalDelta: 0,
    attitudeDelta: 0,
    trustDelta: 0.02,
    frustrationDelta: 0,
    likelyEmotion: 'trust',
  },
  student_aggressive: {
    pleasureDelta: -0.3,
    arousalDelta: 0.3,
    attitudeDelta: -0.25,
    trustDelta: -0.2,
    frustrationDelta: 0.3,
    likelyEmotion: 'anger',
  },
  student_avoidant: {
    pleasureDelta: -0.1,
    arousalDelta: -0.1,
    attitudeDelta: -0.1,
    trustDelta: -0.1,
    frustrationDelta: 0.2,
    likelyEmotion: 'sadness',
  },
  task_completed: {
    pleasureDelta: 0.25,
    arousalDelta: 0.15,
    attitudeDelta: 0.2,
    trustDelta: 0.15,
    frustrationDelta: -0.3,
    likelyEmotion: 'joy',
  },
  task_failed: {
    pleasureDelta: -0.2,
    arousalDelta: 0.1,
    attitudeDelta: -0.1,
    trustDelta: -0.1,
    frustrationDelta: 0.25,
    likelyEmotion: 'sadness',
  },
  knowledge_correct: {
    pleasureDelta: 0.15,
    arousalDelta: 0.05,
    attitudeDelta: 0.1,
    trustDelta: 0.15,
    frustrationDelta: -0.1,
    likelyEmotion: 'trust',
  },
  knowledge_wrong: {
    pleasureDelta: -0.1,
    arousalDelta: 0.05,
    attitudeDelta: -0.05,
    trustDelta: -0.05,
    frustrationDelta: 0.1,
    likelyEmotion: 'surprise',
  },
};

/**
 * 更新情绪状态
 */
export function updateEmotionState(
  currentState: NPCEmotionState,
  event: EmotionEvent,
  config: PersonaEmotionConfig
): NPCEmotionState {
  const rule = EMOTION_CHANGE_RULES[event.type];
  if (!rule) {
    log.warn('[未知情绪事件]', { type: event.type });
    return currentState;
  }
  
  // 计算实际影响（考虑敏感度和稳定性）
  const sensitivityFactor = config.emotionalSensitivity * event.intensity;
  const stabilityFactor = 1 - config.emotionalStability * 0.5;  // 稳定性越高，变化越小
  
  const effectiveIntensity = sensitivityFactor * stabilityFactor;
  
  // 更新 PAD 值
  const newPAD: PADDimensions = {
    pleasure: clamp(
      currentState.pad.pleasure + rule.pleasureDelta * effectiveIntensity,
      -1, 1
    ),
    arousal: clamp(
      currentState.pad.arousal + rule.arousalDelta * effectiveIntensity,
      -1, 1
    ),
    dominance: currentState.pad.dominance,  // 主导度通常保持稳定
  };
  
  // 更新态度和信任
  const newAttitude = clamp(
    currentState.attitudeTowardStudent + rule.attitudeDelta * effectiveIntensity,
    -1, 1
  );
  
  const newTrust = clamp(
    currentState.trustLevel + rule.trustDelta * effectiveIntensity,
    0, 1
  );
  
  const newFrustration = clamp(
    currentState.frustrationLevel + rule.frustrationDelta * effectiveIntensity,
    0, 1
  );
  
  // 推断主导情绪
  const primaryEmotion = inferPrimaryEmotion(newPAD, newAttitude, newFrustration);
  
  // 记录情绪历史
  const emotionHistoryEntry = {
    timestamp: new Date().toISOString(),
    emotion: primaryEmotion,
    trigger: event.description,
    intensity: event.intensity,
  };
  
  return {
    primaryEmotion,
    pad: newPAD,
    attitudeTowardStudent: newAttitude,
    trustLevel: newTrust,
    frustrationLevel: newFrustration,
    emotionHistory: [...currentState.emotionHistory.slice(-9), emotionHistoryEntry],
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * 推断主导情绪
 */
function inferPrimaryEmotion(
  pad: PADDimensions,
  attitude: number,
  frustration: number
): EmotionType {
  // 高挫折 + 负态度 -> 愤怒
  if (frustration > 0.6 && attitude < -0.3) {
    return 'anger';
  }
  
  // 高愉悦 -> 喜悦
  if (pad.pleasure > 0.5) {
    return 'joy';
  }
  
  // 低愉悦 + 高激活 -> 愤怒或恐惧
  if (pad.pleasure < -0.3 && pad.arousal > 0.3) {
    return attitude < 0 ? 'anger' : 'fear';
  }
  
  // 低愉悦 + 低激活 -> 悲伤
  if (pad.pleasure < -0.3 && pad.arousal < -0.2) {
    return 'sadness';
  }
  
  // 高激活 + 中性愉悦 -> 惊讶或期待
  if (pad.arousal > 0.4) {
    return pad.pleasure > 0 ? 'anticipation' : 'surprise';
  }
  
  // 正态度 -> 信任
  if (attitude > 0.3) {
    return 'trust';
  }
  
  // 负态度 -> 厌恶
  if (attitude < -0.3) {
    return 'disgust';
  }
  
  // 默认：信任
  return 'trust';
}

/**
 * 将情绪状态转换为提示词文本
 */
export function emotionStateToPromptText(state: NPCEmotionState): string {
  const emotionDescriptions: Record<EmotionType, string> = {
    joy: '心情愉快',
    trust: '态度信任',
    fear: '感到担忧',
    surprise: '有些惊讶',
    sadness: '心情低落',
    disgust: '感到不快',
    anger: '感到生气',
    anticipation: '充满期待',
  };
  
  const attitudeDescriptions: Record<string, string> = {
    'very_friendly': '对学生非常友好',
    'friendly': '对学生比较友好',
    'neutral': '对学生态度中立',
    'unfriendly': '对学生有些不满',
    'hostile': '对学生有敌意',
  };
  
  const getAttitudeKey = (attitude: number): string => {
    if (attitude > 0.6) return 'very_friendly';
    if (attitude > 0.2) return 'friendly';
    if (attitude > -0.2) return 'neutral';
    if (attitude > -0.6) return 'unfriendly';
    return 'hostile';
  };
  
  const parts: string[] = [
    `**当前情绪**：${emotionDescriptions[state.primaryEmotion]}`,
    `**态度**：${attitudeDescriptions[getAttitudeKey(state.attitudeTowardStudent)]}`,
    `**信任度**：${Math.round(state.trustLevel * 100)}%`,
  ];
  
  if (state.frustrationLevel > 0.3) {
    parts.push(`**内心感受**：${state.frustrationLevel > 0.6 ? '非常沮丧' : '有些挫败'}`);
  }
  
  // 最近情绪变化
  if (state.emotionHistory.length > 0) {
    const recent = state.emotionHistory[state.emotionHistory.length - 1];
    parts.push(`**情绪触发**：因为"${recent.trigger}"，情绪变为${emotionDescriptions[recent.emotion]}`);
  }
  
  return `\n\n**【当前情绪状态】**\n${parts.join('\n')}`;
}

// ==================== 工具函数 ====================

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * 根据学生行为类型获取情绪事件类型
 */
export function getEmotionEventFromBehavior(
  behaviorType: string,
  description: string
): EmotionEvent {
  const behaviorToEventType: Record<string, EmotionEvent['type']> = {
    professional: 'student_positive',
    learning: 'student_neutral',
    casual: 'student_negative',
    passive: 'student_negative',
    disruptive: 'student_aggressive',
    avoidant: 'student_avoidant',
  };
  
  return {
    type: behaviorToEventType[behaviorType] || 'student_neutral',
    description,
    intensity: behaviorType === 'disruptive' ? 0.8 : 
               behaviorType === 'avoidant' ? 0.6 : 0.4,
  };
}

/**
 * 获取情绪对回复风格的影响
 */
export function getEmotionStyleGuidance(state: NPCEmotionState): string {
  const guidances: Record<EmotionType, string> = {
    joy: '语气可以更轻松愉快，适当表达赞许。',
    trust: '保持专业和信任的态度，鼓励学生继续。',
    fear: '可以表达一些担忧，但保持专业。',
    surprise: '可以表达惊讶，但不要过于夸张。',
    sadness: '语气稍显低沉，但保持专业和耐心。',
    disgust: '保持克制，不要直接表达不满，但可以委婉提醒。',
    anger: '保持冷静，不要发脾气，但要坚定地表达立场。',
    anticipation: '表现出期待，鼓励学生继续努力。',
  };
  
  const styleParts: string[] = [guidances[state.primaryEmotion]];
  
  if (state.frustrationLevel > 0.5) {
    styleParts.push('由于学生表现不佳，你感到有些挫败，但请保持耐心。');
  }
  
  if (state.trustLevel < 0.3) {
    styleParts.push('你对学生的信任度较低，可以更谨慎地回应。');
  }
  
  return styleParts.join('\n');
}

// ==================== 情绪驱动的离场判定 ====================

/**
 * 离场触发条件
 */
export interface ExitTrigger {
  /** 是否触发离场 */
  shouldExit: boolean;
  /** 触发原因 */
  reason: string;
  /** 离场类型 */
  exitType: 'immediate' | 'reluctant' | 'angry' | 'disappointed';
  /** 离场前可能说的话 */
  possibleDialogue: string[];
}

/**
 * 判断情绪状态是否触发离场
 * 
 * 离场触发条件：
 * 1. 愤怒 + 高挫败感 + 低信任 = 愤怒离场
 * 2. 厌恶 + 低态度 + 低信任 = 失望离场
 * 3. 高挫败感 + 低态度 = 不情愿离场
 * 4. 连续负面情绪累积 = 累积性离场
 */
export function shouldExitDueToEmotion(state: NPCEmotionState): ExitTrigger {
  // ========================================
  // 条件 1：愤怒离场（被挑衅）
  // ========================================
  if (
    state.primaryEmotion === 'anger' &&
    state.frustrationLevel > 0.6 &&
    state.trustLevel < 0.3 &&
    state.attitudeTowardStudent < -0.4
  ) {
    return {
      shouldExit: true,
      reason: '被学生激怒，无法继续沟通',
      exitType: 'angry',
      possibleDialogue: [
        '我无法接受你这种态度，我走了。',
        '这样的沟通方式我无法忍受，告辞。',
        '我没有义务承受这种对待，我先走了。',
        '你的态度让我无法继续，我离开一下。',
      ],
    };
  }
  
  // ========================================
  // 条件 2：失望离场（接待特别不满意）
  // ========================================
  if (
    state.primaryEmotion === 'disgust' &&
    state.trustLevel < 0.25 &&
    state.attitudeTowardStudent < -0.5 &&
    state.frustrationLevel > 0.5
  ) {
    return {
      shouldExit: true,
      reason: '对学生的表现极度失望',
      exitType: 'disappointed',
      possibleDialogue: [
        '我对你很失望，不想再继续了。',
        '这种表现让我无法继续配合，我先走了。',
        '我本来期望能好好交流，但显然不行，告辞。',
        '我不想浪费时间了，我还有其他事。',
      ],
    };
  }
  
  // ========================================
  // 条件 3：不情愿离场（态度恶劣但未达到愤怒）
  // ========================================
  if (
    state.frustrationLevel > 0.7 &&
    state.attitudeTowardStudent < -0.5 &&
    state.trustLevel < 0.35
  ) {
    return {
      shouldExit: true,
      reason: '挫败感过高，态度恶劣',
      exitType: 'reluctant',
      possibleDialogue: [
        '我觉得我们今天的沟通效率不高，改天再说吧。',
        '我还有其他安排，先告辞了。',
        '今天先到这里吧，我还有事。',
        '我想我们需要冷静一下，我先走一步。',
      ],
    };
  }
  
  // ========================================
  // 条件 4：累积性离场（连续负面情绪）
  // ========================================
  const recentNegativeEmotions = state.emotionHistory
    .slice(-5)
    .filter(e => ['anger', 'disgust', 'sadness'].includes(e.emotion));
  
  if (
    recentNegativeEmotions.length >= 4 &&
    state.attitudeTowardStudent < -0.3 &&
    state.trustLevel < 0.4
  ) {
    return {
      shouldExit: true,
      reason: '连续负面情绪累积，无法继续',
      exitType: 'reluctant',
      possibleDialogue: [
        '我今天的耐心已经用完了，改天再聊吧。',
        '我觉得今天的沟通不会有结果，我先走了。',
        '我需要冷静一下，告辞。',
      ],
    };
  }
  
  // ========================================
  // 条件 5：信任崩溃
  // ========================================
  if (state.trustLevel < 0.15 && state.attitudeTowardStudent < -0.5) {
    return {
      shouldExit: true,
      reason: '信任完全丧失',
      exitType: 'disappointed',
      possibleDialogue: [
        '我已经无法信任你了，我走了。',
        '这种情况下我无法继续参与，告辞。',
      ],
    };
  }
  
  // 不触发离场
  return {
    shouldExit: false,
    reason: '',
    exitType: 'reluctant',
    possibleDialogue: [],
  };
}

/**
 * 根据离场类型获取情绪事件的强度调整
 */
export function getEmotionIntensityForExit(exitType: ExitTrigger['exitType']): number {
  switch (exitType) {
    case 'angry':
      return 0.9;
    case 'disappointed':
      return 0.7;
    case 'reluctant':
      return 0.5;
    case 'immediate':
      return 1.0;
    default:
      return 0.5;
  }
}
