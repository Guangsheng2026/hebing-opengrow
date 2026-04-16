/**
 * ⚠️ [已废弃] 实训场景生成服务
 * 
 * 本文件已废弃，请使用 rgc-scenario-generator.ts 替代。
 * 
 * 废弃原因：
 * 1. 不生成任务内涵数据（positioning/objective/motivation 等）
 * 2. 不自动分配工具到任务
 * 3. 角色数据不完整，缺少 gender、age 等必要字段
 * 
 * 新流程：
 * - 使用 rgcScenarioGenerator.generate() 生成完整场景
 * - 使用 transformCharacters() 转换角色数据
 * 
 * @deprecated 请使用 lib/training/rgc-scenario-generator.ts
 */

/**
 * 实训场景生成服务（已废弃）
 * 
 * 使用LLM生成完整的实训场景：
 * - 角色设定（人设、性格、背景、说话风格）
 * - 任务设计（多阶段任务）
 * - 工具配置（动态生成，能力驱动）
 * - 评价标准（多维度评分）
 * - 场景背景描述
 */

import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { getQuickModelId } from '@/lib/server/model-config-service';
import { getCapabilityPrompt } from './tool-capabilities';
import type { TrainingToolOutline, ToolCapability, ToolTriggerType } from './types';

/**
 * 生成请求参数
 */
import type { FactList } from './types';

export interface ScenarioGenerateRequest {
  topic: string;           // 场景主题
  scenarioType: string;    // 场景类型标识（用于内部分类，不影响生成）
  scenarioTypeDescription?: string;  // 场景类型描述（用户自由输入，影响生成）
  userRole: string;        // 学生角色
  difficulty: string;      // 难度
  learningObjectives?: string[]; // 学习目标（可选）
  duration?: number;       // 预计时长（可选）
  knowledgeContext?: string; // 知识库上下文（可选）
  
  // ⭐ R/G/C 元维度配置（必填，强制使用）
  rgcConfig?: {
    /** 立场关系 R1-R4 */
    rCode: string;
    /** 核心目标 G1-G5（最多2个） */
    gCodes: string[];
    /** 规则约束 C1-C3 */
    cCode: string;
    /** 专业标签 */
    majorTag?: string;
    /** 布鲁姆认知层次 */
    cognitiveLevel?: string;
  };
  
  // ⭐ 基本事实清单（用于 NPC 知识边界）
  factList?: Partial<FactList>;
}

/**
 * 生成的角色
 */
export interface GeneratedCharacter {
  id: string;
  name: string;
  role: 'evaluator' | 'collaborator' | 'stakeholder' | 'expert' | 'mentor' | 'opponent';
  roleName: string;
  personality: string;
  background: string;
  speakingStyle: string;
  stance: string;
  knowledgeConfig?: {
    domains: string[];
    specificKnowledge: Record<string, any>;
  };
  portraitPrompt: string;
  // ⭐ 角色性别（必须字段，用于TTS音色匹配）
  gender: 'male' | 'female';
  // 可选字段
  voice?: {
    provider: string;
    voiceId: string;
    speed?: number;
    pitch?: number;
  };
  taskDescription?: string;
  // 位置信息
  position?: {
    x: number; // 0-100
    y: number; // 0-100
  };
  zIndex?: number;
}

/**
 * 生成的任务
 */
export interface GeneratedTask {
  id: string;
  title: string;
  description: string;
  type: 'dialogue' | 'analysis' | 'choice' | 'operation';
  requirements: string[];
  location: {
    name: string;
    description: string;
  };
  successConditions: string[];
  scoringDimensions: Array<{
    name: string;
    description: string;
    maxScore: number;
    weight: number;
  }>;
  estimatedMinutes: number;
}

/**
 * 生成的工具大纲
 */
export interface GeneratedToolOutline {
  capability: ToolCapability;
  title: string;
  description: string;
  triggerCondition: {
    taskPhase: number;
    triggerType: ToolTriggerType;
    eventDescription: string;
  };
  renderHint: string;
}

/**
 * 生成的场景背景
 */
export interface GeneratedBackground {
  name: string;
  description: string;
  atmosphere: 'professional' | 'casual' | 'tense' | 'warm';
  imagePrompt: string;
  interactiveElements: Array<{
    id: string;
    type: string;
    name: string;
    description: string;
  }>;
}

/**
 * 生成的完整场景
 */
