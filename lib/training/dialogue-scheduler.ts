/**
 * 多角色对话调度器
 * 
 * v2.0 更新：
 * - 将旁白纳入统一调度
 * - 避免旁白与 NPC 抢话
 * - 支持多种发言模式：npc_first, narrator_first, narrator_only
 */

import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { getQuickModelId } from '@/lib/server/model-config-service';
import { TrainingScenario, TrainingCharacter, DialogueMessage, TrainingTask, PresenceEvent } from './types';
import { buildDialogueSchedulerPrompt } from './prompts/prompt-builder';
import { NarratorTriggerType } from './prompts/prompt-builder';

// ============================================
// 类型定义
// ============================================

/**
 * 发言意图
 */
export interface SpeakIntent {
  npcId: string;
  npcName: string;
  priority: number;        // 1-10，越高越优先
  reason: string;          // 为什么想发言
  shouldSpeak: boolean;    // 是否应该发言
}

/**
 * 旁白调度信息
 */
export interface NarratorSchedule {
  shouldTrigger: boolean;
  triggerType: NarratorTriggerType;
  priority: number;
  context?: string;
  position: 'before_npc' | 'after_npc' | 'standalone';  // 旁白位置
}

/**
 * 调度决策（增强版 - 包含旁白）
 */
export interface SchedulingDecision {
  // 发言模式
  mode: 'npc_only' | 'narrator_only' | 'narrator_then_npc' | 'npc_then_narrator';
  
  // NPC 发言者列表
  speakers: Array<{
    npc: TrainingCharacter;
    priority: number;
    reason: string;
  }>;
  
  // 旁白信息
  narrator?: NarratorSchedule;
  
  // 决策理由
  reasoning: string;
  
  // 是否无发言者
  noSpeaker: boolean;
}

/**
 * 对话上下文（增强版 - 包含旁白触发条件）
 */
export interface DialogueContext {
  scenario: TrainingScenario;
  currentTask: TrainingTask | null;
  dialogues: DialogueMessage[];
  lastSpeakerId: string | null;
  speakCounts: Record<string, number>;  // 每个NPC的发言次数
  // 新增：旁白相关上下文
  presenceEvents?: PresenceEvent[];
  previousTaskIndex?: number;
  currentTaskIndex?: number;
}

// ============================================
// 调度器实现
// ============================================

export class DialogueScheduler {
  private llmClient: LLMClient;
  private useAI: boolean;  // 是否使用AI调度（vs 规则调度）
  
  // 旁白间隔控制
  private minDialogueInterval: number;
  private lastNarrationDialogueCount: number;

  constructor(customHeaders?: Record<string, string>, useAI: boolean = false, options?: {
    minDialogueInterval?: number;  // 两次旁白之间的最小对话间隔
  }) {
    const config = new Config();
    this.llmClient = new LLMClient(config, customHeaders);
    this.useAI = useAI;
    this.minDialogueInterval = options?.minDialogueInterval ?? 5;
    this.lastNarrationDialogueCount = -this.minDialogueInterval;
  }

  /**
   * 检查是否需要触发旁白
   */
  checkNarratorTrigger(context: DialogueContext): NarratorSchedule {
    const { scenario, dialogues, presenceEvents, previousTaskIndex, currentTaskIndex } = context;
    const dialogueCount = dialogues.length;
    
    // 检查对话间隔（避免旁白过于频繁）
    const canNarrate = dialogueCount - this.lastNarrationDialogueCount >= this.minDialogueInterval;

    // 1. 场景开始（最高优先级，必须触发）
    if (dialogueCount === 0) {
      return {
        shouldTrigger: true,
        triggerType: 'scene_start',
        priority: 10,
        context: '场景开始，介绍场景背景和在场角色',
        position: 'standalone',
      };
    }

    // 2. 任务切换（高优先级）
    if (
      previousTaskIndex !== undefined &&
      currentTaskIndex !== undefined &&
      previousTaskIndex !== currentTaskIndex
    ) {
      return {
        shouldTrigger: true,
        triggerType: 'task_switch',
        priority: 9,
        context: `任务从第 ${previousTaskIndex + 1} 个切换到第 ${currentTaskIndex + 1} 个`,
        position: 'before_npc',  // 任务切换时，旁白先说
      };
    }

    // 3. 角色进场/离场（如果间隔允许）
    if (presenceEvents && presenceEvents.length > 0 && canNarrate) {
      return {
        shouldTrigger: true,
        triggerType: 'presence_change',
        priority: 8,
        context: presenceEvents.map(e => `${e.characterName}${e.type === 'enter' ? '进场' : '离场'}`).join('、'),
        position: 'before_npc',
      };
    }

    // 4. 长时间无互动（学生连续多轮没有发言）
    if (canNarrate) {
      const recentDialogues = dialogues.slice(-8);
      const recentStudentDialogues = recentDialogues.filter(d => d.speakerId === 'student');
      
      if (recentDialogues.length >= 6 && recentStudentDialogues.length === 0) {
        return {
          shouldTrigger: true,
          triggerType: 'long_silence',
          priority: 4,
          context: '学生长时间未发言',
          position: 'standalone',
        };
      }
    }

    return {
      shouldTrigger: false,
      triggerType: 'atmosphere',
      priority: 0,
      position: 'before_npc',
    };
  }

