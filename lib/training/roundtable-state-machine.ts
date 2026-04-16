/**
 * 圆桌讨论状态机
 * 
 * 管理多角色圆桌讨论的发言顺序、抢话保护、重复说话保护
 * 
 * 两种模式：
 * 1. single_mode：学生发言 → 一个 NPC 回复（用于简单问答）
 * 2. roundtable_mode：学生发言 → 多个 NPC 依次讨论（用于复杂讨论场景）
 */

import {
  TrainingCharacter,
  TrainingScenario,
  DialogueMessage,
} from './types';
import { getActiveCharacters } from './scene-presence-service';

// ============================================
// 类型定义
// ============================================

/**
 * 讨论模式
 */
export enum DiscussionMode {
  /** 单轮对话：学生发言 → 一个 NPC 回复 */
  SINGLE = 'single',
  /** 圆桌讨论：学生发言 → 多个 NPC 依次讨论 */
  ROUNDTABLE = 'roundtable',
}

/**
 * 发言状态
 */
export enum SpeakState {
  /** 空闲：等待学生发言 */
  IDLE = 'idle',
  /** 学生发言中 */
  STUDENT_SPEAKING = 'student_speaking',
  /** NPC 发言中 */
  NPC_SPEAKING = 'npc_speaking',
  /** 讨论结束，等待学生下一步 */
  DISCUSSION_END = 'discussion_end',
}

/**
 * 发言记录
 */
export interface SpeakRecord {
  characterId: string;
  content: string;
  timestamp: number;
  contentHash: string;  // 内容哈希，用于检测重复
}

/**
 * 发言队列项
 */
export interface QueueItem {
  characterId: string;
  priority: number;
  reason: string;
  estimatedTopics: string[];  // 预计会讨论的话题
}

/**
 * 圆桌状态
 */
export interface RoundTableState {
  /** 当前模式 */
  mode: DiscussionMode;
  /** 当前状态 */
  state: SpeakState;
  /** 当前发言的 NPC ID */
  currentSpeakerId: string | null;
  /** 发言队列 */
  speakQueue: QueueItem[];
  /** 已发言角色 ID 列表（当前轮次） */
  spokenCharacterIds: string[];
  /** 发言记录（最近 N 条） */
  recentSpeeches: SpeakRecord[];
  /** 发言计数 */
  speakCount: Record<string, number>;
  /** 锁定状态（防止抢话） */
  isLocked: boolean;
  /** 当前讨论轮次 */
  round: number;
  /** 最大讨论轮次（圆桌模式） */
  maxRounds: number;
  /** 是否结束讨论 */
  isDiscussionEnded: boolean;
  /** 结束原因 */
  endReason: string | null;
  /** ⭐ NPC 连续发言计数（学生发言后重置） */
  consecutiveNPCCount: number;
  /** ⭐ NPC 发言上限（= NPC 数量 * 2） */
  maxConsecutiveNPC: number;
  /** ⭐ 是否需要等待用户发言 */
  waitingForStudent: boolean;
}

/**
 * 发言决策（增强版：包含 waitingForStudent）
 */
export interface SpeakDecision {
  shouldContinue: boolean;
  nextSpeaker: TrainingCharacter | null;
  reason: string;
  mode: DiscussionMode;
  /** 是否需要等待用户发言 */
  waitingForStudent: boolean;
  /** 用户发言触发原因 */
  studentTriggerReason?: string;
  /** 下一个发言者 ID（供前端使用） */
  nextSpeakerId?: string;
}

// ============================================
// 常量定义
// ============================================

const MAX_RECENT_SPEECHES = 10;  // 保留最近 N 条发言记录
const REPEAT_THRESHOLD = 0.7;     // 重复检测阈值（0-1）
const MIN_SPEAK_INTERVAL = 2;    // 最小发言间隔（回合数）
const MAX_SPEAK_PER_CHAR = 3;     // 单轮最大发言次数
const COOLDOWN_PENALTY = 10;      // 冷却惩罚
const MONOPOLY_PENALTY = 8;      // 垄断惩罚

// ============================================
// 圆桌讨论状态机
// ============================================

export class RoundTableStateMachine {
  private state: RoundTableState;
  private scenario: TrainingScenario;
  
  constructor(scenario: TrainingScenario) {
    this.scenario = scenario;
    this.state = this.createInitialState(scenario);
  }
  
