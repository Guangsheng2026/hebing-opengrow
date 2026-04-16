/**
 * 沉浸式实训引导问题生成器
 * 
 * 职责：为每个挑战自动生成引导问题
 * 
 * 问题类型：
 * - clarifying: 澄清性问题（理解任务要求）
 * - probing: 探究性问题（深入了解情况）
 * - evaluative: 评估性问题（评估方案或决策）
 * - actionable: 行动性问题（推动下一步）
 */

import { callLLM } from '@/lib/ai/llm';
import { createLogger } from '@/lib/logger';
import { getQuickModelId } from '@/lib/server/model-config-service';
import type { SceneChallenge, DialogueMessage, SceneCharacter } from './types';

const log = createLogger('question-generator');

export type QuestionType = 'clarifying' | 'probing' | 'evaluative' | 'actionable';

export interface GeneratedQuestion {
  /** 问题 ID */
  id: string;
  /** 问题类型 */
  type: QuestionType;
  /** 问题内容 */
  content: string;
  /** 期望的回答方向 */
  expectedDirection?: string;
  /** 提示等级 (1-3) */
  hintLevel: number;
}

export interface QuestionGeneratorContext {
  /** 挑战 ID */
  challengeId: string;
  /** 挑战信息 */
  challenge: SceneChallenge;
  /** 场景角色 */
  characters: SceneCharacter[];
  /** 对话历史 */
  dialogues: DialogueMessage[];
  /** 学生信息 */
  studentId: string;
  studentName: string;
  /** 当前发言统计 */
  speakCount: {
    student: number;
    npcs: Record<string, number>;
  };
  /** 已生成的问题列表 */
  previousQuestions?: GeneratedQuestion[];
}

/**
 * 生成开场问题（挑战开始时）
 */
export async function generateOpeningQuestions(
  context: QuestionGeneratorContext
): Promise<GeneratedQuestion[]> {
  const { challenge, characters, studentName } = context;
  
  // 选择合适的角色（通常是 mentor 或 evaluator）
  const guideCharacter = characters.find(c => 
    c.role === 'mentor' || c.role === 'evaluator' || c.roleType === 'mentor'
  ) || characters[0];

  const systemPrompt = `你是"${guideCharacter.name}"，一个专业的教学引导者。

【你的职责】
- 在挑战开始时，向学员介绍任务要求
- 提出引导性问题，帮助学员理解任务
- 鼓励学员积极思考和参与

【提问风格】
- 简洁明了，不要太长
- 引导式提问，不是直接给答案
- 鼓励学员表达自己的想法`;

  const userPrompt = `请为"${studentName}"生成 1-2 个开场引导问题。

【任务信息】
标题：${challenge.title}
描述：${challenge.description}
${challenge.successConditions?.length ? `成功条件：\n${challenge.successConditions.map(c => `- ${c}`).join('\n')}` : ''}

请生成简洁的开场问题，帮助学员理解任务。
回复格式：
[
  {
    "id": "q1",
    "type": "clarifying",
    "content": "问题内容",
    "expectedDirection": "期望的回答方向",
    "hintLevel": 1
  }
]`;

  try {
    const result = await callLLM({
      model: await getQuickModelId('llm'),
      system: systemPrompt,
      prompt: userPrompt,
      temperature: 0.7,
      maxTokens: 500,
    }, 'opening-questions');

    const questions = parseQuestions(result.text);
    return questions.length > 0 ? questions : createDefaultOpeningQuestions(challenge, studentName);
  } catch (error) {
    log.error('[生成开场问题失败]', error);
    return createDefaultOpeningQuestions(challenge, studentName);
  }
}

/**
 * 生成跟进问题（对话过程中）
 */