export interface GeneratedScenario {
  title: string;
  description: string;
  background: GeneratedBackground;
  characters: GeneratedCharacter[];
  tasks: GeneratedTask[];
  tools: GeneratedToolOutline[];
  evaluationCriteria: {
    passingScore: number;
    dimensions: Array<{
      name: string;
      description: string;
      weight: number;
    }>;
  };
}

/**
 * 场景生成器
 */
export class ScenarioGenerator {
  private llmClient: LLMClient;

  constructor(customHeaders?: Record<string, string>) {
    const config = new Config();
    this.llmClient = new LLMClient(config, customHeaders);
  }

  /**
   * 生成完整场景
   */
  async generateScenario(request: ScenarioGenerateRequest): Promise<GeneratedScenario> {
    const prompt = this.buildGenerationPrompt(request);

    const messages = [
      { role: 'system' as const, content: prompt },
      { role: 'user' as const, content: '请生成实训场景配置' },
    ];

    try {
      const response = await this.llmClient.invoke(messages, {
        model: await getQuickModelId('llm'),
        temperature: 0.8,
      });

      return this.parseScenarioResponse(response.content, request);
    } catch (error) {
      console.error('场景生成失败:', error);
      // 返回基于模板的默认场景
      return this.generateDefaultScenario(request);
    }
  }

