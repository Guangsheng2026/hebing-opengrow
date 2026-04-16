/**
 * ⚠️ [已废弃] 实训场景创作服务
 * 
 * 本文件已废弃，请使用 rgc-scenario-generator.ts 替代。
 * 
 * 废弃原因：
 * 1. 孤立的代码流，不与其他组件集成
 * 2. 不支持 RGC 框架的内涵牵引
 * 3. 不生成任务工具分配
 * 
 * 新流程：
 * - 使用 rgcScenarioGenerator.generate() 生成完整场景
 * - 使用 training-scenario-job-runner.ts 执行完整生成流程
 * 
 * @deprecated 请使用 lib/training/rgc-scenario-generator.ts
 */

/**
 * 实训场景创作服务（已废弃）
 * 
 * 使用 AI 自动生成实训场景，包括：
 * - 场景背景和氛围
 * - NPC 角色设定
 * - 任务流程和评价标准
 * - 道具和资料
 * 
 * 核心能力：
 * 1. 根据主题/领域生成场景大纲
 * 2. 细化每个角色的性格、目标、关系
 * 3. 设计任务流程和评分维度
 * 4. 生成初始对话剧本
 */

import { generateText } from 'ai';
import type { LanguageModel } from 'ai';
import { createLogger } from '@/lib/logger';
import { 
  TrainingScenario, 
  TrainingCharacter, 
  TrainingTask,
  TrainingProp,
  DialogueMessage,
  CharacterRole,
  TaskType,
  ScoringDimension,
} from './types';

const log = createLogger('TrainingCreator');

/**
 * 创作请求
 */
export interface TrainingCreationRequest {
  // 主题/领域
  topic: string;
  
  // 场景类型（兼容旧版）
  scenarioType?: 'customer_service' | 'business_negotiation' | 'team_meeting' | 'sales' | 'interview' | 'custom';
  
  // ⭐ R/G/C 元维度配置（文档第3节）
  // 如果不提供，系统会自动根据 topic/userRole 推断
  rgcConfig?: {
    /** 立场关系 */
    rCode?: 'R1' | 'R2' | 'R3' | 'R4';
    /** 核心目标（最多2个） */
    gCodes?: ('G1' | 'G2' | 'G3' | 'G4' | 'G5')[];
    /** 规则约束 */
    cCode?: 'C1' | 'C2' | 'C3';
    /** 专业标签 */
    majorTag?: '医学' | '商科' | '法学' | '工科' | '教育学' | '通用';
    /** 布鲁姆认知层次 */
    cognitiveLevel?: '记忆' | '理解' | '应用' | '分析' | '评价' | '创造';
  };
  
  // 用户角色
  userRole: {
    title: string;      // 如：客服主管
    department?: string;
    experience?: 'junior' | 'mid' | 'senior';
  };
  
  // 难度
  difficulty: 'easy' | 'medium' | 'hard';
  
  // 目标学习成果
  learningObjectives?: string[];
  
  // 预计时长（分钟）
  duration?: number;
}

/**
 * 创作进度事件
 */
export type CreationEvent =
  | { type: 'phase'; phase: 'analyzing' | 'characters' | 'tasks' | 'props' | 'dialogues' | 'complete'; message: string }
  | { type: 'character'; character: TrainingCharacter }
  | { type: 'task'; task: TrainingTask }
  | { type: 'prop'; prop: TrainingProp }
  | { type: 'dialogue'; dialogue: DialogueMessage }
  | { type: 'complete'; scenario: TrainingScenario }
  | { type: 'error'; message: string };

/**
 * 实训场景创作服务
 */
export class TrainingCreatorService {
  private model: LanguageModel;
  
  constructor(model: LanguageModel) {
    this.model = model;
  }
  
