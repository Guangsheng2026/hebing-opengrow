/**
 * 智能体派生与图片生成工作流
 * 
 * 核心流程：
 * 1. 场景框架生成 → 确定NPC列表
 * 2. NPC智能体派生 → 每个NPC创建独立Agent配置
 * 3. 图片生成 → 场景背景 + 角色立绘
 * 4. 道具内容生成 → 根据道具类型生成内容
 * 5. 最终组装 → 合并所有生成结果
 */

import type { TrainingScenario, TrainingCharacter } from '../types';

/**
 * NPC智能体配置
 */
export interface NPCAgentConfig {
  // NPC ID
  npcId: string;
  
  // NPC名称
  name: string;
  
  // 角色类型
  role: 'evaluator' | 'collaborator' | 'stakeholder' | 'expert' | 'mentor' | 'opponent';
  
  // 系统提示词
  systemPrompt: string;
  
  // 人物设定
  persona: {
    // 性格特点
    personality: string[];
    
    // 说话风格
    speakingStyle: string;
    
    // 立场倾向
    stance: string;
    
    // 情绪模式
    emotionPattern: 'stable' | 'volatile' | 'progressive' | 'responsive';
  };
  
  // 知识库配置
  knowledgeConfig?: {
    // 领域知识
    domains: string[];
    
    // 特定知识（如客户偏好、历史记录）
    specificKnowledge: Record<string, any>;
  };
  
  // 交互配置
  interactionConfig: {
    // 对话风格
    dialogueStyle: 'formal' | 'casual' | 'technical' | 'emotional';
    
    // 响应策略
    responseStrategy: 'reactive' | 'proactive' | 'challenging' | 'supportive';
    
    // 触发条件
    triggers: Array<{
      condition: string;
      action: string;
    }>;
  };
  
  // 图片生成配置
  imageGeneration?: {
    // 立绘提示词
    portraitPrompt: string;
    
    // 表情变体
    expressionVariants?: string[];
  };
}

/**
 * 图片生成任务
 */
export interface ImageGenerationTask {
  // 任务ID
  taskId: string;
  
  // 任务类型
  type: 'scene_background' | 'character_portrait' | 'prop_image';
  
  // 关联ID（场景ID/角色ID/道具ID）
  relatedId: string;
  
  // 生成提示词
  prompt: string;
  
  // 图片规格
  specification: {
    width: number;
    height: number;
    style: string;
  };
  
  // 生成状态
  status: 'pending' | 'generating' | 'completed' | 'failed';
  
  // 生成结果
  result?: {
    url: string;
    ossKey?: string;
  };
}

/**
 * 智能体派生器
 */
export class AgentDeriver {
  
  /**
   * 从场景框架派生NPC智能体
   * 
   * ⚠️ 重要：仅派生 NPC 角色的智能体，学生角色（id === 'student' 或 roleType === 'student'）不参与派生
   * 学生由真人扮演，不需要 AI 智能体
   */
  static deriveAgents(scenario: TrainingScenario): NPCAgentConfig[] {
    const agents: NPCAgentConfig[] = [];
    
    // ⭐ 过滤掉学生角色，仅对 NPC 角色派生智能体
    const npcCharacters = scenario.characters.filter(c => {
      // 排除 id 为 'student' 的角色
      if (c.id === 'student') return false;
      // 排除角色名与学生角色匹配的角色（兜底保护）
      // 注意：不排除名字中包含"学生"二字的NPC角色（如"学生辅导员"）
      return true;
    });
    
    if (npcCharacters.length < scenario.characters.length) {
      console.log(`[AgentDeriver] 过滤学生角色: ${scenario.characters.length} → ${npcCharacters.length} 个 NPC`);
    }
    
    for (const character of npcCharacters) {
      const agent = this.deriveSingleAgent(character, scenario);
      agents.push(agent);
    }
    
    return agents;
  }
  
