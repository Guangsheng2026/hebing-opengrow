/**
 * 实训 AI 对话服务
 * 
 * 集成 LLM SDK，根据角色人设、场景上下文、对话历史生成智能回复
 * 支持多角色调度，让不同角色轮流发言
 * 
 * v4.0 集成 NPC 约束引擎：
 * - 知识边界系统（禁止编造、不知道就说不知道）
 * - 对话视野隔离（私密对话仅目标可见）
 * - 世界状态管理（客观事实、情绪、关系值）
 * - R/G/C 立场约束（禁止暴露实训设定）
 */

import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { getQuickModelId } from '@/lib/server/model-config-service';
import {
  TrainingScenario,
  TrainingCharacter,
  DialogueMessage,
  TrainingTask,
  CharacterResponse,
} from './types';

// 导入 NPC 约束引擎
import {
  buildConstrainedNPCPrompt,
  getVisibleDialoguesForNPC,
  canNPCSeeDialogue,
  verifyNPCResponse,
  type WorldState,
} from './npc-constraint-engine';

// 导入 world-state 的类型
import { type NPCKnowledgeBoundary } from './knowledge-boundary';

/**
 * 构建角色对话提示词（v4.0 使用约束引擎）
 * 
 * 整合知识边界、视野隔离、世界状态三大约束系统
 */
function buildCharacterPrompt(
  character: TrainingCharacter,
  scenario: TrainingScenario,
  task: TrainingTask | undefined,
  dialogues: DialogueMessage[],
  userName?: string,
  userRole?: string,
  worldState?: WorldState,
  lastEvaluation?: { behaviorType?: string; overallScore?: number }
): string {
  // 1. 使用约束引擎构建完整提示词
  const constrainedPrompt = buildConstrainedNPCPrompt({
    character,
    scenario,
    dialogues,
    worldState,
    lastEvaluation,
    userName,
    userRole,
  });

  // 2. 添加任务上下文
  if (task) {
    const taskConfig = task.config as any;
    const taskContext = `
## 【当前任务】
任务名称：${task.title}
任务描述：${task.description}
任务类型：${task.type}
${taskConfig?.description ? `任务要求：${taskConfig.description}` : ''}
`;
    return constrainedPrompt.replace(
      '## 【回复要求】',
      `${taskContext}\n## 【回复要求】`
    );
  }

  return constrainedPrompt;
}

/**
 * 为指定 NPC 构建隔离后的对话历史
 * 应用视野隔离规则，过滤掉 NPC 不应看到的内容
 */
function buildVisibleDialogueHistory(
  character: TrainingCharacter,
  scenario: TrainingScenario,
  dialogues: DialogueMessage[]
): DialogueMessage[] {
  return dialogues.filter(dialogue => {
    const visibility = canNPCSeeDialogue(dialogue, character, scenario);
    return visibility.visible;
  });
}

/**
 * AI 对话服务
 */
export class AIDialogueService {
  private llmClient: LLMClient;

  constructor(customHeaders?: Record<string, string>) {
    const config = new Config();
    this.llmClient = new LLMClient(config, customHeaders);
  }

  /**
   * 生成单个角色的回复（非流式）
   * 
   * v4.0 集成约束引擎：
   * - 自动过滤对话历史（视野隔离）
   * - 验证回复合规性（知识边界）
   */
  async generateResponse(
    character: TrainingCharacter,
    scenario: TrainingScenario,
    task: TrainingTask | undefined,
    dialogues: DialogueMessage[],
    studentMessage?: string,
    userName?: string,
    userRole?: string,
    worldState?: WorldState,
    lastEvaluation?: { behaviorType?: string; overallScore?: number }
  ): Promise<CharacterResponse> {
    // 1. 应用视野隔离，过滤 NPC 可见的对话
    const visibleDialogues = buildVisibleDialogueHistory(character, scenario, dialogues);

    // 2. 如果有学生消息，添加私密属性后加入对话历史
    const contextDialogues = studentMessage
      ? [
          ...visibleDialogues,
          {
            id: `temp-${Date.now()}`,
            speakerId: 'student',
            speakerName: userName || '用户',
            content: studentMessage,
            type: 'dialogue' as const,
            timestamp: new Date().toISOString(),
            // 学生消息默认是公开讨论（除非前端指定私密）
            privacy: 'public' as const,
          },
        ]
      : visibleDialogues;

    // 3. 构建约束提示词
    const systemPrompt = buildCharacterPrompt(
      character,
      scenario,
      task,
      contextDialogues,
      userName,
      userRole,
      worldState,
      lastEvaluation
    );

    const messages = [
      { role: 'system' as const, content: systemPrompt },
      { role: 'user' as const, content: '请回复' },
    ];

    try {
      const response = await this.llmClient.invoke(messages, {
        model: await getQuickModelId('llm'),
        temperature: 0.8,
      });

      const content = response.content.trim();

      // 4. 验证回复合规性
      const validation = verifyNPCResponse(
        {
          characterId: character.id,
          characterName: character.name,
          knownFacts: [],
          forbiddenTopics: [],
          allowedRequests: [],
        },
        content
      );

      if (!validation.isValid && validation.suggestion) {
        console.warn(`[AIDialogueService] NPC ${character.name} 回复不合规，已自动修正`);
        return {
          characterId: character.id,
          content: validation.suggestion,
          expression: this.detectExpression(validation.suggestion),
        };
      }

      return {
        characterId: character.id,
        content,
        expression: this.detectExpression(content),
      };
    } catch (error) {
      console.error('AI 对话生成失败:', error);
      throw error;
    }
  }

