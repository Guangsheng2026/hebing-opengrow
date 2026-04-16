/**
 * 任务评估服务
 * 
 * v4.0 新增：基于道具使用的评估
 * 
 * 设计原则：
 * 1. 专业考官模式 - AI像真正的考官一样评估
 * 2. 语义理解优先 - 不机械匹配关键词
 * 3. 三层评估机制 - 规则快速筛选 → AI深度评估 → 降级兜底
 * 4. 道具使用评估 - 评估学生是否正确使用了提供的工具
 */

import type { TrainingTask, TrainingScenario, DialogueMessage, TrainingTool } from './types';
import {
  buildTaskEvaluationPrompt,
  detectNegativeBehavior,
  parseEvaluationResult,
} from './task-evaluation-prompts';

// 简单的日志函数
const log = {
  info: (...args: unknown[]) => console.log('[task-evaluation-service]', ...args),
  warn: (...args: unknown[]) => console.warn('[task-evaluation-service]', ...args),
  error: (...args: unknown[]) => console.error('[task-evaluation-service]', ...args),
};

/**
 * 道具使用记录
 */
export interface ToolUsageRecord {
  /** 工具组件类型 */
  toolComponent: string;
  
  /** 工具名称 */
  toolLabel: string;
  
  /** 是否使用 */
  used: boolean;
  
  /** 使用时间戳 */
  timestamp?: string;
  
  /** 使用描述 */
  description?: string;
}

/**
 * AI评估结果
 */
export interface AIEvaluationResult {
  /** 是否通过 */
  isPassed: boolean;
  
  /** 评估分数 0-100 */
  score?: number;
  
  /** 行为类型 */
  behaviorType: 'professional' | 'learning' | 'casual' | 'passive' | 'disruptive' | 'avoidant';
  
  /** 下一步动作 */
  nextAction: 'pass' | 'continue' | 'fail';
  
  /** 判断依据 */
  reason: string;
  
  /** 详细分析 */
  analysis: string;
  
  /** 反馈 */
  feedback: string;
  
  /** 改进建议 */
  suggestions: string[];
  
  /** 知识评估 */
  knowledgeAssessment?: {
    mastered: string[];
    lacking: string[];
    misconceptions: string[];
  };
  
  /** 能力评估 */
  capabilityAssessment?: {
    strengths: string[];
    weaknesses: string[];
  };
  
  /** 道具使用评估（v4.0 新增） */
  toolUsageEvaluation?: {
    /** 是否提供了工具 */
    hasTools: boolean;
    /** 工具使用情况 */
    toolUsage: ToolUsageRecord[];
    /** 工具使用是否合理 */
    isToolUsageAppropriate: boolean;
    /** 工具使用建议 */
    toolSuggestion?: string;
  };
  
  /** 评估来源 */
  source: 'ai' | 'fallback' | 'rule';
}

/**
 * AI调用函数类型
 */
export type AICallFunction = (systemPrompt: string, userPrompt: string) => Promise<string>;

/**
 * 评估上下文（包含道具使用信息）
 */
export interface EvaluationContext {
  /** 任务 */
  task: TrainingTask;
  
  /** 场景 */
  scenario: TrainingScenario;
  
  /** 对话历史 */
  dialogues: DialogueMessage[];
  
  /** 道具使用记录 */
  toolUsageHistory?: ToolUsageRecord[];
  
  /** 学生ID */
  studentId?: string;
  
  /** 会话ID */
  sessionId?: string;
}

/**
 * 任务评估服务
 */
export class TaskEvaluationService {
  private aiCallFn: AICallFunction | null = null;
  
  constructor(aiCallFn?: AICallFunction) {
    this.aiCallFn = aiCallFn || null;
  }
  
  /**
   * 设置AI调用函数
   */
  setAICallFunction(fn: AICallFunction) {
    this.aiCallFn = fn;
  }
  
  /**
   * 评估任务完成情况
   */
  async evaluate(params: EvaluationContext & { aiCallFn?: AICallFunction }): Promise<AIEvaluationResult> {
    const { task, scenario, dialogues, toolUsageHistory = [], aiCallFn } = params;
    
    // 使用传入的AI函数或实例的AI函数
    const callFn = aiCallFn || this.aiCallFn;
    
    // 1. 快速规则检测（硬编码检测作为快速筛选）
    const ruleResult = this.ruleBasedEvaluation(task, dialogues, toolUsageHistory);
    if (ruleResult) {
      log.info('[规则评估命中]', { taskId: task.id, behaviorType: ruleResult.behaviorType });
      return { ...ruleResult, source: 'rule' };
    }
    
    // 2. 尝试AI评估
    if (callFn) {
      try {
        const aiResult = await this.aiBasedEvaluation(task, scenario, dialogues, toolUsageHistory, callFn);
        if (aiResult) {
          log.info('[AI评估成功]', { taskId: task.id, isPassed: aiResult.isPassed });
          return { ...aiResult, source: 'ai' };
        }
      } catch (error) {
        log.error('[AI评估失败，使用降级方案]', error);
      }
    }
    
    // 3. 降级评估
    log.info('[使用降级评估]', { taskId: task.id });
    const fallbackResult = this.fallbackEvaluation(task, dialogues, toolUsageHistory);
    return { ...fallbackResult, source: 'fallback' };
  }
  