  /**
   * 标记旁白已触发（更新计数）
   */
  markNarrationTriggered(dialogueCount: number) {
    this.lastNarrationDialogueCount = dialogueCount;
  }

  /**
   * 统一调度：决定发言顺序（NPC + 旁白）
   */
  async schedule(context: DialogueContext): Promise<SchedulingDecision> {
    const { scenario, currentTask, dialogues, lastSpeakerId, speakCounts } = context;
    
    // 获取所有NPC
    const npcs = scenario.characters.filter((c: TrainingCharacter) => c.id !== 'student');
    
    // 检查是否需要旁白
    const narratorSchedule = this.checkNarratorTrigger(context);
    
    // 如果场景刚开始或任务切换，只生成旁白
    if (narratorSchedule.shouldTrigger && narratorSchedule.priority >= 9) {
      return {
        mode: 'narrator_only',
        speakers: [],
        narrator: narratorSchedule,
        noSpeaker: false,
        reasoning: narratorSchedule.context || '重要场景事件，需要旁白描述',
      };
    }
    
    // 计算每个NPC的发言意图
    const intents = npcs.map((npc: TrainingCharacter) => this.calculateSpeakIntent(npc, context));
    
    // 过滤出应该发言的NPC
    const shouldSpeak = intents.filter((i: SpeakIntent) => i.shouldSpeak);
    
    if (shouldSpeak.length === 0) {
      // 没有NPC想发言，可能只有旁白
      if (narratorSchedule.shouldTrigger) {
        return {
          mode: 'narrator_only',
          speakers: [],
          narrator: narratorSchedule,
          noSpeaker: false,
          reasoning: '无NPC需要发言，生成旁白',
        };
      }
      
      return {
        mode: 'npc_only',
        speakers: [],
        noSpeaker: true,
        reasoning: '无角色需要发言',
      };
    }
    
    // 按优先级排序
    shouldSpeak.sort((a: SpeakIntent, b: SpeakIntent) => b.priority - a.priority);
    
    // 选择最高优先级的NPC
    const topPriority = shouldSpeak[0].priority;
    const topCandidates = shouldSpeak.filter((i: SpeakIntent) => i.priority === topPriority);
    const selected = topCandidates[Math.floor(Math.random() * topCandidates.length)];
    
    // 找到对应的NPC对象
    const selectedNpc = npcs.find((n: TrainingCharacter) => n.id === selected.npcId);
    
    // 决定发言模式
    if (narratorSchedule.shouldTrigger && narratorSchedule.priority >= 6) {
      // 旁白优先级较高，先生成旁白
      return {
        mode: 'narrator_then_npc',
        speakers: selectedNpc ? [{
          npc: selectedNpc,
          priority: selected.priority,
          reason: selected.reason,
        }] : [],
        narrator: narratorSchedule,
        noSpeaker: false,
        reasoning: `旁白优先：${narratorSchedule.context}，然后NPC发言`,
      };
    }
    
    // 默认：NPC发言，旁白可选
    return {
      mode: narratorSchedule.shouldTrigger ? 'npc_then_narrator' : 'npc_only',
      speakers: selectedNpc ? [{
        npc: selectedNpc,
        priority: selected.priority,
        reason: selected.reason,
      }] : [],
      narrator: narratorSchedule.shouldTrigger ? narratorSchedule : undefined,
      noSpeaker: false,
      reasoning: selected.reason,
    };
  }