  /**
   * 生成单个角色的回复（流式）
   * 
   * v4.0 集成约束引擎：视野隔离 + 知识边界验证
   */
  async *generateResponseStream(
    character: TrainingCharacter,
    scenario: TrainingScenario,
    task: TrainingTask | undefined,
    dialogues: DialogueMessage[],
    studentMessage?: string,
    userName?: string,
    userRole?: string,
    worldState?: WorldState,
    lastEvaluation?: { behaviorType?: string; overallScore?: number }
  ): AsyncGenerator<string> {
    // 1. 应用视野隔离，过滤 NPC 可见的对话
    const visibleDialogues = buildVisibleDialogueHistory(character, scenario, dialogues);

    // 2. 如果有学生消息，添加私密属性后加入对话历史
    const contextDialogues = studentMessage
      ? [
          ...visibleDialogues,
          {
            id: `temp-${Date.now()}`,
            speakerId: 'student',
            speakerName: userName || '用户',
            content: studentMessage,
            type: 'dialogue' as const,
            timestamp: new Date().toISOString(),
            privacy: 'public' as const,
          },
        ]
      : visibleDialogues;

    // 3. 构建约束提示词
    const systemPrompt = buildCharacterPrompt(
      character,
      scenario,
      task,
      contextDialogues,
      userName,
      userRole,
      worldState,
      lastEvaluation
    );

    const messages = [
      { role: 'system' as const, content: systemPrompt },
      { role: 'user' as const, content: '请回复' },
    ];

    try {
      const stream = this.llmClient.stream(messages, {
        model: await getQuickModelId('llm'),
        temperature: 0.8,
      });

      let fullContent = '';

      for await (const chunk of stream) {
        if (chunk.content) {
          fullContent += chunk.content.toString();
          yield chunk.content.toString();
        }
      }

      // 验证回复合规性（流式结束后验证）
      const validation = verifyNPCResponse(
        {
          characterId: character.id,
          characterName: character.name,
          knownFacts: [],
          forbiddenTopics: [],
          allowedRequests: [],
        },
        fullContent
      );

      if (!validation.isValid) {
        console.warn(`[AIDialogueService] NPC ${character.name} 流式回复不合规: ${validation.issues.join(', ')}`);
      }
    } catch (error) {
      console.error('AI 流式对话生成失败:', error);
      throw error;
    }
  }

  /**
   * 使用自定义提示词生成回复（流式）
   * 
   * 用于模板系统生成的提示词
   */
  async *generateResponseStreamWithPrompt(
    customPrompt: string,
    character: TrainingCharacter,
    scenario: TrainingScenario,
    task: TrainingTask | undefined,
    dialogues: DialogueMessage[],
    studentMessage?: string,
    userName?: string,
    userRole?: string
  ): AsyncGenerator<string> {
    // 构建对话历史
    // ⭐ 修复：学生消息必须标注为"学生"，而非使用角色名（如"销售员"）
    // 否则 LLM 会混淆学生和 NPC，导致"系统替学生发言"的 Bug
    const recentDialogues = dialogues.slice(-10);
    const dialogueHistory = recentDialogues
      .map(d => `${d.speakerId === 'student' ? '学生' : d.speakerName}: ${d.content}`)
      .join('\n');

    // 构建道具信息
    const propsInfo = scenario.props
      .map(p => `### ${p.title}\n${p.content?.slice(0, 500) || ''}...`)
      .join('\n\n');

    // 如果有学生消息，添加到对话历史
    const currentDialogue = studentMessage
      ? `${dialogueHistory}\n学生: ${studentMessage}`
      : dialogueHistory;

    // 构建完整消息
    const messages = [
      { role: 'system' as const, content: customPrompt },
      { role: 'user' as const, content: `请根据以下对话历史回复：\n\n${currentDialogue || '(对话刚开始)'}` },
    ];

    try {
      const stream = this.llmClient.stream(messages, {
        model: await getQuickModelId('llm'),
        temperature: 0.8,
      });

      for await (const chunk of stream) {
        if (chunk.content) {
          yield chunk.content.toString();
        }
      }
    } catch (error) {
      console.error('AI 流式对话生成失败:', error);
      throw error;
    }
  }

