/**
 * 任务状态机
 * 
 * 管理任务的完整生命周期：
 * locked → available → in_progress → completed/failed
 * 
 * 对接 TrainingTask 接口中的：
 * - status: TaskStatus
 * - completionCriteria: CompletionCriteria
 * - successConditions: string[]
 */

import type { 
  TrainingTask, 
  TaskStatus, 
  CompletionCriteria,
  TrainingScenario,
  DialogueMessage,
} from './types';

import { createLogger } from '@/lib/logger';

const log = createLogger('task-state-machine');

// ============================================
// 类型定义
// ============================================

/**
 * 任务状态转换事件
 */
export interface TaskTransitionEvent {
  type: TaskTransitionType;
  taskId: string;
  fromStatus: TaskStatus;
  toStatus: TaskStatus;
  timestamp: string;
  data?: Record<string, any>;
}

/**
 * 状态转换类型
 */
export type TaskTransitionType =
  | 'unlock'          // 解锁任务
  | 'start'           // 开始任务
  | 'progress'        // 任务进行中（更新进度）
  | 'complete'        // 任务完成
  | 'fail'            // 任务失败
  | 'retry'           // 重试任务
  | 'skip';           // 跳过任务（可选任务）

/**
 * 任务判定结果
 */
export interface TaskJudgmentResult {
  /** 任务是否完成 */
  isCompleted: boolean;
  
  /** 任务是否通过 */
  isPassed: boolean;
  
  /** 完成进度 0-100 */
  progress: number;
  
  /** 判定理由 */
  reasons: string[];
  
  /** 反馈信息 */
  feedback: string;
  
  /** 建议的下一步操作 */
  nextAction: 'continue' | 'hint' | 'advance' | 'fail' | 'wait';
  
  /** 分数（如果有） */
  score?: number;
  
  /** 需要更新的状态 */
  newStatus: TaskStatus;
}

/**
 * 任务上下文（判定时需要的信息）
 */
export interface TaskJudgmentContext {
  /** 当前任务 */
  task: TrainingTask;
  
  /** 场景 */
  scenario: TrainingScenario;
  
  /** 对话历史 */
  dialogues: DialogueMessage[];
  
  /** 学生发言次数 */
  studentSpeakCount: number;
  
  /** 评估结果（如果有） */
  evaluation?: {
    overallScore: number;
    passed: boolean;
    strengths: string[];
    improvements: string[];
    [key: string]: any;
  };
  
  /** 世界状态 */
  worldState?: any;
}

// ============================================
// 状态机核心
// ============================================

/**
 * 状态转换规则
 */
const TRANSITION_RULES: Record<TaskStatus, TaskStatus[]> = {
  'locked': ['available'],
  'available': ['in_progress'],
  'in_progress': ['completed', 'failed', 'in_progress'],
  'completed': [],  // 终态
  'failed': ['available', 'in_progress'],  // 可重试
};

/**
 * 任务状态机
 */
export class TaskStateMachine {
  private scenario: TrainingScenario;
  private transitions: TaskTransitionEvent[] = [];
  
  constructor(scenario: TrainingScenario) {
    this.scenario = scenario;
  }
  
  /**
   * 获取当前任务
   */
  getCurrentTask(): TrainingTask | null {
    return this.scenario.tasks[this.scenario.currentTaskIndex] || null;
  }
  
  /**
   * 获取所有任务状态
   */
  getAllTaskStatuses(): Array<{ task: TrainingTask; index: number }> {
    return this.scenario.tasks.map((task, index) => ({
      task,
      index,
    }));
  }
  
  /**
   * 检查是否可以转换状态
   */
  canTransition(from: TaskStatus, to: TaskStatus): boolean {
    const allowed = TRANSITION_RULES[from];
    return allowed.includes(to);
  }
  
  /**
   * 执行状态转换
   */
  transition(
    taskId: string,
    toStatus: TaskStatus,
    data?: Record<string, any>
  ): TaskTransitionEvent | null {
    const task = this.scenario.tasks.find(t => t.id === taskId);
    if (!task) {
      log.warn('[TaskStateMachine] 任务不存在', { taskId });
      return null;
    }
    
    const fromStatus = task.status;
    
    // 检查转换是否合法
    if (!this.canTransition(fromStatus, toStatus)) {
      log.warn('[TaskStateMachine] 非法的状态转换', {
        taskId,
        from: fromStatus,
        to: toStatus,
      });
      return null;
    }
    
    // 更新任务状态
    task.status = toStatus;
    
    // 记录转换
    const event: TaskTransitionEvent = {
      type: this.getTransitionType(fromStatus, toStatus),
      taskId,
      fromStatus,
      toStatus,
      timestamp: new Date().toISOString(),
      data,
    };
    
    this.transitions.push(event);
    log.info('[TaskStateMachine] 状态转换', event);
    
    return event;
  }
  
