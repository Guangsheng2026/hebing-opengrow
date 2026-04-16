/**
 * 知识图谱引擎 V2 - 场景生成器
 * 
 * 从用户主题生成完整的知识图谱场景，包括：
 * 1. 知识点提取
 * 2. 工具定义（含能力边界）
 * 3. 角色能力边界
 * 4. 任务需求
 * 5. 场景验证
 */

import type {
  KnowledgeEntity,
  KnowledgeDomain,
  ToolDefinition,
  ToolCapabilityBoundary,
  CharacterCapabilityBoundary,
  CharacterRequest,
  TaskRequirements,
  SubTaskDefinition,
  TrainingScenarioDefinition,
  ScenarioGenerationRequest,
  ScenarioValidationResult,
} from './types';
import {
  KnowledgeService,
  ToolService,
  CharacterCapabilityService,
  TaskRequirementService,
  ScenarioService,
} from './knowledge-graph-service';

// ============================================================
// LLM 接口（需要集成实际的 LLM）
// ============================================================

interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface LLMResponse {
  content: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
  };
}

/**
 * LLM 服务接口（需要实际实现）
 */
async function callLLM(messages: LLMMessage[]): Promise<LLMResponse> {
  // TODO: 集成实际的 LLM 调用
  // 这里使用占位实现，实际应该调用 coze-coding-dev-sdk
  return {
    content: '',
  };
}

// ============================================================
// 场景生成器
// ============================================================

export class ScenarioGenerator {
  private knowledgeService: KnowledgeService;
  private toolService: ToolService;
  private characterService: CharacterCapabilityService;
  private taskService: TaskRequirementService;
  private scenarioService: ScenarioService;

  constructor() {
    this.knowledgeService = new KnowledgeService();
    this.toolService = new ToolService();
    this.characterService = new CharacterCapabilityService();
    this.taskService = new TaskRequirementService();
    this.scenarioService = new ScenarioService();
  }

  /**
   * 从主题生成完整场景
   */
  async generateFromTopic(request: ScenarioGenerationRequest): Promise<{
    scenario: TrainingScenarioDefinition;
    knowledge: KnowledgeEntity[];
    tools: ToolDefinition[];
    characters: CharacterCapabilityBoundary[];
    tasks: TaskRequirements[];
    validation: ScenarioValidationResult;
  }> {
    console.log(`[ScenarioGenerator] 开始生成场景: ${request.topic}`);

    // Step 1: 提取知识点
    const { domain, knowledge } = await this.extractKnowledge(request);

    // Step 2: 生成工具定义
    const tools = await this.generateTools(request, knowledge);

    // Step 3: 生成角色能力边界
    const characters = await this.generateCharacterCapabilities(request, knowledge, tools);

    // Step 4: 生成任务需求
    const tasks = await this.generateTaskRequirements(request, knowledge, tools);

    // Step 5: 创建场景
    const scenario = await this.createScenario(request, domain, knowledge, tools, characters, tasks);

    // Step 6: 验证场景
    const validation = await this.scenarioService.validateScenario(scenario.id);

    console.log(`[ScenarioGenerator] 场景生成完成，验证结果: ${validation.isValid ? '有效' : '无效'}`);

    return {
      scenario,
      knowledge,
      tools,
      characters,
      tasks,
      validation,
    };
  }

  // ============================================================
  // Step 1: 提取知识点
  // ============================================================

  private async extractKnowledge(request: ScenarioGenerationRequest): Promise<{
    domain: KnowledgeDomain;
    knowledge: KnowledgeEntity[];
  }> {
    const prompt = this.buildKnowledgeExtractionPrompt(request);
    
    const response = await callLLM([
      { role: 'system', content: KNOWLEDGE_EXTRACTION_SYSTEM_PROMPT },
      { role: 'user', content: prompt },
    ]);

    const result = this.parseKnowledgeExtraction(response.content);

    // 创建领域
    const domain = await this.knowledgeService.createDomain({
      name: result.domainName,
      description: result.domainDescription,
      knowledgeIds: [],
    });

    // 创建知识点
    const knowledge: KnowledgeEntity[] = [];
    for (const entity of result.entities) {
      const created = await this.knowledgeService.createEntity({
        name: entity.name,
        type: entity.type as any,
        description: entity.description,
        domainId: domain.id,
        difficulty: entity.difficulty as 1 | 2 | 3 | 4 | 5,
        importance: entity.importance as 1 | 2 | 3 | 4 | 5,
        prerequisites: [],
        tags: entity.tags,
      });
      knowledge.push(created);
    }

    // 创建知识关系（前置关系）
    for (const relation of result.relations) {
      const source = knowledge.find(k => k.name === relation.source);
      const target = knowledge.find(k => k.name === relation.target);
      
      if (source && target) {
        await this.knowledgeService.createRelation({
          sourceId: source.id,
          targetId: target.id,
          type: relation.type as any,
          weight: 1.0,
          description: relation.description,
        });
      }
    }

    return { domain, knowledge };
  }