export async function generateFollowUpQuestion(
  context: QuestionGeneratorContext
): Promise<GeneratedQuestion | null> {
  const { challenge, characters, dialogues, studentName, speakCount, previousQuestions } = context;
  
  const guideCharacter = characters.find(c => 
    c.role === 'mentor' || c.role === 'evaluator' || c.roleType === 'mentor'
  ) || characters[0];

  // 分析当前状态
  const recentDialogues = dialogues.slice(-4);
  const studentDialogues = dialogues.filter(d => d.speakerId === 'student');
  const lastStudentDialogue = studentDialogues[studentDialogues.length - 1];
  
  // 根据发言轮次选择问题类型
  let questionType: QuestionType;
  if (speakCount.student <= 1) {
    questionType = 'clarifying';
  } else if (speakCount.student <= 3) {
    questionType = 'probing';
  } else if (speakCount.student <= 5) {
    questionType = 'evaluative';
  } else {
    questionType = 'actionable';
  }

  const systemPrompt = `你是"${guideCharacter.name}"，一个专业的教学引导者。

【当前任务】
${challenge.title}

【你的职责】
- 根据学员的发言，生成合适的跟进问题
- 推动学员深入思考
- 引导向正确的解决方向

【问题类型定义】
- clarifying: 澄清性问题 - 帮助理解任务或学员的回答
- probing: 探究性问题 - 深入了解情况或分析原因
- evaluative: 评估性问题 - 评估方案或决策的优缺点
- actionable: 行动性问题 - 推动下一步行动`;

  const userPrompt = `【最近对话】
${recentDialogues.map(d => {
  const speaker = d.speakerId === 'student' ? studentName : d.speakerName;
  return `${speaker}：${d.content}`;
}).join('\n')}

【学员发言统计】
已发言 ${speakCount.student} 轮

${previousQuestions?.length ? `【已生成的问题】\n${previousQuestions.map(q => `- ${q.content}`).join('\n')}` : ''}

请生成一个合适的跟进问题（类型：${questionType}）。
回复格式：
{
  "id": "q_new",
  "type": "${questionType}",
  "content": "问题内容",
  "expectedDirection": "期望的回答方向",
  "hintLevel": 1-3
}

如果没有合适的问题可以返回 null。`;

  try {
    const result = await callLLM({
      model: await getQuickModelId('llm'),
      system: systemPrompt,
      prompt: userPrompt,
      temperature: 0.7,
      maxTokens: 300,
    }, 'followup-question');

    const jsonMatch = result.text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed && parsed.content) {
        return {
          id: `q_${Date.now()}`,
          type: parsed.type || questionType,
          content: parsed.content,
          expectedDirection: parsed.expectedDirection,
          hintLevel: parsed.hintLevel || 1,
        };
      }
    }
    return null;
  } catch (error) {
    log.error('[生成跟进问题失败]', error);
    return null;
  }
}

/**
 * 生成提示问题（当学员遇到困难时）
 */
export async function generateHintQuestion(
  context: QuestionGeneratorContext,
  hintLevel: number
): Promise<string> {
  const { challenge, dialogues, studentName } = context;
  
  const recentDialogues = dialogues.slice(-4);
  
  const hints = [
    '再想想，这个问题涉及哪些关键概念？',
    '尝试从不同角度分析这个问题',
    '可以参考一下你之前学过的知识',
  ];

  // 根据提示等级调整
  if (hintLevel === 1) {
    return hints[0];
  } else if (hintLevel === 2) {
    return hints[1];
  } else {
    return hints[2];
  }
}

/**
 * 解析问题列表
 */
function parseQuestions(text: string): GeneratedQuestion[] {
  try {
    const jsonMatch = text.match(/(\[[\s\S]*\]|\{[\s\S]*\})/);
    if (jsonMatch) {
      let parsed = JSON.parse(jsonMatch[0]);
      // 如果是单个对象，包装成数组
      if (!Array.isArray(parsed)) {
        parsed = [parsed];
      }
      return parsed.map((q: any, index: number) => ({
        id: q.id || `q_${index}`,
        type: q.type || 'clarifying',
        content: q.content || '',
        expectedDirection: q.expectedDirection,
        hintLevel: q.hintLevel || 1,
      })).filter((q: GeneratedQuestion) => q.content);
    }
  } catch (e) {
    log.warn('[解析问题失败]', e);
  }
  return [];
}

/**
 * 创建默认开场问题
 */
function createDefaultOpeningQuestions(
  challenge: SceneChallenge,
  studentName: string
): GeneratedQuestion[] {
  return [
    {
      id: 'q_default_1',
      type: 'clarifying',
      content: `${studentName}，你能简单描述一下你对"${challenge.title}"的理解吗？`,
      expectedDirection: '展示对任务的理解',
      hintLevel: 1,
    },
    {
      id: 'q_default_2',
      type: 'actionable',
      content: '你觉得可以从哪些方面入手来解决这个问题？',
      expectedDirection: '展示解决思路',
      hintLevel: 1,
    },
  ];
}

/**
 * 判断是否需要生成新问题
 */
export function shouldGenerateNewQuestion(context: {
  speakCount: { student: number };
  previousQuestions: GeneratedQuestion[];
  dialogues: DialogueMessage[];
}): {
  shouldGenerate: boolean;
  reason: string;
} {
  const { speakCount, previousQuestions, dialogues } = context;
  
  // 如果学员还没发言，不生成问题
  if (speakCount.student === 0) {
    return { shouldGenerate: false, reason: '等待学员发言' };
  }
  
  // 如果已经有足够的问题（3个），不再生成
  if (previousQuestions.length >= 3) {
    return { shouldGenerate: false, reason: '问题已足够' };
  }
  
  // 每 1-2 轮对话后生成一个问题
  const questionsPerTurns = 2;
  const expectedQuestions = Math.floor(speakCount.student / questionsPerTurns);
  
  if (expectedQuestions > previousQuestions.length) {
    return { shouldGenerate: true, reason: '需要跟进问题' };
  }
  
  return { shouldGenerate: false, reason: '等待更多对话' };
}
