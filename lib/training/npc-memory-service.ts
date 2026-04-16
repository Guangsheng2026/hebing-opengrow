/**
 * NPC 长期记忆服务（增强版）
 * 
 * 为什么需要它？
 * - 让 NPC 能够记住学生的行为模式、知识掌握情况
 * - 避免学生重复行为（如多次说"辞职"）时 NPC 没有记忆
 * - 让 NPC 的回复更加连贯和智能
 * 
 * 增强内容：
 * - 整合情绪状态（动态情绪）
 * - 整合知识图谱作为基础记忆
 * - NPC 自身状态记忆
 */

import { createLogger } from '@/lib/logger';
import { 
  NPCEmotionState, 
  createInitialEmotionState,
  updateEmotionState,
  emotionStateToPromptText,
  getEmotionEventFromBehavior,
  getEmotionConfigByRole,
  adjustEmotionConfigByPersonality,
  EmotionEvent,
  PersonaEmotionConfig,
} from './npc-emotion-state';

const log = createLogger('npc-memory-service');

// ==================== 类型定义 ====================

/**
 * 学员行为记录
 */
export interface StudentBehaviorRecord {
  timestamp: string;
  type: 'positive' | 'negative' | 'neutral' | 'disruptive' | 'avoidant';
  description: string;
  context?: string;  // 具体内容
}

/**
 * 知识掌握记录
 */
export interface KnowledgeRecord {
  topic: string;
  level: 'mastered' | 'learning' | 'struggling' | 'misconception';
  lastUpdated: string;
  evidence?: string;  // 证明该判断的对话内容
}

/**
 * NPC 记忆（增强版）
 */
export interface NPCMemory {
  // 场景 ID
  scenarioId: string;
  
  // 会话 ID
  sessionId: string;
  
  // 学员行为历史
  studentBehaviors: StudentBehaviorRecord[];
  
  // 知识掌握情况
  knowledgeRecords: KnowledgeRecord[];
  
  // 对话历史摘要（用于长期记忆）
  dialogueSummary?: string;
  
  // 关键事件
  keyEvents: string[];
  
  // ===== 新增：情绪状态 =====
  
  // NPC 情绪状态（动态）
  emotionState: NPCEmotionState;
  
  // ===== 新增：NPC 自身状态记忆 =====
  
  // NPC 对学生的印象
  impressionOfStudent?: {
    overall: string;           // 总体印象
    strengths: string[];       // 优势
    weaknesses: string[];      // 不足
    memorableMoments: string[] // 难忘时刻
  };
  
  // ===== 新增：知识图谱摘要 =====
  
  // 相关知识实体（从知识图谱提取）
  relevantKnowledge?: {
    entities: string[];        // 相关知识实体
    concepts: string[];        // 相关概念
    rules: string[];           // 相关规则
  };
  
  // 最后更新时间
  lastUpdated: string;
}

/**
 * 记忆上下文（用于 NPC 提示词）
 */
export interface MemoryContext {
  // 学生行为模式
  behaviorPattern: {
    dominantType: string;  // 主要行为类型
    frequency: Record<string, number>;  // 各类型出现次数
    recentBehaviors: StudentBehaviorRecord[];  // 最近的行为
  };
  
  // 知识掌握情况
  knowledgeStatus: {
    mastered: string[];
    struggling: string[];
    misconceptions: string[];
  };
  
  // 对话摘要
  dialogueSummary?: string;
  
  // 关键事件
  keyEvents: string[];
}

// ==================== 记忆服务 ====================

/**
 * 创建 NPC 记忆（增强版）
 */