  /**
   * 创建初始状态
   */
  private createInitialState(scenario: TrainingScenario): RoundTableState {
    const characters = getActiveCharacters(scenario);
    const npcCount = characters.filter(c => c.id !== 'narrator').length;
    
    return {
      mode: DiscussionMode.SINGLE,
      state: SpeakState.IDLE,
      currentSpeakerId: null,
      speakQueue: [],
      spokenCharacterIds: [],
      recentSpeeches: [],
      speakCount: {},
      isLocked: false,
      round: 0,
      maxRounds: 2,  // 默认最多 2 轮
      isDiscussionEnded: false,
      endReason: null,
      // ⭐ 新增：NPC 连续发言上限
      // ⭐ 实训场景核心原则：NPC 不能自说自话，必须给学生发言空间
      // 最多允许2个NPC连续发言，然后必须等学生回应
      consecutiveNPCCount: 0,
      maxConsecutiveNPC: 2,
      waitingForStudent: false,
    };
  }
  
  /**
   * 获取当前状态
   */
  getState(): RoundTableState {
    return { ...this.state };
  }
  
  /**
   * 设置讨论模式
   */
  setMode(mode: DiscussionMode): void {
    this.state.mode = mode;
    if (mode === DiscussionMode.ROUNDTABLE) {
      this.state.maxRounds = 2;
    } else {
      this.state.maxRounds = 1;
    }
  }
  
  /**
   * 学生开始发言
   */
  studentStartsSpeaking(): void {
    this.state.state = SpeakState.STUDENT_SPEAKING;
    this.state.isLocked = true;  // 学生发言时锁定，防止 NPC 抢话
    this.state.speakQueue = [];  // 清空之前的队列
    this.state.spokenCharacterIds = [];
    this.state.round = 0;
  }
  
  /**
   * 学生发言完成
   */
  studentFinishedSpeaking(message: DialogueMessage): void {
    this.state.state = SpeakState.IDLE;
    this.state.isLocked = false;
    
    // 记录学生发言
    this.addSpeechRecord({
      characterId: 'student',
      content: message.content,
      timestamp: Date.now(),
      contentHash: this.hashContent(message.content),
    });
    
    // ⭐ 学生发言后，重置 NPC 连续计数
    this.state.consecutiveNPCCount = 0;
    this.state.waitingForStudent = false;
    
    // 准备发言队列
    this.prepareSpeakQueue();
  }
  
  /**
   * NPC 开始发言
   */
  npcStartsSpeaking(characterId: string): void {
    this.state.state = SpeakState.NPC_SPEAKING;
    this.state.currentSpeakerId = characterId;
    this.state.isLocked = true;  // 发言时锁定
  }
  
  /**
   * NPC 发言完成
   */
  npcFinishedSpeaking(characterId: string, content: string): void {
    this.state.state = SpeakState.IDLE;
    this.state.currentSpeakerId = null;
    this.state.isLocked = false;
    
    // 记录发言
    this.addSpeechRecord({
      characterId,
      content,
      timestamp: Date.now(),
      contentHash: this.hashContent(content),
    });
    
    // 更新计数
    this.state.speakCount[characterId] = (this.state.speakCount[characterId] || 0) + 1;
    
    // ⭐ NPC 发言后，增加连续计数
    this.state.consecutiveNPCCount++;
    
    // 添加到已发言列表
    if (!this.state.spokenCharacterIds.includes(characterId)) {
      this.state.spokenCharacterIds.push(characterId);
    }
    
    // 从队列移除
    this.state.speakQueue = this.state.speakQueue.filter(
      item => item.characterId !== characterId
    );
  }
  
