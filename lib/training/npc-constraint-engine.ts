/**
 * NPC 约束引擎（集成层）
 * 
 * 整合知识边界、视野隔离、世界状态三个系统
 * 生成完整的 NPC 约束提示词
 */

import type { 
  TrainingScenario, 
  TrainingCharacter, 
  DialogueMessage,
} from './types';
import {
  buildNPCKnowledgeBoundary,
  injectKnowledgeBoundaryToPrompt,
  validateNPCResponse,
  type NPCKnowledgeBoundary,
} from './knowledge-boundary';
import {
  buildNPCDialogueHistory as buildDialogueHistory,
  getVisibleDialoguesForNPC,
  getVisionBlindSpotHint,
  canNPCSeeDialogue,
} from './dialogue-visibility';
import {
  initializeWorldState,
  updateWorldStateFromDialogue,
  getNPCObservableFacts as getWorldFacts,
  getCharacterWorldSnapshot,
  summarizeStateChanges,
  serializeWorldState,
  deserializeWorldState,
  type WorldState as WorldStateType,
  type CharacterWorldState,
  type WorldEvent,
} from './world-state';

import { createLogger } from '@/lib/logger';

const log = createLogger('npc-constraint-engine');

// ============================================
// NPC 约束上下文
// ============================================

export interface NPCConstraintContext {
  /** NPC 角色 */
  character: TrainingCharacter;
  
  /** 场景 */
  scenario: TrainingScenario;
  
  /** 所有对话历史 */
  dialogues: DialogueMessage[];
  
  /** 世界状态（可选） */
  worldState?: WorldStateType;
  
  /** 上一次评估结果 */
  lastEvaluation?: {
    behaviorType?: string;
    overallScore?: number;
  };
  
  /** 用户名称 */
  userName?: string;
  
  /** 用户角色 */
  userRole?: string;
}

// ============================================
// 核心提示词构建
// ============================================

/**
 * 构建完整的 NPC 系统提示词
 */
export function buildConstrainedNPCPrompt(context: NPCConstraintContext): string {
  const { character, scenario, dialogues, worldState, lastEvaluation, userName, userRole } = context;
  
  // 1. 基础角色描述
  const basePrompt = buildBaseCharacterPrompt(character, userName, userRole);
  
  // 2. 构建知识边界
  const knowledgeBoundary = buildNPCKnowledgeBoundary(character, scenario);
  
  // 3. 构建视野隔离后的对话历史
  const dialogueHistory = buildDialogueHistory(
    character,
    scenario,
    dialogues,
    10  // 最近10条
  );
  
  // 4. 构建世界状态信息
  const worldFacts = worldState 
    ? getWorldFacts(worldState)
    : '';
  
  // 5. 构建盲点提示
  const blindSpotHint = getVisionBlindSpotHint(character);
  
  // 6. 注入知识边界到提示词
  let finalPrompt = injectKnowledgeBoundaryToPrompt(basePrompt, knowledgeBoundary);
  
  // 7. 添加世界状态约束
  finalPrompt += worldFacts 
    ? `\n\n## 【客观事实】你可以感知到的世界状态\n${worldFacts}`
    : '';
  
  // 8. 添加视野盲点提示
  finalPrompt += blindSpotHint 
    ? `\n\n${blindSpotHint}`
    : '';
  
  // 9. 添加对话历史
  finalPrompt += `\n\n## 【对话历史】你知道的内容\n${dialogueHistory || '(对话刚开始)'}`;
  
  // 10. 添加评估反馈（如果有）
  if (lastEvaluation) {
    finalPrompt += buildEvaluationFeedback(lastEvaluation, character);
  }
  
  // 11. 添加回复约束
  finalPrompt += buildResponseConstraints(knowledgeBoundary);
  
  return finalPrompt;
}

/**
 * 构建基础角色描述
 */
function buildBaseCharacterPrompt(
  character: TrainingCharacter,
  userName?: string,
  userRole?: string
): string {
  const roleDescriptions: Record<string, string> = {
    evaluator: '你是一个评审专家，负责客观评价方案或表现。',
    collaborator: '你是一个协作者，与用户平等合作完成共同目标。你必须请示用户执行操作，不能代替用户做决策或操作工具。',
    stakeholder: '你是一个需求方，有自己的利益诉求，坚持自己的立场。',
    expert: '你是一个领域专家，有自己的专业标准。',
    mentor: '你是一个资深前辈，经验丰富但被动响应。',
    opponent: '你是一个对手，与用户存在竞争或博弈关系。',
  };
  
  const baseRole = roleDescriptions[character.role] || '你是一个场景角色。';
  
  // 核心诉求和底线
  const coreDemand = character.coreDemand || '完成自己的工作职责';
  const bottomLine = character.bottomLine || '维护自己的利益';
  
  // 人性缺陷
  const humanFlaw = character.humanFlaw 
    ? `\n\n## 你的人性缺陷\n${character.humanFlaw}`
    : '';
  
  // 说话风格
  const speakingStyle = character.speakingStyle || '根据角色性格自然表达';
  
  // 用户称呼
  const userCall = userName ? `请称呼用户为"${userName}"` : '请称呼用户为"同学"';
  
  return `你是一位名为"${character.name}"的角色。

## 你的身份
${baseRole}
- 姓名：${character.name}
- 角色定位：${character.description || '无'}
- 性格：${character.personality || '根据角色性格'}

## 你的核心诉求和底线
- **你最在意的是**：${coreDemand}
- **你的底线是**：${bottomLine}
${humanFlaw}

## 你的说话风格
${speakingStyle}

## 用户信息
- 用户角色：${userRole || '学生'}
- ${userCall}，不要叫"同学"

## 【绝对禁止】（违反任意一条立刻停止）
1. ❌ **禁止提及**：实训、模拟、练习、AI、系统、平台、角色扮演
2. ❌ **禁止承认自己是AI**：不能说"我是AI"、"我是智能助手"、"我是机器人"
3. ❌ **禁止暴露场景设定**：不能说"场景"、"剧本"、"练习"
4. ❌ **禁止讨好用户**：你有自己的立场，不会无条件夸赞
5. ❌ **禁止编造知识**：不知道就说不知道，不要猜测
6. ❌ **禁止替学生发言**：你只能回复学生、对学生说话，绝对不能替学生说话或生成学生的对话内容
7. ❌ **禁止替学生操作**：你绝对不能替学生执行操作、使用工具、做决策。你的职责是请示、建议、请求学生去做，而非代替学生完成
8. ❌ **禁止要求学生操作任何系统/设备/软件**：学生只能通过文字对话与你交流，不能操作任何系统、登录任何平台、使用任何工具、操作任何设备。需要信息时由你自己口述，需要决策时让学生用语言表达。不能说"请登录XX系统""请使用XX软件""请操作XX设备""请打开XX界面"
`;
}

