/**
 * 简化版场景生成器
 *
 * 核心策略：一次 LLM 调用生成完整场景，失败则用规则引擎兜底
 *
 * 相比旧版（3 次串行 LLM：需求分析 → 世界书 → 任务），
 * 新版只做 1 次 LLM 调用，大幅降低超时/失败概率。
 */

import { createLogger } from '@/lib/logger';
import type {
  TrainingTask, TrainingTool, FactList, RGCTriple, CharacterRelation,
  TaskType, TaskStatus, CharacterStance, ToolCapability,
} from './types';
import {
  analyzeDemand,
  type DemandAnalysisInput,
  type DemandAnalysisResult,
} from './demand-analyzer';
import { buildRGCText, type RGCCConstraintResult } from './rgc-constraint-builder';
import {
  generateWorldbook as generateWorldbookRule,
  type Worldbook,
} from './worldbook-generator';
import {
  generateTasks as generateTasksRule,
  type TaskGenerationConfig,
  type TaskOBEMapping,
} from './task-generator';
import { getToolsForTask } from './task-tool-mapping';
import { validateGenerationResult, type FullValidationResult } from './generation-validator';
import {
  RELATION_CONFIG,
  GOAL_CONFIG,
  CONSTRAINT_CONFIG,
} from './rgc-types';

const log = createLogger('SimpleScenarioGenerator');

// ============================================
// 内联工具映射（避免依赖 task-generator 的未导出函数）
// ============================================

const COMPONENT_TO_CAPABILITY: Record<string, ToolCapability> = {
  reference_card: 'reference',
  document: 'reference',
  form: 'manipulation',
  calculator: 'manipulation',
  record_table: 'manipulation',
  operation_manual: 'reference',
  checklist: 'reference',
  interactive_html: 'simulation',
  system_interface: 'simulation',
  phone_interface: 'communication',
  email_client: 'communication',
  chat_window: 'communication',
  chart: 'analysis',
  whiteboard: 'analysis',
  comparison_table: 'analysis',
  formula: 'analysis',
  flowchart: 'analysis',
};

function mapToolsForTask(taskType: TaskType, taskIndex: number): TrainingTool[] {
  try {
    const components = getToolsForTask(taskType);
    return components.map((comp, idx) => ({
      id: `tool-${taskIndex}-${idx}`,
      capability: COMPONENT_TO_CAPABILITY[comp.component] || 'reference',
      title: comp.label,
      description: comp.description,
      triggerCondition: {
        taskPhase: taskIndex,
        triggerType: 'manual' as const,
        eventDescription: `在任务${taskIndex + 1}中可使用${comp.label}`,
      },
      icon: comp.icon,
    }));
  } catch {
    // 工具映射失败不影响任务生成
    return [];
  }
}

/**
 * ⭐ 从 AI 生成的 materials 构建实训工具
 * 
 * 这些工具包含学员需要知道的实际信息
 * 只展示给学员，不给 NPC
 */
function buildToolsFromMaterials(
  materials: AICompleteOutput['materials'],
  scenarioTitle: string,
): TrainingTool[] {
  if (!materials || materials.length === 0) {
    log.warn('[buildToolsFromMaterials] 没有材料');
    return [];
  }

  const tools: TrainingTool[] = materials.map((material, index) => ({
    id: `tool-material-${index}`,
    capability: 'reference' as const,
    title: material.title,
    description: `${material.type} - ${material.keyPoints?.slice(0, 2).join('、') || ''}`,
    triggerCondition: {
      taskPhase: 0,
      triggerType: 'manual' as const,
      eventDescription: '学员可随时查看此材料',
    },
    icon: 'file',
    // ⭐ 内容转换为 HTML
    content: {
      type: 'html',
      html: markdownToHTML(material.content, material.title, material.keyPoints),
    },
  }));

  log.info(`[buildToolsFromMaterials] 从 ${materials.length} 个材料生成了 ${tools.length} 个工具`);
  return tools;
}

/**
 * 将 Markdown 内容转换为 HTML（简单实现）
 */