  /**
   * 选择下一个发言的NPC（保持向后兼容）
   */
  async selectNextSpeaker(context: DialogueContext): Promise<TrainingCharacter | null> {
    const decision = await this.schedule(context);
    return decision.speakers.length > 0 ? decision.speakers[0].npc : null;
  }

  /**
   * 选择多个发言者（用于复杂场景）
   */
  async selectSpeakers(context: DialogueContext, maxSpeakers: number = 2): Promise<TrainingCharacter[]> {
    if (this.useAI) {
      return this.selectSpeakersWithAI(context, maxSpeakers);
    }
    
    const { scenario, dialogues } = context;
    const npcs = scenario.characters.filter((c: TrainingCharacter) => c.id !== 'student');
    
    const intents = npcs.map((npc: TrainingCharacter) => this.calculateSpeakIntent(npc, context));
    const shouldSpeak = intents
      .filter((i: SpeakIntent) => i.shouldSpeak)
      .sort((a: SpeakIntent, b: SpeakIntent) => b.priority - a.priority);
    
    // 取前maxSpeakers个
    const selected = shouldSpeak.slice(0, maxSpeakers);
    
    return selected
      .map((intent: SpeakIntent) => npcs.find((n: TrainingCharacter) => n.id === intent.npcId))
      .filter((n): n is TrainingCharacter => n !== undefined);
  }

  /**
   * 计算NPC的发言意图
   */
  private calculateSpeakIntent(npc: TrainingCharacter, context: DialogueContext): SpeakIntent {
    const { dialogues, lastSpeakerId, speakCounts, currentTask } = context;
    
    let priority = 0;
    let reason = '';
    const factors: string[] = [];
    
    // 获取最后的消息
    const lastMessage = dialogues[dialogues.length - 1];
    const lastStudentMessage = [...dialogues].reverse().find(d => d.speakerId === 'student');
    
    // ========== 规则1：被直接提及 ==========
    if (lastStudentMessage?.content.includes(npc.name) || 
        lastStudentMessage?.content.includes(`@${npc.name}`)) {
      priority += 10;
      factors.push('被学生直接提及');
    }
    
    // ========== 规则2：话题相关性 ==========
    if (currentTask && this.isTaskRelated(npc, currentTask)) {
      priority += 7;
      factors.push('任务相关');
    }
    
    // ========== 规则3：角色职责 ==========
    const rolePriority = this.getRoleBasedPriority(npc.role, dialogues);
    priority += rolePriority;
    if (rolePriority > 0) {
      factors.push('角色职责驱动');
    }
    
    // ========== 规则4：动机触发 ==========
    if (this.isMotivationTriggered(npc, dialogues)) {
      priority += 4;
      factors.push('动机被触发');
    }
    
    // ========== 规则5：性格因素 ==========
    const personalityBonus = this.getPersonalityBonus(npc);
    priority += personalityBonus;
    
    // ========== 规则6：防止垄断 ==========
    const npcSpeakCount = speakCounts[npc.id] || 0;
    if (npcSpeakCount >= 5) {
      priority -= 3;
      factors.push('发言较多，降低优先级');
    }
    
    // ========== 规则7：避免连续发言 ==========
    if (lastSpeakerId === npc.id) {
      priority -= 5;
      factors.push('刚发言过，避免连续');
    }
    
    // 构建原因
    reason = factors.length > 0 ? factors.join('；') : '无特殊原因';
    
    return {
      npcId: npc.id,
      npcName: npc.name,
      priority: Math.max(0, priority),
      reason,
      shouldSpeak: priority >= 5,  // 优先级5以上才发言
    };
  }

  /**
   * 判断任务是否与NPC相关
   */
  private isTaskRelated(npc: TrainingCharacter, task: TrainingTask): boolean {
    // 检查NPC的知识领域是否与任务相关
    const knows = npc.knows || [];
    const taskKeywords = [task.title, task.description].join(' ');
    
    return knows.some(k => taskKeywords.includes(k));
  }

  /**
   * 基于角色职责的优先级
   */
  private getRoleBasedPriority(role: string, dialogues: DialogueMessage[]): number {
    const lastMessage = dialogues[dialogues.length - 1];
    
    // 如果学生提问，专家/导师应该回答
    if (lastMessage?.content.includes('?') || lastMessage?.content.includes('？')) {
      if (role === 'expert' || role === 'mentor') {
        return 5;
      }
    }
    
    // 如果需要评价，evaluator应该发言
    if (role === 'evaluator') {
      // 检查是否完成了某个阶段
      const dialogueCount = dialogues.filter((d: DialogueMessage) => d.speakerId === 'student').length;
      if (dialogueCount >= 3 && dialogueCount % 3 === 0) {
        return 6;
      }
    }
    
    return 0;
  }