  /**
   * 检查是否应该继续讨论（增强版：包含 waitingForStudent）
   */
  shouldContinueDiscussion(): SpeakDecision {
    const characters = getActiveCharacters(this.scenario);
    
    // 单轮模式：只允许一个 NPC 发言
    if (this.state.mode === DiscussionMode.SINGLE) {
      return {
        shouldContinue: false,
        nextSpeaker: null,
        reason: '单轮对话模式，不继续讨论',
        mode: DiscussionMode.SINGLE,
        waitingForStudent: true,
        studentTriggerReason: '单轮对话结束，等待学生发言',
      };
    }
    
    // ⭐⭐⭐ 核心检查：NPC 发言上限（强制保护）
    if (this.state.consecutiveNPCCount >= this.state.maxConsecutiveNPC) {
      this.state.waitingForStudent = true;
      return {
        shouldContinue: false,
        nextSpeaker: null,
        reason: `NPC连续发言达到上限（${this.state.consecutiveNPCCount}/${this.state.maxConsecutiveNPC}），必须等待用户发言`,
        mode: DiscussionMode.ROUNDTABLE,
        waitingForStudent: true,
        studentTriggerReason: 'NPC发言次数已达上限，请发言',
      };
    }
    
    // 圆桌模式
    // 检查轮次
    if (this.state.round >= this.state.maxRounds) {
      this.state.isDiscussionEnded = true;
      this.state.endReason = '达到最大轮次';
      return {
        shouldContinue: false,
        nextSpeaker: null,
        reason: '达到最大轮次',
        mode: DiscussionMode.ROUNDTABLE,
        waitingForStudent: true,
        studentTriggerReason: '讨论轮次结束，请发言',
      };
    }
    
    // 检查是否所有角色都发言了
    const allSpoken = characters.every(
      char => this.state.spokenCharacterIds.includes(char.id) ||
             this.state.speakCount[char.id] >= MAX_SPEAK_PER_CHAR
    );
    
    if (allSpoken && this.state.spokenCharacterIds.length > 0) {
      this.state.isDiscussionEnded = true;
      this.state.endReason = '所有角色都已发言';
      return {
        shouldContinue: false,
        nextSpeaker: null,
        reason: '所有角色都已发言',
        mode: DiscussionMode.ROUNDTABLE,
        waitingForStudent: true,
        studentTriggerReason: '所有NPC已发言，请继续',
      };
    }
    
    // 检查队列
    if (this.state.speakQueue.length === 0) {
      this.prepareSpeakQueue();
    }
    
    // 获取下一个发言者
    const nextItem = this.state.speakQueue[0];
    if (!nextItem) {
      this.state.isDiscussionEnded = true;
      this.state.endReason = '没有更多可发言的角色';
      return {
        shouldContinue: false,
        nextSpeaker: null,
        reason: '没有更多可发言的角色',
        mode: DiscussionMode.ROUNDTABLE,
        waitingForStudent: true,
        studentTriggerReason: '没有NPC需要发言，请继续',
      };
    }
    
    // 检查是否应该结束
    const reasons = this.analyzeEndConditions();
    if (reasons.shouldEnd) {
      this.state.isDiscussionEnded = true;
      this.state.endReason = reasons.reason;
      return {
        shouldContinue: false,
        nextSpeaker: null,
        reason: reasons.reason,
        mode: DiscussionMode.ROUNDTABLE,
        waitingForStudent: true,
        studentTriggerReason: reasons.reason,
      };
    }
    
    // 返回下一个发言者
    const nextSpeaker = characters.find(c => c.id === nextItem.characterId) || null;
    
    return {
      shouldContinue: true,
      nextSpeaker,
      reason: nextItem.reason,
      mode: DiscussionMode.ROUNDTABLE,
      waitingForStudent: false,
      nextSpeakerId: nextItem.characterId,
    };
  }
  
  /**
   * 开始新的一轮
   */
  startNewRound(): void {
    this.state.round++;
    this.state.spokenCharacterIds = [];
    this.state.speakQueue = [];
    console.log(`[RoundTable] 开始第 ${this.state.round} 轮讨论`);
  }
  
  /**
   * 强制结束讨论
   */
  forceEndDiscussion(reason: string): void {
    this.state.isDiscussionEnded = true;
    this.state.endReason = reason;
    this.state.state = SpeakState.DISCUSSION_END;
    this.state.isLocked = false;
    this.state.speakQueue = [];
  }
  
  /**
   * 获取发言队列（公共方法）
   */
  getSpeakQueue(): QueueItem[] {
    // 如果队列为空，准备队列
    if (this.state.speakQueue.length === 0) {
      this.prepareSpeakQueue();
    }
    return [...this.state.speakQueue];
  }
  
  /**
   * ⭐ 获取 NPC 连续发言计数
   */
  getConsecutiveNPCCount(): number {
    return this.state.consecutiveNPCCount;
  }
  
  /**
   * ⭐ 获取 NPC 发言上限
   */
  getMaxConsecutiveNPC(): number {
    return this.state.maxConsecutiveNPC;
  }
  