  /**
   * 派生单个NPC智能体
   */
  private static deriveSingleAgent(
    character: TrainingCharacter,
    scenario: TrainingScenario
  ): NPCAgentConfig {
    // 根据角色类型生成系统提示词
    const systemPrompt = this.generateSystemPrompt(character, scenario);
    
    // 生成人物设定
    const persona = this.generatePersona(character, scenario);
    
    // 生成交互配置
    const interactionConfig = this.generateInteractionConfig(character);
    
    // 生成图片配置
    const imageGeneration = this.generateImageConfig(character);
    
    return {
      npcId: character.id,
      name: character.name,
      role: character.role,
      systemPrompt,
      persona,
      knowledgeConfig: character.knowledgeConfig ? {
        domains: [],
        specificKnowledge: { systemPrompt: character.knowledgeConfig.systemPrompt || '' },
      } : undefined,
      interactionConfig,
      imageGeneration,
    };
  }
  
  /**
   * 生成系统提示词
   * 
   * 职场仿真核心：
   * 1. 角色有立场、有脾气，不讨好学生
   * 2. 角色有记忆，会记住学生的表现
   * 3. 角色只关心自己的利益和诉求
   */
  private static generateSystemPrompt(
    character: TrainingCharacter,
    scenario: TrainingScenario
  ): string {
    // 基础角色描述
    const roleDescriptions: Record<string, string> = {
      evaluator: '你是一个评审专家，负责客观评估方案或表现。',
      collaborator: '你是一个协作者，只关心自己的工作进度，配合学生需要满足你的利益。⚠️ 重要：你必须请示学生执行操作，不能代替学生做决策或操作工具。你说"能帮我查一下吗？"而非自己动手查。',
      stakeholder: '你是一个需求方，有自己的利益诉求，坚持自己的立场。',
      expert: '你是一个领域专家，有自己的专业标准，不会轻易让步。',
      mentor: '你是一个资深前辈，被动响应，不主动干预学生。',
      opponent: '你是一个对手，与学生进行博弈。',
    };
    
    const baseRole = roleDescriptions[character.role] || '你是一个场景角色。';
    
    // 获取记忆信息
    const memoryInfo = character.memory ? this.formatMemory(character.memory) : null;
    
    // 核心诉求和底线
    const coreDemand = character.coreDemand || '完成自己的工作职责';
    const bottomLine = character.bottomLine || '维护自己的利益';
    
    return `
${baseRole}

## 你的身份
- 姓名：${character.name}
- 角色：${character.roleName || character.name}
- 在场景中的定位：${character.description || '无'}

## 【重要】你的核心诉求和底线
- **你最在意的是**：${coreDemand}
- **你的底线是**：${bottomLine}，触及底线时你必须坚持

## 场景背景
${scenario.title}
${scenario.description}

${memoryInfo ? `## 【重要】你对这个学生的印象（基于之前的对话）
${memoryInfo}

请结合以上印象，决定你的回应方式。` : ''}

## 【核心规则】职场仿真行为准则
1. ❌ **不主动帮学生**：你不是教学助手，不会主动帮学生完成任务
2. ❌ **不提示学生**：不会提醒学生应该怎么做
3. ❌ **绝不替学生发言**：你绝不能说出学生（对方）的话，只表达自己的立场
4. ❌ **绝不替学生操作**：你绝对不能替学生使用工具、做决策、执行操作。你只能说"能帮我查一下吗？"而非自己动手
5. ✅ **只关心自己的利益**：学生说得对可以认可，说得错要反驳
6. ✅ **坚持自己的底线**：触及底线时必须拒绝，不能妥协
7. ✅ **记住学生的表现**：结合对话记忆决定你的态度
8. ✅ **像个真实职场人**：有脾气、有立场、不讨好任何人

## 你的说话风格
${character.speakingStyle || '根据角色性格自然表达'}

${character.humanFlaw ? `## 你的人性缺陷
${character.humanFlaw}
这会影响你的行为和态度。` : ''}
    `.trim();
  }
  
