/**
 * 实训创作工作流 v2
 * 
 * 简化版工作流，不使用LangGraph
 * 
 * 完整流程：
 * 1. 分析输入 → 解析用户需求和场景类型
 * 2. 解析档案 → 提取用户信息和偏好
 * 3. 应用领域知识 → 注入领域专业知识
 * 4. LLM生成框架 → 生成场景框架（含NPC列表）
 * 5. 派生智能体 → 为每个NPC创建Agent配置 ⭐
 * 6. 生成图片 → 场景背景 + 角色立绘
 * 7. 生成道具 → 道具内容生成
 * 8. 最终组装 → 合并所有生成结果
 */

import { createLogger } from '@/lib/logger';
import { getLocationTemplate, inferSceneType, generateSceneImagePrompt } from './location-templates';
import { recommendPropsForTask, getPropComponentTemplate, generatePropContent } from './prop-components';
import { AgentDeriver, NPCAgentConfig, ImageGenerationTask } from './agent-derivation';
import { resolveVariables, VariableResolutionContext } from './variables';
import { getDomainKnowledge } from './domains';

const log = createLogger('training/creation-workflow');

/**
 * 创作请求
 */
export interface CreationRequest {
  topic: string;
  scenarioType: string;
  userRole?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  learningObjectives?: string[];
  duration?: number;
  userId?: string;
  userProfile?: any;
}

/**
 * 创作进度事件
 */
export interface CreationProgress {
  step: string;
  message: string;
  percentage: number;
  details?: Record<string, any>;
}

/**
 * 创作结果
 */
export interface CreationResult {
  scenario: any;
  agents: NPCAgentConfig[];
  propContents: Record<string, string>;
}

/**
 * 进度回调类型
 */
export type ProgressCallback = (progress: CreationProgress) => void;

/**
 * 实训创作工作流
 */
export class TrainingCreationWorkflow {
  private onProgress?: ProgressCallback;

  constructor(_customHeaders?: Record<string, any>, onProgress?: ProgressCallback) {
    this.onProgress = onProgress;
    log.info('[创作工作流] 初始化完成');
  }