  /**
   * 选择下一个应该发言的角色
   * 
   * 调度策略：
   * 1. 如果用户刚发言，选择与用户对话最相关的角色
   * 2. 考虑角色发言频率，让所有角色都有机会发言
   * 3. 根据角色类型决定发言顺序
   */
  selectNextCharacter(
    characters: TrainingCharacter[],
    dialogues: DialogueMessage[],
    userJustSpoke: boolean = false
  ): TrainingCharacter {
    if (characters.length === 0) {
      throw new Error('没有可用角色');
    }

    if (characters.length === 1) {
      return characters[0];
    }

    // 统计每个角色的发言次数
    const speakCount: Record<string, number> = {};
    for (const char of characters) {
      speakCount[char.id] = 0;
    }
    for (const d of dialogues) {
      if (speakCount[d.speakerId] !== undefined) {
        speakCount[d.speakerId]++;
      }
    }

    // 获取最近发言的角色
    const recentSpeakers = dialogues
      .slice(-3)
      .map(d => d.speakerId)
      .filter(id => id !== 'student');

    // 如果用户刚发言，选择还没回复的角色
    if (userJustSpoke) {
      const notYetReplied = characters.filter(c => !recentSpeakers.includes(c.id));
      if (notYetReplied.length > 0) {
        // 优先选择发言次数少的角色
        notYetReplied.sort((a, b) => (speakCount[a.id] || 0) - (speakCount[b.id] || 0));
        return notYetReplied[0];
      }
    }

    // 选择发言次数最少的角色（避免某个角色一直说话）
    const sortedByCount = [...characters].sort(
      (a, b) => (speakCount[a.id] || 0) - (speakCount[b.id] || 0)
    );

    // 如果最后一个发言的是某个角色，选择另一个角色
    const lastSpeakerId = dialogues.length > 0 ? dialogues[dialogues.length - 1].speakerId : null;
    if (lastSpeakerId && lastSpeakerId !== 'student') {
      const others = sortedByCount.filter(c => c.id !== lastSpeakerId);
      if (others.length > 0) {
        return others[0];
      }
    }

    return sortedByCount[0];
  }

  /**
   * 生成多个角色的协同回复（轮流发言）
   */
  async generateMultiCharacterResponse(
    characters: TrainingCharacter[],
    scenario: TrainingScenario,
    task: TrainingTask | undefined,
    dialogues: DialogueMessage[],
    studentMessage?: string,
    userName?: string,
    userRole?: string
  ): Promise<CharacterResponse[]> {
    const responses: CharacterResponse[] = [];
    
    // 选择第一个回复的角色
    const firstCharacter = this.selectNextCharacter(characters, dialogues, !!studentMessage);
    
    const firstResponse = await this.generateResponse(
      firstCharacter,
      scenario,
      task,
      dialogues,
      studentMessage,
      userName,
      userRole
    );
    responses.push(firstResponse);

    // 30% 概率让第二个角色也发言（增加互动感）
    if (characters.length > 1 && Math.random() < 0.3) {
      // 添加第一个角色的回复到对话历史
      const updatedDialogues = [
        ...dialogues,
        studentMessage ? {
          id: `temp-student`,
          speakerId: 'student',
          speakerName: userName || '用户',
          content: studentMessage,
          type: 'dialogue' as const,
          timestamp: new Date().toISOString(),
        } : null,
        {
          id: `temp-${firstCharacter.id}`,
          speakerId: firstCharacter.id,
          speakerName: firstCharacter.name,
          content: firstResponse.content,
          type: 'dialogue' as const,
          timestamp: new Date().toISOString(),
        },
      ].filter(Boolean) as DialogueMessage[];

      // 选择第二个角色
      const secondCharacter = this.selectNextCharacter(
        characters.filter(c => c.id !== firstCharacter.id),
        updatedDialogues,
        false
      );

      const secondResponse = await this.generateResponse(
        secondCharacter,
        scenario,
        task,
        updatedDialogues,
        undefined,
        userName,
        userRole
      );
      responses.push(secondResponse);
    }

    return responses;
  }

  /**
   * 根据回复内容检测表情
   */
  private detectExpression(content: string): string {
    if (content.includes('！') || content.includes('很好') || content.includes('不错')) {
      return 'happy';
    }
    if (content.includes('？') || content.includes('但是') || content.includes('不过')) {
      return 'thinking';
    }
    if (content.includes('问题') || content.includes('风险') || content.includes('注意')) {
      return 'concerned';
    }
    return 'neutral';
  }
}

/**
 * 创建 AI 对话服务实例
 */
export function createAIDialogueService(customHeaders?: Record<string, string>): AIDialogueService {
  return new AIDialogueService(customHeaders);
}