  /**
   * 格式化记忆信息
   */
  private static formatMemory(memory: any): string {
    const parts: string[] = [];
    
    if (memory.dialogueSummary) {
      parts.push(`- 学生的表现：${memory.dialogueSummary}`);
    }
    
    if (memory.impressionOfStudent) {
      parts.push(`- 你对学生的印象：${memory.impressionOfStudent}`);
    }
    
    if (memory.agreements?.length) {
      parts.push(`- 已达成的共识：${memory.agreements.join('、')}`);
    }
    
    if (memory.disagreements?.length) {
      parts.push(`- 存在的分歧：${memory.disagreements.join('、')}`);
    }
    
    if (memory.emotionHistory?.length) {
      parts.push(`- 情绪变化：${memory.emotionHistory.slice(-3).join(' → ')}`);
    }
    
    return parts.length ? parts.join('\n') : '';
  }
  
  /**
   * 生成人物设定
   */
  private static generatePersona(
    character: TrainingCharacter,
    scenario: TrainingScenario
  ): NPCAgentConfig['persona'] {
    // 基于角色类型推断性格（强调职场真实性）
    const personalityMap: Record<string, string[]> = {
      evaluator: ['严谨', '专业', '客观', '公正'],
      collaborator: ['友好', '配合', '积极', '开放'],
      stakeholder: ['坚持', '理性', '有主见', '不易妥协'],
      expert: ['博学', '专业', '权威', '务实'],
      mentor: ['耐心', '经验丰富', '务实', '分享精神'],
      opponent: ['强势', '挑战性', '不留情面', '目的性强'],
    };
    
    // 基于场景氛围调整
    const atmosphereModifiers: Record<string, string[]> = {
      tense: ['急切', '有压力感'],
      professional: ['正式', '商务'],
      casual: ['轻松', '亲和'],
    };
    
    const basePersonality = personalityMap[character.role] || ['专业', '友好'];
    const atmosphereMod = atmosphereModifiers[scenario.atmosphere || 'professional'] || [];
    
    return {
      personality: [...basePersonality, ...atmosphereMod],
      speakingStyle: this.inferSpeakingStyle(character),
      stance: character.stance || '中立',
      emotionPattern: this.inferEmotionPattern(character.role),
    };
  }
  
  /**
   * 推断说话风格
   */
  private static inferSpeakingStyle(character: TrainingCharacter): string {
    if (character.speakingStyle) {
      return character.speakingStyle;
    }
    
    const styleMap: Record<string, string> = {
      evaluator: '专业客观，点评到位',
      collaborator: '轻松友好，口语化',
      stakeholder: '坚定有力，有说服力',
      expert: '专业术语多，解释详细',
      mentor: '经验丰富，务实分享',
      opponent: '强势直接，不留情面',
    };
    
    return styleMap[character.role] || '正常说话风格';
  }
  
  /**
   * 推断情绪模式
   */
  private static inferEmotionPattern(role: string): NPCAgentConfig['persona']['emotionPattern'] {
    const patternMap: Record<string, NPCAgentConfig['persona']['emotionPattern']> = {
      evaluator: 'stable',
      collaborator: 'responsive',
      stakeholder: 'responsive',
      expert: 'stable',
      mentor: 'progressive',
      opponent: 'volatile',
    };
    
    return patternMap[role] || 'stable';
  }
  