  /**
   * ⭐ 设置等待用户发言（由 AI 调度器调用）
   */
  setWaitingForStudent(reason: string): void {
    this.state.waitingForStudent = true;
    console.log(`[RoundTable] 设置等待用户发言: ${reason}`);
  }
  
  /**
   * ⭐ 检查是否达到发言上限
   */
  hasReachedMaxConsecutive(): boolean {
    return this.state.consecutiveNPCCount >= this.state.maxConsecutiveNPC;
  }
  
  /**
   * ⭐ 获取调度状态（供 AI 调度器使用）
   */
  getScheduleState(): {
    consecutiveNPCCount: number;
    maxConsecutiveNPC: number;
    waitingForStudent: boolean;
    speakCount: Record<string, number>;
  } {
    return {
      consecutiveNPCCount: this.state.consecutiveNPCCount,
      maxConsecutiveNPC: this.state.maxConsecutiveNPC,
      waitingForStudent: this.state.waitingForStudent,
      speakCount: { ...this.state.speakCount },
    };
  }
  
  /**
   * 重置状态
   */
  reset(): void {
    this.state = this.createInitialState(this.scenario);
  }
  
  // ============================================
  // 私有方法
  // ============================================
  
  /**
   * 准备发言队列（包含解说员）
   */
  private prepareSpeakQueue(): void {
    const characters = getActiveCharacters(this.scenario);
    const candidates: QueueItem[] = [];
    
    // ⭐⭐⭐ 1. 先检查是否需要解说员
    const narratorItem = this.checkNarratorNeeded();
    if (narratorItem) {
      candidates.push(narratorItem);
    }
    
    // 2. 加入 NPC 候选者
    const npcCandidates = characters
      .filter(char => !this.hasJustSpoken(char.id))
      .filter(char => !this.hasTooManySpeeches(char.id))
      .filter(char => !this.isRepeating(char.id))
      .map(char => this.calculatePriority(char));
    
    candidates.push(...npcCandidates);
    
    // 3. 按优先级排序
    candidates.sort((a, b) => b.priority - a.priority);
    
    this.state.speakQueue = candidates;
  }
  
  /**
   * 检查是否需要解说员发言
   * 
   * 触发条件：
   * 1. 场景开始（对话为空）- 优先级15，必须
   * 2. 任务切换 - 优先级12，必须
   * 3. 角色进场/离场 - 优先级10，必须
   * 4. NPC情绪显著变化 - 优先级8，可选
   * 5. 长时间无互动 - 优先级5，可选
   */
  private checkNarratorNeeded(): QueueItem | null {
    const dialogueCount = this.state.recentSpeeches.length;
    
    // 1. 场景开始（最高优先级，必须发言）
    if (dialogueCount === 0) {
      return {
        characterId: 'narrator',
        priority: 15,
        reason: '场景开始，介绍时间地点、基本事实、在场角色、宣布开始',
        estimatedTopics: ['开场介绍'],
      };
    }
    
    // 2. 任务切换
    // 通过外部设置的 state 标记来判断
    if ((this.state as any).taskSwitched) {
      (this.state as any).taskSwitched = false;
      return {
        characterId: 'narrator',
        priority: 12,
        reason: '任务阶段切换',
        estimatedTopics: ['阶段变化'],
      };
    }
    
    // 3. 角色进场/离场
    if ((this.state as any).presenceChanged) {
      (this.state as any).presenceChanged = false;
      return {
        characterId: 'narrator',
        priority: 10,
        reason: '角色在场状态变化',
        estimatedTopics: ['角色进场/离场'],
      };
    }
    
    // 4. NPC 情绪显著变化（可选，低优先级）
    // 由外部标记触发
    if ((this.state as any).emotionShift) {
      (this.state as any).emotionShift = false;
      return {
        characterId: 'narrator',
        priority: 8,
        reason: 'NPC情绪显著变化',
        estimatedTopics: ['情绪描述'],
      };
    }
    
    // 5. 长时间无互动（可选，最低优先级）
    if ((this.state as any).longSilence) {
      (this.state as any).longSilence = false;
      return {
        characterId: 'narrator',
        priority: 5,
        reason: '长时间无互动',
        estimatedTopics: ['氛围渲染'],
      };
    }
    
    return null;
  }
  
  /**
   * 标记任务切换（供外部调用）
   */
  markTaskSwitch(): void {
    (this.state as any).taskSwitched = true;
  }
  
  /**
   * 标记角色在场变化（供外部调用）
   */
  markPresenceChange(): void {
    (this.state as any).presenceChanged = true;
  }
  