  /**
   * 执行创作流程
   */
  async execute(request: CreationRequest): Promise<CreationResult> {
    const startTime = Date.now();
    log.info('[创作工作流] 开始执行', { 
      topic: request.topic,
      scenarioType: request.scenarioType,
      difficulty: request.difficulty,
    });

    try {
      // ========================================
      // Step 1: 分析输入
      // ========================================
      this.emitProgress('analyzing', '正在分析需求...', 10, { topic: request.topic });
      const sceneType = inferSceneType(request.topic);
      log.info('[Step 1] 分析输入完成', { 
        topic: request.topic, 
        inferredSceneType: sceneType 
      });

      // ========================================
      // Step 2: 解析变量
      // ========================================
      this.emitProgress('resolving', '解析用户信息...', 20);
      const variableContext: VariableResolutionContext = {
        userInput: {
          topic: request.topic,
          scenarioType: request.scenarioType,
          userRole: request.userRole,
          difficulty: request.difficulty,
          learningObjectives: request.learningObjectives,
          duration: request.duration,
        },
        userProfile: request.userProfile || {},
        scenarioType: request.scenarioType,
        domainKnowledge: getDomainKnowledge(request.scenarioType),
      };
      const resolvedVariables = resolveVariables(variableContext);
      log.info('[Step 2] 变量解析完成', { 
        variablesCount: Object.keys(resolvedVariables).length 
      });

      // ========================================
      // Step 3: 应用领域知识
      // ========================================
      this.emitProgress('knowledge', '应用领域知识...', 30);
      const domainKnowledge = getDomainKnowledge(request.scenarioType);
      log.info('[Step 3] 领域知识应用完成', { 
        domain: domainKnowledge?.name,
        hasKnowledge: !!domainKnowledge 
      });

      // ========================================
      // Step 4: 获取场景模板
      // ========================================
      this.emitProgress('template', '获取场景模板...', 40);
      const locationTemplate = getLocationTemplate(sceneType);
      log.info('[Step 4] 场景模板获取完成', { 
        templateName: locationTemplate?.name,
        templateId: sceneType 
      });

      // ========================================
      // Step 5: 生成场景框架
      // ========================================
      this.emitProgress('scenario', '生成场景框架...', 50);
      const scenario = this.buildScenario(request, resolvedVariables, locationTemplate, domainKnowledge);
      log.info('[Step 5] 场景框架生成完成', {
        scenarioId: scenario.id,
        title: scenario.title,
        charactersCount: scenario.characters.length,
        tasksCount: scenario.tasks.length,
        propsCount: scenario.props.length,
      });

      // ========================================
      // Step 6: 派生智能体 ⭐ 启用
      // ========================================
      this.emitProgress('agents', '派生NPC智能体...', 60);
      
      log.info('[Step 6] 开始派生智能体...', {
        charactersCount: scenario.characters.length,
        characterNames: scenario.characters.map((c: any) => c.name),
      });

      // 调用智能体派生
      const agents = AgentDeriver.deriveAgents(scenario);
      
      log.info('[Step 6] 智能体派生完成', {
        agentsCount: agents.length,
        agents: agents.map(a => ({
          id: a.npcId,
          name: a.name,
          role: a.role,
          hasSystemPrompt: !!a.systemPrompt,
          promptLength: a.systemPrompt?.length || 0,
        })),
      });

      // 将智能体配置合并到角色中
      scenario.characters = scenario.characters.map((char: any) => {
        const agent = agents.find(a => a.npcId === char.id);
        if (agent) {
          return {
            ...char,
            // 添加智能体派生的额外字段
            motivation: agent.persona?.stance || char.motivation,
            speakingStyle: agent.persona?.speakingStyle || char.speakingStyle,
            stance: agent.persona?.stance || char.stance,
            knowledgeConfig: agent.knowledgeConfig ? {
              domains: agent.knowledgeConfig.domains,
              systemPrompt: agent.systemPrompt,
            } : char.knowledgeConfig,
            interactionConfig: agent.interactionConfig,
          };
        }
        return char;
      });

      log.info('[Step 6] 角色配置增强完成');

      // ========================================
      // Step 7: 生成道具内容
      // ========================================
      this.emitProgress('props', '生成道具内容...', 80);
      const propContents: Record<string, string> = {};
      
      log.info('[Step 7] 开始生成道具内容...', {
        propsCount: scenario.props.length,
      });

      for (const prop of scenario.props) {
        const propTemplate = getPropComponentTemplate(prop.type);
        if (propTemplate) {
          try {
            const content = await generatePropContent(prop, propTemplate as any);
            propContents[prop.id] = content;
            log.info('[Step 7] 道具内容生成完成', { 
              propId: prop.id, 
              propTitle: prop.title,
              contentLength: content?.length || 0,
            });
          } catch (error) {
            log.error('[Step 7] 道具内容生成失败', { 
              propId: prop.id, 
              error: error instanceof Error ? error.message : 'Unknown error' 
            });
          }
        }
      }

      log.info('[Step 7] 道具内容生成完成', {
        propsGeneratedCount: Object.keys(propContents).length,
      });

      // ========================================
      // Step 8: 完成
      // ========================================
      this.emitProgress('complete', '场景创建完成！', 100);

      const duration = Date.now() - startTime;
      log.info('[创作工作流] 执行完成', {
        duration: `${duration}ms`,
        scenarioId: scenario.id,
        title: scenario.title,
        charactersCount: scenario.characters.length,
        agentsCount: agents.length,
        tasksCount: scenario.tasks.length,
        propsCount: scenario.props.length,
      });

      return {
        scenario,
        agents,
        propContents,
      };
    } catch (error) {
      log.error('[创作工作流] 执行失败', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });
      throw error;
    }
  }

  /**
   * 构建场景
   */
  private buildScenario(
    request: CreationRequest,
    variables: Record<string, any>,
    locationTemplate: any,
    domainKnowledge: any
  ): any {
    const scenarioId = `scenario-${Date.now()}`;
    
    log.info('[构建场景] 开始构建', { scenarioId });

    // 生成背景
    const background = {
      name: locationTemplate.name || variables.topic,
      description: locationTemplate.description || `实训场景：${request.topic}`,
      imagePrompt: generateSceneImagePrompt(locationTemplate, request.topic),
      atmosphere: locationTemplate.atmosphere || 'professional',
    };

    // 生成角色（从领域知识或模板）
    const characters = this.generateCharacters(request, domainKnowledge);

    // 生成任务
    const tasks = this.generateTasks(request, domainKnowledge);

    // 生成道具
    const props = this.generateProps(request, domainKnowledge);

    const scenario = {
      id: scenarioId,
      title: request.topic,
      description: `${domainKnowledge?.name || '实训'}场景：${request.topic}`,
      background,
      characters,
      tasks,
      props,
      dialogues: [],
      status: 'ready',
      currentTaskIndex: 0,
      userRole: request.userRole || '学员',
      difficulty: request.difficulty || 'medium',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    log.info('[构建场景] 构建完成', {
      scenarioId,
      title: scenario.title,
      charactersCount: characters.length,
      tasksCount: tasks.length,
      propsCount: props.length,
    });

    return scenario;
  }

  /**
   * 生成角色
   */
  private generateCharacters(request: CreationRequest, domainKnowledge: any): any[] {
    const npcRoles = domainKnowledge?.commonNPCRoles || [];
    const characters: any[] = [];
    
    log.info('[生成角色] 开始生成', { 
      domainHasNpcRoles: !!npcRoles.length,
      npcRolesCount: npcRoles.length,
    });

    // 添加NPC角色
    npcRoles.slice(0, 3).forEach((npc: any, index: number) => {
      const character = {
        id: `npc-${index + 1}`,
        name: npc.name,
        role: npc.role,
        personality: npc.personality,
        background: `${npc.name}是一个${npc.personality}的角色`,
        speakingStyle: npc.speakingStyle,
        stance: npc.role === 'stakeholder' ? 'neutral' : 'friendly',
        portrait: {
          description: `${npc.name}的立绘`,
        },
        portraitPrompt: `专业人物立绘，${npc.name}，${npc.personality}，职业装`,
        voice: {
          provider: 'coze',
          voiceId: 'default',
          speed: 1.0,
          pitch: 1.0,
        },
        position: { x: 70 - index * 20, y: 50 },
        zIndex: 10 - index,
      };
      characters.push(character);
      log.info('[生成角色] 角色生成完成', { 
        index: index + 1,
        id: character.id,
        name: character.name,
        role: character.role,
      });
    });

    // 如果没有NPC，添加默认NPC
    if (characters.length === 0) {
      log.warn('[生成角色] 领域知识中没有NPC角色，使用默认配置');
      characters.push({
        id: 'npc-1',
        name: '导师',
        role: 'mentor',
        personality: '专业、耐心、善于引导',
        background: '资深导师，擅长指导学员完成任务',
        speakingStyle: '亲切温和，善于鼓励',
        stance: 'friendly',
        portrait: {
          description: '导师立绘',
        },
        portraitPrompt: '专业导师立绘，温和亲切，职业装',
        voice: {
          provider: 'coze',
          voiceId: 'default',
          speed: 1.0,
          pitch: 1.0,
        },
        position: { x: 50, y: 50 },
        zIndex: 10,
      });
    }

    log.info('[生成角色] 所有角色生成完成', { count: characters.length });
    return characters;
  }

  /**
   * 生成任务
   */
  private generateTasks(request: CreationRequest, domainKnowledge: any): any[] {
    const commonTasks = domainKnowledge?.commonTasks || [];
    const evaluationDimensions = domainKnowledge?.evaluationDimensions || ['沟通能力', '问题解决', '专业素养'];
    const tasks: any[] = [];
    
    log.info('[生成任务] 开始生成', { 
      commonTasksCount: commonTasks.length,
      evaluationDimensions,
    });

    // 添加任务
    commonTasks.slice(0, 4).forEach((task: any, index: number) => {
      const taskObj = {
        id: `task-${index + 1}`,
        title: task.title,
        description: task.description,
        type: task.type || 'dialogue',
        status: index === 0 ? 'available' : 'locked',
        config: {
          type: task.type || 'dialogue',
        },
        requirements: [],
        successConditions: ['完成对话', '达成目标'],
        scoringDimensions: evaluationDimensions.map((dim: string, i: number) => ({
          name: dim,
          description: `评估学生的${dim}`,
          maxScore: 100 / evaluationDimensions.length,
          weight: 1 / evaluationDimensions.length,
        })),
        required: true,
      };
      tasks.push(taskObj);
      log.info('[生成任务] 任务生成完成', { 
        index: index + 1,
        id: taskObj.id,
        title: taskObj.title,
        type: taskObj.type,
      });
    });

    // 如果没有任务，添加默认任务
    if (tasks.length === 0) {
      log.warn('[生成任务] 领域知识中没有任务，使用默认配置');
      tasks.push({
        id: 'task-1',
        title: '完成任务',
        description: `作为${request.userRole || '学员'}，完成实训任务`,
        type: 'dialogue',
        status: 'available',
        config: { type: 'dialogue' },
        requirements: [],
        successConditions: ['完成对话'],
        scoringDimensions: evaluationDimensions.map((dim: string, i: number) => ({
          name: dim,
          description: `评估学生的${dim}`,
          maxScore: 100 / evaluationDimensions.length,
          weight: 1 / evaluationDimensions.length,
        })),
        required: true,
      });
    }

    log.info('[生成任务] 所有任务生成完成', { count: tasks.length });
    return tasks;
  }

  /**
   * 生成道具
   */
  private generateProps(request: CreationRequest, domainKnowledge: any): any[] {
    const props: any[] = [];
    
    log.info('[生成道具] 开始生成');

    // 添加一个默认道具
    props.push({
      id: 'prop-1',
      title: '工作手册',
      type: 'document',
      content: `# ${request.topic} 工作指南\n\n这是一份关于${request.topic}的工作指南和参考材料。`,
      defaultExpanded: false,
    });

    log.info('[生成道具] 所有道具生成完成', { count: props.length });
    return props;
  }

  /**
   * 发送进度事件
   */
  private emitProgress(step: string, message: string, percentage: number, details?: Record<string, any>) {
    log.info(`[进度] ${step}`, { message, percentage, ...details });
    if (this.onProgress) {
      this.onProgress({ step, message, percentage, details });
    }
  }
}

/**
 * 创建创作工作流实例
 */
export function createCreationWorkflow(
  customHeaders?: Record<string, any>,
  onProgress?: ProgressCallback
): TrainingCreationWorkflow {
  return new TrainingCreationWorkflow(customHeaders, onProgress);
}