  /**
   * 解锁下一个任务
   */
  unlockNextTask(): TrainingTask | null {
    // 找到下一个 locked 状态的任务
    const nextLockedIndex = this.scenario.tasks.findIndex(
      t => t.status === 'locked'
    );
    
    if (nextLockedIndex === -1) {
      log.info('[TaskStateMachine] 没有更多待解锁任务');
      return null;
    }
    
    const event = this.transition(
      this.scenario.tasks[nextLockedIndex].id,
      'available'
    );
    
    if (event) {
      return this.scenario.tasks[nextLockedIndex];
    }
    
    return null;
  }
  
  /**
   * 推进到下一任务
   */
  advanceToNextTask(): { 
    completed: boolean; 
    nextTask: TrainingTask | null;
    allCompleted: boolean;
  } {
    const currentTask = this.getCurrentTask();
    
    if (currentTask) {
      // 将当前任务标记为完成
      this.transition(currentTask.id, 'completed', {
        reason: '任务完成，自动推进',
      });
    }
    
    // 尝试解锁并开始下一任务
    const nextTask = this.unlockNextTask();
    
    if (nextTask) {
      // 开始下一任务
      this.transition(nextTask.id, 'in_progress', {
        reason: '自动开始下一任务',
      });
      
      // 更新场景的 currentTaskIndex
      const nextIndex = this.scenario.tasks.findIndex(t => t.id === nextTask.id);
      this.scenario.currentTaskIndex = nextIndex;
      
      return {
        completed: true,
        nextTask,
        allCompleted: false,
      };
    }
    
    return {
      completed: true,
      nextTask: null,
      allCompleted: true,  // 所有任务完成
    };
  }
  
  /**
   * 获取任务进度
   */
  getProgress(): {
    total: number;
    completed: number;
    current: number;
    percentage: number;
  } {
    const total = this.scenario.tasks.length;
    const completed = this.scenario.tasks.filter(
      t => t.status === 'completed'
    ).length;
    
    return {
      total,
      completed,
      current: this.scenario.currentTaskIndex,
      percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
    };
  }
  
  /**
   * 获取转换历史
   */
  getTransitionHistory(): TaskTransitionEvent[] {
    return [...this.transitions];
  }
  
  /**
   * 获取更新后的场景
   */
  getUpdatedScenario(): TrainingScenario {
    return this.scenario;
  }
  
  /**
   * 从状态获取转换类型
   */
  private getTransitionType(from: TaskStatus, to: TaskStatus): TaskTransitionType {
    if (from === 'locked' && to === 'available') return 'unlock';
    if (from === 'available' && to === 'in_progress') return 'start';
    if (from === 'in_progress' && to === 'in_progress') return 'progress';
    if (to === 'completed') return 'complete';
    if (to === 'failed') return 'fail';
    if (from === 'failed' && (to === 'available' || to === 'in_progress')) return 'retry';
    return 'progress';
  }
}

// ============================================
// 任务判定器
// ============================================

/**
 * 任务判定器
 * 
 * 根据任务的 completionCriteria 和 successConditions 判定任务完成情况
 */
export class TaskJudge {
  
  // ⭐⭐⭐ 作弊码常量
  private static readonly CHEAT_CODE = '广哥作弊';
  
  /**
   * 判定任务
   */
  judge(context: TaskJudgmentContext): TaskJudgmentResult {
    const { task, dialogues, studentSpeakCount, evaluation } = context;
    
    // ⭐⭐⭐ 作弊码检测：如果学生输入"广哥作弊"，直接完成任务
    const cheatResult = this.checkCheatCode(task, dialogues);
    if (cheatResult) {
      log.info('[TaskJudge] 🎮 作弊码触发！', {
        taskId: task.id,
        taskTitle: task.title,
        cheatCode: TaskJudge.CHEAT_CODE,
      });
      return cheatResult;
    }
    
    // 1. 根据任务类型进行判定
    const typeResult = this.judgeByType(task, context);
    
    // 2. 检查成功条件（如果有）
    const conditionResult = this.checkSuccessConditions(task, dialogues);
    
    // 3. 综合判定
    const finalResult = this.synthesize(task, typeResult, conditionResult, evaluation);
    
    log.info('[TaskJudge] 判定结果', {
      taskId: task.id,
      taskTitle: task.title,
      ...finalResult,
    });
    
    return finalResult;
  }
  
