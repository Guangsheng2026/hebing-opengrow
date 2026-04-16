/**
 * 沉浸式实训场景评判器
 * 
 * 整合 Question Generator 和 Challenge Judge
 * 管理挑战状态和场景进度
 */

import { createLogger } from '@/lib/logger';
import { getQuickModelId } from '@/lib/server/model-config-service';
import type { SceneChallenge, DialogueMessage, SceneCharacter } from './types';
import type { GeneratedQuestion, QuestionGeneratorContext } from './question-generator';
import type { ChallengeJudgeContext, ChallengeJudgeResult } from './challenge-judge';
import { 
  generateOpeningQuestions, 
  generateFollowUpQuestion,
  shouldGenerateNewQuestion 
} from './question-generator';
import { judgeChallenge, shouldTriggerEvaluation } from './challenge-judge';

const log = createLogger('scene-judge');

export interface SceneJudgeState {
  /** 当前挑战索引 */
  currentChallengeIndex: number;
  /** 当前挑战状态 */
  currentChallengeState: 'not_started' | 'in_progress' | 'completed' | 'failed';
  /** 已生成的问题 */
  questions: GeneratedQuestion[];
  /** 最后评估结果 */
  lastJudgment?: ChallengeJudgeResult;
  /** 挑战开始时间 */
  challengeStartTime?: string;
}

export interface SceneJudgeContext {
  /** 场景 ID */
  scenarioId: string;
  /** 挑战列表 */
  challenges: SceneChallenge[];
  /** 角色列表 */
  characters: SceneCharacter[];
  /** 学生信息 */
  studentId: string;
  studentName: string;
}

export interface SceneJudgeResult {
  /** 操作类型 */
  action: 'generate_questions' | 'evaluate' | 'proceed_next' | 'continue' | 'complete';
  /** 评估结果（如果有） */
  evaluation?: ChallengeJudgeResult;
  /** 生成的问题（如果有） */
  questions?: GeneratedQuestion[];
  /** 反馈消息 */
  message?: string;
  /** 是否完成整个场景 */
  isScenarioComplete: boolean;
  /** 最终评分（如果场景完成） */
  finalScore?: number;
}

/**
 * 场景评判器类
 */
export class SceneJudge {
  private state: SceneJudgeState;
  private context: SceneJudgeContext;

  constructor(context: SceneJudgeContext) {
    this.context = context;
    this.state = {
      currentChallengeIndex: 0,
      currentChallengeState: 'not_started',
      questions: [],
    };
  }

  /**
   * 恢复状态
   */
  restoreState(state: Partial<SceneJudgeState>): void {
    this.state = { ...this.state, ...state };
  }

  /**
   * 获取当前状态
   */
  getState(): SceneJudgeState {
    return { ...this.state };
  }

  /**
   * 获取当前挑战
   */
  getCurrentChallenge(): SceneChallenge | null {
    return this.context.challenges[this.state.currentChallengeIndex] || null;
  }

  /**
   * 初始化挑战（生成开场问题）
   */
  async initializeChallenge(): Promise<SceneJudgeResult> {
    const challenge = this.getCurrentChallenge();
    if (!challenge) {
      return {
        action: 'complete',
        isScenarioComplete: true,
        message: '没有可用的挑战',
      };
    }

    // 标记挑战开始
    this.state.currentChallengeState = 'in_progress';
    this.state.challengeStartTime = new Date().toISOString();
    this.state.questions = [];

    // 生成开场问题
    const questionContext: QuestionGeneratorContext = {
      challengeId: challenge.id,
      challenge,
      characters: this.context.characters,
      dialogues: [],
      studentId: this.context.studentId,
      studentName: this.context.studentName,
      speakCount: { student: 0, npcs: {} },
      previousQuestions: [],
    };

    const questions = await generateOpeningQuestions(questionContext);
    this.state.questions = questions;

    log.info(`[初始化挑战] challenge=${challenge.id}, questions=${questions.length}`);

    return {
      action: 'generate_questions',
      questions,
      message: `挑战开始了：${challenge.title}`,
      isScenarioComplete: false,
    };
  }