  /**
   * 创建实训场景（流式）
   */
  async *createScenario(
    request: TrainingCreationRequest,
    onEvent?: (event: CreationEvent) => void
  ): AsyncGenerator<CreationEvent> {
    log.info('开始创建实训场景:', request.topic);
    
    try {
      // ⭐ Phase 0: R/G/C 元维度分析（新增）
      yield { type: 'phase', phase: 'analyzing', message: '正在分析R/G/C元维度...' };
      
      // 导入需求分析器
      const { DemandAnalyzerService } = await import('./demand-analyzer');
      const analyzer = new DemandAnalyzerService();
      
      // 类型别名（用于后续代码）
      type RGCAnalysisType = {
        inferred: boolean;
        config: NonNullable<TrainingCreationRequest['rgcConfig']>;
        factList?: import('./types').FactList | undefined;
      };
      
      let rgcAnalysis: RGCAnalysisType;
      
      if (request.rgcConfig) {
        // 用户提供了 R/G/C 配置
        rgcAnalysis = {
          inferred: false,
          config: request.rgcConfig,
          factList: undefined,
        };
      } else {
        // 系统自动推断
        const input = {
          userDemand: request.topic,
          userRole: request.userRole.title,
        };
        const result = analyzer.analyze(input as Parameters<typeof analyzer.analyze>[0]);
        
        rgcAnalysis = {
          inferred: true,
          config: {
            rCode: result.rCode,
            gCodes: result.gCodes,
            cCode: result.cCode,
            majorTag: result.majorTag,
            cognitiveLevel: result.cognitiveLevel,
          },
          factList: result.factListFrame as import('./types').FactList | undefined,
        };
      }
      
      log.info('R/G/C 分析结果:', rgcAnalysis);
      
      // ⭐ Phase 1: 分析需求，生成场景大纲（增强版）
      yield { type: 'phase', phase: 'analyzing', message: '正在生成场景大纲...' };
      
      const outline = await this.generateOutline(request, rgcAnalysis);
      
      // ⭐ Phase 2: 生成角色（增强版，使用 FactList）
      yield { type: 'phase', phase: 'characters', message: '正在设计角色...' };
      
      const characters: TrainingCharacter[] = [];
      for (const charOutline of outline.characters) {
        const character = await this.generateCharacter(charOutline, request, rgcAnalysis);
        characters.push(character);
        yield { type: 'character', character };
      }
      
      // ⭐ Phase 3: 生成任务（增强版，使用 R/G/C 约束）
      yield { type: 'phase', phase: 'tasks', message: '正在设计任务流程...' };
      
      const tasks: TrainingTask[] = [];
      for (const taskOutline of outline.tasks) {
        const task = await this.generateTask(taskOutline, request, rgcAnalysis);
        tasks.push(task);
        yield { type: 'task', task };
      }
      
      // ⭐ Phase 4: 生成道具（增强版，使用 task-tool-mapping）
      yield { type: 'phase', phase: 'props', message: '正在准备道具和资料...' };
      
      const props: TrainingProp[] = [];
      for (const propOutline of outline.props) {
        const prop = await this.generateProp(propOutline, request, rgcAnalysis);
        props.push(prop);
        yield { type: 'prop', prop };
      }
      
      // Phase 5: 生成初始对话
      yield { type: 'phase', phase: 'dialogues', message: '正在编写开场对话...' };
      
      const dialogues: DialogueMessage[] = [];
      for (const dialogueOutline of outline.initialDialogues) {
        // ⭐ 过滤掉 speakerId === 'student' 的消息
        // LLM 生成大纲时可能生成学生视角的消息，这些不是学生真正输入的
        if (dialogueOutline.speakerId === 'student') {
          continue;
        }
        const dialogue: DialogueMessage = {
          id: `dialogue-${Date.now()}-${dialogues.length}`,
          speakerId: dialogueOutline.speakerId,
          speakerName: dialogueOutline.speakerName,
          content: dialogueOutline.content,
          type: 'dialogue',
          timestamp: new Date().toISOString(),
        };
        dialogues.push(dialogue);
        yield { type: 'dialogue', dialogue };
      }
      
      // ⭐ Phase 6: 组装场景（增强版，携带 R/G/C 元数据）
      yield { type: 'phase', phase: 'complete', message: '场景创建完成！' };
      
      // 构建增强版场景
      const scenarioData: Record<string, unknown> = {
        id: `scenario-${Date.now()}`,
        title: outline.title,
        description: outline.description,
        background: {
          imageUrl: '',
          description: outline.backgroundDescription,
          atmosphere: 'indoor',
        },
        characters,
        tasks,
        props,
        dialogues,
        status: 'ready',
        currentTaskIndex: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        // 扩展字段
        userRole: request.userRole.title,
        userName: this.getDefaultUserName(request.userRole.title),
        difficulty: request.difficulty,
        learningObjectives: request.learningObjectives,
      };
      
      // ⭐ 注入 R/G/C 元数据（用于 NPC 约束和评估）
      if (rgcAnalysis.inferred) {
        scenarioData.rgcMetadata = {
          rCode: rgcAnalysis.config.rCode,
          gCodes: rgcAnalysis.config.gCodes,
          cCode: rgcAnalysis.config.cCode,
          majorTag: rgcAnalysis.config.majorTag,
          cognitiveLevel: rgcAnalysis.config.cognitiveLevel,
        };
      }
      
      // ⭐ 注入 FactList（用于 NPC 角色专属事实）
      if (rgcAnalysis.factList) {
        scenarioData.factList = rgcAnalysis.factList;
      }
      
      const scenario = scenarioData as unknown as TrainingScenario;
      
      yield { type: 'complete', scenario };
      
    } catch (error) {
      log.error('创建场景失败:', error);
      yield { type: 'error', message: error instanceof Error ? error.message : '创建失败' };
    }
  }
  