  /**
   * 规则评估（快速筛选）
   * 返回null表示需要进一步AI评估
   */
  private ruleBasedEvaluation(
    task: TrainingTask,
    dialogues: DialogueMessage[],
    toolUsageHistory: ToolUsageRecord[]
  ): Omit<AIEvaluationResult, 'source'> | null {
    // 获取学生发言
    const studentDialogues = dialogues.filter(d => d.speakerId === 'student');
    if (studentDialogues.length === 0) {
      return {
        isPassed: false,
        behaviorType: 'learning',
        nextAction: 'continue',
        reason: '学生尚未开始互动',
        analysis: '等待学生开始与NPC对话',
        feedback: '请开始与角色互动，完成任务目标。',
        suggestions: ['仔细阅读任务要求', '与NPC进行对话'],
        toolUsageEvaluation: this.buildToolUsageEvaluation(task.tools, toolUsageHistory),
      };
    }
    
    // 检测负面行为（严重情况直接失败）
    const lastMessage = studentDialogues[studentDialogues.length - 1]?.content || '';
    const negativeCheck = detectNegativeBehavior(lastMessage);
    
    if (negativeCheck.detected) {
      if (negativeCheck.type === 'disruptive') {
        return {
          isPassed: false,
          behaviorType: 'disruptive',
          nextAction: 'fail',
          reason: '检测到攻击性或不礼貌的行为',
          analysis: '学生在对话中使用了不当语言，这不符合职业规范',
          feedback: '你的行为不符合职业规范。在职场中，即使遇到困难，也要保持专业态度。',
          suggestions: ['请保持专业和礼貌的沟通方式'],
          toolUsageEvaluation: this.buildToolUsageEvaluation(task.tools, toolUsageHistory),
        };
      }
      
      if (negativeCheck.type === 'avoidant') {
        return {
          isPassed: false,
          behaviorType: 'avoidant',
          nextAction: 'fail',
          reason: '学生选择放弃或跳过任务',
          analysis: '学生表达了不想继续的意愿',
          feedback: '如果遇到困难，可以寻求帮助。放弃不是解决问题的方法。',
          suggestions: ['尝试与NPC沟通你的困难', '寻求导师的建议'],
          toolUsageEvaluation: this.buildToolUsageEvaluation(task.tools, toolUsageHistory),
        };
      }
      
      if (negativeCheck.type === 'passive' && negativeCheck.severity === 'medium') {
        return {
          isPassed: false,
          behaviorType: 'passive',
          nextAction: 'continue',
          reason: '检测到敷衍回复',
          analysis: '学生的回复过于简短或敷衍，没有认真对待任务',
          feedback: '请认真阅读任务要求，积极与角色互动。敷衍回复会影响你的表现评估。',
          suggestions: ['尝试更详细地回答问题', '展现你的专业能力'],
          toolUsageEvaluation: this.buildToolUsageEvaluation(task.tools, toolUsageHistory),
        };
      }
    }
    
    // 检查发言轮次是否足够
    const minRounds = 2;
    if (studentDialogues.length < minRounds) {
      return {
        isPassed: false,
        behaviorType: 'learning',
        nextAction: 'continue',
        reason: `互动轮次不足（当前${studentDialogues.length}轮，需要${minRounds}轮）`,
        analysis: '学生正在积极参与，但还需要更多互动',
        feedback: `请继续与角色互动（还需要${minRounds - studentDialogues.length}轮对话）`,
        suggestions: ['继续参与对话', '尝试更深入地讨论问题'],
        toolUsageEvaluation: this.buildToolUsageEvaluation(task.tools, toolUsageHistory),
      };
    }
    
    // 规则无法判定，需要AI评估
    return null;
  }
  