  /**
   * 处理学员发言后的评判
   */
  async judge(dialogues: DialogueMessage[]): Promise<SceneJudgeResult> {
    const challenge = this.getCurrentChallenge();
    if (!challenge) {
      return {
        action: 'complete',
        isScenarioComplete: true,
        message: '所有挑战已完成',
      };
    }

    // 计算发言统计
    const speakCount = this.calculateSpeakCount(dialogues);

    // 检查是否需要触发评估
    const evalCheck = shouldTriggerEvaluation({
      dialogues,
      speakCount,
      challenge,
    });

    if (evalCheck.shouldEvaluate) {
      log.info(`[触发评估] reason=${evalCheck.reason}`);

      // 执行评估
      const judgeContext: ChallengeJudgeContext = {
        challengeId: challenge.id,
        challenge,
        characters: this.context.characters,
        studentId: this.context.studentId,
        studentName: this.context.studentName,
        dialogues,
        speakCount,
        challengeStartTime: this.state.challengeStartTime,
      };

      const evaluation = await judgeChallenge(judgeContext);
      this.state.lastJudgment = evaluation;

      // 根据评估结果决定下一步
      if (evaluation.verdict === 'COMPLETE' || evaluation.canProceed) {
        return this.proceedToNextChallenge(evaluation);
      } else if (evaluation.verdict === 'NEEDS_REVISION') {
        // 生成跟进问题
        const questionContext: QuestionGeneratorContext = {
          challengeId: challenge.id,
          challenge,
          characters: this.context.characters,
          dialogues,
          studentId: this.context.studentId,
          studentName: this.context.studentName,
          speakCount,
          previousQuestions: this.state.questions,
        };

        const newQuestion = await generateFollowUpQuestion(questionContext);
        const questions = newQuestion ? [...this.state.questions, newQuestion] : this.state.questions;
        this.state.questions = questions;

        return {
          action: 'generate_questions',
          evaluation,
          questions: newQuestion ? [newQuestion] : undefined,
          message: evaluation.feedback,
          isScenarioComplete: false,
        };
      } else {
        // CONTINUE - 继续对话
        return {
          action: 'continue',
          evaluation,
          message: evaluation.feedback,
          isScenarioComplete: false,
        };
      }
    }

    // 检查是否需要生成跟进问题
    const questionCheck = shouldGenerateNewQuestion({
      speakCount,
      previousQuestions: this.state.questions,
      dialogues,
    });

    if (questionCheck.shouldGenerate) {
      const questionContext: QuestionGeneratorContext = {
        challengeId: challenge.id,
        challenge,
        characters: this.context.characters,
        dialogues,
        studentId: this.context.studentId,
        studentName: this.context.studentName,
        speakCount,
        previousQuestions: this.state.questions,
      };

      const newQuestion = await generateFollowUpQuestion(questionContext);
      if (newQuestion) {
        this.state.questions = [...this.state.questions, newQuestion];
        return {
          action: 'generate_questions',
          questions: [newQuestion],
          message: newQuestion.content,
          isScenarioComplete: false,
        };
      }
    }

    return {
      action: 'continue',
      message: questionCheck.reason,
      isScenarioComplete: false,
    };
  }

  /**
   * 主动触发评估（学员请求评审）
   */
  async forceJudge(dialogues: DialogueMessage[]): Promise<SceneJudgeResult> {
    const challenge = this.getCurrentChallenge();
    if (!challenge) {
      return {
        action: 'complete',
        isScenarioComplete: true,
      };
    }

    const speakCount = this.calculateSpeakCount(dialogues);

    const judgeContext: ChallengeJudgeContext = {
      challengeId: challenge.id,
      challenge,
      characters: this.context.characters,
      studentId: this.context.studentId,
      studentName: this.context.studentName,
      dialogues,
      speakCount,
      challengeStartTime: this.state.challengeStartTime,
    };

    const evaluation = await judgeChallenge(judgeContext);
    this.state.lastJudgment = evaluation;

    if (evaluation.verdict === 'COMPLETE' || evaluation.canProceed) {
      return this.proceedToNextChallenge(evaluation);
    }

    return {
      action: 'evaluate',
      evaluation,
      message: evaluation.feedback,
      isScenarioComplete: false,
    };
  }

