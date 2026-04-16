/**
 * 沉浸式实训对话服务
 * 
 * 复用 OpenMAIC 实训系统的核心能力：
 * 1. AI 对话生成（基于 LLM）
 * 2. 角色语音分配（性别 → 音色匹配）
 * 3. TTS 语音合成
 * 4. 专业评估
 */

import { createLogger } from '@/lib/logger';
import { HeaderUtils } from 'coze-coding-dev-sdk';
import { getQuickModelId } from '@/lib/server/model-config-service';

const log = createLogger('immersive-dialogue-service');

// ==================== 类型定义 ====================

export interface CharacterInfo {
  id: string;
  name: string;
  role: string;
  gender?: 'male' | 'female';
  personality?: string;
  speakingStyle?: string;
  portrait?: {
    imageUrl?: string;
    description?: string;
  };
  voice?: {
    provider: string;
    voiceId: string;
    speed?: number;
    pitch?: number;
  };
}

export interface DialogueMessage {
  id: string;
  speakerId: string;
  speakerName: string;
  content: string;
  timestamp: number;
  type: 'text' | 'action' | 'system' | 'dialogue';
}

export interface ScenarioInfo {
  id: string;
  title: string;
  description: string;
  characters: CharacterInfo[];
  currentTask?: {
    id: string;
    title: string;
    description: string;
  };
}

export interface CharacterState {
  characterId: string;
  characterName: string;
  satisfaction: number;
  emotion: string;
  portrait?: {
    imageUrl?: string;
    description?: string;
  };
}

export interface CharacterUpdate {
  characterId: string;
  characterName: string;
  satisfaction: number;
  emotion: string;
  portrait?: {
    imageUrl?: string;
    description?: string;
  };
}

export interface DialogueResult {
  npcMessage: DialogueMessage;
  updatedCharacter?: CharacterUpdate;
  taskCompleted?: boolean;
  evaluation?: {
    score: number;
    feedback: string;
    strengths: string[];
    improvements: string[];
  };
}

// ==================== 角色语音分配 ====================

/**
 * 根据角色信息分配语音配置
 */
function assignVoiceToCharacter(character: CharacterInfo): {
  gender: 'male' | 'female';
  voiceConfig: {
    provider: string;
    voiceId: string;
    speed: number;
    pitch: number;
  };
} {
  // 如果角色已有语音配置，直接使用
  if (character.voice?.voiceId) {
    return {
      gender: character.gender || inferGender(character.name),
      voiceConfig: {
        provider: character.voice.provider || 'coze',
        voiceId: character.voice.voiceId,
        speed: character.voice.speed || 1.0,
        pitch: character.voice.pitch || 1.0,
      },
    };
  }

  // 根据角色名推断性别
  const gender = character.gender || inferGender(character.name);

  // 根据性别选择默认语音
  const maleVoices = ['BV035UCG', 'BV039PCG', 'BV035UCG'];
  const femaleVoices = ['BV035UCG', 'BV039PCG', 'BV035UCG'];

  const voiceId = gender === 'male' 
    ? maleVoices[Math.floor(Math.random() * maleVoices.length)]
    : femaleVoices[Math.floor(Math.random() * femaleVoices.length)];

  return {
    gender,
    voiceConfig: {
      provider: 'coze',
      voiceId,
      speed: 1.0,
      pitch: 1.0,
    },
  };
}

/**
 * 从角色名推断性别
 */
function inferGender(name: string): 'male' | 'female' {
  // 常见女性名字特征
  const femalePatterns = [
    /[婷娜莉敏芳娟琳霞燕丽]女士?$/,
    /[张李王刘陈].*[婷娜莉敏芳娟琳霞燕丽]/,
  ];
  
  // 常见男性名字特征
  const malePatterns = [
    /[浩强伟军勇杰磊明华鹏]总$/,
    /[张李王刘陈].*[浩强伟军勇杰磊明华鹏]/,
  ];

  for (const pattern of femalePatterns) {
    if (pattern.test(name)) return 'female';
  }
  
  for (const pattern of malePatterns) {
    if (pattern.test(name)) return 'male';
  }

  // 默认根据角色类型判断
  if (name.includes('经理') || name.includes('总监')) {
    return 'male'; // 商务场景默认男性
  }
  
  return 'male';
}

// ==================== 对话生成服务 ====================

/**
 * 创建对话服务
 */