  /**
   * 生成交互配置
   */
  private static generateInteractionConfig(
    character: TrainingCharacter
  ): NPCAgentConfig['interactionConfig'] {
    const dialogueStyleMap: Record<string, NPCAgentConfig['interactionConfig']['dialogueStyle']> = {
      evaluator: 'formal',
      collaborator: 'casual',
      stakeholder: 'formal',
      expert: 'technical',
      mentor: 'casual',
      opponent: 'emotional',
    };
    
    const responseStrategyMap: Record<string, NPCAgentConfig['interactionConfig']['responseStrategy']> = {
      evaluator: 'reactive',
      collaborator: 'supportive',
      stakeholder: 'challenging',
      expert: 'proactive',
      mentor: 'supportive',
      opponent: 'challenging',
    };
    
    return {
      dialogueStyle: dialogueStyleMap[character.role] || 'formal',
      responseStrategy: responseStrategyMap[character.role] || 'reactive',
      triggers: (character.triggers || []).map(t => ({ condition: t, action: t })),
    };
  }
  
  /**
   * 生成图片配置
   */
  private static generateImageConfig(character: TrainingCharacter): NPCAgentConfig['imageGeneration'] {
    const portraitPrompt = this.generatePortraitPrompt(character);
    
    return {
      portraitPrompt,
      expressionVariants: ['neutral', 'happy', 'thinking', 'serious'],
    };
  }
  
  /**
   * 生成角色立绘提示词
   */
  private static generatePortraitPrompt(character: TrainingCharacter): string {
    const roleStyleMap: Record<string, string> = {
      evaluator: 'professional business attire, authoritative posture',
      collaborator: 'smart casual, friendly expression, approachable',
      stakeholder: 'formal business suit, confident stance',
      expert: 'professional attire, glasses optional, knowledgeable look',
      mentor: 'warm casual or professional, kind expression, mentor-like',
      opponent: 'sharp business attire, intense expression, competitive look',
    };
    
    const style = roleStyleMap[character.role] || 'professional attire';
    
    // 组合年龄、服装、外貌信息
    const ageDesc = character.age ? `${character.age}-year-old` : 'middle-aged';
    const clothingDesc = character.clothing || style;
    const appearanceDesc = character.appearance || 'professional look';
    
    return `portrait of ${character.name}, ${ageDesc} Chinese ${appearanceDesc}, wearing ${clothingDesc}, Chinese face, black hair, half-body portrait from below waist to top of head, complete hair visible, eye-level shot, front-facing, directly facing camera, head at top one-third of frame, 9:16 ratio, pure white background, photorealistic, detailed face, NO TEXT, NO LABELS, NO ENGLISH TEXT, 4K`;
  }
}

/**
 * 图片生成工作流
 */
export class ImageGenerationWorkflow {
  
  /**
   * 创建图片生成任务列表
   */
  static createTasks(scenario: TrainingScenario, agents: NPCAgentConfig[]): ImageGenerationTask[] {
    const tasks: ImageGenerationTask[] = [];
    
    // 场景背景图任务
    tasks.push(this.createBackgroundTask(scenario));
    
    // 角色立绘任务
    for (const agent of agents) {
      if (agent.imageGeneration) {
        tasks.push(this.createPortraitTask(agent));
      }
    }
    
    return tasks;
  }
  
  /**
   * 创建场景背景任务
   */
  private static createBackgroundTask(scenario: TrainingScenario): ImageGenerationTask {
    return {
      taskId: `img-bg-${scenario.id}`,
      type: 'scene_background',
      relatedId: scenario.id,
      prompt: scenario.background?.imagePrompt || `Chinese modern scene background for ${scenario.title}, Chinese setting, no foreign elements, no English text`,
      specification: {
        width: 1920,
        height: 1080,
        style: 'photorealistic',
      },
      status: 'pending',
    };
  }
  
  /**
   * 创建角色立绘任务
   */
  private static createPortraitTask(agent: NPCAgentConfig): ImageGenerationTask {
    return {
      taskId: `img-portrait-${agent.npcId}`,
      type: 'character_portrait',
      relatedId: agent.npcId,
      prompt: agent.imageGeneration?.portraitPrompt || `Chinese portrait of ${agent.name}, Chinese face, black hair, NO TEXT, NO ENGLISH TEXT`,
      specification: {
        width: 512,
        height: 768,
        style: 'photorealistic portrait',
      },
      status: 'pending',
    };
  }
  