  /**
   * ⭐⭐⭐ 作弊码检测
   * 如果学生输入"广哥作弊"，直接完成任务
   */
  private checkCheatCode(
    task: TrainingTask,
    dialogues: DialogueMessage[]
  ): TaskJudgmentResult | null {
    // 检查学生发言中是否包含作弊码
    const hasCheatCode = dialogues
      .filter(d => d.speakerId === 'student')
      .some(d => d.content.includes(TaskJudge.CHEAT_CODE));
    
    if (!hasCheatCode) {
      return null;
    }
    
    // ⭐ 作弊码触发，返回任务完成
    return {
      isCompleted: true,
      isPassed: true,
      progress: 100,
      score: 100,
      reasons: ['🎮 作弊码已激活：广哥作弊'],
      feedback: '🏃‍♂️ 作弊码生效！任务已完成，进入下一阶段。',
      nextAction: 'advance',  // 进入下一阶段
      newStatus: 'completed',
    };
  }
  
  /**
   * 根据任务类型判定
   */
  private judgeByType(
    task: TrainingTask,
    context: TaskJudgmentContext
  ): Partial<TaskJudgmentResult> {
    const { dialogues, studentSpeakCount } = context;
    
    switch (task.type) {
      case 'choice':
        return this.judgeChoiceTask(task, dialogues);
        
      case 'input':
        return this.judgeInputTask(task, dialogues);
        
      case 'operation':
        // ⚠️ operation 类型已弃用，降级为 discussion 判断
        return this.judgeDiscussionTask(task, context);
        
      case 'analysis':
      case 'design':
      case 'discussion':
        return this.judgeDiscussionTask(task, context);
        
      default:
        return {
          isCompleted: false,
          isPassed: false,
          progress: 0,
          reasons: ['未知任务类型'],
          feedback: '任务类型无法识别，请联系管理员',
          nextAction: 'wait',
          newStatus: task.status,
        };
    }
  }
  
  /**
   * 选择题判定
   */
  private judgeChoiceTask(
    task: TrainingTask,
    dialogues: DialogueMessage[]
  ): Partial<TaskJudgmentResult> {
    const config = task.config as any;
    const options = config?.options || [];
    
    // 获取学生选择的答案
    const studentAnswers = dialogues
      .filter(d => d.speakerId === 'student' && (d.metadata as any)?.selectedOptionId)
      .map(d => (d.metadata as any)?.selectedOptionId);
    
    if (studentAnswers.length === 0) {
      return {
        isCompleted: false,
        isPassed: false,
        progress: 0,
        reasons: ['学生尚未作答'],
        feedback: '请选择一个答案',
        nextAction: 'wait',
        newStatus: 'in_progress',
      };
    }
    
    const lastAnswer = studentAnswers[studentAnswers.length - 1];
    
    // 找到正确答案
    const correctOption = options.find((o: any) => o.isCorrect);
    const selectedOption = options.find((o: any) => o.id === lastAnswer);
    
    if (!correctOption) {
      return {
        isCompleted: true,
        isPassed: true,
        progress: 100,
        reasons: ['任务完成'],
        feedback: '任务完成',
        nextAction: 'advance',
        score: 100,
        newStatus: 'completed',
      };
    }
    
    const isCorrect = lastAnswer === correctOption.id;
    
    return {
      isCompleted: true,
      isPassed: isCorrect,
      progress: isCorrect ? 100 : 0,
      reasons: [
        isCorrect 
          ? `回答正确！` 
          : `回答错误，正确答案是：${correctOption.text}`,
      ],
      feedback: isCorrect 
        ? '太棒了！回答正确！'
        : `回答错误，正确答案是：${correctOption.text}`,
      nextAction: isCorrect ? 'advance' : 'fail',
      score: isCorrect ? 100 : 0,
      newStatus: isCorrect ? 'completed' : 'failed',
    };
  }
  