/**
 * 构建评估反馈
 */
function buildEvaluationFeedback(
  evaluation: { behaviorType?: string; overallScore?: number },
  character: TrainingCharacter
): string {
  const parts: string[] = [];
  
  if (evaluation.behaviorType) {
    const feedbackMap: Record<string, string> = {
      professional: '用户表现得很专业，值得认可。',
      learning: '用户在努力学习和尝试。',
      casual: '用户的态度有些随意。',
      passive: '用户似乎不太积极。',
      disruptive: '用户的行为不太恰当，需要指出问题。',
      avoidant: '用户在回避问题，需要引导。',
    };
    
    parts.push(feedbackMap[evaluation.behaviorType] || '');
  }
  
  if (evaluation.overallScore !== undefined && evaluation.overallScore < 60) {
    parts.push('基于之前的评估，用户的整体表现有待提升。');
  }
  
  if (parts.length === 0) {
    return '';
  }
  
  return `

## 【情境提示】${parts.join(' ')}`;
}

/**
 * 构建回复约束
 */
function buildResponseConstraints(boundary: NPCKnowledgeBoundary): string {
  return `

## 【回复要求】
1. 回复简洁有力，控制在50-100字
2. 如果被问到不知道的话题，直接说"不知道"或"不太清楚"
3. 不要重复自己说过的话
4. 不要猜测或编造信息
5. 如果用户的要求超出你的权限，可以礼貌拒绝
6. 直接输出对话内容，不要加引号或其他格式标记
7. ⚠️ **学生只能打字对话**：不能要求学生操作任何系统/设备/软件。需要信息由你自己口述，需要决策让学生用语言表达
`;
}

// ============================================
// 世界状态管理
// ============================================

/**
 * 创建或加载世界状态
 */
export function getOrCreateWorldState(
  scenario: TrainingScenario,
  sessionId: string,
  existingState?: string
): WorldStateType {
  if (existingState) {
    try {
      return deserializeWorldState(existingState);
    } catch {
      log.warn('世界状态解析失败，创建新状态');
    }
  }
  
  return initializeWorldState(scenario, sessionId);
}

/**
 * 更新世界状态
 */
export function updateWorldState(
  currentState: WorldStateType,
  dialogue: DialogueMessage,
  evaluation?: { behaviorType?: string; overallScore?: number }
): WorldStateType {
  return updateWorldStateFromDialogue(currentState, dialogue, evaluation);
}

/**
 * 获取世界状态摘要
 */
export function getWorldStateSummary(state: WorldStateType): string {
  return summarizeStateChanges(state, state);
}

// ============================================
// 约束验证
// ============================================

/**
 * 验证 NPC 回复是否合规
 */
export function verifyNPCResponse(
  boundary: NPCKnowledgeBoundary,
  response: string,
  userQuestion?: string
): {
  isValid: boolean;
  issues: string[];
  suggestion?: string;
} {
  const issues: string[] = [];
  
  // 知识边界验证
  const validation = validateNPCResponse(boundary, response, userQuestion);
  
  if (!validation.isValid) {
    issues.push(validation.description || '回复超出知识边界');
    
    if (validation.suggestedResponse) {
      return {
        isValid: false,
        issues,
        suggestion: validation.suggestedResponse,
      };
    }
  }
  
  // 敏感词检测
  const sensitiveWords = ['实训', '模拟', '练习', 'AI', '人工智能', '智能助手', '系统', '平台'];
  
  for (const word of sensitiveWords) {
    if (response.includes(word)) {
      issues.push(`包含敏感词：${word}`);
    }
  }
  
  return {
    isValid: issues.length === 0,
    issues,
  };
}

// ============================================
// 导出（供外部使用）
// ============================================

// 从 dialogue-visibility 导出
export { 
  getVisibleDialoguesForNPC,
  getVisionBlindSpotHint,
  canNPCSeeDialogue,
} from './dialogue-visibility';

// 从 world-state 导出
export { 
  initializeWorldState,
  updateWorldStateFromDialogue,
  getNPCObservableFacts,
  getCharacterWorldSnapshot,
  serializeWorldState,
  deserializeWorldState,
} from './world-state';

// 类型导出
export type { WorldStateType as WorldState, CharacterWorldState, WorldEvent };
export type { NPCKnowledgeBoundary } from './knowledge-boundary';
export type { DialoguePrivacy, DialogueVisibility, NPCVisionContext } from './dialogue-visibility';