  /**
   * 判断动机是否被触发
   */
  private isMotivationTriggered(npc: TrainingCharacter, dialogues: DialogueMessage[]): boolean {
    const motivation = npc.motivation || '';
    const lastMessages = dialogues.slice(-3).map((d: DialogueMessage) => d.content).join(' ');
    
    // 简单的关键词匹配
    // 实际可以用更复杂的NLP
    const keywords = this.extractKeywords(motivation);
    const triggered = keywords.some((k: string) => lastMessages.includes(k));
    
    return triggered;
  }

  /**
   * 性格加成
   */
  private getPersonalityBonus(npc: TrainingCharacter): number {
    const personality = (npc.personality || '').toLowerCase();
    
    // 外向、健谈的性格更爱说话
    if (personality.includes('外向') || personality.includes('健谈') || personality.includes('活泼')) {
      return 2;
    }
    
    // 内向、安静的性格少说话
    if (personality.includes('内向') || personality.includes('安静') || personality.includes('沉稳')) {
      return -1;
    }
    
    return 0;
  }

  /**
   * 提取关键词
   */
  private extractKeywords(text: string): string[] {
    // 简单分词，实际可以用更复杂的NLP
    return text.split(/[，,。.！!？?、\s]+/).filter((w: string) => w.length >= 2);
  }

  /**
   * 使用AI进行调度（更智能但更慢）
   */
  private async selectSpeakersWithAI(
    context: DialogueContext,
    maxSpeakers: number
  ): Promise<TrainingCharacter[]> {
    const { scenario, currentTask, dialogues } = context;
    const npcs = scenario.characters.filter((c: TrainingCharacter) => c.id !== 'student');
    
    const lastStudentMessage = [...dialogues].reverse().find((d: DialogueMessage) => d.speakerId === 'student');
    if (!lastStudentMessage) return [];
    
    try {
      const prompt = buildDialogueSchedulerPrompt({
        scenario,
        currentTask,
        npcs,
        recentDialogues: dialogues.slice(-10),
        lastStudentMessage: lastStudentMessage.content,
      });
      
      const response = await this.llmClient.invoke([
        { role: 'system', content: prompt },
        { role: 'user', content: '请判断哪个NPC应该发言' },
      ], {
        model: await getQuickModelId('llm'),
        temperature: 0.3,
      });
      
      // 解析响应
      const jsonMatch = response.content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) return [];
      
      const result = JSON.parse(jsonMatch[0]);
      
      if (!result.shouldRespond || !result.speakerId) {
        return [];
      }
      
      const speaker = npcs.find((n: TrainingCharacter) => n.id === result.speakerId);
      return speaker ? [speaker] : [];
      
    } catch (error) {
      console.error('AI调度失败，回退到规则调度:', error);
      // 回退到规则调度
      const selected = await this.selectNextSpeaker(context);
      return selected ? [selected] : [];
    }
  }
}

// ============================================
// 便捷函数
// ============================================

/**
 * 创建对话调度器
 */
export function createDialogueScheduler(customHeaders?: Record<string, string>, useAI: boolean = false): DialogueScheduler {
  return new DialogueScheduler(customHeaders, useAI);
}

/**
 * 快速选择下一个发言者
 */
export async function selectNextSpeaker(
  scenario: TrainingScenario,
  dialogues: DialogueMessage[],
  currentTask: TrainingTask | null = null,
  customHeaders?: Record<string, string>
): Promise<TrainingCharacter | null> {
  const scheduler = new DialogueScheduler(customHeaders);
  
  // 统计发言次数
  const speakCounts: Record<string, number> = {};
  for (const d of dialogues) {
    speakCounts[d.speakerId] = (speakCounts[d.speakerId] || 0) + 1;
  }
  
  // 最后发言者
  const lastSpeakerId = dialogues.length > 0 ? dialogues[dialogues.length - 1].speakerId : null;
  
  return scheduler.selectNextSpeaker({
    scenario,
    currentTask,
    dialogues,
    lastSpeakerId,
    speakCounts,
  });
}
