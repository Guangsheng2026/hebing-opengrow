/**
 * 沉浸式实训 NPC 对话服务
 * 
 * 实现真正的 AI NPC 对话生成逻辑
 */

import { streamText } from 'ai';
import { createLogger } from '@/lib/logger';
import { callLLM } from '@/lib/ai/llm';
import { getQuickModelId } from '@/lib/server/model-config-service';
import type { SceneCharacter, SceneChallenge, DialogueMessage } from './types';

const log = createLogger('immersive-npc');

export interface NPCDialogueContext {
  /** 场景 ID */
  scenarioId: string;
  /** 场景标题 */
  scenarioTitle: string;
  /** 场景描述 */
  scenarioDescription: string;
  /** NPC 角色信息 */
  character: SceneCharacter;
  /** 当前挑战 */
  currentChallenge?: SceneChallenge;
  /** 学生信息 */
  studentId: string;
  studentName: string;
  studentRole?: string;
}

export interface GenerateNPCDialogueParams {
  /** 上下文 */
  context: NPCDialogueContext;
  /** 学生消息 */
  studentMessage: string;
  /** 对话历史 */
  dialogues: DialogueMessage[];
  /** 目标角色 ID（可选，用于指定回复角色） */
  targetCharacterId?: string;
}

/**
 * 构建 NPC 系统提示词
 */
function buildNPCSystemPrompt(context: NPCDialogueContext): string {
  const { character, currentChallenge, scenarioTitle, scenarioDescription } = context;
  
  // 构建角色能力边界
  const expertiseSection = character.expertise?.length 
    ? `【你的专长领域】\n${character.expertise.map(e => `- ${e}`).join('\n')}`
    : '【你的专长领域】\n- 广泛的知识储备';

  const knowledgeSection = character.knows?.length
    ? `【你知道的事情】\n${character.knows.map(k => `- ${k}`).join('\n')}`
    : '';

  const notKnowSection = character.doesNotKnow?.length
    ? `【你不知道的事情】\n${character.doesNotKnow.map(k => `- ${k}`).join('\n')}`
    : '';

  // 构建当前任务背景
  const taskSection = currentChallenge
    ? `【当前任务背景】\n任务：${currentChallenge.title}\n${currentChallenge.description}`
    : '';

  // 构建角色设定
  const rolePlaySection = `
【角色扮演要求】
- 你正在扮演"${character.name}"，一个${character.role || '专业人士'}
- 性格特点：${character.personality || '专业、耐心、善于引导'}
- ${character.backstory ? `背景故事：${character.backstory}` : ''}

【行为规范】
- 保持角色设定，不要跳出角色
- 使用符合角色身份的语言风格
- 如果学生的问题超出你的知识边界，诚实告知并引导到相关领域
- 适时给予鼓励和正面反馈
- 不要直接给出答案，而是通过提问引导学生思考
`;

  return `
# ${scenarioTitle}

## 场景描述
${scenarioDescription}

${rolePlaySection}

${expertiseSection}
${knowledgeSection}
${notKnowSection}

${taskSection}

## 回复要求
1. 回复要简洁自然，符合对话场景（通常 50-200 字）
2. 如果是专业问题，先肯定学生的思考，再给出专业指导
3. 如果学生偏离主题，温和引导回任务
4. 如果学生遇到困难，给予适当提示
5. 使用口语化的表达，避免过于书面的语言
`.trim();
}

/**
 * 构建对话历史提示词
 */
function buildDialogueHistory(dialogues: DialogueMessage[]): string {
  if (dialogues.length === 0) return '';
  
  const recentDialogues = dialogues.slice(-10); // 只保留最近 10 轮对话
  return '\n\n【对话历史】\n' + recentDialogues.map(d => {
    const speaker = d.speakerId === 'student' ? '学员' : d.speakerName;
    return `${speaker}：${d.content}`;
  }).join('\n');
}

/**
 * 生成 NPC 回复（非流式）
 */
export async function generateNPCDialogue(params: GenerateNPCDialogueParams): Promise<{
  characterId: string;
  characterName: string;
  content: string;
}> {
  const { context, studentMessage, dialogues, targetCharacterId } = params;
  
  // 确定回复角色
  const characterId = targetCharacterId || context.character.id;
  const characterName = context.character.name;
  
  // 如果是特定角色，需要获取该角色的信息
  let systemPrompt = buildNPCSystemPrompt(context);
  if (targetCharacterId && targetCharacterId !== context.character.id) {
    // 需要构建另一个角色的提示词（简化处理，暂时使用当前角色）
    log.warn(`[生成回复] 目标角色 ${targetCharacterId} 不是当前角色，使用默认角色`);
  }
  
  const userPrompt = `【学员消息】\n${studentMessage}${buildDialogueHistory(dialogues)}

请以"${characterName}"的身份回复学员。你的回复应该：
- 直接回应学员的问题或行为
- 保持角色特点
- 简洁有力，不要太长`;

  try {
    const result = await callLLM({
      model: await getQuickModelId('llm'),
      system: systemPrompt,
      prompt: userPrompt,
      temperature: 0.8,
      maxTokens: 500,
    }, 'immersive-npc-dialogue');

    return {
      characterId,
      characterName,
      content: result.text.trim(),
    };
  } catch (error) {
    log.error('[生成 NPC 回复失败]', error);
    throw error;
  }
}