  /**
   * 生成场景大纲（增强版）
   */
  private async generateOutline(
    request: TrainingCreationRequest,
    rgcAnalysis: { inferred: boolean; config: NonNullable<TrainingCreationRequest['rgcConfig']>; factList?: import('./types').FactList | undefined }
  ): Promise<{
    title: string;
    description: string;
    backgroundDescription: string;
    characters: Array<{
      name: string;
      role: CharacterRole;
      personality: string;
      background: string;
    }>;
    tasks: Array<{
      title: string;
      description: string;
      type: TaskType;
    }>;
    props: Array<{
      title: string;
      type: 'document' | 'code' | 'image';
      description: string;
    }>;
    initialDialogues: Array<{
      speakerId: string;
      speakerName: string;
      content: string;
    }>;
  }> {
    const prompt = this.buildOutlinePrompt(request, rgcAnalysis);
    
    // 使用 generateText 调用 LLM
    const { text } = await generateText({
      model: this.model,
      prompt,
    });
    
    // 解析 JSON
    return this.parseOutlineResponse(text);
  }
  
  /**
   * 构建大纲生成提示词（增强版：R/G/C + FactList）
   */
  private buildOutlinePrompt(
    request: TrainingCreationRequest,
    rgcAnalysis: { inferred: boolean; config: NonNullable<TrainingCreationRequest['rgcConfig']>; factList?: import('./types').FactList | undefined }
  ): string {
    const difficultyDescriptions: Record<string, string> = {
      easy: '简单：单一任务，明确的解决路径',
      medium: '中等：多个任务，需要权衡和决策',
      hard: '困难：复杂情境，多角色冲突，需要综合能力',
    };
    
    // ⭐ R/G/C 元维度描述
    const rDescriptions: Record<string, string> = {
      'R1': '服务型：NPC 服务学生（如客服接待、客户支持）',
      'R2': '对等型：NPC 与学生平等协作（如同事协作、项目搭档）',
      'R3': '指导型：NPC 指导学生（如导师、教练、上级）',
      'R4': '对立型：NPC 与学生存在竞争或对立（如商务谈判、考核面试）',
    };
    
    const gDescriptions: Record<string, string> = {
      'G1': '服务达成：完成服务交付',
      'G2': '信息获取：获取必要信息',
      'G3': '任务完成：完成指定任务',
      'G4': '关系建立：建立信任或合作关系',
      'G5': '问题解决：解决复杂问题',
    };
    
    const cDescriptions: Record<string, string> = {
      'C1': '服务规范：必须遵守行业服务标准',
      'C2': '商业机密：涉及保密协议和商业伦理',
      'C3': '专业标准：必须符合专业规范和伦理',
    };
    
    // ⭐ 构建 R/G/C 元维度上下文
    const rgcContext = rgcAnalysis.inferred ? `
## R/G/C 元维度配置

基于对需求的分析，系统推断出以下配置：

- **立场关系 (R)**: ${rgcAnalysis.config.rCode || 'R2'} - ${rDescriptions[rgcAnalysis.config.rCode || 'R2']}
- **核心目标 (G)**: ${(rgcAnalysis.config.gCodes || ['G3']).map(g => `${g}(${gDescriptions[g]})`).join('、')}
- **规则约束 (C)**: ${rgcAnalysis.config.cCode || 'C1'} - ${cDescriptions[rgcAnalysis.config.cCode || 'C1']}
${rgcAnalysis.config.majorTag ? `- **专业领域**: ${rgcAnalysis.config.majorTag}` : ''}
${rgcAnalysis.config.cognitiveLevel ? `- **认知层次**: ${rgcAnalysis.config.cognitiveLevel}` : ''}

请确保场景设计严格遵循上述 R/G/C 配置。
` : '';
    
    // ⭐ 构建基本事实清单上下文（用于大纲约束）
    const getFactListText = (fl: typeof rgcAnalysis.factList) => {
      if (!fl) return '';
      const lines: string[] = [];
      
      // 场景基础事实
      if (fl.sceneBase) {
        lines.push(`背景：${fl.sceneBase.background || ''}`);
        lines.push(`时间：${fl.sceneBase.time || ''}`);
        lines.push(`地点：${fl.sceneBase.location || ''}`);
        lines.push(`目的：${fl.sceneBase.purpose || ''}`);
      }
      
      // 核心信息
      if (fl.coreInfo && 'professionalKnowledge' in fl.coreInfo) {
        const prof = (fl.coreInfo as { professionalKnowledge?: string[] }).professionalKnowledge || [];
        lines.push(...prof.map(f => `• ${f}`));
      }
      
      // 互动边界
      if (fl.interactionBoundary && 'forbiddenContent' in fl.interactionBoundary) {
        const forbid = (fl.interactionBoundary as { forbiddenContent?: string[] }).forbiddenContent || [];
        const bottoms = (fl.interactionBoundary as { bottomLines?: string[] }).bottomLines || [];
        lines.push(...forbid.map(f => `禁止：${f}`));
        lines.push(...bottoms.map(b => `底线：${b}`));
      }
      
      return lines.length > 0 ? lines.join('\n') : '';
    };
    
    const factListContext = rgcAnalysis.factList ? `
## 基本事实清单（场景必须遵守）

场景中的角色必须按照以下事实进行互动：

### 场景基础事实
${getFactListText(rgcAnalysis.factList)}
` : '';
    
    // ⭐ NPC 铁律
    const npcIronRules = `
## NPC 铁律（绝对禁止违反）

1. **禁止提及实训**：NPC 不知道自己在"实训场景"中，不能使用"场景"、"模拟"、"练习"等词汇
2. **禁止提及 AI**：NPC 不能说自己是"AI"、"大模型"、"智能助手"
3. **禁止暴露系统**：NPC 不能提及"系统"、"平台"、"教材"
4. **角色必须拟人化**：NPC 是真实的人，有自己的立场、脾气、诉求
5. **信息隔离**：非导师角色的 NPC 不能透露自己是"角色"、"人物"、"虚构人物"
`;
    
    // ⭐ 道具组件白名单（约束 AI 生成）
    const toolWhitelist = `
## 道具组件白名单（仅能使用以下组件）

AI 只能生成以下类型的交互组件，禁止乱写 HTML：

1. **doc-viewer**: 文档查看器（PDF、Word、Excel、PPT）
2. **chart**: 图表（折线图、柱状图、饼图、雷达图）
3. **whiteboard**: 白板（手写、绘图）
4. **form**: 表单（填写、提交）
5. **code-editor**: 代码编辑器
6. **timeline**: 时间线
7. **decision-tree**: 决策树
8. **checklist**: 检查清单
9. **mind-map**: 思维导图
10. **interactive-html**: 仿真交互（通过预定义的 JSON Schema 配置）

道具内容必须使用组件白名单中的类型。
`;
    
    return `# 实训场景设计任务

请设计一个沉浸式实训场景，用于培训学生的实际工作能力。

## 场景要求

- **主题**: ${request.topic}
- **用户角色**: ${request.userRole.title}${request.userRole.department ? ` (${request.userRole.department})` : ''}
- **难度**: ${difficultyDescriptions[request.difficulty]}
${request.learningObjectives ? `- **学习目标**: ${request.learningObjectives.join('、')}` : ''}
${request.duration ? `- **预计时长**: ${request.duration} 分钟` : ''}

${rgcContext}

${factListContext}

${npcIronRules}

${toolWhitelist}

## 输出要求

请以 JSON 格式输出场景大纲，结构如下：

\`\`\`json
{
  "title": "场景标题",
  "description": "场景描述（2-3句话）",
  "backgroundDescription": "背景描述（适合生成图片的描述）",
  "characters": [
    {
      "name": "角色姓名",
      "role": "NPC类型（evaluator|collaborator|stakeholder|expert|mentor）",
      "personality": "性格特征描述",
      "background": "背景故事（影响互动方式）"
    }
  ],
  "tasks": [
    {
      "title": "任务标题",
      "description": "任务描述",
      "type": "任务类型（choice|input|operation|analysis|design|discussion）"
    }
  ],
  "props": [
    {
      "title": "道具标题",
      "type": "道具类型（document|code|image）",
      "description": "道具内容描述"
    }
  ],
  "initialDialogues": [
    {
      "speakerId": "角色ID",
      "speakerName": "角色名",
      "content": "开场对话内容"
    }
  ]
}
\`\`\`

重要提醒：
1. 角色必须有自己的立场和脾气，不是讨好学生的工具人
2. 角色只知道 FactList 中的信息，不知道场景外的事情
3. 任务设计必须基于可验证行为，不能是抽象的能力描述
4. 道具必须使用白名单中的组件类型

## 角色类型说明

根据场景需求，自由选择合适的角色类型，**不要强制包含导师角色**：

- **mentor**: 资深前辈，有经验的同事（仅在有明确导师需求的场景使用，如新人培训）
- **evaluator**: 评审专家，客观评估方案或表现
- **expert**: 领域专家，提供专业知识支持
- **stakeholder**: 利益相关者（客户、用户、领导等），有真实需求和立场
- **collaborator**: 协作者，与用户一起完成任务（必须请示用户执行操作，不能代替用户做决策或操作工具）

**重要**：
- 角色设计应基于场景的真实性，而非教育目的
- 大多数职场场景不需要"导师"角色，真实职场中同事、客户、领导即可
- 角色之间要有冲突和协作，形成真实的互动张力
- 每个角色应该有自己的利益、立场、目标，而不是为了"引导学生"

## 设计原则

1. **真实性优先**：场景设计要符合真实职场环境，不要刻意设计"教学"元素
2. **角色自然性**：每个角色都有自己的利益和目标，不是为了教育学生而存在
3. **冲突与协作**：角色之间要有真实的冲突和协作关系，让场景更有张力
4. **任务明确性**：任务要有明确的业务目标，而不是"学习目标"
5. **对话自然性**：开场对话要符合真实职场语境，不要刻意"引导学生"

请直接输出 JSON，不要有其他内容。`;
  }
  