export function createImmersiveDialogueService(customHeaders?: Record<string, string>) {
  const headers = customHeaders || {};
  
  return {
    /**
     * 生成 NPC 回复
     * 
     * 复用 OpenMAIC 的 AI 对话能力
     */
    async generateResponse(params: {
      scenario: ScenarioInfo;
      character: CharacterInfo;
      dialogues: DialogueMessage[];
      userMessage: string;
      userName?: string;
    }): Promise<DialogueResult> {
      const { scenario, character, dialogues, userMessage, userName = '学生' } = params;

      log.info('[对话生成]', {
        scenarioId: scenario.id,
        characterId: character.id,
        characterName: character.name,
        messageLength: userMessage.length,
      });

      // 构建提示词
      const systemPrompt = buildSystemPrompt(character, scenario);
      const userPrompt = buildUserPrompt(dialogues, userMessage, userName, character.name);

      try {
        // 调用 OpenMAIC API 生成回复
        const response = await fetch(`${process.env.OPENMAIC_URL || 'https://open.maic.chat'}/v1/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${process.env.OPENMAIC_ACCESS_CODE || ''}`,
            ...headers,
          },
          body: JSON.stringify({
            model: await getQuickModelId('llm'),
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
            stream: false,
            temperature: 0.8,
          }),
        });

        if (!response.ok) {
          throw new Error(`API 调用失败: ${response.status}`);
        }

        const data = await response.json();
        const content = data.choices?.[0]?.message?.content || '';

        // 生成 NPC 消息
        const npcMessage: DialogueMessage = {
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          speakerId: character.id,
          speakerName: character.name,
          content: content.trim(),
          timestamp: Date.now(),
          type: 'dialogue',
        };

        // 计算满意度变化（简单模拟）
        const satisfactionDelta = calculateSatisfaction(content, userMessage);
        const newSatisfaction = Math.max(0, Math.min(100, 50 + satisfactionDelta));
        const emotion = getEmotionFromSatisfaction(newSatisfaction);

        // 检查任务完成
        const taskCompleted = checkTaskCompletion(dialogues, scenario);

        log.info('[对话生成完成]', {
          characterName: character.name,
          contentLength: content.length,
          satisfaction: newSatisfaction,
          taskCompleted,
        });

        return {
          npcMessage,
          updatedCharacter: {
            characterId: character.id,
            characterName: character.name,
            satisfaction: newSatisfaction,
            emotion,
            portrait: character.portrait,
          },
          taskCompleted,
        };
      } catch (error) {
        log.warn('[OpenMAIC 调用失败，使用本地回复]', error);
        
        // 回退到本地回复生成
        return generateLocalResponse(scenario, character, dialogues, userMessage, userName);
      }
    },

    /**
     * 获取角色语音配置
     */
    getCharacterVoice(character: CharacterInfo) {
      return assignVoiceToCharacter(character);
    },
  };
}

// ==================== 本地回复生成（回退方案）====================

/**
 * 本地对话回复生成
 */
function generateLocalResponse(
  scenario: ScenarioInfo,
  character: CharacterInfo,
  dialogues: DialogueMessage[],
  userMessage: string,
  userName: string
): DialogueResult {
  const { name, role } = character;
  const lowerMsg = userMessage.toLowerCase();
  
  // 根据场景和角色生成回复
  let response = '';
  
  if (scenario.title.includes('销售')) {
    if (lowerMsg.includes('公司') || lowerMsg.includes('产品') || lowerMsg.includes('优势')) {
      response = `很好，听起来你们的产品确实有竞争力。那么相比市面上其他解决方案，你们的核心优势是什么呢？价格方面有优势吗？`;
    } else if (lowerMsg.includes('价格') || lowerMsg.includes('报价')) {
      response = `价格确实是我们考虑的重要因素之一。能详细说说你们的服务方案和售后支持吗？我们希望能找到性价比最高的供应商。`;
    } else if (lowerMsg.includes('合作') || lowerMsg.includes('签约')) {
      response = `合作的事情我们可以进一步洽谈。在此之前，能先给我看看你们的产品演示吗？`;
    } else {
      response = `嗯，我听明白了。请继续说说你们产品的具体应用场景和成功案例。`;
    }
  } else if (scenario.title.includes('面试')) {
    if (lowerMsg.includes('经验') || lowerMsg.includes('工作')) {
      response = `很好，您的工作经验看起来很丰富。能具体说说在以往项目中遇到的最大挑战是什么，您是怎么解决的？`;
    } else if (lowerMsg.includes('项目') || lowerMsg.includes('成果')) {
      response = `项目成果很不错！您认为自己的最大优势是什么？为什么想加入我们公司？`;
    } else {
      response = `我了解了。请简单总结一下您的教育背景和工作经历。`;
    }
  } else {
    // 默认回复
    const greetings = [
      `我明白了，请继续说。`,
      `很好，您说得很详细。`,
      `请继续，我很想了解更多信息。`,
      `${name}正在认真倾听，请继续...`,
    ];
    response = greetings[Math.floor(Math.random() * greetings.length)];
  }

  // 生成 NPC 消息
  const npcMessage: DialogueMessage = {
    id: `msg-${Date.now()}-local`,
    speakerId: character.id,
    speakerName: name,
    content: response,
    timestamp: Date.now(),
    type: 'dialogue',
  };

  // 计算满意度
  const satisfactionDelta = userMessage.length > 20 ? 5 : 0;
  const newSatisfaction = Math.max(0, Math.min(100, 50 + satisfactionDelta));
  const emotion = getEmotionFromSatisfaction(newSatisfaction);

  // 检查任务完成
  const taskCompleted = dialogues.length >= 4;

  log.info('[对话生成完成 - 本地]', {
    characterName: name,
    responseLength: response.length,
    taskCompleted,
  });

  return {
    npcMessage,
    updatedCharacter: {
      characterId: character.id,
      characterName: name,
      satisfaction: newSatisfaction,
      emotion,
      portrait: character.portrait,
    },
    taskCompleted,
  };
}