  /**
   * 标记情绪变化（供外部调用）
   */
  markEmotionShift(): void {
    (this.state as any).emotionShift = true;
  }
  
  /**
   * 标记长时间沉默（供外部调用）
   */
  markLongSilence(): void {
    (this.state as any).longSilence = true;
  }
  
  /**
   * 计算角色发言优先级
   */
  private calculatePriority(char: TrainingCharacter): QueueItem {
    let priority = 10;
    const reasons: string[] = [];
    const topics: string[] = [];
    
    // 1. 发言次数越少，优先级越高
    const count = this.state.speakCount[char.id] || 0;
    if (count === 0) {
      priority += 5;
      reasons.push('首次发言');
    } else if (count === 1) {
      priority += 2;
      reasons.push('发言较少');
    }
    
    // 2. 刚发过言的角色降低优先级
    if (this.hasJustSpoken(char.id)) {
      priority -= COOLDOWN_PENALTY;
      reasons.push('刚发过言');
    }
    
    // 3. 发言过多的角色降低优先级
    if (this.hasTooManySpeeches(char.id)) {
      priority -= MONOPOLY_PENALTY;
      reasons.push('发言过多');
    }
    
    // 4. 根据角色类型调整
    switch (char.role) {
      case 'expert':
        priority += 3;
        reasons.push('专家角色');
        topics.push('技术分析', '专业指导');
        break;
      case 'mentor':
        priority += 2;
        reasons.push('导师角色');
        topics.push('总结指导', '方向引导');
        break;
      case 'stakeholder':
        priority += 2;
        reasons.push('需求方角色');
        topics.push('需求确认', '反馈意见');
        break;
      case 'collaborator':
        priority += 1;
        reasons.push('协作者角色');
        topics.push('配合讨论', '补充意见');
        break;
    }
    
    // 5. 检查最近发言内容相关性
    const relevance = this.checkTopicRelevance(char);
    if (relevance > 0.5) {
      priority += Math.floor(relevance * 5);
      reasons.push(`话题相关度: ${(relevance * 100).toFixed(0)}%`);
    }
    
    // 6. 随机性（增加多样性）
    priority += Math.random() * 3;
    
    return {
      characterId: char.id,
      priority: Math.max(0, priority),
      reason: reasons.join('；'),
      estimatedTopics: topics,
    };
  }
  
  /**
   * 检查话题相关性
   */
  private checkTopicRelevance(char: TrainingCharacter): number {
    const lastSpeech = this.state.recentSpeeches[this.state.recentSpeeches.length - 1];
    if (!lastSpeech) return 0.5;
    
    // 简单的关键词匹配
    const charKeywords = [
      ...(char.knows || []),
      ...(char.taskDescription || '').split(/[，,。.\s]+/).filter(Boolean),
    ];
    
    const content = lastSpeech.content.toLowerCase();
    let matchCount = 0;
    
    for (const keyword of charKeywords) {
      if (content.includes(keyword.toLowerCase())) {
        matchCount++;
      }
    }
    
    if (charKeywords.length === 0) return 0.5;
    return Math.min(1, matchCount / charKeywords.length);
  }
  
  /**
   * 检查是否刚发过言
   */
  private hasJustSpoken(characterId: string): boolean {
    const lastSpeech = this.state.recentSpeeches[this.state.recentSpeeches.length - 1];
    if (!lastSpeech) return false;
    
    if (lastSpeech.characterId !== characterId) return false;
    
    // 检查是否在最近 MIN_SPEAK_INTERVAL 回合内发过言
    const recentSpeeches = this.state.recentSpeeches.slice(-MIN_SPEAK_INTERVAL);
    return recentSpeeches.some(s => s.characterId === characterId);
  }
  
  /**
   * 检查发言是否过多
   */
  private hasTooManySpeeches(characterId: string): boolean {
    return (this.state.speakCount[characterId] || 0) >= MAX_SPEAK_PER_CHAR;
  }
  
  /**
   * 检查是否在重复说话
   */
  private isRepeating(characterId: string): boolean {
    const speeches = this.state.recentSpeeches
      .filter(s => s.characterId === characterId)
      .slice(-5);
    
    if (speeches.length < 2) return false;
    
    // 比较最近几次发言的相似度
    const lastSpeech = speeches[speeches.length - 1];
    for (let i = 0; i < speeches.length - 1; i++) {
      const similarity = this.calculateSimilarity(
        speeches[i].content,
        lastSpeech.content
      );
      if (similarity > REPEAT_THRESHOLD) {
        return true;
      }
    }
    
    return false;
  }
  