/**
 * 生成 NPC 回复（流式）
 */
export async function* streamNPCDialogue(
  params: GenerateNPCDialogueParams
): AsyncGenerator<{
  type: 'character' | 'content' | 'done' | 'error';
  character?: { characterId: string; characterName: string };
  content?: string;
  error?: string;
}, void, unknown> {
  const { context, studentMessage, dialogues, targetCharacterId } = params;
  
  const characterId = targetCharacterId || context.character.id;
  const characterName = context.character.name;
  
  const systemPrompt = buildNPCSystemPrompt(context);
  const userPrompt = `【学员消息】\n${studentMessage}${buildDialogueHistory(dialogues)}

请以"${characterName}"的身份回复学员。`;

  // 先发送角色信息
  yield {
    type: 'character',
    character: { characterId, characterName },
  };

  try {
    const { textStream } = await streamText({
      model: await getQuickModelId('llm'),
      system: systemPrompt,
      prompt: userPrompt,
      temperature: 0.8,
      maxOutputTokens: 500,
    });

    // 流式返回内容
    for await (const chunk of textStream) {
      yield { type: 'content', content: chunk };
    }

    yield { type: 'done' };
  } catch (error) {
    log.error('[流式生成 NPC 回复失败]', error);
    yield {
      type: 'error',
      error: error instanceof Error ? error.message : '生成失败',
    };
  }
}

/**
 * 生成开场白
 */
export async function generateOpeningDialogue(context: NPCDialogueContext): Promise<{
  characterId: string;
  characterName: string;
  content: string;
}> {
  const { character, currentChallenge, scenarioTitle, studentName } = context;
  
  const systemPrompt = `
# ${scenarioTitle}

你是"${character.name}"，一个${character.role || '专业人士'}

${character.personality ? `性格特点：${character.personality}` : ''}

【你的任务】
生成一段简短的开场白，向学员介绍场景并引导进入任务。
`;

  const userPrompt = `请为"${studentName}"生成一段开场白。

${currentChallenge ? `当前任务：${currentChallenge.title}\n${currentChallenge.description}` : ''}

要求：
- 简洁友好（100-150 字）
- 介绍自己和场景
- 引导学员进入状态
- 不要太长
`;

  try {
    const result = await callLLM({
      model: await getQuickModelId('llm'),
      system: systemPrompt,
      prompt: userPrompt,
      temperature: 0.8,
      maxTokens: 300,
    }, 'immersive-opening');

    return {
      characterId: character.id,
      characterName: character.name,
      content: result.text.trim(),
    };
  } catch (error) {
    log.error('[生成开场白失败]', error);
    throw error;
  }
}

/**
 * 评估学生回复质量（用于判断是否可以进入下一挑战）
 */
export async function evaluateStudentResponse(
  context: NPCDialogueContext,
  dialogues: DialogueMessage[]
): Promise<{
  isGood: boolean;
  feedback: string;
  canProceed: boolean;
}> {
  const { currentChallenge, studentName, character } = context;
  
  if (!currentChallenge || dialogues.length === 0) {
    return { isGood: true, feedback: '继续对话', canProceed: false };
  }

  const recentDialogues = dialogues.slice(-5);
  const studentNameInDialogues = dialogues.find(d => d.speakerId === 'student')?.speakerName || studentName;
  
  const systemPrompt = `
你是"${character.name}"，负责评估学员的表现。

【评估标准】
1. 专业知识运用：回答是否准确、专业
2. 沟通表达：表达是否清晰、有条理
3. 参与态度：是否认真、积极
4. 任务理解：是否理解任务要求

【评估规则】
- 评估结果应该简短，10-30 字
- isGood: 学员表现是否良好
- canProceed: 是否可以进入下一阶段（当学员表现出足够的专业能力时可以进入）
`;

  const userPrompt = `【最近对话】
${recentDialogues.map(d => {
  const speaker = d.speakerId === 'student' ? studentNameInDialogues : character.name;
  return `${speaker}：${d.content}`;
}).join('\n')}

【当前任务】
${currentChallenge.title}
${currentChallenge.description}

请评估学员的表现，回复格式：
{
  "isGood": true/false,
  "feedback": "简短反馈（10-30字）",
  "canProceed": true/false
}`;

  try {
    const result = await callLLM({
      model: await getQuickModelId('llm'),
      system: systemPrompt,
      prompt: userPrompt,
      temperature: 0.3,
      maxTokens: 200,
    }, 'immersive-evaluate');

    // 尝试解析 JSON
    const jsonMatch = result.text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        isGood: parsed.isGood ?? true,
        feedback: parsed.feedback || '继续努力',
        canProceed: parsed.canProceed ?? false,
      };
    }

    // 默认返回
    return { isGood: true, feedback: '继续对话', canProceed: false };
  } catch (error) {
    log.error('[评估失败]', error);
    return { isGood: true, feedback: '继续努力', canProceed: false };
  }
}