function markdownToHTML(content: string, title: string, keyPoints?: string[]): string {
  // 简单的 Markdown 转 HTML
  let html = content
    // 标题
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    // 粗体
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    // 斜体
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    // 列表
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/^(\d+)\. (.+)$/gm, '<li>$2</li>')
    // 换行
    .replace(/\n\n/g, '</p><p>')
    .replace(/\n/g, '<br>');
  
  // 包装
  html = `<div class="material-content">
    <h2>${title}</h2>
    <p>${html}</p>
    ${keyPoints?.length ? `
      <h3>关键要点</h3>
      <ul>${keyPoints.map(kp => `<li>📌 ${kp}</li>`).join('')}</ul>
    ` : ''}
  </div>`;
  
  return html;
}

// ============================================
// 请求/响应类型
// ============================================

export interface SimpleScenarioRequest {
  userInput: string;
  userRole?: string;
  majorTag?: string;
  // 专业标签详细信息
  majorTagId?: string;
  majorTagName?: string;
  majorTagPath?: string;
  cognitiveLevel?: string;
  knowledgeContext?: string;
  duration?: number;
  taskCount?: number;
  includeChallengeTask?: boolean;
  customHeaders?: Record<string, string>;
}

export interface SimpleScenarioResult {
  demandAnalysis: DemandAnalysisResult;
  rgcConstraints: RGCCConstraintResult;
  worldbook: Worldbook;
  tasks: TrainingTask[];
  taskOBEMapping: TaskOBEMapping[];
  characterRelations: CharacterRelation[];
  npcPrompts: Record<string, string>;
  studentPrompt: string;
  meta: {
    generationTime: number;
    intentConfidence: number;
    sceneType: string;
    difficulty: 'easy' | 'medium' | 'hard';
    generationMode: 'ai' | 'rule';
  };
  validation?: FullValidationResult;
}

// AI 一次生成的输出格式
interface AICompleteOutput {
  sceneType: string;
  difficulty: 'easy' | 'medium' | 'hard';
  studentRole: {
    name: string;         // 角色名（如：张明）
    roleTitle: string;    // 职务名称（如：销售顾问）
    description: string;
    goal: string;
  };
  scene: {
    title: string;
    background: string;
    time: string;
    location: string;
    atmosphere: string;
  };
  characters: Array<{
    name: string;         // 角色姓名（如：李华）
    roleTitle: string;    // 职务名称（如：市场总监）
    roleType: string;     // 角色类型（stakeholder | expert | collaborator）
    gender: 'male' | 'female';
    description: string;
    personality: string;
    goal: string;
    speakingStyle: string;
    initialEmotion: string;
  }>;
  // ⭐ 实训材料（学员必须掌握的信息）
  materials: Array<{
    title: string;          // 材料标题
    type: string;           // 材料类型（如：文档、合同、政策、表格、报告、手册等）
    content: string;        // 材料完整内容（Markdown 格式）
    keyPoints: string[];    // 关键要点（用于快速浏览）
  }>;
  tasks: Array<{
    title: string;
    description: string;
    type: 'choice' | 'input' | 'discussion' | 'analysis';
    objective: string;
    keyPoints: string[];
    successConditions: string[];
  }>;
}

// ============================================
// 简化版生成器
// ============================================