  /**
   * 文本输入任务判定
   */
  private judgeInputTask(
    task: TrainingTask,
    dialogues: DialogueMessage[]
  ): Partial<TaskJudgmentResult> {
    // 获取学生输入
    const studentInputs = dialogues
      .filter(d => d.speakerId === 'student')
      .map(d => d.content);
    
    const lastInput = studentInputs[studentInputs.length - 1];
    
    if (!lastInput || lastInput.length < 10) {
      return {
        isCompleted: false,
        isPassed: false,
        progress: Math.min(50, studentInputs.length * 10),
        reasons: [`输入内容过短（${lastInput?.length || 0} 字）`],
        feedback: '请详细描述你的想法（至少10个字）',
        nextAction: 'continue',
        newStatus: 'in_progress',
      };
    }
    
    // 有足够输入，等待评估
    return {
      isCompleted: false,
      isPassed: false,
      progress: 70,
      reasons: ['已提交输入，等待评估'],
      feedback: '收到你的输入，正在评估...',
      nextAction: 'wait',  // 等待评估结果
      newStatus: 'in_progress',
    };
  }
  
  /**
   * 操作任务判定
   */
  private judgeOperationTask(
    task: TrainingTask,
    context: TaskJudgmentContext
  ): Partial<TaskJudgmentResult> {
    const { dialogues, worldState } = context;
    
    // 检查关键操作是否完成
    const requiredActions = task.successConditions || [];
    const completedActions = worldState?.eventHistory
      ?.filter((e: any) => e.type === 'action')
      ?.map((e: any) => e.description) || [];
    
    const matchedActions = requiredActions.filter(
      (condition: string) => completedActions.some(
        (action: string) => action.includes(condition) || condition.includes(action)
      )
    );
    
    const progress = requiredActions.length > 0
      ? Math.round((matchedActions.length / requiredActions.length) * 100)
      : 50;
    
    if (progress >= 100) {
      return {
        isCompleted: true,
        isPassed: true,
        progress: 100,
        reasons: ['已完成所有操作步骤'],
        feedback: '操作完成！',
        nextAction: 'advance',
        score: 100,
        newStatus: 'completed',
      };
    }
    
    return {
      isCompleted: false,
      isPassed: false,
      progress,
      reasons: [
        `已完成 ${matchedActions.length}/${requiredActions.length} 个步骤`,
        `待完成：${requiredActions.slice(matchedActions.length).join('、')}`,
      ],
      feedback: `请继续完成剩余操作（${requiredActions.length - matchedActions.length} 个步骤）`,
      nextAction: 'continue',
      newStatus: 'in_progress',
    };
  }
  
  /**
   * 讨论/分析/设计任务判定（AI 评估驱动）
   */
  private judgeDiscussionTask(
    task: TrainingTask,
    context: TaskJudgmentContext
  ): Partial<TaskJudgmentResult> {
    const { dialogues, studentSpeakCount, evaluation } = context;
    
    // ⭐ 首先检测负面行为（骂人、攻击、闲聊等）
    const behaviorCheck = this.checkNegativeBehavior(dialogues);
    if (behaviorCheck.hasNegativeBehavior) {
      return {
        isCompleted: false,
        isPassed: false,
        progress: 0,
        score: 0,
        reasons: [`学生行为不当：${behaviorCheck.reason}`],
        feedback: `你的行为不符合职业规范。${behaviorCheck.suggestion}`,
        nextAction: 'fail',
        newStatus: 'in_progress',
      };
    }
    
    // 检查发言轮次
    // ⭐ 修复：completionCriteria.value 可能是布尔值 true，
    // Number(true) === 1 会导致 minRounds=1，任何1条消息就通过
    // 当 value 为 true（布尔）时，应使用默认值 3
    const criteriaValue = task.completionCriteria?.value;
    const minRounds = (criteriaValue !== undefined && criteriaValue !== true && criteriaValue !== false)
      ? Number(criteriaValue) 
      : 3;
    
    if (studentSpeakCount < minRounds) {
      return {
        isCompleted: false,
        isPassed: false,
        progress: Math.round((studentSpeakCount / minRounds) * 50),
        reasons: [`需要至少 ${minRounds} 轮发言，当前 ${studentSpeakCount} 轮`],
        feedback: `请继续与角色互动（还需要 ${minRounds - studentSpeakCount} 轮）`,
        nextAction: 'continue',
        newStatus: 'in_progress',
      };
    }
    
    // 有评估结果，基于评估判定
    if (evaluation) {
      return this.judgeByEvaluation(task, evaluation);
    }
    
    // ⭐⭐ 关键修复：无评估结果但发言轮次已足够（≥6轮），直接推进
    // 避免 AI 评估失败导致剧情永远卡住
    if (studentSpeakCount >= 6) {
      return {
        isCompleted: true,
        isPassed: true,
        progress: 65,
        score: 65,
        reasons: [`已完成 ${studentSpeakCount} 轮互动，满足推进条件`],
        feedback: '互动充分，进入下一阶段！',
        nextAction: 'advance',
        newStatus: 'completed',
      };
    }
    
    // 无评估结果，继续等待
    return {
      isCompleted: false,
      isPassed: false,
      progress: 60,
      reasons: ['发言轮次已够，等待评估'],
      feedback: '很好，请继续与角色互动',
      nextAction: 'wait',
      newStatus: 'in_progress',
    };
  }
  