export function createNPCMemory(
  scenarioId: string, 
  sessionId: string,
  characterInfo?: {
    role: string;
    personality?: string;
  }
): NPCMemory {
  // 创建初始情绪状态
  const emotionState = characterInfo 
    ? createInitialEmotionState(characterInfo.role, characterInfo.personality || '')
    : createInitialEmotionState('stakeholder', '');
  
  return {
    scenarioId,
    sessionId,
    studentBehaviors: [],
    knowledgeRecords: [],
    keyEvents: [],
    emotionState,
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * 记录学员行为
 */
export function recordStudentBehavior(
  memory: NPCMemory,
  behavior: StudentBehaviorRecord
): NPCMemory {
  return {
    ...memory,
    studentBehaviors: [...memory.studentBehaviors, behavior].slice(-50),  // 只保留最近50条
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * 记录知识掌握情况
 */
export function recordKnowledge(
  memory: NPCMemory,
  knowledge: KnowledgeRecord
): NPCMemory {
  const existing = memory.knowledgeRecords.find(k => k.topic === knowledge.topic);
  
  let newRecords: KnowledgeRecord[];
  if (existing) {
    // 更新现有记录
    newRecords = memory.knowledgeRecords.map(k => 
      k.topic === knowledge.topic ? { ...k, ...knowledge } : k
    );
  } else {
    // 添加新记录
    newRecords = [...memory.knowledgeRecords, knowledge];
  }
  
  return {
    ...memory,
    knowledgeRecords: newRecords,
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * 添加关键事件
 */
export function addKeyEvent(memory: NPCMemory, event: string): NPCMemory {
  return {
    ...memory,
    keyEvents: [...memory.keyEvents, event].slice(-20),  // 只保留最近20条
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * 更新对话摘要
 */
export function updateDialogueSummary(
  memory: NPCMemory,
  summary: string
): NPCMemory {
  return {
    ...memory,
    dialogueSummary: summary,
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * 提取记忆上下文（用于 NPC 提示词）
 */
export function extractMemoryContext(memory: NPCMemory): MemoryContext {
  // 计算行为模式
  const behaviorFrequency: Record<string, number> = {};
  for (const behavior of memory.studentBehaviors) {
    behaviorFrequency[behavior.type] = (behaviorFrequency[behavior.type] || 0) + 1;
  }
  
  // 找出主要行为类型
  let dominantType = 'neutral';
  let maxCount = 0;
  for (const [type, count] of Object.entries(behaviorFrequency)) {
    if (count > maxCount) {
      maxCount = count;
      dominantType = type;
    }
  }
  
  // 分类知识掌握情况
  const mastered: string[] = [];
  const struggling: string[] = [];
  const misconceptions: string[] = [];
  
  for (const k of memory.knowledgeRecords) {
    if (k.level === 'mastered') mastered.push(k.topic);
    else if (k.level === 'struggling') struggling.push(k.topic);
    else if (k.level === 'misconception') misconceptions.push(k.topic);
  }
  
  return {
    behaviorPattern: {
      dominantType,
      frequency: behaviorFrequency,
      recentBehaviors: memory.studentBehaviors.slice(-5),
    },
    knowledgeStatus: {
      mastered,
      struggling,
      misconceptions,
    },
    dialogueSummary: memory.dialogueSummary,
    keyEvents: memory.keyEvents,
  };
}

/**
 * 将记忆上下文转换为提示词文本
 */
export function memoryContextToPromptText(context: MemoryContext): string {
  const parts: string[] = [];
  
  // 学生行为模式
  const behaviorDescriptions: Record<string, string> = {
    positive: '积极参与、认真对待',
    neutral: '正常参与',
    negative: '态度消极',
    disruptive: '有破坏性行为（挑衅、攻击）',
    avoidant: '回避任务、拒绝参与',
  };
  
  parts.push(`**学生行为模式**：${behaviorDescriptions[context.behaviorPattern.dominantType] || '正常参与'}`);
  
  if (context.behaviorPattern.recentBehaviors.length > 0) {
    const recentText = context.behaviorPattern.recentBehaviors
      .map(b => `- ${b.description}`)
      .join('\n');
    parts.push(`**最近的行为**：\n${recentText}`);
  }
  
  // 知识掌握情况
  if (context.knowledgeStatus.mastered.length > 0) {
    parts.push(`**已掌握的知识**：${context.knowledgeStatus.mastered.join('、')}`);
  }
  
  if (context.knowledgeStatus.struggling.length > 0) {
    parts.push(`**正在学习的知识**：${context.knowledgeStatus.struggling.join('、')}`);
  }
  
  if (context.knowledgeStatus.misconceptions.length > 0) {
    parts.push(`**存在的误解**：${context.knowledgeStatus.misconceptions.join('、')}（需要在对话中纠正）`);
  }
  
  // 关键事件
  if (context.keyEvents.length > 0) {
    parts.push(`**关键事件**：${context.keyEvents.slice(-5).join('；')}`);
  }
  
  // 对话摘要
  if (context.dialogueSummary) {
    parts.push(`**对话历史摘要**：${context.dialogueSummary}`);
  }
  
  return parts.length > 0 
    ? `\n\n**【长期记忆】**\n${parts.join('\n\n')}`
    : '';
}

/**
 * 从评估结果更新记忆（增强版）
 */
export function updateMemoryFromEvaluation(
  memory: NPCMemory,
  evaluation: {
    behaviorType?: string;
    behaviorDescription?: string;
    knowledge?: {
      correctPoints?: string[];
      misconceptions?: string[];
    };
    overallScore?: number;
    strengths?: string[];
    improvements?: string[];
  },
  characterConfig?: PersonaEmotionConfig
): NPCMemory {
  let updatedMemory = { ...memory };
  
  // 记录行为
  if (evaluation.behaviorType) {
    updatedMemory = recordStudentBehavior(updatedMemory, {
      timestamp: new Date().toISOString(),
      type: evaluation.behaviorType as any,
      description: evaluation.behaviorDescription || `学生表现出${evaluation.behaviorType}行为`,
    });
    
    // 更新情绪状态
    if (characterConfig) {
      updatedMemory = updateEmotionFromBehavior(
        updatedMemory,
        evaluation.behaviorType,
        evaluation.behaviorDescription || '',
        characterConfig
      );
    }
  }
  
  // 记录知识掌握情况
  if (evaluation.knowledge) {
    if (evaluation.knowledge.correctPoints) {
      for (const point of evaluation.knowledge.correctPoints) {
        updatedMemory = recordKnowledge(updatedMemory, {
          topic: point,
          level: 'mastered',
          lastUpdated: new Date().toISOString(),
        });
      }
    }
    
    if (evaluation.knowledge.misconceptions) {
      for (const misconception of evaluation.knowledge.misconceptions) {
        updatedMemory = recordKnowledge(updatedMemory, {
          topic: misconception,
          level: 'misconception',
          lastUpdated: new Date().toISOString(),
          evidence: `学生存在误解：${misconception}`,
        });
      }
    }
  }
  
  // 更新对学生的印象
  if (evaluation.overallScore !== undefined) {
    updatedMemory = updateImpressionFromEvaluation(updatedMemory, {
      overallScore: evaluation.overallScore,
      strengths: evaluation.strengths,
      improvements: evaluation.improvements,
      behaviorType: evaluation.behaviorType,
    });
  }
  
  return updatedMemory;
}

// ==================== 数据库存储 ====================

const MEMORY_TABLE = 'training_npc_memories';

/**
 * 从数据库加载记忆（增强版）
 */
export async function loadMemoryFromDB(
  scenarioId: string,
  sessionId: string,
  characterInfo?: {
    role: string;
    personality?: string;
  }
): Promise<NPCMemory | null> {
  try {
    const { getSupabaseClient } = await import('@/storage/database/supabase-client');
    const client = getSupabaseClient();
    
    const { data, error } = await client
      .from(MEMORY_TABLE)
      .select('*')
      .eq('scenario_id', scenarioId)
      .eq('session_id', sessionId)
      .single();
    
    if (error || !data) {
      log.info('[记忆不存在]', { scenarioId, sessionId });
      // 如果提供了角色信息，创建初始记忆
      if (characterInfo) {
        return createNPCMemory(scenarioId, sessionId, characterInfo);
      }
      return null;
    }
    
    // 解析情绪状态（如果存在）
    let emotionState: NPCEmotionState;
    if (data.emotion_state) {
      emotionState = data.emotion_state as NPCEmotionState;
    } else if (characterInfo) {
      // 如果没有情绪状态但有角色信息，创建初始情绪
      emotionState = createInitialEmotionState(characterInfo.role, characterInfo.personality || '');
    } else {
      // 默认情绪
      emotionState = createInitialEmotionState('stakeholder', '');
    }
    
    return {
      scenarioId: data.scenario_id,
      sessionId: data.session_id,
      studentBehaviors: data.student_behaviors || [],
      knowledgeRecords: data.knowledge_records || [],
      dialogueSummary: data.dialogue_summary,
      keyEvents: data.key_events || [],
      emotionState,
      impressionOfStudent: data.impression_of_student || undefined,
      relevantKnowledge: data.relevant_knowledge || undefined,
      lastUpdated: data.last_updated,
    };
  } catch (error) {
    log.error('[加载记忆失败]', { error });
    return null;
  }
}

/**
 * 保存记忆到数据库（增强版）
 */
export async function saveMemoryToDB(memory: NPCMemory): Promise<boolean> {
  try {
    const { getSupabaseClient } = await import('@/storage/database/supabase-client');
    const client = getSupabaseClient();
    
    const { error } = await client
      .from(MEMORY_TABLE)
      .upsert({
        scenario_id: memory.scenarioId,
        session_id: memory.sessionId,
        student_behaviors: memory.studentBehaviors,
        knowledge_records: memory.knowledgeRecords,
        dialogue_summary: memory.dialogueSummary,
        key_events: memory.keyEvents,
        // 新增字段
        emotion_state: memory.emotionState,
        impression_of_student: memory.impressionOfStudent || null,
        relevant_knowledge: memory.relevantKnowledge || null,
        last_updated: memory.lastUpdated,
      }, {
        onConflict: 'scenario_session_unique',
      });
    
    if (error) {
      log.error('[保存记忆失败]', { error });
      return false;
    }
    
    log.info('[记忆已保存]', { 
      scenarioId: memory.scenarioId, 
      behaviorCount: memory.studentBehaviors.length,
      emotion: memory.emotionState?.primaryEmotion,
    });
    return true;
  } catch (error) {
    log.error('[保存记忆失败]', { error });
    return false;
  }
}

// ==================== 情绪状态更新 ====================

/**
 * 更新 NPC 情绪状态
 */
export function updateNPCMemoryEmotion(
  memory: NPCMemory,
  event: EmotionEvent,
  characterConfig: PersonaEmotionConfig
): NPCMemory {
  const newEmotionState = updateEmotionState(
    memory.emotionState,
    event,
    characterConfig
  );
  
  return {
    ...memory,
    emotionState: newEmotionState,
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * 从学生行为更新情绪
 */
export function updateEmotionFromBehavior(
  memory: NPCMemory,
  behaviorType: string,
  behaviorDescription: string,
  characterConfig: PersonaEmotionConfig
): NPCMemory {
  const event = getEmotionEventFromBehavior(behaviorType, behaviorDescription);
  return updateNPCMemoryEmotion(memory, event, characterConfig);
}

/**
 * 获取角色情绪配置
 */
export function getCharacterEmotionConfig(
  role: string,
  personality: string = ''
): PersonaEmotionConfig {
  let config = getEmotionConfigByRole(role);
  if (personality) {
    config = adjustEmotionConfigByPersonality(config, personality);
  }
  return config;
}

// ==================== 知识图谱集成 ====================

/**
 * 从知识图谱提取相关知识
 */
export function extractKnowledgeFromGraph(
  scenarioKnowledge: {
    entities?: Array<{ name: string; type: string }>;
    concepts?: string[];
    rules?: string[];
  }
): NPCMemory['relevantKnowledge'] {
  return {
    entities: scenarioKnowledge.entities?.map(e => e.name) || [],
    concepts: scenarioKnowledge.concepts || [],
    rules: scenarioKnowledge.rules || [],
  };
}

/**
 * 更新知识图谱记忆
 */
export function updateKnowledgeGraphMemory(
  memory: NPCMemory,
  knowledgeGraph: NPCMemory['relevantKnowledge']
): NPCMemory {
  return {
    ...memory,
    relevantKnowledge: knowledgeGraph,
    lastUpdated: new Date().toISOString(),
  };
}

// ==================== NPC 印象管理 ====================

/**
 * 更新对学生的印象
 */
export function updateImpressionOfStudent(
  memory: NPCMemory,
  impression: NonNullable<NPCMemory['impressionOfStudent']>
): NPCMemory {
  return {
    ...memory,
    impressionOfStudent: impression,
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * 从评估结果更新印象
 */
export function updateImpressionFromEvaluation(
  memory: NPCMemory,
  evaluation: {
    overallScore: number;
    strengths?: string[];
    improvements?: string[];
    behaviorType?: string;
  }
): NPCMemory {
  const currentImpression = memory.impressionOfStudent || {
    overall: '',
    strengths: [],
    weaknesses: [],
    memorableMoments: [],
  };
  
  // 合并优势和不足
  const newStrengths = evaluation.strengths 
    ? [...new Set([...currentImpression.strengths, ...evaluation.strengths])]
    : currentImpression.strengths;
  
  const newWeaknesses = evaluation.improvements
    ? [...new Set([...currentImpression.weaknesses, ...evaluation.improvements])]
    : currentImpression.weaknesses;
  
  // 更新总体印象
  const overall = evaluation.overallScore >= 80 
    ? '表现优秀' 
    : evaluation.overallScore >= 60 
      ? '表现良好' 
      : '需要改进';
  
  // 记录难忘时刻
  const memorableMoments = currentImpression.memorableMoments;
  if (evaluation.behaviorType === 'disruptive') {
    memorableMoments.push(`学生表现出破坏性行为（${new Date().toLocaleString()}）`);
  } else if (evaluation.overallScore >= 90) {
    memorableMoments.push(`学生表现出色（${new Date().toLocaleString()}）`);
  }
  
  return updateImpressionOfStudent(memory, {
    overall,
    strengths: newStrengths.slice(-10),  // 只保留最近10条
    weaknesses: newWeaknesses.slice(-10),
    memorableMoments: memorableMoments.slice(-5),
  });
}

// ==================== 增强版提示词生成 ====================

/**
 * 将记忆上下文转换为提示词文本（增强版）
 */
export function memoryContextToPromptTextEnhanced(
  memory: NPCMemory,
  includeEmotion: boolean = true,
  includeKnowledge: boolean = true
): string {
  const parts: string[] = [];
  
  // 1. 情绪状态
  if (includeEmotion && memory.emotionState) {
    parts.push(emotionStateToPromptText(memory.emotionState));
  }
  
  // 2. 基础记忆（学生行为、知识掌握）
  const basicContext = extractMemoryContext(memory);
  parts.push(memoryContextToPromptText(basicContext));
  
  // 3. NPC 对学生的印象
  if (memory.impressionOfStudent) {
    const impression = memory.impressionOfStudent;
    const impressionParts: string[] = [];
    
    impressionParts.push(`**总体印象**：${impression.overall}`);
    
    if (impression.strengths.length > 0) {
      impressionParts.push(`**学生优势**：${impression.strengths.slice(3).join('、')}`);
    }
    
    if (impression.weaknesses.length > 0) {
      impressionParts.push(`**需改进**：${impression.weaknesses.slice(3).join('、')}`);
    }
    
    if (impression.memorableMoments.length > 0) {
      impressionParts.push(`**难忘时刻**：${impression.memorableMoments.slice(-2).join('；')}`);
    }
    
    parts.push(`\n\n**【对学生的印象】**\n${impressionParts.join('\n')}`);
  }
  
  // 4. 知识图谱记忆
  if (includeKnowledge && memory.relevantKnowledge) {
    const knowledgeParts: string[] = [];
    
    if (memory.relevantKnowledge.entities.length > 0) {
      knowledgeParts.push(`**相关知识实体**：${memory.relevantKnowledge.entities.slice(10).join('、')}`);
    }
    
    if (memory.relevantKnowledge.concepts.length > 0) {
      knowledgeParts.push(`**相关概念**：${memory.relevantKnowledge.concepts.slice(5).join('、')}`);
    }
    
    if (memory.relevantKnowledge.rules.length > 0) {
      knowledgeParts.push(`**相关规则**：${memory.relevantKnowledge.rules.slice(5).join('、')}`);
    }
    
    if (knowledgeParts.length > 0) {
      parts.push(`\n\n**【知识背景】**\n${knowledgeParts.join('\n')}`);
    }
  }
  
  return parts.join('');
}