  private buildKnowledgeExtractionPrompt(request: ScenarioGenerationRequest): string {
    return `
请分析以下实训主题，提取相关的知识点。

主题：${request.topic}
${request.description ? `描述：${request.description}` : ''}

${request.constraints?.domainIds?.length ? `限制领域：${request.constraints.domainIds.join(', ')}` : ''}

请按照以下 JSON 格式输出：
{
  "domainName": "领域名称",
  "domainDescription": "领域描述",
  "entities": [
    {
      "name": "知识点名称",
      "type": "concept|principle|method|fact|rule",
      "description": "知识点描述",
      "difficulty": 1-5,
      "importance": 1-5,
      "tags": ["标签1", "标签2"]
    }
  ],
  "relations": [
    {
      "source": "源知识点名称",
      "target": "目标知识点名称",
      "type": "prerequisite|contains|related|applies|derives",
      "description": "关系描述"
    }
  ]
}

要求：
1. 知识点要有合理的层级关系
2. 标注前置知识关系
3. 难度和重要性要合理
4. 标签要准确
`;
  }

  private parseKnowledgeExtraction(content: string): {
    domainName: string;
    domainDescription: string;
    entities: Array<{
      name: string;
      type: string;
      description: string;
      difficulty: number;
      importance: number;
      tags: string[];
    }>;
    relations: Array<{
      source: string;
      target: string;
      type: string;
      description?: string;
    }>;
  } {
    try {
      // 提取 JSON 部分
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    } catch (e) {
      console.error('[parseKnowledgeExtraction] 解析失败:', e);
    }

    // 返回默认结构
    return {
      domainName: '未知领域',
      domainDescription: '',
      entities: [],
      relations: [],
    };
  }

  // ============================================================
  // Step 2: 生成工具定义
  // ============================================================

  private async generateTools(
    request: ScenarioGenerationRequest,
    knowledge: KnowledgeEntity[]
  ): Promise<ToolDefinition[]> {
    const prompt = this.buildToolGenerationPrompt(request, knowledge);

    const response = await callLLM([
      { role: 'system', content: TOOL_GENERATION_SYSTEM_PROMPT },
      { role: 'user', content: prompt },
    ]);

    const result = this.parseToolGeneration(response.content);

    const tools: ToolDefinition[] = [];
    for (const tool of result.tools) {
      const created = await this.toolService.createTool({
        name: tool.name,
        type: tool.type as any,
        description: tool.description,
        capabilities: tool.capabilities,
        prerequisites: tool.prerequisites.map((p: any) => ({
          ...p,
          type: p.type as 'knowledge' | 'data' | 'tool' | 'permission',
        })),
        outputs: tool.outputs,
        relatedKnowledge: tool.relatedKnowledge,
        relatedSkills: tool.relatedSkills,
      });
      tools.push(created);
    }

    return tools;
  }

  private buildToolGenerationPrompt(
    request: ScenarioGenerationRequest,
    knowledge: KnowledgeEntity[]
  ): string {
    const knowledgeNames = knowledge.map(k => k.name).join('、');

    return `
请根据以下实训主题和知识点，设计学生在实训中可用的工具。

主题：${request.topic}
知识点：${knowledgeNames}

${request.constraints?.toolIds?.length ? `限制工具：${request.constraints.toolIds.join(', ')}` : ''}

请按照以下 JSON 格式输出：
{
  "tools": [
    {
      "name": "工具名称",
      "type": "reference|manipulation|communication|analysis|creation",
      "description": "工具描述",
      "capabilities": {
        "canDo": ["能做的事情1", "能做的事情2"],
        "cannotDo": ["不能做的事情1", "不能做的事情2"]
      },
      "prerequisites": [
        {"type": "data|permission|knowledge|tool", "description": "使用前提"}
      ],
      "outputs": ["输出内容1", "输出内容2"],
      "relatedKnowledge": ["关联知识点名称"],
      "relatedSkills": ["关联技能名称"]
    }
  ]
}

要求：
1. 工具必须支持实训任务的完成
2. 能力边界要明确（能做什么/不能做什么）
3. 每个工具要有合理的使用前提
4. 中国化背景（除非明确指定国家）
`;
  }