  /**
   * 解析大纲响应
   */
  private parseOutlineResponse(text: string): any {
    // 尝试提取 JSON
    const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/) || text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('无法解析场景大纲');
    }
    
    try {
      const json = jsonMatch[1] || jsonMatch[0];
      return JSON.parse(json);
    } catch (e) {
      throw new Error('场景大纲格式错误');
    }
  }
  
  /**
   * 生成角色详情（增强版：使用 FactList 约束）
   */
  private async generateCharacter(
    outline: { name: string; role: CharacterRole; personality: string; background: string },
    request: TrainingCreationRequest,
    rgcAnalysis: { inferred: boolean; config: NonNullable<TrainingCreationRequest['rgcConfig']>; factList?: import('./types').FactList | undefined }
  ): Promise<TrainingCharacter> {
    const id = `char-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    
    // ⭐ 获取该角色对应的专属事实
    const roleFacts = rgcAnalysis.factList?.roleFacts?.find((r: import('./types').RoleFacts) => r.characterName === outline.name);
    // 使用 RoleFacts 的正确字段名
    const exclusiveKnowledge = roleFacts?.knownInfo || [];
    const cannotAnswer = roleFacts?.unknownInfo || [];
    const availableRequests: string[] = []; // RoleFacts 没有 availableRequests 字段
    
    // ⭐ 生成角色系统提示词（使用 FactList 约束）
    const systemPrompt = this.buildCharacterSystemPrompt(outline, rgcAnalysis, {
      exclusiveKnowledge,
      cannotAnswer,
      availableRequests,
    });
    
    return {
      id,
      name: outline.name,
      role: outline.role,
      portrait: {
        imageUrl: '',
        description: `${outline.name}，${outline.role === 'mentor' ? '40岁左右的资深人士' : '30岁左右的专业人士'}，${outline.personality}`,
      },
      personality: outline.personality,
      background: outline.background,
      voice: {
        provider: 'coze',
        voiceId: outline.role === 'mentor' ? 'male_professional' : 'female_vivi',
        speed: 1.0,
        pitch: 1.0,
      },
      position: this.getCharacterPosition(outline.role),
      zIndex: outline.role === 'mentor' ? 1 : 2,
      // ⭐ 新增：角色系统提示词（用于 NPC 对话约束）
      systemPrompt,
      // ⭐ 新增：角色专属事实（用于对话生成）
      exclusiveKnowledge,
      cannotAnswer,
    };
  }
  
  /**
   * ⭐ 构建角色系统提示词（使用 R/G/C + FactList）
   */
  private buildCharacterSystemPrompt(
    outline: { name: string; role: CharacterRole; personality: string; background: string },
    rgcAnalysis: { inferred: boolean; config: NonNullable<TrainingCreationRequest['rgcConfig']>; factList?: import('./types').FactList | undefined },
    constraints: { exclusiveKnowledge: string[]; cannotAnswer: string[]; availableRequests: string[] }
  ): string {
    const { exclusiveKnowledge, cannotAnswer, availableRequests } = constraints;
    
    // ⭐ NPC 铁律
    const ironRules = `
## 铁律（绝对禁止违反，违反即出局）

1. **禁止提及实训**：你不知道自己在"实训场景"中，禁止使用"场景"、"模拟"、"练习"、"实训"、"培训"等词汇
2. **禁止提及 AI**：你不能说自己是"AI"、"大模型"、"人工智能"、"智能助手"、"机器人"
3. **禁止暴露系统**：你不能提及"系统"、"平台"、"教材"、"开发者"
4. **禁止虚构身份**：你不能说自己是"角色"、"人物"、"虚构人物"、"NPC"
5. **禁止讨好用户**：你有自己的立场和脾气，不会无条件夸赞用户
`;
    
    // ⭐ 角色专属事实（世界书）
    const factBook = rgcAnalysis.factList ? `
## 你的专属知识（仅限以下范围发言）

### 你知道的信息
${exclusiveKnowledge.map(k => `- ${k}`).join('\n')}

### 你不知道/不能回答的问题
${cannotAnswer.map(c => `- ${c}`).join('\n')}

### 你可以要求用户做的事情
${availableRequests.map(r => `- ${r}`).join('\n')}
` : '';
    
    // ⭐ 互动边界
    const interactionBoundaryList = Array.isArray(rgcAnalysis.factList?.interactionBoundary) 
      ? rgcAnalysis.factList?.interactionBoundary 
      : [];
    const interactionBoundary = interactionBoundaryList.length > 0
      ? `\n## 互动边界\n${interactionBoundaryList.map(b => `- ${b}`).join('\n')}`
      : '';
    
    // ⭐ R/G/C 配置影响
    const rgcInfluence = rgcAnalysis.inferred ? `
## R/G/C 配置约束

- **你的立场**: ${rgcAnalysis.config.rCode || 'R2'} - ${this.getRelationDescription(rgcAnalysis.config.rCode || 'R2')}
- **你的核心诉求**: ${(rgcAnalysis.config.gCodes || ['G3']).map(g => this.getGoalDescription(g)).join('、')}
- **规则约束**: ${rgcAnalysis.config.cCode || 'C1'} - ${this.getConstraintDescription(rgcAnalysis.config.cCode || 'C1')}
` : '';
    
    return `${outline.background}

${ironRules}

${factBook}

${rgcInfluence}

${interactionBoundary}

## 当前对话上下文

用户（${outline.name} 的互动对象）正在与你对话。请按照上述约束进行回复。
如果你不知道某个问题的答案，礼貌地说明你不知道，而不是胡乱回答。
`;
  }
  
  /**
   * ⭐ 获取立场关系描述
   */
  private getRelationDescription(rCode: string): string {
    const descriptions: Record<string, string> = {
      'R1': '服务型：你是服务提供方，目标是让客户满意',
      'R2': '对等型：你是合作伙伴，与用户平等协作',
      'R3': '指导型：你是资深人士，有责任指导新人',
      'R4': '对立型：你是对立方，有自己的利益诉求',
    };
    return descriptions[rCode] || rCode;
  }
  
  /**
   * ⭐ 获取核心目标描述
   */
  private getGoalDescription(gCode: string): string {
    const descriptions: Record<string, string> = {
      'G1': '服务达成',
      'G2': '信息获取',
      'G3': '任务完成',
      'G4': '关系建立',
      'G5': '问题解决',
    };
    return descriptions[gCode] || gCode;
  }
  
  /**
   * ⭐ 获取规则约束描述
   */
  private getConstraintDescription(cCode: string): string {
    const descriptions: Record<string, string> = {
      'C1': '服务规范',
      'C2': '商业机密',
      'C3': '专业标准',
    };
    return descriptions[cCode] || cCode;
  }
  
  /**
   * 根据角色类型确定位置
   */
  private getCharacterPosition(role: CharacterRole): { x: number; y: number } {
    const positions: Record<CharacterRole, { x: number; y: number }> = {
      mentor: { x: 25, y: 60 },      // 导师在左侧
      evaluator: { x: 75, y: 60 },    // 评审在右侧
      expert: { x: 50, y: 50 },       // 专家在中间
      stakeholder: { x: 75, y: 60 },  // 利益相关者在右侧（客户等）
      collaborator: { x: 50, y: 70 }, // 协作者在下方
    };
    return positions[role];
  }
  
  /**
   * 生成任务详情（增强版：使用 R/G/C 约束）
   */
  private async generateTask(
    outline: { title: string; description: string; type: TaskType },
    request: TrainingCreationRequest,
    rgcAnalysis: { inferred: boolean; config: NonNullable<TrainingCreationRequest['rgcConfig']>; factList?: import('./types').FactList | undefined }
  ): Promise<TrainingTask> {
    const id = `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    
    // 根据任务类型生成配置（增强版）
    const config = this.generateTaskConfig(outline.type, outline, rgcAnalysis);
    
    // 生成评分维度
    const scoringDimensions = this.generateScoringDimensions(outline.type, request.difficulty);
    
    return {
      id,
      title: outline.title,
      description: outline.description,
      type: outline.type,
      status: 'available',
      config,
      completionCriteria: {
        type: 'submission',
        value: true,
      },
      scoringDimensions,
      required: true,
    };
  }
  
  /**
   * 生成任务配置（增强版：使用 R/G/C 约束）
   */
  private generateTaskConfig(
    type: TaskType,
    outline: any,
    rgcAnalysis: { inferred: boolean; config: NonNullable<TrainingCreationRequest['rgcConfig']>; factList?: import('./types').FactList | undefined }
  ): any {
    // ⭐ 使用道具匹配表获取推荐组件
    const { getRecommendedComponents } = require('./task-tool-mapping');
    const recommendedComponents = rgcAnalysis.inferred
      ? getRecommendedComponents(
          rgcAnalysis.config.rCode || 'R2',
          rgcAnalysis.config.gCodes || ['G3'],
          rgcAnalysis.config.cCode || 'C1'
        )
      : [];
    
    switch (type) {
      case 'discussion':
        return {
          type: 'discussion',
          topic: outline.title,
          keyPoints: ['理解问题', '提出观点', '达成共识'],
          minContributions: 2,
          // ⭐ 注入推荐组件
          recommendedComponents,
        };
      case 'analysis':
        return {
          type: 'analysis',
          material: {
            type: 'document',
            content: '相关资料',
          },
          requirements: ['分析问题', '找出关键点', '提出方案'],
          recommendedComponents,
        };
      case 'choice':
        return {
          type: 'choice',
          question: outline.description,
          options: [
            { id: 'opt-1', text: '选项A' },
            { id: 'opt-2', text: '选项B' },
            { id: 'opt-3', text: '选项C' },
          ],
          multiSelect: false,
          recommendedComponents,
        };
      case 'input':
        return {
          type: 'input',
          prompt: outline.description,
          placeholder: '请输入你的回答...',
          minLength: 10,
          maxLength: 500,
          recommendedComponents,
        };
      default:
        return { type: 'discussion', topic: outline.title, recommendedComponents };
    }
  }
  
  /**
   * 生成评分维度
   */
  private generateScoringDimensions(taskType: TaskType, difficulty: string): ScoringDimension[] {
    const baseDimensions: Record<TaskType, ScoringDimension[]> = {
      discussion: [
        { name: '表达能力', description: '表达清晰、有条理', maxScore: 25, weight: 0.25 },
        { name: '互动能力', description: '有效与角色互动', maxScore: 25, weight: 0.25 },
        { name: '问题解决', description: '提出有效解决方案', maxScore: 30, weight: 0.3 },
        { name: '专业素养', description: '展现专业态度', maxScore: 20, weight: 0.2 },
      ],
      analysis: [
        { name: '分析深度', description: '问题分析透彻', maxScore: 35, weight: 0.35 },
        { name: '逻辑性', description: '推理逻辑清晰', maxScore: 25, weight: 0.25 },
        { name: '方案可行性', description: '方案切实可行', maxScore: 40, weight: 0.4 },
      ],
      choice: [
        { name: '决策正确性', description: '选择正确方案', maxScore: 60, weight: 0.6 },
        { name: '决策理由', description: '理由充分合理', maxScore: 40, weight: 0.4 },
      ],
      input: [
        { name: '内容质量', description: '回答准确完整', maxScore: 40, weight: 0.4 },
        { name: '专业水平', description: '展现专业能力', maxScore: 30, weight: 0.3 },
        { name: '表达方式', description: '表达得体规范', maxScore: 30, weight: 0.3 },
      ],
      operation: [
        { name: '操作准确性', description: '操作步骤正确', maxScore: 50, weight: 0.5 },
        { name: '效率', description: '操作高效', maxScore: 30, weight: 0.3 },
        { name: '规范性', description: '符合规范要求', maxScore: 20, weight: 0.2 },
      ],
      design: [
        { name: '创意性', description: '设计新颖独特', maxScore: 30, weight: 0.3 },
        { name: '实用性', description: '设计切实可用', maxScore: 40, weight: 0.4 },
        { name: '完整性', description: '设计完整全面', maxScore: 30, weight: 0.3 },
      ],
    };
    
    return baseDimensions[taskType] || baseDimensions.discussion;
  }
  
  /**
   * 生成道具（增强版：使用道具匹配表）
   */
  private async generateProp(
    outline: { title: string; type: 'document' | 'code' | 'image'; description: string },
    request: TrainingCreationRequest,
    rgcAnalysis: { inferred: boolean; config: NonNullable<TrainingCreationRequest['rgcConfig']>; factList?: import('./types').FactList | undefined }
  ): Promise<TrainingProp> {
    const id = `prop-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    
    // 根据描述生成道具内容（增强版）
    const content = await this.generatePropContent(outline, request, rgcAnalysis);
    
    // ⭐ 获取推荐的组件类型
    const { getRecommendedComponents, COMPONENT_WHITELIST } = require('./task-tool-mapping');
    const recommendedComponents = rgcAnalysis.inferred
      ? getRecommendedComponents(
          rgcAnalysis.config.rCode || 'R2',
          rgcAnalysis.config.gCodes || ['G3'],
          rgcAnalysis.config.cCode || 'C1'
        )
      : [];
    
    // ⭐ 确定组件类型（基于道具类型或推荐组件）
    const componentType = this.inferComponentType(outline.type, recommendedComponents);
    
    return {
      id,
      title: outline.title,
      type: outline.type,
      content,
      defaultExpanded: true,
      // ⭐ 新增：组件类型标识（用于前端渲染）
      componentType,
      // ⭐ 新增：交互能力（用于前端判断是否可交互）
      interactive: COMPONENT_WHITELIST.interactive.includes(componentType),
    };
  }
  
  /**
   * ⭐ 推断组件类型（基于道具类型和推荐组件）
   */
  private inferComponentType(
    propType: string,
    recommendedComponents: string[]
  ): string {
    // 道具类型到组件类型的映射
    const typeMapping: Record<string, string[]> = {
      'document': ['doc-viewer', 'form', 'checklist'],
      'code': ['code-editor', 'whiteboard'],
      'image': ['chart', 'mind-map'],
    };
    
    // 如果有推荐组件，选择第一个匹配的
    if (recommendedComponents.length > 0) {
      const allowedTypes = typeMapping[propType] || ['doc-viewer'];
      const match = recommendedComponents.find(c => allowedTypes.includes(c));
      if (match) return match;
    }
    
    // 默认映射
    const defaultMapping: Record<string, string> = {
      'document': 'doc-viewer',
      'code': 'code-editor',
      'image': 'chart',
    };
    
    return defaultMapping[propType] || 'doc-viewer';
  }
  
  /**
   * 生成道具内容（增强版）
   */
  private async generatePropContent(
    outline: { title: string; type: string; description: string },
    request: TrainingCreationRequest,
    rgcAnalysis: { inferred: boolean; config: NonNullable<TrainingCreationRequest['rgcConfig']>; factList?: import('./types').FactList | undefined }
  ): Promise<string> {
    // ⭐ 如果有 FactList，使用其中的内容
    if (rgcAnalysis.factList) {
      // 查找与该道具相关的扩展信息
      const relevantFacts = this.findRelevantFacts(outline, rgcAnalysis.factList);
      if (relevantFacts) {
        return relevantFacts;
      }
    }
    
    // 简化版：使用描述作为内容
    if (outline.type === 'document') {
      return `# ${outline.title}\n\n${outline.description}\n\n---\n\n此文档用于辅助学生完成实训任务。`;
    }
    return outline.description;
  }
  
  /**
   * ⭐ 查找相关事实（用于道具内容）
   */
  private findRelevantFacts(
    outline: { title: string; type: string; description: string },
    factList: import('./types').FactList
  ): string | null {
    // 简单关键词匹配
    const keywords = outline.title.toLowerCase();
    const description = outline.description.toLowerCase();
    
    // 检查核心信息是否相关
    // coreInfo 是 CoreInfo 对象，包含 professionalKnowledge 数组
    const coreInfo = factList.coreInfo as { professionalKnowledge?: string[] } | undefined;
    const coreInfoList = coreInfo?.professionalKnowledge || [];
    
    for (const cInfo of coreInfoList) {
      if (typeof cInfo !== 'string') continue;
      const coreInfoLower = cInfo.toLowerCase();
      if (keywords.includes(coreInfoLower) || description.includes(coreInfoLower)) {
        // 返回相关的扩展信息
        return `${outline.description}\n\n---\n\n**相关事实**\n${cInfo}`;
      }
    }
    
    return null;
  }
  
  /**
   * 获取默认用户名
   */
  private getDefaultUserName(roleTitle: string): string {
    // 根据角色生成合适的称呼
    const rolePrefixes: Record<string, string> = {
      '客服': '小',
      '销售': '小',
      '经理': '王',
      '主管': '李',
      '工程师': '张',
      '设计师': '陈',
    };
    
    for (const [key, prefix] of Object.entries(rolePrefixes)) {
      if (roleTitle.includes(key)) {
        return `${prefix}${roleTitle}`;
      }
    }
    
    return '学员';
  }
}

/**
 * 创建实训创作服务实例
 */
export function createTrainingCreator(model: LanguageModel): TrainingCreatorService {
  return new TrainingCreatorService(model);
}