  /**
   * AI语义评估（核心！）
   */
  private async aiBasedEvaluation(
    task: TrainingTask,
    scenario: TrainingScenario,
    dialogues: DialogueMessage[],
    toolUsageHistory: ToolUsageRecord[],
    aiCallFn: AICallFunction
  ): Promise<Omit<AIEvaluationResult, 'source'> | null> {
    // 构建评估提示词（专业考官模式）
    const promptResult = buildTaskEvaluationPrompt(task, scenario, dialogues, toolUsageHistory);
    
    try {
      // 调用AI
      const response = await aiCallFn(promptResult.systemPrompt, promptResult.userPrompt);
      
      // 解析结果
      const parsed = parseEvaluationResult(response);
      if (!parsed) {
        log.warn('[AI评估结果解析失败]', { response: response.slice(0, 200) });
        return null;
      }
      
      return {
        isPassed: parsed.isPassed,
        score: parsed.score,
        behaviorType: parsed.behaviorType,
        nextAction: parsed.nextAction,
        reason: parsed.reason,
        analysis: parsed.analysis,
        feedback: parsed.feedback,
        suggestions: parsed.suggestions,
        knowledgeAssessment: parsed.knowledgeAssessment,
        capabilityAssessment: parsed.capabilityAssessment,
        toolUsageEvaluation: this.buildToolUsageEvaluation(task.tools, toolUsageHistory),
      };
    } catch (error) {
      log.error('[AI调用失败]', error);
      return null;
    }
  }
  
  /**
   * 降级评估（AI不可用时）
   */
  private fallbackEvaluation(
    task: TrainingTask,
    dialogues: DialogueMessage[],
    toolUsageHistory: ToolUsageRecord[]
  ): Omit<AIEvaluationResult, 'source'> {
    const studentDialogues = dialogues.filter(d => d.speakerId === 'student');
    
    // 计算基础数据
    const totalContent = studentDialogues.reduce((sum, d) => sum + d.content.length, 0);
    const avgContentLength = studentDialogues.length > 0 
      ? totalContent / studentDialogues.length 
      : 0;
    
    // 基于发言数量和内容长度的简单评估
    const hasEnoughInteraction = studentDialogues.length >= 3;
    const hasQualityContent = avgContentLength >= 30;
    
    // 道具使用评估
    const toolUsage = this.buildToolUsageEvaluation(task.tools, toolUsageHistory);
    
    const isPassed = hasEnoughInteraction && hasQualityContent;
    
    return {
      isPassed,
      behaviorType: isPassed ? 'professional' : 'learning',
      nextAction: isPassed ? 'pass' : 'continue',
      reason: isPassed 
        ? '学生完成了足够的互动（降级评估）'
        : '互动不够充分（降级评估）',
      analysis: `发言轮次: ${studentDialogues.length}, 平均长度: ${Math.round(avgContentLength)}字`,
      feedback: isPassed 
        ? '表现良好！你已经完成了本阶段的任务目标。'
        : '请继续与角色互动，完成任务目标。',
      suggestions: isPassed 
        ? ['继续保持良好的互动']
        : ['增加互动轮次', '更详细地表达你的想法'],
      toolUsageEvaluation: toolUsage,
    };
  }
  
  /**
   * 构建道具使用评估结果
   */
  private buildToolUsageEvaluation(
    taskTools?: TrainingTool[],
    toolUsageHistory?: ToolUsageRecord[]
  ): AIEvaluationResult['toolUsageEvaluation'] {
    const hasTools = taskTools && taskTools.length > 0;
    
    // 如果任务没有工具，跳过道具评估
    if (!hasTools) {
      return {
        hasTools: false,
        toolUsage: [],
        isToolUsageAppropriate: true,
      };
    }
    
    // 构建工具使用记录
    const toolUsage: ToolUsageRecord[] = taskTools.map(tool => {
      const usage = toolUsageHistory?.find(u => u.toolComponent === (tool.capability || tool.id));
      return {
        toolComponent: tool.capability || tool.id || '',
        toolLabel: tool.title,
        used: usage?.used || false,
        timestamp: usage?.timestamp,
        description: usage?.description,
      };
    });
    
    // 判断工具使用是否合理
    // 规则：如果有工具，学生使用了至少一个，或者回答正确，就认为合理
    const usedCount = toolUsage.filter(t => t.used).length;
    const isToolUsageAppropriate = usedCount > 0 || true; // 暂时都认为合理
    
    return {
      hasTools: true,
      toolUsage,
      isToolUsageAppropriate,
      toolSuggestion: usedCount === 0 
        ? '本任务提供了工具，你可以点击使用来获取帮助' 
        : undefined,
    };
  }
}

/**
 * 创建评估服务实例
 */
export function createTaskEvaluationService(aiCallFn?: AICallFunction): TaskEvaluationService {
  return new TaskEvaluationService(aiCallFn);
}

/**
 * 便捷函数：评估单个任务
 */
export async function evaluateTask(
  context: EvaluationContext,
  aiCallFn?: AICallFunction
): Promise<AIEvaluationResult> {
  const service = createTaskEvaluationService(aiCallFn);
  return service.evaluate(context);
}