export async function generateSimpleScenario(
  request: SimpleScenarioRequest,
): Promise<SimpleScenarioResult> {
  const startTime = Date.now();

  log.info('[SimpleScenarioGenerator] 开始生成', { input: request.userInput });

  // Step 1: 用规则引擎做需求解构（这一步不调 LLM，很快）
  const demandInput: DemandAnalysisInput = {
    userDemand: request.userInput,
    userRole: request.userRole || '学员',
    majorTag: request.majorTag,
    cognitiveLevel: request.cognitiveLevel,
  };
  const demandResult = analyzeDemand(demandInput);

  log.info('[Step 1] 规则引擎需求解构完成', {
    rCode: demandResult.rCode,
    gCodes: demandResult.gCodes,
    cCode: demandResult.cCode,
  });

  // Step 2: 准备 FactList 和 RGC 约束
  const factList: FactList = {
    sceneBase: demandResult.factListFrame.sceneBase || {
      background: '',
      time: new Date().toLocaleString('zh-CN'),
      location: '待补充',
      purpose: request.userInput,
      sceneType: '',
      coreEvent: '',
    },
    roleFacts: demandResult.factListFrame.roleFacts || [],
    interactionBoundary: demandResult.factListFrame.interactionBoundary || {
      forbiddenContent: [],
      bottomLines: [],
      interactionRules: [],
      extendBoundary: '',
    },
    coreInfo: demandResult.factListFrame.coreInfo || {
      professionalKnowledge: [],
      keyData: {},
    },
    extendRules: demandResult.factListFrame.extendRules || {
      extendRange: '',
      extendBasis: '',
      checkStandard: '',
    },
  };

  const rgcConfig: RGCTriple = {
    rCode: demandResult.rCode,
    gCodes: demandResult.gCodes,
    cCode: demandResult.cCode,
  };
  const rgcConstraints = buildRGCText(rgcConfig, factList);

  // Step 3: 尝试一次 LLM 生成完整场景
  let worldbook: Worldbook;
  let tasks: TrainingTask[];
  let obeMapping: TaskOBEMapping[];
  let generationMode: 'ai' | 'rule' = 'rule';

  const aiResult = await tryAIGeneration(request, demandResult);
  if (aiResult) {
    // AI 成功 → 用 AI 输出构建 worldbook 和 tasks
    generationMode = 'ai';
    worldbook = buildWorldbookFromAI(aiResult, demandResult);
    tasks = buildTasksFromAI(aiResult, demandResult, request);
    obeMapping = buildOBEMappingFromTasks(tasks);
    log.info('[Step 3] AI 一次性生成完成', {
      characterCount: aiResult.characters.length,
      taskCount: aiResult.tasks.length,
      materialCount: aiResult.materials?.length || 0,
    });
  } else {
    // AI 失败 → 全量规则引擎兜底
    worldbook = await generateWorldbookRule(demandResult);
    const taskConfig: TaskGenerationConfig = {
      taskCount: request.taskCount || 4,
      difficultyDistribution: { easy: 0.2, medium: 0.5, hard: 0.3 },
      includeChallengeTask: request.includeChallengeTask || false,
    };
    const taskResult = generateTasksRule(demandResult, worldbook, taskConfig);
    tasks = taskResult.tasks;
    obeMapping = taskResult.obeMapping;
    log.info('[Step 3] 规则引擎兜底生成完成', {
      taskCount: tasks.length,
    });
  }

  // Step 4: 生成角色关系和提示词（纯规则，无 LLM）
  // ⭐ 传入世界书，使用实际角色数据构建关系
  const characterRelations = generateCharacterRelations(demandResult, worldbook);
  const npcPrompts = generateNPCPrompts(worldbook, rgcConstraints);
  const studentPrompt = generateStudentPrompt(worldbook, rgcConstraints, demandResult);

  // Step 5: 验证
  const validation = validateGenerationResult(demandResult, worldbook, tasks);

  const generationTime = Date.now() - startTime;
  log.info('[SimpleScenarioGenerator] 生成完成', { generationTime, generationMode });

  return {
    demandAnalysis: demandResult,
    rgcConstraints,
    worldbook,
    tasks,
    taskOBEMapping: obeMapping,
    characterRelations,
    npcPrompts,
    studentPrompt,
    meta: {
      generationTime,
      intentConfidence: demandResult.parsedIntent?.confidence || 0.5,
      sceneType: demandResult.parsedIntent?.sceneType || '通用场景',
      difficulty: demandResult.parsedIntent?.difficulty || 'medium',
      generationMode,
    },
    validation,
  };
}

// ============================================
// 一次 LLM 调用
// ============================================