  /**
   * 进入下一个挑战
   */
  private proceedToNextChallenge(lastEvaluation?: ChallengeJudgeResult): SceneJudgeResult {
    this.state.currentChallengeState = 'completed';

    const nextIndex = this.state.currentChallengeIndex + 1;
    const hasMoreChallenges = nextIndex < this.context.challenges.length;

    if (hasMoreChallenges) {
      this.state.currentChallengeIndex = nextIndex;
      this.state.currentChallengeState = 'not_started';
      this.state.questions = [];
      this.state.challengeStartTime = undefined;

      const nextChallenge = this.context.challenges[nextIndex];
      return {
        action: 'proceed_next',
        evaluation: lastEvaluation,
        message: `恭喜完成！进入下一挑战：${nextChallenge.title}`,
        isScenarioComplete: false,
      };
    }

    // 场景完成
    const finalScore = lastEvaluation?.overallScore || this.calculateFinalScore();
    return {
      action: 'complete',
      evaluation: lastEvaluation,
      isScenarioComplete: true,
      finalScore,
      message: '恭喜完成所有挑战！',
    };
  }

  /**
   * 计算发言统计
   */
  private calculateSpeakCount(dialogues: DialogueMessage[]): { student: number; npcs: Record<string, number> } {
    const student = dialogues.filter(d => d.speakerId === 'student').length;
    const npcs: Record<string, number> = {};

    for (const dialogue of dialogues) {
      if (dialogue.speakerId !== 'student' && dialogue.speakerId !== 'system') {
        npcs[dialogue.speakerId] = (npcs[dialogue.speakerId] || 0) + 1;
      }
    }

    return { student, npcs };
  }

  /**
   * 计算最终评分
   */
  private calculateFinalScore(): number {
    if (this.state.lastJudgment) {
      return this.state.lastJudgment.overallScore;
    }
    return 60; // 默认及格分
  }

  /**
   * 获取当前问题列表
   */
  getCurrentQuestions(): GeneratedQuestion[] {
    return this.state.questions;
  }

  /**
   * 获取最后评估结果
   */
  getLastJudgment(): ChallengeJudgeResult | undefined {
    return this.state.lastJudgment;
  }
}

/**
 * 创建场景评判器
 */
export function createSceneJudge(context: SceneJudgeContext): SceneJudge {
  return new SceneJudge(context);
}

/**
 * 快速评估对话质量（用于实时反馈）
 */
export async function quickEvaluate(
  dialogue: DialogueMessage,
  context: SceneJudgeContext
): Promise<{
  isPositive: boolean;
  hint: string;
}> {
  const { characters, studentName } = context;
  
  const guideCharacter = characters.find(c => 
    c.role === 'mentor' || c.role === 'evaluator'
  ) || characters[0];

  const systemPrompt = `你是"${guideCharacter.name}"，一个专业的教学引导者。

快速判断学员的发言质量，给出简短的鼓励或提示（20字以内）。`;

  const userPrompt = `学员说：${dialogue.content}

快速评估并给出简短反馈。`;

  try {
    const { callLLM } = await import('@/lib/ai/llm');
    const result = await callLLM({
      model: await getQuickModelId('llm'),
      system: systemPrompt,
      prompt: userPrompt,
      temperature: 0.5,
      maxTokens: 100,
    }, 'quick-evaluate');

    return {
      isPositive: result.text.includes('好') || result.text.includes('不错'),
      hint: result.text.trim(),
    };
  } catch (error) {
    log.error('[快速评估失败]', error);
    return {
      isPositive: true,
      hint: '继续加油！',
    };
  }
}