  /**
   * 检测负面行为
   */
  private checkNegativeBehavior(dialogues: DialogueMessage[]): {
    hasNegativeBehavior: boolean;
    reason: string;
    suggestion: string;
  } {
    // 获取学生发言
    const studentMessages = dialogues
      .filter(d => d.speakerId === 'student')
      .map(d => d.content.toLowerCase());
    
    if (studentMessages.length === 0) {
      return { hasNegativeBehavior: false, reason: '', suggestion: '' };
    }
    
    // 负面词汇列表
    const offensiveWords = [
      '滚', '滚蛋', '闭嘴', ' Shut up',
      '笨蛋', '傻逼', '傻b', 'sb', '煞笔',
      '妈的', '操', '草泥马', 'cnm', 'tm',
      '废物', '垃圾', '去死', '死开',
      '滚开', '滚犊子', '王八蛋', '混蛋',
    ];
    
    const lastMessage = studentMessages[studentMessages.length - 1];
    
    // 检查是否有攻击性词汇
    for (const word of offensiveWords) {
      if (lastMessage.includes(word.toLowerCase())) {
        return {
          hasNegativeBehavior: true,
          reason: '使用了攻击性或不礼貌的语言',
          suggestion: '在职场环境中，请保持专业和礼貌的沟通方式。',
        };
      }
    }
    
    // 检查是否完全无关的闲聊（连续多轮没有实质内容）
    const casualPatterns = [
      /^.{1,5}$/,  // 过短回复
      /^(哈哈|呵呵|嘿嘿|嗯|哦|啊)+$/,
      /^(好的|收到|明白|了解)$/,
    ];
    
    const recentMessages = studentMessages.slice(-3);
    let casualCount = 0;
    for (const msg of recentMessages) {
      for (const pattern of casualPatterns) {
        if (pattern.test(msg)) {
          casualCount++;
          break;
        }
      }
    }
    
    if (casualCount >= 3 && studentMessages.length >= 3) {
      return {
        hasNegativeBehavior: true,
        reason: '连续多轮敷衍回复，未认真参与实训',
        suggestion: '请认真阅读任务要求，积极与角色互动完成任务。',
      };
    }
    
    return { hasNegativeBehavior: false, reason: '', suggestion: '' };
  }
  
  /**
   * 基于评估结果判定
   */
  private judgeByEvaluation(
    task: TrainingTask,
    evaluation: TaskJudgmentContext['evaluation']
  ): Partial<TaskJudgmentResult> {
    if (!evaluation) {
      return {
        isCompleted: false,
        isPassed: false,
        progress: 60,
        reasons: ['等待评估结果'],
        feedback: '正在分析你的表现...',
        nextAction: 'wait',
        newStatus: 'in_progress',
      };
    }
    
    const { overallScore, passed, strengths, improvements, behaviorType } = evaluation;
    
    // 根据及格线判定
    // ⭐ 修复：completionCriteria.value 可能是布尔值 true，
    // Number(true) === 1 会导致 passingScore=1，任何分数都通过
    // 当 value 为 true（布尔）时，应使用默认值 60
    const criteriaValue = task.completionCriteria?.value;
    const passingScore = (criteriaValue !== undefined && criteriaValue !== true && criteriaValue !== false)
      ? Number(criteriaValue)
      : 60;

    const isPassed = overallScore >= passingScore;
    
    // ⭐⭐ 关键修复：负面行为（disruptive/avoidant）不推进
    const isNegativeBehavior = behaviorType === 'disruptive' || behaviorType === 'avoidant';

    // 判定下一步
    let nextAction: TaskJudgmentResult['nextAction'];
    if (isPassed) {
      nextAction = 'advance';
    } else if (isNegativeBehavior) {
      nextAction = 'hint';  // 负面行为给提示，不推进
    } else if (overallScore >= passingScore * 0.7) {
      nextAction = 'hint';  // 接近通过，给提示
    } else {
      nextAction = 'continue';  // 继续努力
    }

    return {
      isCompleted: isPassed,
      isPassed,
      progress: Math.round(overallScore),
      score: overallScore,
      reasons: [
        `专业度得分：${overallScore}（及格线：${passingScore}）`,
        ...(strengths.slice(0, 2).map(s => `优点：${s}`)),
        ...(improvements.slice(0, 2).map(i => `待改进：${i}`)),
      ],
      feedback: isPassed
        ? `太棒了！得分 ${overallScore}，超过及格线！`
        : `当前得分 ${overallScore}，需要达到 ${passingScore} 才能通过。继续加油！`,
      nextAction,
      newStatus: isPassed ? 'completed' : 'in_progress',
    };
  }
  