  /**
   * 构建生成提示词
   */
  private buildGenerationPrompt(request: ScenarioGenerateRequest): string {
    // 难度描述
    const difficultySettings: Record<string, string> = {
      easy: '简单难度：单一任务，明确路径，友好氛围',
      medium: '中等难度：多任务，需要权衡，专业氛围',
      hard: '困难难度：复杂情境，综合能力，高压氛围',
    };

    // 使用用户输入的场景类型描述，如果没有则使用主题本身
    const scenarioTypeDesc = request.scenarioTypeDescription || request.topic;
    
    // 获取工具能力描述
    const toolCapabilityPrompt = getCapabilityPrompt();

    // 判断是否为自由输入模式（用户只提供了描述，没有具体字段）
    const isFreeInputMode = !request.learningObjectives?.length && 
                            request.userRole === '学员' && 
                            scenarioTypeDesc !== request.topic;

    return `你是一位专业的实训场景设计师。请根据以下需求设计一个完整的沉浸式实训场景。

## 用户需求描述
${scenarioTypeDesc}

## 需求分析要求
请先分析用户的需求描述，推理出以下信息：
1. **场景主题**：提炼核心主题（一句话概括）
2. **场景类型**：判断属于哪种场景（如：客户服务、医疗问诊、法律咨询、团队协作、商务谈判等）
3. **学生角色**：学生在场景中扮演什么角色
4. **难度等级**：根据场景复杂度判断（简单/中等/困难）
5. **学习目标**：学生通过这个场景能学到什么

## 参考设置（用户可覆盖）
- 学生角色：${request.userRole}
- 难度：${difficultySettings[request.difficulty]}
- 预计时长：${request.duration || 30}分钟
- 学习目标：${(request.learningObjectives || []).join('、') || '（请根据需求推理）'}

${request.knowledgeContext ? `
## 📖 知识库参考资料（优先参考）

以下是与你正在设计的实训场景相关的知识库内容，请优先参考这些内容进行设计，确保场景内容准确、权威：

${request.knowledgeContext}

**注意事项**：
- 以上内容来自知识库，可以作为参考，但不要直接复制
- 需要根据场景特点和学习目标进行重新组织和编排
- 如果知识库内容与场景主题相关，要重点体现
- 场景中的专业知识要尽量与知识库内容保持一致
` : ''}

${request.rgcConfig ? `
## ⭐ R/G/C 元维度约束（强制遵循）

**立场关系 (R)**: ${request.rgcConfig.rCode}
${this.getRelationDescription(request.rgcConfig.rCode)}

**核心目标 (G)**: ${(request.rgcConfig.gCodes || []).map(g => `${g}：${this.getGoalDescription(g)}`).join(' | ')}

**规则约束 (C)**: ${request.rgcConfig.cCode}
${this.getConstraintDescription(request.rgcConfig.cCode)}

${request.rgcConfig.cognitiveLevel ? `**认知层次**: ${request.rgcConfig.cognitiveLevel}（任务设计必须匹配此认知层次）` : ''}
${request.rgcConfig.majorTag ? `**专业领域**: ${request.rgcConfig.majorTag}` : ''}

${request.factList ? `
## ⭐ 基本事实清单（必须遵循）

**场景基础事实**：
${request.factList.sceneBase ? `
- 场景背景：${request.factList.sceneBase.background || '待补充'}
- 场景时间：${request.factList.sceneBase.time || '待补充'}
- 场景地点：${request.factList.sceneBase.location || '待补充'}
- 场景目的：${request.factList.sceneBase.purpose || '待补充'}
- 核心事件：${request.factList.sceneBase.coreEvent || '待补充'}
` : '无场景基础事实'}

**角色专属事实**（每个角色只能知道自己领域的事实）：
${request.factList.roleFacts && request.factList.roleFacts.length > 0 ? request.factList.roleFacts.map(rf => `
【${rf.characterName}】(${rf.roleName})
- 核心诉求：${rf.coreDemand || '待补充'}
- 已知信息：${(rf.knownInfo || []).join('、') || '暂无'}
- 未知信息：${(rf.unknownInfo || []).join('、') || '暂无'}
- 自身利益：${rf.selfInterest || '待补充'}
`).join('\n') : '无角色专属事实'}

**互动边界规则**：
${request.factList.interactionBoundary ? `
禁止内容：${(request.factList.interactionBoundary.forbiddenContent || []).join('；') || '暂无'}
行为底线：${(request.factList.interactionBoundary.bottomLines || []).join('；') || '暂无'}
互动规则：${(request.factList.interactionBoundary.interactionRules || []).join('；') || '暂无'}
延展边界：${request.factList.interactionBoundary.extendBoundary || '暂无'}
` : '无互动边界规则'}

**核心信息（必须传达）**：
${request.factList.coreInfo ? `
专业知识：${(request.factList.coreInfo.professionalKnowledge || []).join('；') || '暂无'}
关键数据：${Object.entries(request.factList.coreInfo.keyData || {}).map(([k, v]) => `${k}: ${v}`).join('；') || '暂无'}
` : '无核心信息'}

**延展规则**：
${request.factList.extendRules ? `
延展范围：${request.factList.extendRules.extendRange || '暂无'}
延展依据：${request.factList.extendRules.extendBasis || '暂无'}
校验标准：${request.factList.extendRules.checkStandard || '暂无'}
` : '无延展规则'}
` : ''}
` : ''}
${toolCapabilityPrompt}

## 输出要求

请严格按照以下JSON格式输出完整的场景配置：

\`\`\`json
{
  "title": "场景标题",
  "description": "场景背景描述（100-200字）",
  "background": {
    "name": "地点名称",
    "description": "地点描述",
    "atmosphere": "professional",
    "imagePrompt": "用于AI生成背景图的英文提示词",
    "interactiveElements": [
      {"id": "elem-1", "type": "screen", "name": "元素名称", "description": "元素描述"}
    ]
  },
  "characters": [
    {
      "id": "npc-1",
      "name": "角色姓名",
      "role": "stakeholder",
      "roleName": "角色身份（如：客户、合作方）",
      "personality": "性格特点描述",
      "background": "角色背景故事",
      "speakingStyle": "说话风格特点",
      "stance": "立场倾向",
      "portraitPrompt": "用于AI生成角色立绘的英文提示词",
      "gender": "male" // ⭐ 角色性别（必须）：male 或 female，用于TTS音色匹配
    }
  ],
  "tasks": [
    {
      "id": "task-1",
      "title": "任务标题",
      "description": "任务描述",
      "type": "dialogue",
      "requirements": ["要求1", "要求2"],
      "location": {"name": "地点", "description": "描述"},
      "successConditions": ["成功条件1", "成功条件2"],
      "scoringDimensions": [
        {"name": "评分维度", "description": "维度说明", "maxScore": 25, "weight": 0.25}
      ],
      "estimatedMinutes": 10
    }
  ],
  "tools": [
    {
      "capability": "reference",
      "title": "工具名称",
      "description": "工具用途描述",
      "triggerCondition": {
        "taskPhase": 1,
        "triggerType": "auto",
        "eventDescription": "什么时候应该展示这个工具"
      },
      "renderHint": "描述这个工具应该如何呈现，包含哪些内容"
    }
  ],
  "evaluationCriteria": {
    "passingScore": 60,
    "dimensions": [
      {"name": "维度名称", "description": "维度说明", "weight": 0.3}
    ]
  }
}
\`\`\`

## 设计原则

1. **角色设计**：
   - 每个角色要有鲜明的性格和说话风格
   - 角色之间要有互动关系和潜在冲突
   - 至少包含一个对话角色（如客户、合作方）
   - 角色设定要符合场景类型"${scenarioTypeDesc}"的特点
   - ⭐ **必须为每个角色指定 gender 字段（male/female）**，用于TTS音色匹配
   - 同一场景中不同角色应尽量选择不同性别，以支持TTS多样化

2. **任务设计**：
   - 任务要有递进性，从简单到复杂
   - 每个任务都要有明确的成功条件
   - 任务类型要多样化（对话、分析、选择等）
   - 任务要贴合场景主题"${request.topic}"

3. **工具设计（必须生成，重要！）**：
   - **必须为场景生成至少1-2个工具**，这是强制要求！
   - 根据任务需求选择合适的工具能力类型
   - 每个阶段提供1-2个工具，不要过多
   - 工具要服务于任务，帮助学生完成任务
   - 触发条件要合理：auto（自动展示）、manual（学生手动使用）、on_event（NPC对话触发）
   - renderHint 要详细描述工具应该包含的内容和交互方式

4. **评分设计**：
   - 评分维度要覆盖关键能力
   - 权重总和为1
   - 每个维度满分合理分配

5. **图片提示词设计（重要）**：
   - imagePrompt（场景背景）：描述中国风格的场景，如"modern Chinese office interior"、"Chinese hospital hallway"等
   - portraitPrompt（角色立绘）：**只描述人物外貌特征**，如"Chinese woman in her 30s, professional attire"、"Chinese businessman in formal suit"等
   - portraitPrompt **禁止包含**：场景、环境、背景、地点、道具等任何非人物元素
   - portraitPrompt 正确示例："Chinese woman in her 30s, black hair, professional suit, friendly expression"
   - portraitPrompt 错误示例："Chinese woman standing in故宫 entrance with ticket machine in background" ❌
   - 除非用户明确指定了其他国家，否则所有场景和人物默认为中国风格

请直接输出JSON，不要添加任何解释。`;
  }

