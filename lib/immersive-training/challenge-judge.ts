/**
 * 沉浸式实训挑战评判器
 * 
 * 核心职责：评估学生是否完成了当前挑战
 * 
 * 评估维度：
 * - 专业知识掌握 (30%)
 * - 问题分析能力 (25%)
 * - 解决方案质量 (25%)
 * - 沟通表达能力 (20%)
 */

import { callLLM } from '@/lib/ai/llm';
import { createLogger } from '@/lib/logger';
import { getQuickModelId } from '@/lib/server/model-config-service';
import type { SceneChallenge, DialogueMessage, SceneCharacter } from './types';

const log = createLogger('challenge-judge');

export interface ChallengeJudgeContext {
  /** 挑战 ID */
  challengeId: string;
  /** 挑战信息 */
  challenge: SceneChallenge;
  /** 场景角色列表 */
  characters: SceneCharacter[];
  /** 学生信息 */
  studentId: string;
  studentName: string;
  /** 对话历史 */
  dialogues: DialogueMessage[];
  /** 发言统计 */
  speakCount: {
    student: number;
    npcs: Record<string, number>;
  };
  /** 挑战开始时间（用于计算时长） */
  challengeStartTime?: string;
}

export interface ChallengeJudgeResult {
  /** 判定结果 */
  verdict: 'COMPLETE' | 'NEEDS_REVISION' | 'CONTINUE';
  /** 综合评分 (0-100) */
  overallScore: number;
  /** 各维度评分 */
  dimensionScores: {
    /** 专业知识 (30%) */
    knowledge: {
      score: number;
      isAccurate: boolean;
      misconceptions: string[];
      correctPoints: string[];
    };
    /** 问题分析 (25%) */
    analysis: {
      score: number;
      approach: string;
      depth: string;
    };
    /** 解决方案 (25%) */
    solution: {
      score: number;
      quality: string;
      effectiveness: string;
    };
    /** 沟通表达 (20%) */
    communication: {
      score: number;
      clarity: number;
      structure: number;
    };
  };
  /** 行为识别 */
  behavior: {
    type: 'professional' | 'learning' | 'casual' | 'passive' | 'disruptive' | 'avoidant';
    description: string;
  };
  /** 反馈 */
  feedback: string;
  /** 优点 */
  strengths: string[];
  /** 改进建议 */
  improvements: string[];
  /** 是否可以进入下一挑战 */
  canProceed: boolean;
}

/**
 * 构建评估提示词
 */
function buildEvaluationPrompt(context: ChallengeJudgeContext): { system: string; user: string } {
  const { challenge, characters, dialogues, studentName, challengeStartTime } = context;
  
  // 构建角色信息
  const characterInfo = characters.map(c => ({
    name: c.name,
    role: c.role,
    expertise: c.expertise,
  }));

  // 构建对话历史
  const dialogueHistory = dialogues.map(d => ({
    speaker: d.speakerId === 'student' ? studentName : d.speakerName,
    content: d.content,
  }));

  // 计算挑战时长（如果有开始时间）
  let durationInfo = '';
  if (challengeStartTime) {
    const start = new Date(challengeStartTime).getTime();
    const now = Date.now();
    const minutes = Math.round((now - start) / 60000);
    durationInfo = `\n【挑战时长】约 ${minutes} 分钟`;
  }

  const systemPrompt = `你是沉浸式实训的"专业评估专家"。

【评估原则】
1. 评估的是学生的专业能力，不是角色扮演质量
2. 关注学生是否展示了：
   - 专业知识：回答是否准确、完整
   - 分析能力：能否识别问题本质
   - 解决能力：方案是否有效可行
   - 沟通能力：表达是否清晰有条理
3. 行为识别：
   - professional：专业认真，积极解决问题
   - learning：尝试中，有错误但态度端正
   - casual：偏离主题，闲聊
   - passive：敷衍、不认真
   - disruptive：挑衅、攻击
   - avoidant：拒绝参与、放弃

【评分标准】
- 专业知识 30%：准确度、理解深度
- 问题分析 25%：分析思路、逻辑性
- 解决方案 25%：方案质量、可行性
- 沟通表达 20%：清晰度、结构性

【输出格式】
请输出 JSON 格式：
{
  "verdict": "COMPLETE | NEEDS_REVISION | CONTINUE",
  "overallScore": 0-100,
  "dimensionScores": {
    "knowledge": {
      "score": 0-100,
      "isAccurate": true/false,
      "misconceptions": ["误区1", "误区2"],
      "correctPoints": ["正确点1", "正确点2"]
    },
    "analysis": {
      "score": 0-100,
      "approach": "分析方法描述",
      "depth": "分析深度描述"
    },
    "solution": {
      "score": 0-100,
      "quality": "方案质量描述",
      "effectiveness": "有效性描述"
    },
    "communication": {
      "score": 0-100,
      "clarity": 0-100,
      "structure": 0-100
    }
  },
  "behavior": {
    "type": "professional | learning | casual | passive | disruptive | avoidant",
    "description": "行为描述"
  },
  "feedback": "总体反馈（50字以内）",
  "strengths": ["优点1", "优点2", "优点3"],
  "improvements": ["建议1", "建议2", "建议3"],
  "canProceed": true/false
}

【判定规则】
- COMPLETE：学员已展示足够的专业能力，可以进入下一挑战
- NEEDS_REVISION：学员需要改进某些方面，但不要放弃
- CONTINUE：继续当前挑战，还不够充分`;

  const userPrompt = `【挑战信息】
标题：${challenge.title}
描述：${challenge.description}
${challenge.successConditions?.length ? `成功条件：\n${challenge.successConditions.map(c => `- ${c}`).join('\n')}` : ''}${durationInfo}

【场景角色】
${characterInfo.map(c => `- ${c.name}（${c.role}）: 专长 ${c.expertise?.join(', ') || '广泛'}`).join('\n')}

【对话历史】
${dialogueHistory.map(d => `${d.speaker}：${d.content}`).join('\n')}

请评估学员在此挑战中的表现。`;

  return { system: systemPrompt, user: userPrompt };
}