  /**
   * 检查成功条件
   */
  private checkSuccessConditions(
    task: TrainingTask,
    dialogues: DialogueMessage[]
  ): { matched: string[]; unmatched: string[] } {
    const conditions = task.successConditions || [];
    const studentDialogues = dialogues
      .filter(d => d.speakerId === 'student')
      .map(d => d.content.toLowerCase());
    
    const matched: string[] = [];
    const unmatched: string[] = [];
    
    for (const condition of conditions) {
      const conditionLower = condition.toLowerCase();
      const isMatched = studentDialogues.some(
        dialogue => dialogue.includes(conditionLower)
      );
      
      if (isMatched) {
        matched.push(condition);
      } else {
        unmatched.push(condition);
      }
    }
    
    return { matched, unmatched };
  }
  
  /**
   * 综合判定
   */
  private synthesize(
    task: TrainingTask,
    typeResult: Partial<TaskJudgmentResult>,
    conditionResult: { matched: string[]; unmatched: string[] },
    evaluation?: TaskJudgmentContext['evaluation']
  ): TaskJudgmentResult {
    // 合并理由
    const reasons = [
      ...typeResult.reasons || [],
      ...(conditionResult.matched.length > 0 
        ? [`已满足条件：${conditionResult.matched.join('、')}`] 
        : []),
    ];
    
    // 最终进度取较大值
    const progress = Math.max(typeResult.progress || 0, conditionResult.matched.length * 20);
    
    return {
      // ⭐ 修复：条件匹配只能增加进度，不能直接判定完成
      // 只有 typeResult 明确说完成了才算完成
      isCompleted: typeResult.isCompleted === true,
      // 如果所有条件都满足且 typeResult 没有否定，则视为通过
      isPassed: typeResult.isPassed ?? (conditionResult.matched.length > 0 && conditionResult.unmatched.length === 0),
      progress: Math.min(100, progress),
      reasons,
      feedback: typeResult.feedback || '请继续完成任务',
      nextAction: typeResult.nextAction || 'continue',
      score: typeResult.score,
      newStatus: typeResult.newStatus || task.status,
    };
  }
}

// ============================================
// 便捷函数
// ============================================

/**
 * 创建任务状态机
 */
export function createTaskStateMachine(scenario: TrainingScenario): TaskStateMachine {
  return new TaskStateMachine(scenario);
}

/**
 * 创建任务判定器
 */
export function createTaskJudge(): TaskJudge {
  return new TaskJudge();
}

/**
 * 判定并执行状态转换
 */
export function judgeAndTransition(
  scenario: TrainingScenario,
  context: TaskJudgmentContext
): {
  judgment: TaskJudgmentResult;
  scenario: TrainingScenario;
  shouldAdvance: boolean;
} {
  const stateMachine = new TaskStateMachine(scenario);
  const judge = new TaskJudge();
  
  // 执行判定
  const judgment = judge.judge(context);
  
  // 如果需要转换状态
  if (judgment.newStatus !== context.task.status) {
    stateMachine.transition(context.task.id, judgment.newStatus, {
      judgment,
    });
  }
  
  // 如果判定为完成，自动推进
  let shouldAdvance = false;
  if (judgment.nextAction === 'advance') {
    const advanceResult = stateMachine.advanceToNextTask();
    shouldAdvance = advanceResult.completed;
  }
  
  return {
    judgment,
    scenario: stateMachine.getUpdatedScenario(),
    shouldAdvance,
  };
}