  /**
   * 解析场景响应
   */
  private parseScenarioResponse(content: string, request: ScenarioGenerateRequest): GeneratedScenario {
    try {
      // 提取JSON
      const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) || content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('无法解析场景响应');
      }

      const jsonStr = jsonMatch[1] || jsonMatch[0];
      const data = JSON.parse(jsonStr);

      // 验证并补充必要字段
      return {
        title: data.title || request.topic,
        description: data.description || '',
        background: {
          ...data.background,
          atmosphere: data.background?.atmosphere || 'professional',
          imagePrompt: data.background?.imagePrompt || `professional ${request.scenarioType} environment`,
        },
        characters: (data.characters || []).map((char: any, index: number) => ({
          ...char,
          id: char.id || `npc-${index + 1}`,
          role: this.validateRole(char.role),
          portraitPrompt: char.portraitPrompt || `portrait of ${char.name}, professional attire`,
          // ⭐ 验证并补充 gender 字段（必须）
          gender: this.validateGender(char.gender, char.name, char.role),
          // 添加 position 和 zIndex 默认值
          position: char.position || { x: 70 - index * 25, y: 50 },
          zIndex: char.zIndex ?? (10 - index),
        })),
        tasks: (data.tasks || []).map((task: any, index: number) => ({
          ...task,
          id: task.id || `task-${index + 1}`,
          type: task.type || 'dialogue',
          requirements: task.requirements || [],
          successConditions: task.successConditions || ['完成对话'],
          scoringDimensions: task.scoringDimensions || this.getDefaultScoringDimensions(),
          estimatedMinutes: task.estimatedMinutes || Math.floor((request.duration || 30) / (data.tasks?.length || 2)),
        })),
        tools: this.ensureTools(data.tools, request),
        evaluationCriteria: data.evaluationCriteria || {
          passingScore: 60,
          dimensions: this.getDefaultEvaluationDimensions(),
        },
      };
    } catch (error) {
      console.error('解析场景响应失败:', error);
      return this.generateDefaultScenario(request);
    }
  }

  /**
   * 处理工具列表
   * 仅映射已有工具，不生成默认工具（避免与主题无关的内容）
   */
  private ensureTools(tools: any[] | undefined, _request: ScenarioGenerateRequest): GeneratedToolOutline[] {
    if (!tools || tools.length === 0) {
      return [];
    }
    
    return tools.map((tool: any, index: number) => ({
      capability: tool.capability || 'reference',
      title: tool.title || `工具 ${index + 1}`,
      description: tool.description || '',
      triggerCondition: tool.triggerCondition || {
        taskPhase: 1,
        triggerType: 'auto' as const,
        eventDescription: '任务开始时自动展示',
      },
      renderHint: tool.renderHint || '',
    }));
  }

  /**
   * 验证角色类型
   */
  private validateRole(role: string): GeneratedCharacter['role'] {
    const validRoles = ['evaluator', 'collaborator', 'stakeholder', 'expert', 'mentor', 'opponent'];
    return validRoles.includes(role) ? role as GeneratedCharacter['role'] : 'stakeholder';
  }

  /**
   * ⭐ 获取角色性别
   * 优先级：1. 明确指定的 gender  2. 根据角色类型写死默认值
   */
  private validateGender(
    gender: string | undefined, 
    _name: string, 
    role: string
  ): 'male' | 'female' {
    // 1. 如果明确指定了 gender
    if (gender === 'male' || gender === 'female') {
      return gender;
    }

    // 2. 根据角色类型程序写死默认值
    // mentor/evaluator/expert → 男声；collaborator → 女声；其他默认男声
    if (role === 'collaborator') {
      return 'female';
    }

    // 3. 默认男声
    return 'male';
  }

  /**
   * 获取 R/G/C 描述的辅助方法
   */
  private getRelationDescription(rCode: string): string {
    const descriptions: Record<string, string> = {
      'R1': '协同（同盟）型：所有角色目标一致、利益一致，需分工配合完成任务。适用于手术、工程施工、设备维修、救援、团队协作等场景。',
      'R2': '对抗（对立）型：角色间目标互斥、利益冲突，需分出胜负或优劣。适用于法庭辩论、辩论赛、单对单竞标、面试等场景。',
      'R3': '中立型：角色不站队，仅提供信息、执行规则、充当裁判。适用于法官、考官、面试官、评估师、裁判等角色。',
      'R4': '混合阵营型：存在多个阵营，队内协同、对外对抗，可搭配中立角色。适用于组队竞标、团队对抗赛、模拟法庭、多方博弈等场景。',
    };
    return descriptions[rCode] || `立场关系：${rCode}`;
  }
  
  private getGoalDescription(gCode: string): string {
    const descriptions: Record<string, string> = {
      'G1': '解决问题 - 响应需求、处置困境、修复问题、提供解决方案（布鲁姆：应用）',
      'G2': '决策研判 - 基于信息/证据，进行分析、评估、诊断、裁判（布鲁姆：分析）',
      'G3': '沟通影响 - 通过表达、说服、教学，传递信息、改变他人认知/行为（布鲁姆：应用）',
      'G4': '协作执行 - 多角色分工，按流程完成具体任务、落地目标（布鲁姆：应用）',
      'G5': '竞争取胜 - 在对抗场景中，通过策略、能力争夺目标、赢得胜负（布鲁姆：评价）',
    };
    return descriptions[gCode] || `目标：${gCode}`;
  }
  
  private getConstraintDescription(cCode: string): string {
    const descriptions: Record<string, string> = {
      'C1': '服务规范型：必须遵守行业服务标准，有明确的流程规范和禁忌行为。适用于客服、销售、服务业等场景。',
      'C2': '商业机密型：涉及保密协议和商业伦理，不可泄露敏感信息。适用于商务谈判、项目竞标、商业咨询等场景。',
      'C3': '专业标准型：必须符合专业规范和伦理，不可逾越专业边界。适用于医疗、法律、教育等专业服务场景。',
    };
    return descriptions[cCode] || `规则约束：${cCode}`;
  }

  /**
   * 获取默认评分维度
   */
  private getDefaultScoringDimensions() {
    return [
      { name: '沟通能力', description: '表达清晰，逻辑有序', maxScore: 25, weight: 0.25 },
      { name: '问题解决', description: '分析准确，方案有效', maxScore: 30, weight: 0.30 },
      { name: '专业素养', description: '知识运用，态度表现', maxScore: 25, weight: 0.25 },
      { name: '应变能力', description: '灵活应对，思路开阔', maxScore: 20, weight: 0.20 },
    ];
  }

  /**
   * 获取默认评价维度
   */
  private getDefaultEvaluationDimensions() {
    return [
      { name: '沟通能力', description: '表达能力与沟通效果', weight: 0.25 },
      { name: '问题解决', description: '问题分析与解决能力', weight: 0.30 },
      { name: '专业素养', description: '专业知识与态度表现', weight: 0.25 },
      { name: '应变能力', description: '灵活应对与创新能力', weight: 0.20 },
    ];
  }

  /**
   * 生成默认场景
   */
  private generateDefaultScenario(request: ScenarioGenerateRequest): GeneratedScenario {
    const typeConfigs: Record<string, Partial<GeneratedScenario>> = {
      customer_service: {
        background: {
          name: '客服中心',
          description: '现代化的客服工作环境，配备专业的话务设备',
          atmosphere: 'professional',
          imagePrompt: 'modern call center interior with workstations and headsets, professional lighting, photorealistic, 4K',
          interactiveElements: [
            { id: 'elem-crm', type: 'screen', name: 'CRM系统', description: '客户信息管理系统' },
          ],
        },
        characters: [
          {
            id: 'npc-customer',
            name: '张女士',
            role: 'stakeholder',
            roleName: '客户',
            personality: '情绪激动，表达直接，注重结果',
            background: '购买了产品后发现与宣传不符，多次沟通未果',
            speakingStyle: '语速较快，语气急切，喜欢用问句',
            stance: '要求退款或补偿',
            portraitPrompt: 'portrait of Chinese woman in her 30s, casual attire, slightly frustrated expression, upper body portrait, photorealistic, 4K',
            gender: 'female',
            position: { x: 70, y: 50 },
            zIndex: 10,
          },
        ],
      },
      business_negotiation: {
        background: {
          name: '会议室',
          description: '正式的商务谈判环境，长桌对面而坐',
          atmosphere: 'professional',
          imagePrompt: 'formal meeting room with long conference table, professional atmosphere, photorealistic, 4K',
          interactiveElements: [],
        },
        characters: [
          {
            id: 'npc-partner',
            name: '李总',
            role: 'stakeholder',
            roleName: '合作方代表',
            personality: '精明务实，善于谈判，注重利益',
            background: '大型企业采购负责人，有丰富的谈判经验',
            speakingStyle: '言辞犀利，喜欢提条件，善于施压',
            stance: '争取最大利益',
            portraitPrompt: 'portrait of Chinese businessman in his 40s, formal suit, confident expression, upper body portrait, photorealistic, 4K',
            gender: 'male',
          },
        ],
      },
    };

    const baseConfig = typeConfigs[request.scenarioType] || typeConfigs.customer_service;

    return {
      title: request.topic,
      description: `${request.scenarioType === 'customer_service' ? '客户服务' : '商务'}实训场景：${request.topic}`,
      background: baseConfig.background!,
      characters: baseConfig.characters || [],
      tasks: [
        {
          id: 'task-1',
          title: '初步接触',
          description: `作为${request.userRole}，与对方建立初步联系，了解基本情况`,
          type: 'dialogue',
          requirements: (request.learningObjectives?.length || 0) > 0 ? request.learningObjectives! : ['建立良好关系', '了解核心诉求'],
          location: { name: baseConfig.background!.name, description: baseConfig.background!.description },
          successConditions: ['完成自我介绍', '了解对方基本诉求', '建立沟通基础'],
          scoringDimensions: this.getDefaultScoringDimensions(),
          estimatedMinutes: Math.floor((request.duration || 30) / 2),
        },
        {
          id: 'task-2',
          title: '深入沟通',
          description: '深入了解问题核心，提出解决方案',
          type: 'dialogue',
          requirements: ['挖掘核心需求', '提出可行方案'],
          location: { name: baseConfig.background!.name, description: baseConfig.background!.description },
          successConditions: ['识别核心问题', '提出解决方案', '获得对方认可'],
          scoringDimensions: this.getDefaultScoringDimensions(),
          estimatedMinutes: Math.floor((request.duration || 30) / 2),
        },
      ],
      tools: [
        {
          capability: 'reference',
          title: '工作手册',
          description: `${request.topic}相关的工作指南和流程参考`,
          triggerCondition: {
            taskPhase: 1,
            triggerType: 'auto',
            eventDescription: '任务开始时自动展示',
          },
          renderHint: '展示一份工作手册，包含处理流程、注意事项和常见话术模板',
        },
      ],
      evaluationCriteria: {
        passingScore: 60,
        dimensions: this.getDefaultEvaluationDimensions(),
      },
    };
  }
}

/**
 * 创建场景生成器实例
 */
export function createScenarioGenerator(customHeaders?: Record<string, string>): ScenarioGenerator {
  return new ScenarioGenerator(customHeaders);
}