  private parseToolGeneration(content: string): {
    tools: Array<{
      name: string;
      type: string;
      description: string;
      capabilities: ToolCapabilityBoundary;
      prerequisites: Array<{ type: string; description: string }>;
      outputs: string[];
      relatedKnowledge: string[];
      relatedSkills: string[];
    }>;
  } {
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    } catch (e) {
      console.error('[parseToolGeneration] 解析失败:', e);
    }

    return { tools: [] };
  }

  // ============================================================
  // Step 3: 生成角色能力边界
  // ============================================================

  private async generateCharacterCapabilities(
    request: ScenarioGenerationRequest,
    knowledge: KnowledgeEntity[],
    tools: ToolDefinition[]
  ): Promise<CharacterCapabilityBoundary[]> {
    const prompt = this.buildCharacterGenerationPrompt(request, knowledge, tools);

    const response = await callLLM([
      { role: 'system', content: CHARACTER_GENERATION_SYSTEM_PROMPT },
      { role: 'user', content: prompt },
    ]);

    const result = this.parseCharacterGeneration(response.content);

    const characters: CharacterCapabilityBoundary[] = [];
    for (const char of result.characters) {
      // 构建可提出的请求（关键：验证学生是否有对应工具）
      const canRequest: CharacterRequest[] = char.canRequest.map((req, index) => {
        const requiresTool = tools.find(t => t.name === req.requiresToolName);
        return {
          id: `req-${index}`,
          description: req.description,
          requiresStudentTool: requiresTool?.id || '',
          requiresStudentSkill: req.requiresSkillName,
          isValid: !!requiresTool, // 暂时标记为有效，实际验证在场景创建后
        };
      });

      const created = await this.characterService.createCapabilityBoundary({
        characterId: char.characterId,
        characterName: char.characterName,
        characterRole: char.characterRole as any,
        expertiseAreas: char.expertiseAreas.map(name => 
          knowledge.find(k => k.name === name)?.id || ''
        ).filter(Boolean),
        availableTools: char.availableTools.map(name =>
          tools.find(t => t.name === name)?.id || ''
        ).filter(Boolean),
        canRequest,
        canProvide: char.canProvide,
        personality: char.personality,
        background: char.background,
      });
      characters.push(created);
    }

    return characters;
  }

  private buildCharacterGenerationPrompt(
    request: ScenarioGenerationRequest,
    knowledge: KnowledgeEntity[],
    tools: ToolDefinition[]
  ): string {
    const knowledgeNames = knowledge.map(k => k.name).join('、');
    const toolNames = tools.map(t => t.name).join('、');

    return `
请根据以下实训主题、知识点和工具，设计实训场景中的角色。

主题：${request.topic}
知识点：${knowledgeNames}
可用工具：${toolNames}

${request.options?.characterCount ? `角色数量：${request.options.characterCount}` : ''}

请按照以下 JSON 格式输出：
{
  "characters": [
    {
      "characterId": "唯一标识",
      "characterName": "角色姓名",
      "characterRole": "mentor|supervisor|colleague|stakeholder|expert|assistant",
      "expertiseAreas": ["专业领域1", "专业领域2"],
      "availableTools": ["可用的工具名称"],
      "canRequest": [
        {
          "description": "可以提出的要求描述",
          "requiresToolName": "学生需要的工具名称",
          "requiresSkillName": "学生需要的技能名称（可选）"
        }
      ],
      "canProvide": ["能提供的帮助1", "能提供的帮助2"],
      "personality": "性格描述",
      "background": "背景故事"
    }
  ]
}

【关键要求】：
1. 角色只能提出学生有对应工具能完成的请求
2. 例如：要求退款 → 学生需要有支付系统工具
3. 例如：要求修改代码 → 学生需要有代码编辑器工具
4. 如果学生没有对应工具，角色不能提出该请求
5. 中国化角色（除非明确指定国家）
`;
  }

  private parseCharacterGeneration(content: string): {
    characters: Array<{
      characterId: string;
      characterName: string;
      characterRole: string;
      expertiseAreas: string[];
      availableTools: string[];
      canRequest: Array<{
        description: string;
        requiresToolName: string;
        requiresSkillName?: string;
      }>;
      canProvide: string[];
      personality?: string;
      background?: string;
    }>;
  } {
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    } catch (e) {
      console.error('[parseCharacterGeneration] 解析失败:', e);
    }

    return { characters: [] };
  }

  // ============================================================
  // Step 4: 生成任务需求
  // ============================================================

  private async generateTaskRequirements(
    request: ScenarioGenerationRequest,
    knowledge: KnowledgeEntity[],
    tools: ToolDefinition[]
  ): Promise<TaskRequirements[]> {
    const prompt = this.buildTaskGenerationPrompt(request, knowledge, tools);

    const response = await callLLM([
      { role: 'system', content: TASK_GENERATION_SYSTEM_PROMPT },
      { role: 'user', content: prompt },
    ]);

    const result = this.parseTaskGeneration(response.content);

    const tasks: TaskRequirements[] = [];
    for (const task of result.tasks) {
      const subTasks: SubTaskDefinition[] = task.subTasks.map((sub, index) => ({
        id: `sub-${index}`,
        name: sub.name,
        description: sub.description,
        requiredTools: sub.requiredToolNames.map(name =>
          tools.find(t => t.name === name)?.id || ''
        ).filter(Boolean),
        requiredSkills: sub.requiredSkillNames,
        requiredKnowledge: sub.requiredKnowledgeNames.map(name =>
          knowledge.find(k => k.name === name)?.id || ''
        ).filter(Boolean),
        estimatedTime: sub.estimatedTime,
        completionCriteria: sub.completionCriteria,
      }));

      const created = await this.taskService.createTaskRequirements({
        taskId: task.taskId,
        requiredKnowledge: task.requiredKnowledgeNames.map(name =>
          knowledge.find(k => k.name === name)?.id || ''
        ).filter(Boolean),
        requiredSkills: task.requiredSkillNames,
        requiredTools: task.requiredToolNames.map(name =>
          tools.find(t => t.name === name)?.id || ''
        ).filter(Boolean),
        optionalTools: task.optionalToolNames.map(name =>
          tools.find(t => t.name === name)?.id || ''
        ).filter(Boolean),
        subTasks,
        obstacles: task.obstacles,
        dependsOn: task.dependsOn,
      });
      tasks.push(created);
    }

    return tasks;
  }

  private buildTaskGenerationPrompt(
    request: ScenarioGenerationRequest,
    knowledge: KnowledgeEntity[],
    tools: ToolDefinition[]
  ): string {
    const knowledgeNames = knowledge.map(k => k.name).join('、');
    const toolNames = tools.map(t => `${t.name}(${t.capabilities.canDo.join('/')})`).join('、');

    return `
请根据以下实训主题、知识点和工具，设计实训任务。

主题：${request.topic}
知识点：${knowledgeNames}
可用工具：${toolNames}

${request.options?.taskCount ? `任务数量：${request.options.taskCount}` : ''}

请按照以下 JSON 格式输出：
{
  "tasks": [
    {
      "taskId": "task-001",
      "requiredKnowledgeNames": ["需要的知识点名称"],
      "requiredSkillNames": ["需要的技能名称"],
      "requiredToolNames": ["必需的工具名称"],
      "optionalToolNames": ["可选的工具名称"],
      "subTasks": [
        {
          "name": "子任务名称",
          "description": "子任务描述",
          "requiredToolNames": ["工具名称"],
          "requiredSkillNames": ["技能名称"],
          "requiredKnowledgeNames": ["知识点名称"],
          "estimatedTime": 15,
          "completionCriteria": ["完成条件"]
        }
      ],
      "obstacles": [
        {
          "id": "obs-001",
          "description": "可能的阻碍",
          "missingTool": "缺少的工具",
          "suggestedWorkaround": "建议的绕过方式"
        }
      ],
      "dependsOn": ["依赖的任务ID"]
    }
  ]
}

【关键要求】：
1. 任务必须有必需的工具支撑
2. 子任务要细化到可执行的粒度
3. 标注可能的阻碍因素
4. 如果任务无法完成（缺少工具），要明确标注
`;
  }

  private parseTaskGeneration(content: string): {
    tasks: Array<{
      taskId: string;
      requiredKnowledgeNames: string[];
      requiredSkillNames: string[];
      requiredToolNames: string[];
      optionalToolNames: string[];
      subTasks: Array<{
        name: string;
        description: string;
        requiredToolNames: string[];
        requiredSkillNames: string[];
        requiredKnowledgeNames: string[];
        estimatedTime?: number;
        completionCriteria: string[];
      }>;
      obstacles: Array<{
        id: string;
        description: string;
        missingTool?: string;
        suggestedWorkaround?: string;
      }>;
      dependsOn: string[];
    }>;
  } {
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    } catch (e) {
      console.error('[parseTaskGeneration] 解析失败:', e);
    }

    return { tasks: [] };
  }

  // ============================================================
  // Step 5: 创建场景
  // ============================================================

  private async createScenario(
    request: ScenarioGenerationRequest,
    domain: KnowledgeDomain,
    knowledge: KnowledgeEntity[],
    tools: ToolDefinition[],
    characters: CharacterCapabilityBoundary[],
    tasks: TaskRequirements[]
  ): Promise<TrainingScenarioDefinition> {
    // 获取默认评价维度
    const evaluationDimensions = [
      'dim-professional-knowledge',
      'dim-problem-analysis',
      'dim-professionalism',
      'dim-tool-usage',
      'dim-teamwork',
    ];

    const scenario = await this.scenarioService.createScenario({
      title: request.topic,
      description: request.description || '',
      scenarioType: this.inferScenarioType(request.topic),
      domainIds: [domain.id],
      knowledgeSlice: knowledge.map(k => k.id),
      availableTools: tools.map(t => t.id),
      characters: characters.map(c => c.id),
      tasks: tasks.map(t => t.id),
      evaluationDimensions,
      config: {
        difficulty: request.constraints?.difficulty || 3,
        duration: request.constraints?.duration || 60,
        passingScore: 60,
      },
    });

    return scenario;
  }

  private inferScenarioType(topic: string): string {
    // 简单的类型推断
    if (topic.includes('开发') || topic.includes('编程') || topic.includes('代码')) {
      return '软件开发';
    }
    if (topic.includes('客服') || topic.includes('客户') || topic.includes('服务')) {
      return '客户服务';
    }
    if (topic.includes('项目') || topic.includes('管理')) {
      return '项目管理';
    }
    return '综合实训';
  }
}