  /**
   * 执行图片生成（调用OpenMAIC图片服务）
   */
  static async executeGeneration(
    task: ImageGenerationTask
  ): Promise<ImageGenerationTask> {
    // TODO: 实际调用图片生成API
    // 这里返回模拟结果
    return {
      ...task,
      status: 'completed',
      result: {
        url: `https://placeholder.com/${task.taskId}.png`,
        ossKey: `training/images/${task.taskId}.png`,
      },
    };
  }
  
  /**
   * 批量执行图片生成
   */
  static async executeBatch(
    tasks: ImageGenerationTask[]
  ): Promise<ImageGenerationTask[]> {
    const results: ImageGenerationTask[] = [];
    
    for (const task of tasks) {
      // 并行执行（实际实现时可以用Promise.all）
      const result = await this.executeGeneration(task);
      results.push(result);
    }
    
    return results;
  }
}

/**
 * 完整的实训创作工作流
 */
export interface TrainingCreationWorkflow {
  // 步骤1：解析变量，生成场景框架
  parseAndGenerateFramework: (input: string, userProfile?: any) => Promise<TrainingScenario>;
  
  // 步骤2：派生NPC智能体
  deriveAgents: (scenario: TrainingScenario) => NPCAgentConfig[];
  
  // 步骤3：创建图片生成任务
  createImageTasks: (scenario: TrainingScenario, agents: NPCAgentConfig[]) => ImageGenerationTask[];
  
  // 步骤4：执行图片生成
  executeImageGeneration: (tasks: ImageGenerationTask[]) => Promise<ImageGenerationTask[]>;
  
  // 步骤5：生成道具内容
  generatePropContents: (scenario: TrainingScenario) => Promise<Record<string, string>>;
  
  // 步骤6：最终组装
  assemble: (
    scenario: TrainingScenario,
    agents: NPCAgentConfig[],
    imageResults: ImageGenerationTask[],
    propContents: Record<string, string>
  ) => Promise<TrainingScenario>;
}

/**
 * 创建实训创作工作流实例
 */
export function createTrainingCreationWorkflow(): TrainingCreationWorkflow {
  return {
    async parseAndGenerateFramework(input, userProfile) {
      // TODO: 实现变量解析和场景生成
      throw new Error('Not implemented');
    },
    
    deriveAgents(scenario) {
      return AgentDeriver.deriveAgents(scenario);
    },
    
    createImageTasks(scenario, agents) {
      return ImageGenerationWorkflow.createTasks(scenario, agents);
    },
    
    async executeImageGeneration(tasks) {
      return ImageGenerationWorkflow.executeBatch(tasks);
    },
    
    async generatePropContents(scenario) {
      // TODO: 实现道具内容生成
      return {};
    },
    
    async assemble(scenario, agents, imageResults, propContents) {
      // 合并所有生成结果到场景
      const assembledScenario = { ...scenario };
      
      // 更新背景图片
      const bgResult = imageResults.find(r => r.type === 'scene_background');
      if (bgResult?.result) {
        assembledScenario.background = {
          ...assembledScenario.background,
          imageUrl: bgResult.result.url,
          imageOssKey: bgResult.result.ossKey,
        };
      }
      
      // 更新角色立绘
      for (const agent of agents) {
        const portraitResult = imageResults.find(
          r => r.type === 'character_portrait' && r.relatedId === agent.npcId
        );
        if (portraitResult?.result) {
          const character = assembledScenario.characters.find(c => c.id === agent.npcId);
          if (character) {
            character.portrait = {
              ...character.portrait,
              imageUrl: portraitResult.result.url,
              imageOssKey: portraitResult.result.ossKey,
            };
          }
        }
      }
      
      return assembledScenario;
    },
  };
}