// ==================== 提示词构建 ====================

function buildSystemPrompt(character: CharacterInfo, scenario: ScenarioInfo): string {
  const { name, role, personality, speakingStyle } = character;
  
  return `你是${name}，一个${role}。

【角色设定】
- 性格特点：${personality || '专业、友好'}
- 说话风格：${speakingStyle || '专业但亲切'}

【场景信息】
场景名称：${scenario.title}
场景描述：${scenario.description}
${scenario.currentTask ? `当前任务：${scenario.currentTask.title} - ${scenario.currentTask.description}` : ''}

【回复要求】
1. 回复要符合角色设定，保持专业但亲切的态度
2. 根据对话上下文，给出合理的回复
3. 如果学生在任务中有好的表现，适当给予肯定
4. 如果学生偏离主题，委婉地引导回正题
5. 回复长度适中，一般3-5句话
6. 使用中文回复`;
}

function buildUserPrompt(
  dialogues: DialogueMessage[], 
  currentMessage: string, 
  userName: string,
  characterName: string
): string {
  // 构建对话历史
  const historyText = dialogues.slice(-6).map(d => {
    if (d.speakerId === 'student') {
      return `${userName}说：${d.content}`;
    } else {
      return `${characterName}说：${d.content}`;
    }
  }).join('\n');

  return `${historyText ? `【对话历史】\n${historyText}\n\n` : ''}现在${userName}说：${currentMessage}

请以${characterName}的身份回复${userName}。`;
}

// ==================== 辅助函数 ====================

function calculateSatisfaction(npcContent: string, userContent: string): number {
  let delta = 0;
  const lowerNpc = npcContent.toLowerCase();
  const lowerUser = userContent.toLowerCase();

  // 积极信号
  if (lowerNpc.includes('很好') || lowerNpc.includes('不错') || lowerNpc.includes('很棒')) {
    delta += 10;
  }
  if (lowerNpc.includes('专业') || lowerNpc.includes('有见地')) {
    delta += 8;
  }

  // 消极信号
  if (lowerNpc.includes('不太对') || lowerNpc.includes('不太准确')) {
    delta -= 5;
  }
  if (lowerNpc.includes('偏离') || lowerNpc.includes('不对')) {
    delta -= 3;
  }

  // 用户回复质量
  if (userContent.length > 30) {
    delta += 3; // 认真回复
  }
  if (lowerUser.includes('请问') || lowerUser.includes('？')) {
    delta += 2; // 主动提问
  }

  return delta;
}

function getEmotionFromSatisfaction(satisfaction: number): string {
  if (satisfaction >= 70) return 'satisfied';
  if (satisfaction >= 50) return 'neutral';
  if (satisfaction >= 30) return 'thinking';
  return 'dissatisfied';
}

function checkTaskCompletion(dialogues: DialogueMessage[], scenario: ScenarioInfo): boolean {
  // 简单检查：对话轮数足够多且有实质内容
  const userMessages = dialogues.filter(d => d.speakerId === 'student');
  const hasSubstantialContent = userMessages.some(m => m.content.length > 20);
  const enoughTurns = userMessages.length >= 2;

  return hasSubstantialContent && enoughTurns;
}