/**
 * 评估挑战完成情况
 */
export async function judgeChallenge(context: ChallengeJudgeContext): Promise<ChallengeJudgeResult> {
  const { dialogues, challenge } = context;
  
  // 快速检查：如果学员尚未发言，不评估
  const studentDialogues = dialogues.filter(d => d.speakerId === 'student');
  if (studentDialogues.length === 0) {
    return {
      verdict: 'CONTINUE',
      overallScore: 0,
      dimensionScores: {
        knowledge: { score: 0, isAccurate: false, misconceptions: [], correctPoints: [] },
        analysis: { score: 0, approach: '', depth: '' },
        solution: { score: 0, quality: '', effectiveness: '' },
        communication: { score: 0, clarity: 0, structure: 0 },
      },
      behavior: { type: 'passive', description: '学员尚未参与' },
      feedback: '请开始你的发言',
      strengths: [],
      improvements: ['尝试回答问题'],
      canProceed: false,
    };
  }

  // 调用 AI 进行评估
  const { system, user } = buildEvaluationPrompt(context);

  try {
    const result = await callLLM({
      model: await getQuickModelId('llm'),
      system,
      prompt: user,
      temperature: 0.3,
      maxTokens: 1000,
    }, 'challenge-judge');

    // 解析 JSON 响应
    const jsonMatch = result.text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      
      return {
        verdict: parsed.verdict || 'CONTINUE',
        overallScore: parsed.overallScore ?? 0,
        dimensionScores: parsed.dimensionScores || {
          knowledge: { score: 0, isAccurate: false, misconceptions: [], correctPoints: [] },
          analysis: { score: 0, approach: '', depth: '' },
          solution: { score: 0, quality: '', effectiveness: '' },
          communication: { score: 0, clarity: 0, structure: 0 },
        },
        behavior: {
          type: parsed.behavior?.type || 'learning',
          description: parsed.behavior?.description || '',
        },
        feedback: parsed.feedback || '继续努力',
        strengths: parsed.strengths || [],
        improvements: parsed.improvements || [],
        canProceed: parsed.canProceed ?? false,
      };
    }

    // 默认返回值
    log.warn('[评估解析失败，使用默认值]');
    return createDefaultResult('CONTINUE', '评估解析失败，请重试');
  } catch (error) {
    log.error('[挑战评估失败]', error);
    return createDefaultResult('CONTINUE', '评估服务暂时不可用');
  }
}

/**
 * 创建默认评估结果
 */
function createDefaultResult(verdict: 'COMPLETE' | 'NEEDS_REVISION' | 'CONTINUE', feedback: string): ChallengeJudgeResult {
  return {
    verdict,
    overallScore: 0,
    dimensionScores: {
      knowledge: { score: 0, isAccurate: false, misconceptions: [], correctPoints: [] },
      analysis: { score: 0, approach: '', depth: '' },
      solution: { score: 0, quality: '', effectiveness: '' },
      communication: { score: 0, clarity: 0, structure: 0 },
    },
    behavior: { type: 'learning', description: '' },
    feedback,
    strengths: [],
    improvements: [],
    canProceed: false,
  };
}

/**
 * 检查是否需要触发评估
 * 
 * 基于状态机快速判断
 */
export function shouldTriggerEvaluation(context: {
  dialogues: DialogueMessage[];
  speakCount: { student: number };
  challenge?: SceneChallenge;
}): {
  shouldEvaluate: boolean;
  reason: string;
} {
  const { dialogues, speakCount, challenge } = context;
  
  // 学员尚未发言
  if (speakCount.student === 0) {
    return { shouldEvaluate: false, reason: '学员尚未参与' };
  }
  
  // 如果有明确成功条件，检查是否满足
  if (challenge?.successConditions?.length) {
    const lastStudentDialogue = dialogues.filter(d => d.speakerId === 'student').pop();
    if (lastStudentDialogue) {
      // 检查是否包含关键词（简化判断）
      const content = lastStudentDialogue.content.toLowerCase();
      const hasAnswer = challenge.successConditions.some(c => 
        content.includes(c.toLowerCase().slice(0, 10))
      );
      if (hasAnswer) {
        return { shouldEvaluate: true, reason: '检测到可能完成' };
      }
    }
  }
  
  // 发言达到一定轮次后触发评估
  if (speakCount.student >= 3) {
    return { shouldEvaluate: true, reason: '已达到评估轮次' };
  }
  
  return { shouldEvaluate: false, reason: '继续对话' };
}

/**
 * 计算综合评分
 */
export function calculateOverallScore(dimensions: ChallengeJudgeResult['dimensionScores']): number {
  const knowledgeWeight = 0.30;
  const analysisWeight = 0.25;
  const solutionWeight = 0.25;
  const communicationWeight = 0.20;
  
  const knowledgeScore = dimensions.knowledge.score;
  const analysisScore = dimensions.analysis.score;
  const solutionScore = dimensions.solution.score;
  const communicationScore = (dimensions.communication.clarity + dimensions.communication.structure) / 2;
  
  return Math.round(
    knowledgeScore * knowledgeWeight +
    analysisScore * analysisWeight +
    solutionScore * solutionWeight +
    communicationScore * communicationWeight
  );
}