// ============================================================
// System Prompts
// ============================================================

const KNOWLEDGE_EXTRACTION_SYSTEM_PROMPT = `
你是一位资深的教育专家，擅长分析学科知识体系。

你的任务是从给定的实训主题中提取相关的知识点，包括：
1. 领域定义
2. 知识点及其关系
3. 难度和重要性评估

要求：
- 知识点要有合理的层级关系
- 标注前置知识关系
- 难度和重要性要合理（1-5）
- 标签要准确
`;

const TOOL_GENERATION_SYSTEM_PROMPT = `
你是一位资深的产品设计师，擅长设计工具和系统。

你的任务是根据实训主题和知识点，设计学生在实训中可用的工具。

【核心要求】：
1. 每个工具必须有明确的"能力边界"（能做什么/不能做什么）
2. 工具必须支持实训任务的完成
3. 使用前提要合理
4. 输出要明确

【工具类型】：
- reference: 参考类工具（文档查看器、知识库）
- manipulation: 操作类工具（代码编辑器、支付系统）
- communication: 通信类工具（邮件、聊天工具）
- analysis: 分析类工具（日志分析器、数据面板）
- creation: 创建类工具（文档编辑器、设计工具）
`;

const CHARACTER_GENERATION_SYSTEM_PROMPT = `
你是一位资深的教学设计师，擅长设计角色扮演场景。

你的任务是根据实训主题，设计场景中的角色。

【核心要求 - 最重要】：
角色只能提出学生有对应工具能完成的请求！

例如：
- 如果学生没有"支付系统"工具，客户角色不能要求学生处理退款
- 如果学生没有"代码编辑器"工具，导师角色不能要求学生修改代码

这是场景合理性的关键！

【角色类型】：
- mentor: 导师
- supervisor: 上级
- colleague: 同事
- stakeholder: 利益相关者（客户、用户等）
- expert: 专家
- assistant: 助手
`;

const TASK_GENERATION_SYSTEM_PROMPT = `
你是一位资深的教学设计师，擅长设计实训任务。

你的任务是根据实训主题和工具，设计学生需要完成的任务。

【核心要求】：
1. 任务必须有必需的工具支撑
2. 如果缺少必需工具，任务无法完成，要明确标注
3. 子任务要细化到可执行的粒度
4. 标注可能的阻碍因素

【任务设计原则】：
- 知识点覆盖
- 技能训练
- 工具使用
- 逻辑递进
`;

// ============================================================
// 导出
// ============================================================

export const scenarioGenerator = new ScenarioGenerator();