async function tryAIGeneration(
  request: SimpleScenarioRequest,
  demandResult: DemandAnalysisResult,
): Promise<AICompleteOutput | null> {
  try {
    const { callLLM } = await import('@/lib/ai/llm');
    const { resolveModel } = await import('@/lib/server/resolve-model');
    const resolved = resolveModel({});

    const rDescription = RELATION_CONFIG[demandResult.rCode]?.name || demandResult.rCode;
    const gDescription = demandResult.gCodes.map(g => GOAL_CONFIG[g]?.name || g).join('、');
    const cDescription = CONSTRAINT_CONFIG[demandResult.cCode]?.name || demandResult.cCode;
    const taskCount = request.taskCount || 4;

    const systemPrompt = `你是一个实训场景设计专家。请根据用户需求，一次性设计出完整的实训场景。
输出严格的 JSON 格式，不要输出任何其他内容。

⚠️ 交互边界约束：学生只能通过文字对话与NPC交流，无法操作任何系统/设备/软件。任务类型只能是 choice/input/discussion/analysis，不能是 operation。NPC不能要求学生"登录系统""使用工具""操作设备"。需要信息时由NPC口述，需要决策时让学生用语言表达。`;

    const userPrompt = `请设计以下实训场景：

**用户需求**：${request.userInput}
**学生角色**：${request.userRole || '学员'}
**专业领域**：${request.majorTagName || request.majorTag || '通用'}${request.majorTagPath ? `（${request.majorTagPath}）` : ''}
**难度**：${demandResult.parsedIntent?.difficulty || 'medium'}
**R/G/C 范式**：${rDescription} / ${gDescription} / ${cDescription}
**NPC 角色类型**：${demandResult.npcRoles.join('、')}
**任务数量**：${taskCount}

---

## 第一步：模拟学员思考

请想象一个学员看到任务描述后的思考过程：

1. 学员看到任务："请完成XXX任务"
2. 学员开始思考：
   - 我需要知道什么信息才能完成这个任务？
   - 这些信息从哪里来？（公司文件、政策法规、历史记录、技术手册...）
   - 如果我不知道这些信息，我能完成任务吗？
3. 列出学员必须掌握的所有材料

---

## 第二步：输出 JSON

请输出以下 JSON 格式：
{
  "sceneType": "场景类型",
  "difficulty": "easy/medium/hard",
  "studentRole": {
    "name": "学生角色名（如：张明）",
    "roleTitle": "职务名称",
    "description": "角色描述",
    "goal": "学生在这个场景中的核心目标"
  },
  "scene": {
    "title": "场景标题",
    "background": "场景背景故事（200-300字）",
    "time": "具体时间",
    "location": "具体地点",
    "atmosphere": "氛围描述"
  },
  "characters": [
    {
      "name": "角色姓名",
      "roleTitle": "职务名称",
      "roleType": "stakeholder/expert/collaborator",
      "gender": "male/female",
      "description": "角色描述",
      "personality": "性格特点",
      "goal": "角色目标",
      "speakingStyle": "说话风格",
      "initialEmotion": "初始情绪"
    }
  ],
  "materials": [
    {
      "title": "材料标题（如：产品手册、补偿标准文件、病历资料等）",
      "type": "材料类型（文档/合同/政策/表格/报告/手册等）",
      "content": "材料的完整内容，使用 Markdown 格式，信息要具体、可用",
      "keyPoints": ["关键要点1", "关键要点2"]
    }
  ],
  "tasks": [
    {
      "title": "任务标题",
      "description": "任务描述（100-200字）",
      "type": "choice/input/discussion/analysis",
      "objective": "任务目标",
      "keyPoints": ["要点1", "要点2"],
      "successConditions": ["成功条件1", "成功条件2"]
    }
  ]
}

---

## ⚠️ materials 是最重要的字段！

**请确保**：
1. 材料内容具体、可用，不能是空话
2. 学员看完材料后，能知道完成任务需要的关键信息
3. 材料数量：2-5 个，根据任务复杂度决定

**示例**：
- 销售场景：产品手册（功能、规格）、价格策略（标价、底价）、客户档案（需求、预算）
- 调解场景：法律法规、补偿标准、当事人档案、历史案例
- 医疗场景：患者病历、检查报告、用药指南
- 法律咨询：相关法条、案例判例、委托人陈述

---

## 设计原则

1. 生成 2-3 个 NPC 角色，每个角色都有明确的目标
2. 任务之间有递进关系
3. 场景背景要真实、具体
4. 角色描述要能让画师生成立绘`;

    const result = await callLLM(
      {
        model: resolved.model,
        system: systemPrompt,
        prompt: userPrompt,
        maxOutputTokens: 8192,
      },
      'simple-scenario-generation',
      { retries: 1 },
    );

    let text = result.text.trim();
    // 去除代码块标记
    if (text.startsWith('```json')) text = text.slice(7);
    else if (text.startsWith('```')) text = text.slice(3);
    if (text.endsWith('```')) text = text.slice(0, -3);
    text = text.trim();

    const parsed = JSON.parse(text);
    // 基础校验
    if (!parsed.scene || !parsed.characters || !parsed.tasks) {
      log.warn('[tryAIGeneration] AI 输出缺少必要字段，使用规则引擎兜底');
      return null;
    }
    if (parsed.characters.length === 0 || parsed.tasks.length === 0) {
      log.warn('[tryAIGeneration] AI 输出角色或任务为空，使用规则引擎兜底');
      return null;
    }
    
    // ⭐ 检查 materials 是否存在
    if (!parsed.materials || parsed.materials.length === 0) {
      log.warn('[tryAIGeneration] ⚠️ AI 输出缺少 materials 字段或为空，学员将无法获取实训材料');
    } else {
      log.info(`[tryAIGeneration] ✅ AI 生成了 ${parsed.materials.length} 个材料`);
    }

    return parsed as AICompleteOutput;
  } catch (err) {
    log.warn('[tryAIGeneration] AI 生成失败，使用规则引擎兜底', {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

// ============================================
// 从 AI 输出构建 Worldbook
// ============================================

function buildWorldbookFromAI(
  ai: AICompleteOutput,
  demandResult: DemandAnalysisResult,
): Worldbook {
  const rgcConfig: RGCTriple = {
    rCode: demandResult.rCode,
    gCodes: demandResult.gCodes,
    cCode: demandResult.cCode,
  };

  // 构建 NPC 角色定义（符合 CharacterDefinition 接口）
  const npcCharacterDefs: import('./worldbook-generator').CharacterDefinition[] = ai.characters.map((char, index) => ({
    characterId: `npc-${index + 1}`,
    characterName: char.name,
    roleType: 'npc' as const,
    roleTitle: char.roleTitle,  // ⭐ 职务名称
    description: char.description,
    personality: char.personality.split(/[、,，]/).filter(Boolean),
    goal: char.goal,
    knowledgeBoundary: {
      knownFacts: char.personality.split(/[、,，]/).filter(Boolean),
      unknownFacts: [],
      expertise: [char.roleType],
      shareableInfo: [],
      secretInfo: [],
    },
    dialogueStyle: char.speakingStyle,
    stance: demandResult.rCode as import('./rgc-types').RelationCode,
    gender: char.gender,
  }));

  return {
    meta: {
      sceneType: ai.sceneType || demandResult.parsedIntent?.sceneType || '通用场景',
      domain: demandResult.majorTag || '通用',
      era: '现代',
      difficulty: ai.difficulty || demandResult.parsedIntent?.difficulty || 'medium',
      rgcConfig,
    },
    sceneFacts: {
      purpose: ai.scene.title || demandResult.factListFrame.sceneBase?.purpose || '',
      background: ai.scene.background || '',
      time: ai.scene.time || new Date().toLocaleString('zh-CN'),
      location: ai.scene.location || '待补充',
      atmosphere: ai.scene.atmosphere || '',
      coreEvent: ai.scene.title || '',
    },
    characters: [
      // 学生角色
      {
        characterId: 'student',
        characterName: ai.studentRole.name,
        roleType: 'student' as const,
        roleTitle: ai.studentRole.roleTitle,  // ⭐ 职务名称
        description: ai.studentRole.description,
        personality: [],
        goal: ai.studentRole.goal,
        knowledgeBoundary: {
          knownFacts: [],
          unknownFacts: [],
        },
        dialogueStyle: '自然表达',
        stance: demandResult.rCode as import('./rgc-types').RelationCode,
      },
      // NPC 角色
      ...npcCharacterDefs,
    ],
    interactionRules: {
      basicRules: ['保持专业态度', '尊重对方'],
      rgcRules: [],
      forbiddenContent: demandResult.factListFrame.interactionBoundary?.forbiddenContent || [],
    },
    knowledgeGraph: [],
    background: ai.scene.background || '',
    // introduction 留空，由前端使用 worldbook 数据自行构建
    npcPrompts: {},
  };
}

// ============================================
// 从 AI 输出构建 Tasks
// ============================================

function buildTasksFromAI(
  ai: AICompleteOutput,
  demandResult: DemandAnalysisResult,
  request: SimpleScenarioRequest,
): TrainingTask[] {
  // ⭐ 从 materials 生成实训工具（学员专属资源）
  const materialTools = buildToolsFromMaterials(ai.materials, ai.scene?.title || '');
  
  return ai.tasks.map((aiTask, index) => {
    const taskType = (aiTask.type || 'discussion') as TaskType;

    // 根据任务类型构建对应的 config
    let config: import('./types').TaskConfig;
    if (taskType === 'choice') {
      config = {
        type: 'choice',
        question: aiTask.description,
        options: aiTask.keyPoints.map((kp, i) => ({ id: `opt-${i}`, text: kp })),
        multiSelect: false,
      };
    } else if (taskType === 'input') {
      config = {
        type: 'input',
        question: aiTask.description,
        placeholder: '请输入你的回答...',
        minLength: 10,
        maxLength: 5000,
      };
    } else if (taskType === 'operation') {
      // ⚠️ operation 类型已弃用，降级为 discussion（学生只能打字对话）
      config = {
        type: 'discussion',
        topic: aiTask.description,
        keyPoints: aiTask.keyPoints,
      };
    } else if (taskType === 'analysis') {
      config = {
        type: 'analysis',
        material: { type: 'document', content: aiTask.description },
        requirements: aiTask.keyPoints,
      };
    } else {
      // discussion (default)
      config = {
        type: 'discussion',
        topic: aiTask.description,
        keyPoints: aiTask.keyPoints || [],
        minContributions: 2,
      };
    }

    // ⭐ 第一个任务使用 materials 生成的工具，后续任务继承
    // 这样学员可以在所有任务中查看产品信息、价格策略等
    const taskTools = index === 0 
      ? materialTools 
      : materialTools; // 所有任务共享同一套材料工具

    return {
      id: `task-${index + 1}`,
      title: aiTask.title,
      description: aiTask.description,
      type: taskType,
      status: (index === 0 ? 'available' : 'locked') as TaskStatus,
      config,
      tools: taskTools,
      completionCriteria: {
        type: 'consensus' as const,
        value: aiTask.objective || '完成互动',
      },
      successConditions: aiTask.successConditions || [],
      scoringDimensions: [
        { name: '专业知识', weight: 0.3, maxScore: 30, description: '是否能准确运用专业知识' },
        { name: '沟通能力', weight: 0.3, maxScore: 25, description: '表达是否清晰、得体' },
        { name: '问题解决', weight: 0.25, maxScore: 25, description: '能否有效解决问题' },
        { name: '职业素养', weight: 0.15, maxScore: 20, description: '态度是否专业、认真' },
      ],
      required: true,
      positioning: {
        sequence: index,
        type: (index === 0 ? 'opening' : index === ai.tasks.length - 1 ? 'closing' : 'core') as
          | 'opening' | 'core' | 'checkpoint' | 'challenge' | 'closing',
      },
      objective: {
        immediate: aiTask.objective || aiTask.title,
        intermediate: aiTask.keyPoints || [],
        ultimate: aiTask.successConditions?.[0] || aiTask.objective,
      },
      motivation: {
        importance: '完成此任务是推进实训的关键',
        consequences: ['无法推进后续任务', '影响整体表现'],
        benefits: ['积累经验', '提升能力'],
      },
      guidance: {
        correctApproach: aiTask.keyPoints || [],
        commonMistakes: ['急躁冒进', '忽略细节'],
        knowledgeCards: [],
        guidanceTriggers: { silenceTooLong: true, deviationDetected: true, mistakeDetected: true },
      },
      evaluation: {
        quantitative: [{ metric: '完成度', target: '100%', weight: 1 }],
        qualitative: [{ dimension: '综合表现', indicators: aiTask.keyPoints || [], weight: 1 }],
        successIndicators: aiTask.successConditions || [],
        failureIndicators: ['未参与互动', '态度不端正'],
      },
      npcBehavior: {
        initialEmotion: ai.characters[0]?.initialEmotion || 'neutral',
        npcGoal: ai.characters[0]?.goal || '推进场景',
        expectedStudentBehavior: aiTask.objective || '积极参与',
      },
    };
  });
}

// ============================================
// OBE 能力映射
// ============================================

function buildOBEMappingFromTasks(tasks: TrainingTask[]): TaskOBEMapping[] {
  return tasks.map(task => ({
    taskId: task.id,
    totalWeight: 1,
    dimensionWeights: [
      { dimensionId: 'communication', weight: 0.3 },
      { dimensionId: 'practical_operation', weight: 0.3 },
      { dimensionId: 'problem_solving', weight: 0.2 },
      { dimensionId: 'teamwork', weight: 0.1 },
      { dimensionId: 'self_learning', weight: 0.1 },
    ],
  }));
}

// ============================================
// 角色关系和提示词（纯规则）
// ============================================

/**
 * ⭐ 重构：使用世界书生成的角色构建角色关系
 * 
 * 设计原则：
 * 1. 世界书是角色的唯一真理源
 * 2. RGC 模式只提供互动风格指导，不覆盖角色身份
 * 3. 角色的职务、立场由世界书决定
 */
function generateCharacterRelations(
  demandResult: DemandAnalysisResult,
  worldbook?: Worldbook,
): CharacterRelation[] {
  // ⭐ 如果有世界书的角色数据，优先使用
  if (worldbook?.characters && worldbook.characters.length > 0) {
    const npcCharacters = worldbook.characters.filter(c => c.roleType === 'npc');
    
    return npcCharacters.map((npc, index) => {
      // 从角色数据中提取信息
      const characterName = npc.characterName;
      const roleTitle = npc.roleTitle || npc.description || '角色';
      
      // ⭐ 从 knowledgeBoundary.expertise 中提取 AI 生成的角色类型
      // expertise 包含 ['stakeholder']、['expert']、['collaborator'] 等值
      const aiRoleType = npc.knowledgeBoundary?.expertise?.[0] || 'collaborator';
      
      // ⭐ 根据 AI 生成的角色类型确定立场
      let stance: CharacterStance = 'participant';
      if (aiRoleType === 'stakeholder') {
        stance = 'proposer'; // 利益相关方提出需求
      } else if (aiRoleType === 'expert') {
        stance = 'evaluator'; // 专家评估方案
      } else if (aiRoleType === 'collaborator') {
        stance = 'participant'; // 协作者共同参与
      }
      
      return {
        characterId: npc.characterId,
        characterName,
        stance,
        publicFacts: [],
        privateFacts: [],
        availableRequests: [],
        stanceDescription: `${roleTitle}`,
        interest: npc.goal || '推进实训场景',
      };
    });
  }
  
  // ⭐ 回退：没有世界书时，使用 RGC 推断的通用角色（兜底逻辑）
  log.warn('[generateCharacterRelations] 没有世界书角色数据，使用 RGC 推断的通用角色');
  const { rCode, npcRoles } = demandResult;
  return npcRoles.map((npcRole, index) => {
    let stance: CharacterStance = 'participant';
    if (rCode === 'R2') stance = 'evaluator';
    else if (rCode === 'R3') stance = 'proposer';
    else if (rCode === 'R4') stance = 'coordinator';

    return {
      characterId: `npc-${index + 1}`,
      characterName: npcRole,
      stance,
      publicFacts: [],
      privateFacts: [],
      availableRequests: [],
      stanceDescription: `${npcRole}的立场`,
      interest: npcRole.includes('客户') ? '获得满意的服务' : '推进实训场景',
    };
  });
}

function generateNPCPrompts(
  worldbook: Worldbook, 
  rgcConstraints: RGCCConstraintResult,
): Record<string, string> {
  const prompts: Record<string, string> = {};
  
  worldbook.characters
    .filter(c => c.roleType === 'npc')
    .forEach(npc => {
      prompts[npc.characterId] = `# 角色设定
${npc.description}

# 知识边界
${rgcConstraints.knowledgeBoundary}

# 互动规则
${rgcConstraints.dialogueRules}`;
    });
  return prompts;
}

function generateStudentPrompt(
  worldbook: Worldbook,
  rgcConstraints: RGCCConstraintResult,
  demandResult: DemandAnalysisResult,
): string {
  return `# 你的角色\n你是${demandResult.studentRole}，正在参与实训。\n\n# 场景背景\n${worldbook.background}\n\n# 你的任务目标\n${rgcConstraints.taskGoal}\n\n# 评估标准\n${rgcConstraints.evaluationCriteria}`;
}