  /**
   * 添加发言记录
   */
  private addSpeechRecord(record: SpeakRecord): void {
    this.state.recentSpeeches.push(record);
    
    // 限制记录数量
    if (this.state.recentSpeeches.length > MAX_RECENT_SPEECHES) {
      this.state.recentSpeeches = this.state.recentSpeeches.slice(-MAX_RECENT_SPEECHES);
    }
  }
  
  /**
   * 计算内容相似度
   */
  private calculateSimilarity(text1: string, text2: string): number {
    const words1 = new Set(text1.split(/[\s，。、！？；]/).filter(w => w.length > 1));
    const words2 = new Set(text2.split(/[\s，。、！？；]/).filter(w => w.length > 1));
    
    if (words1.size === 0 || words2.size === 0) return 0;
    
    const intersection = new Set([...words1].filter(w => words2.has(w)));
    const union = new Set([...words1, ...words2]);
    
    return intersection.size / union.size;
  }
  
  /**
   * 内容哈希
   */
  private hashContent(content: string): string {
    // 简单的哈希实现
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return hash.toString(36);
  }
  
  /**
   * 分析是否应该结束讨论
   */
  private analyzeEndConditions(): { shouldEnd: boolean; reason: string } {
    const characters = getActiveCharacters(this.scenario);
    const activeCount = characters.length;
    
    // 1. 检查讨论是否达到自然收敛
    if (this.state.recentSpeeches.length >= 6) {
      const recentSpeeches = this.state.recentSpeeches.slice(-6);
      
      // 检查是否有足够多的角色参与
      const uniqueSpeakers = new Set(recentSpeeches.map(s => s.characterId));
      if (uniqueSpeakers.size >= Math.min(2, activeCount)) {
        // 检查内容是否趋于一致
        const lastContent = recentSpeeches[recentSpeeches.length - 1].content;
        const similarities = recentSpeeches.slice(0, -1).map(
          s => this.calculateSimilarity(s.content, lastContent)
        );
        const avgSimilarity = similarities.reduce((a, b) => a + b, 0) / similarities.length;
        
        if (avgSimilarity > 0.6) {
          return {
            shouldEnd: true,
            reason: '讨论已达成共识',
          };
        }
      }
    }
    
    // 2. 检查是否有角色被忽视太久
    for (const char of characters) {
      const speeches = this.state.recentSpeeches.filter(s => s.characterId === char.id);
      const lastSpeech = speeches[speeches.length - 1];
      
      if (speeches.length === 0 && this.state.round > 0) {
        return {
          shouldEnd: false,
          reason: '',
        };
      }
    }
    
    return { shouldEnd: false, reason: '' };
  }
}

// ============================================
// 便捷函数
// ============================================

/**
 * 创建圆桌状态机
 */
export function createRoundTableStateMachine(scenario: TrainingScenario): RoundTableStateMachine {
  return new RoundTableStateMachine(scenario);
}

/**
 * 检测是否应该使用圆桌讨论模式
 */
export function shouldUseRoundTableMode(
  scenario: TrainingScenario,
  dialogues: DialogueMessage[]
): DiscussionMode {
  const characters = getActiveCharacters(scenario);
  
  // 只有 2 个或以上角色才需要圆桌模式
  if (characters.length < 2) {
    return DiscussionMode.SINGLE;
  }
  
  // 检查对话是否涉及多角色讨论
  const uniqueSpeakers = new Set(
    dialogues.filter(d => d.speakerId !== 'student').map(d => d.speakerId)
  );
  
  // 如果之前有多角色讨论历史，使用圆桌模式
  if (uniqueSpeakers.size >= 2) {
    return DiscussionMode.ROUNDTABLE;
  }
  
  // 检查任务类型
  const currentTask = scenario.tasks[scenario.currentTaskIndex];
  if (currentTask) {
    // 复杂任务类型使用圆桌模式
    const complexTaskTypes = ['analysis', 'discussion', 'design', 'problem_solving'];
    if (complexTaskTypes.includes(currentTask.type)) {
      return DiscussionMode.ROUNDTABLE;
    }
  }
  
  // 默认使用单轮模式
  return DiscussionMode.SINGLE;
}
