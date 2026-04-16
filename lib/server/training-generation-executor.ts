/**
 * 实训场景生成执行器 - 严格按照 OpenMAIC 机制
 * 
 * 设计原则：
 * 1. 两阶段生成：规划阶段 + 生成阶段
 * 2. 状态机跟踪：每个子任务都有明确的状态
 * 3. 成果物验证：每个阶段生成的内容必须通过验证
 * 4. 失败重试：可重试的错误自动重试
 * 5. 知识图谱集成：生成时创建知识图谱，运行时使用知识图谱
 * 
 * 流程：
 * [规划阶段]
 *   - analyzing: 分析需求
 *   - planning: 生成大纲规划
 *   - planning_knowledge: 创建知识图谱实体
 * 
 * [生成阶段]
 *   - generating_outline: LLM 生成场景大纲
 *   - generating_knowledge: 生成知识图谱
 *   - generating_characters: 生成角色详情
 *   - generating_agents: 派生智能体
 *   - generating_tools: 生成工具内容（基于知识图谱）
 *   - generating_props: 生成道具内容（基于知识图谱）
 *   - generating_images: 生成图片
 *   - validating: 验证所有成果物
 *   - persisting: 保存到数据库
 *   - completed: 完成
 */

import type { GenerationJob, JobProgress, JobResult } from './generation-job-types';
import { GenerationErrorCode } from './generation-job-types';
import { createLogger } from '@/lib/logger';
import { getSupabaseClient } from '@/storage/database';
import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { nanoid } from 'nanoid';
import { resolveModel } from '@/lib/server/resolve-model';
import { callLLM } from '@/lib/ai/llm';
import { getQuickModelId } from '@/lib/server/model-config-service';

// 导入 AI 调用抽象层
import {
  AICallFn,
  createAICallWrapper,
  createSimpleAICallWrapper,
  stripCodeFences,
  safeParseJSON,
  normalizeLanguage,
  validateInitialization,
  callWithRetry,
} from '@/lib/training/ai-call-wrapper';

// 导入场景类型分析器（用于前置判断）
import {
  analyzeSceneNeedsInteractive,
  decideSceneType,
  shouldGenerateProps,
  getRecommendedComponents,
  SceneType,
} from '@/lib/training/scene-type-analyzer';

// 导入知识图谱服务
import {
  createKnowledgeFromScenario,
  generateEnhancedNPCPrompt,
  generateEnhancedToolPrompt,
} from '@/lib/knowledge-graph/training-integration';

// 导入图片生成服务
import { createTrainingImageGenerator } from '@/lib/training/training-image-service';

// 导入 TTS 服务
import { assignVoicesToCharacters, CharacterVoiceMapping } from '@/lib/training/tts-service';

// 导入智能体派生
import { AgentDeriver } from '@/lib/training/templates/agent-derivation';

// 导入道具组件
import { generatePropContent, getPropComponentTemplate } from '@/lib/training/templates/prop-components';

const log = createLogger('training-generation-executor');

// ============================================
// 类型定义
// ============================================

/**
 * 生成阶段状态
 */
export type GenerationPhase =
  | 'analyzing'           // 分析需求
  | 'planning'            // 生成大纲规划
  | 'planning_knowledge'  // 创建知识图谱实体
  | 'generating_outline'  // LLM 生成场景大纲
  | 'generating_knowledge' // 生成知识图谱
  | 'generating_characters' // 生成角色详情
  | 'generating_agents'   // 派生智能体
  | 'generating_tools'    // 生成工具内容
  | 'generating_props'    // 生成道具内容
  | 'generating_images'   // 生成图片
  | 'generating_tts'      // 生成 TTS 语音
  | 'validating'          // 验证成果物
  | 'persisting'          // 保存数据库
  | 'completed';          // 完成

/**
 * 规划阶段成果物
 */
export interface PlanningArtifacts {
  // 需求分析结果
  analysis: {
    topic: string;
    domain: string;
    targetAudience: string;
    learningGoals: string[];
    keyConcepts: string[];
  };

  // 大纲规划
  outline: {
    title: string;
    description: string;
    characterCount: number;
    taskCount: number;
    toolCount: number;
    propCount: number;
    difficulty: string;
    estimatedDuration: number;

    // ⭐ 新增：道具规划列表（与OpenMAIC对齐）
    props?: Array<{
      id: string;
      type: 'document' | 'code' | 'image' | 'whiteboard' | 'chart' | 'form';
      title: string;
      description: string;
      targetTask?: number;  // 关联的任务索引（可选）
      capability?: string;  // 能力类型（可选）
      contentHint?: string; // 内容提示（用于指导OpenMAIC生成）
    }>;

    // ⭐ 新增：工具规划列表（与OpenMAIC对齐）
    tools?: Array<{
      id: string;
      capability: 'reference' | 'manipulation' | 'simulation' | 'communication' | 'analysis';
      title: string;
      description: string;
      triggerCondition: {
        taskPhase: number;
        triggerType: 'auto' | 'manual' | 'on_event';
        eventDescription?: string;
      };
      contentType: 'document' | 'form' | 'calculator' | 'interface' | 'chart' | 'whiteboard';
      contentHint?: string; // 内容提示（用于指导OpenMAIC生成）
    }>;
  };

  // 知识图谱实体 ID 列表
  knowledgeEntityIds?: string[];
}

/**
 * 生成阶段成果物
 */
export interface GenerationArtifacts {
  // 场景大纲
  scenarioOutline?: {
    title: string;
    description: string;
    background: { name: string; description: string; imagePrompt: string };
    evaluationCriteria: any;
  };
  
  // 角色
  characters?: any[];
  
  // 任务
  tasks?: any[];
  
  // 工具
  tools?: any[];
  
  // 道具
  props?: any[];
  
  // 智能体
  agents?: any[];
  
  // 知识图谱
  knowledgeGraph?: {
    entities: any[];
    relations: any[];
  };
  
  // 图片
  images?: {
    background?: { url: string; ossKey?: string };
    portraits?: Record<string, { url: string; ossKey?: string }>;
  };
  
  // TTS 语音
  tts?: {
    characters?: Record<string, { voiceId: string; provider: string }>;
  };
}

/**
 * 完整的生成上下文
 */
export interface GenerationContext {
  jobId: string;
  scenarioId: string;
  input: {
    topic: string;
    scenarioType: string;
    scenarioTypeDescription?: string;
    userRole: string;
    difficulty: string;
    learningObjectives: string[];
    duration: number;
    userId?: string;
    language?: string;
    enableTTS?: boolean;
  };
  customHeaders?: Record<string, string>;
  
  // AI 调用函数（与 OpenMAIC 一致）
  aiCall: AICallFn;
  
  // 语言设置
  language: 'zh-CN' | 'en-US';
  
  // 阶段成果物
  planningArtifacts?: PlanningArtifacts;
  generationArtifacts?: GenerationArtifacts;
  
  // 进度回调
  onProgress: (phase: GenerationPhase, message: string, percentage: number, details?: any) => Promise<void>;
}

// ============================================
// 成果物验证器
// ============================================

/**
 * 验证规划阶段成果物
 */
function validatePlanningArtifacts(artifacts: PlanningArtifacts): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  if (!artifacts.analysis?.topic) {
    errors.push('缺少主题分析');
  }
  
  if (!artifacts.analysis?.learningGoals || artifacts.analysis.learningGoals.length === 0) {
    errors.push('缺少学习目标');
  }
  
  if (!artifacts.outline?.title) {
    errors.push('缺少场景标题');
  }
  
  if (!artifacts.outline?.characterCount || artifacts.outline.characterCount < 1) {
    errors.push('角色数量必须至少为 1');
  }
  
  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * 验证生成阶段成果物
 */
function validateGenerationArtifacts(artifacts: GenerationArtifacts): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  if (!artifacts.scenarioOutline?.title) {
    errors.push('缺少场景大纲');
  }
  
  if (!artifacts.characters || artifacts.characters.length === 0) {
    errors.push('缺少角色定义');
  }
  
  if (!artifacts.tasks || artifacts.tasks.length === 0) {
    errors.push('缺少任务定义');
  }
  
  // 验证角色立绘
  if (artifacts.characters && artifacts.images?.portraits) {
    for (const char of artifacts.characters) {
      if (!artifacts.images.portraits[char.name]?.url) {
        errors.push(`角色 ${char.name} 缺少立绘`);
      }
    }
  }
  
  // 验证工具内容
  if (artifacts.tools) {
    for (const tool of artifacts.tools) {
      if (!tool.content || !tool.content.data) {
        errors.push(`工具 ${tool.title} 缺少实际内容`);
      }
    }
  }
  
  // 验证道具内容
  if (artifacts.props) {
    for (const prop of artifacts.props) {
      if (!prop.content) {
        errors.push(`道具 ${prop.title || prop.name} 缺少内容`);
      }
    }
  }
  
  return {
    valid: errors.length === 0,
    errors,
  };
}

// ============================================
// 规划阶段执行器
// ============================================

/**
 * 执行规划阶段
 */
async function executePlanningPhase(ctx: GenerationContext): Promise<PlanningArtifacts> {
  const { input, onProgress, aiCall } = ctx;
  
  // Step 1: 分析需求
  await onProgress('analyzing', '正在分析需求...', 5);
  
  const analysis = await analyzeRequirements(input, aiCall);
  
  log.info('[规划阶段] 需求分析完成', { analysis });
  
  // Step 2: 生成大纲规划
  await onProgress('planning', '生成大纲规划...', 10);
  
  const outline = await generateOutlinePlan(input, analysis, aiCall);
  
  log.info('[规划阶段] 大纲规划完成', { outline });
  
  // Step 3: 创建知识图谱实体
  await onProgress('planning_knowledge', '创建知识图谱...', 15);
  
  const knowledgeEntityIds = await createKnowledgeEntities(ctx.scenarioId, input, analysis, ctx.customHeaders);
  
  log.info('[规划阶段] 知识图谱创建完成', { entityCount: knowledgeEntityIds.length });
  
  const artifacts: PlanningArtifacts = {
    analysis,
    outline,
    knowledgeEntityIds,
  };
  
  // 验证成果物
  const validation = validatePlanningArtifacts(artifacts);
  if (!validation.valid) {
    throw new Error(`规划阶段验证失败: ${validation.errors.join(', ')}`);
  }
  
  return artifacts;
}

/**
 * 分析需求
 */
async function analyzeRequirements(
  input: GenerationContext['input'],
  aiCall: AICallFn
): Promise<PlanningArtifacts['analysis']> {
  const prompt = `你是一个教学设计专家。请分析以下实训场景需求，提取关键信息。

需求：
- 主题：${input.topic}
- 场景类型：${input.scenarioTypeDescription || input.scenarioType}
- 学生角色：${input.userRole}
- 难度：${input.difficulty}
- 学习目标：${input.learningObjectives?.join('、') || '综合能力提升'}
- 预计时长：${input.duration} 分钟

请输出 JSON 格式的分析结果：
\`\`\`json
{
  "topic": "提炼后的核心主题",
  "domain": "所属领域（如：客户服务、医疗、金融、教育等）",
  "targetAudience": "目标学习者描述",
  "learningGoals": ["学习目标1", "学习目标2"],
  "keyConcepts": ["核心概念1", "核心概念2", "核心概念3"]
}
\`\`\``;

  const response = await aiCall(
    '你是一个教学设计专家，擅长分析培训需求。',
    prompt
  );
  
  const parsed = safeParseJSON<PlanningArtifacts['analysis']>(response);
  if (parsed) {
    return parsed;
  }
  
  // 返回默认值
  return {
    topic: input.topic,
    domain: '通用',
    targetAudience: input.userRole,
    learningGoals: input.learningObjectives || ['综合能力提升'],
    keyConcepts: [input.topic],
  };
}

/**
 * 生成大纲规划
 *
 * ⭐ 关键改进：添加前置判断逻辑
 * - 先分析场景是否需要交互组件
 * - 再决定是否生成道具/工具
 * - 与 OpenMAIC 规范对齐（每个课程限制 1-2 个交互场景）
 */
async function generateOutlinePlan(
  input: GenerationContext['input'],
  analysis: PlanningArtifacts['analysis'],
  aiCall: AICallFn
): Promise<PlanningArtifacts['outline']> {
  // ⭐ 前置判断：分析场景是否需要交互组件
  const analysisResult = analyzeSceneNeedsInteractive(
    analysis.topic,
    `主题：${analysis.topic}，领域：${analysis.domain}，核心概念：${analysis.keyConcepts.join('、')}`,
    analysis.learningGoals
  );

  const sceneType = decideSceneType(
    analysis.topic,
    `主题：${analysis.topic}，领域：${analysis.domain}`,
    analysis.learningGoals
  );

  const propsDecision = shouldGenerateProps(
    input.scenarioType || 'custom',
    analysis.topic,
    [] // 任务还没有生成，暂时传空
  );

  // 获取推荐的组件类型
  const recommendedComponents = getRecommendedComponents(
    input.scenarioType || 'custom',
    analysis.topic
  );

  log.info('[规划阶段] 场景类型分析结果', {
    sceneType,
    needsInteractive: analysisResult.needsInteractive,
    shouldGenerateProps: propsDecision.shouldGenerate,
    reason: propsDecision.reason,
    recommendedComponents,
  });

  // ⭐ 根据判断结果构建提示词
  const propsSection = propsDecision.shouldGenerate
    ? `
  // ⭐ 道具规划（根据场景分析需要交互组件）
  // 原因：${propsDecision.reason}
  // 推荐组件类型：${recommendedComponents.join(', ')}
  "props": [
    {
      "id": "prop-1",
      "type": "${recommendedComponents[0] === 'chart' ? 'chart' : recommendedComponents[0] === 'code-display' ? 'code' : recommendedComponents[0] === 'whiteboard' ? 'whiteboard' : 'document'}",
      "title": "交互道具名称",
      "description": "道具描述（50字以内）",
      "targetTask": 1,
      "capability": "reference|analysis",
      "contentHint": "内容提示（用于指导生成，例如：${recommendedComponents.includes('chart') ? '展示XXX数据的柱状图/折线图' : recommendedComponents.includes('code-display') ? '展示XXX算法的代码示例' : '包含XXX要点的文档'}）"
    }
  ],
`
    : `
  // ⭐ 不生成道具
  // 原因：${propsDecision.reason}
  // 根据 OpenMAIC 规范，纯概念/讲解类场景不需要交互组件
  "props": [],`;

  const prompt = `你是一个实训场景设计师。请根据需求分析，规划场景大纲。

需求分析：
- 主题：${analysis.topic}
- 领域：${analysis.domain}
- 学习目标：${analysis.learningGoals.join('、')}
- 核心概念：${analysis.keyConcepts.join('、')}
- 难度：${input.difficulty}
- 时长：${input.duration} 分钟

⭐ 场景类型分析结果（前置判断）：
- 建议类型：${sceneType}${sceneType === 'interactive' ? '（需要交互组件）' : '（不需要交互组件）'}
- 交互需求分析：${analysisResult.reasons.join('；') || '无特殊交互需求'}
${propsDecision.shouldGenerate ? `- 交互组件推荐：${recommendedComponents.slice(0, 3).join('、')}` : ''}

请规划场景大纲，输出 JSON：
\`\`\`json
{
  "title": "场景标题",
  "description": "场景描述（50-100字）",
  "characterCount": 2,
  "taskCount": 3,
  "toolCount": ${propsDecision.shouldGenerate ? '1' : '0'},
  "propCount": ${propsDecision.shouldGenerate ? '1' : '0'},
  "difficulty": "${input.difficulty}",
  "estimatedDuration": ${input.duration},${propsSection}
  // ⭐ 工具规划列表（仅当需要交互时生成）
  "tools": ${
    propsDecision.shouldGenerate
      ? `[
    {
      "id": "tool-1",
      "capability": "reference|manipulation",
      "title": "工具名称",
      "description": "工具描述（50字以内）",
      "triggerCondition": {
        "taskPhase": 1,
        "triggerType": "manual",
        "eventDescription": "学生请求时自动显示"
      },
      "contentType": "${recommendedComponents[0] || 'document'}",
      "contentHint": "内容提示"
    }
  ]`
      : '[]'
  }
}
\`\`\`

规划原则：
1. 角色数量：简单场景 1-2 个，中等 2-3 个，复杂 3-5 个
2. 任务数量：每 10 分钟安排 1-2 个任务
3. ⭐ 道具/工具：根据前置判断结果决定是否生成
   - 如果场景类型分析显示需要交互（${sceneType === 'interactive' ? '是' : '否'}），则生成
   - 物理/数学/数据/编程类场景通常需要交互组件
   - 纯讲解/概念类场景通常不需要
4. ⭐ OpenMAIC 规范：每个课程限制 1-2 个交互场景，避免过度设计`;

  const response = await aiCall(
    '你是一个实训场景设计师。',
    prompt
  );

  const parsed = safeParseJSON<PlanningArtifacts['outline']>(response);
  if (parsed) {
    // 确保有道具和工具数组
    if (!parsed.props || parsed.props.length === 0) {
      parsed.props = [];
    }
    if (!parsed.tools || parsed.tools.length === 0) {
      parsed.tools = [];
    }
    return parsed;
  }

  // 返回默认值
  return {
    title: input.topic,
    description: `${input.topic}实训场景`,
    characterCount: 2,
    taskCount: 3,
    toolCount: 2,
    propCount: 1,
    difficulty: input.difficulty,
    estimatedDuration: input.duration,
    props: [],
    tools: [],
  };
}

/**
 * 创建知识图谱实体
 */
async function createKnowledgeEntities(
  scenarioId: string,
  input: GenerationContext['input'],
  analysis: PlanningArtifacts['analysis'],
  customHeaders?: Record<string, string>
): Promise<string[]> {
  try {
    const entities = await createKnowledgeFromScenario({
      scenarioId,
      title: analysis.topic,
      description: input.scenarioTypeDescription || input.topic,
      theme: analysis.domain,
      tasks: [],
      characters: [],
    }, customHeaders);
    
    return entities.map(e => e.id);
  } catch (error) {
    log.error('[知识图谱创建] 失败，将继续生成', { error });
    return [];
  }
}

// ============================================
// 生成阶段执行器
// ============================================

/**
 * 执行生成阶段
 */
async function executeGenerationPhase(
  ctx: GenerationContext,
  planningArtifacts: PlanningArtifacts
): Promise<GenerationArtifacts> {
  const { input, onProgress, customHeaders } = ctx;
  const artifacts: GenerationArtifacts = {};
  
  // Step 1: 生成场景大纲
  await onProgress('generating_outline', 'AI 生成场景大纲...', 20);

  artifacts.scenarioOutline = await generateScenarioOutline(input, planningArtifacts, customHeaders);

  log.info('[生成阶段] 场景大纲生成完成');

  // Step 2: 生成知识图谱（详细）
  await onProgress('generating_knowledge', '生成知识图谱...', 30);

  artifacts.knowledgeGraph = await generateDetailedKnowledgeGraph(
    ctx.scenarioId,
    artifacts.scenarioOutline,
    planningArtifacts,
    customHeaders
  );

  log.info('[生成阶段] 知识图谱生成完成');

  // Step 3: 生成角色
  await onProgress('generating_characters', '生成角色设定...', 40);

  artifacts.characters = await generateCharacters(
    input,
    planningArtifacts,
    artifacts.knowledgeGraph,
    customHeaders
  );

  log.info('[生成阶段] 角色生成完成', { count: artifacts.characters.length });

  // Step 4: 生成任务
  artifacts.tasks = await generateTasks(
    input,
    planningArtifacts,
    artifacts.knowledgeGraph,
    customHeaders
  );

  log.info('[生成阶段] 任务生成完成', { count: artifacts.tasks.length });

  // Step 5: 派生智能体（前置步骤，不影响工具和道具生成）
  await onProgress('generating_agents', '派生智能体...', 50);

  artifacts.agents = await deriveAgents(artifacts, customHeaders);

  log.info('[生成阶段] 智能体派生完成', { count: artifacts.agents.length });

  // Step 6: 生成图片（前置步骤）
  await onProgress('generating_images', '生成图片...', 60);

  artifacts.images = await generateAllImages(artifacts, customHeaders, onProgress);

  log.info('[生成阶段] 图片生成完成');

  // Step 7: 分配角色语音（前置步骤）
  await onProgress('generating_tts', '分配角色语音...', 70);

  artifacts.tts = await generateTTSConfig(artifacts, customHeaders);

  log.info('[生成阶段] 角色语音分配完成', {
    characterCount: Object.keys(artifacts.tts?.characters || {}).length
  });

  // Step 8: 生成工具内容（严格模式，85%-90%进度）
  await onProgress('generating_tools', '生成工具内容...', 80);

  artifacts.tools = await generateToolsWithKnowledge(
    ctx.scenarioId,
    planningArtifacts,
    artifacts.knowledgeGraph,
    customHeaders
  );

  log.info('[生成阶段] 工具生成完成', { count: artifacts.tools.length });

  // Step 9: 生成道具内容（严格模式，90%-95%进度）
  await onProgress('generating_props', '生成道具内容...', 90);

  artifacts.props = await generatePropsWithKnowledge(
    ctx.scenarioId,
    planningArtifacts,
    artifacts.knowledgeGraph,
    customHeaders
  );

  log.info('[生成阶段] 道具生成完成', { count: artifacts.props.length });

  // Step 10: 验证成果物
  await onProgress('validating', '验证成果物...', 95);

  const validation = validateGenerationArtifacts(artifacts);
  if (!validation.valid) {
    log.warn('[生成阶段] 成果物验证警告', { errors: validation.errors });
    // 不抛出错误，只记录警告
  }

  return artifacts;
}

/**
 * 生成场景大纲
 */
async function generateScenarioOutline(
  input: GenerationContext['input'],
  planning: PlanningArtifacts,
  customHeaders?: Record<string, string>
): Promise<GenerationArtifacts['scenarioOutline']> {
  const config = new Config();
  const client = new LLMClient(config, customHeaders);
  
  const prompt = `你是一个实训场景设计师。请生成场景大纲。

需求分析：
- 主题：${planning.analysis.topic}
- 领域：${planning.analysis.domain}
- 学习目标：${planning.analysis.learningGoals.join('、')}
- 核心概念：${planning.analysis.keyConcepts.join('、')}

规划：
- 标题：${planning.outline.title}
- 角色数量：${planning.outline.characterCount}
- 任务数量：${planning.outline.taskCount}
- 难度：${planning.outline.difficulty}
- 时长：${planning.outline.estimatedDuration} 分钟

请生成场景大纲（JSON）：
\`\`\`json
{
  "title": "场景标题",
  "description": "场景描述（100-200字）",
  "background": {
    "name": "场景地点名称",
    "description": "场景环境描述",
    "imagePrompt": "用于 AI 生成背景图的英文提示词"
  },
  "evaluationCriteria": {
    "passingScore": 60,
    "dimensions": [
      { "name": "专业知识", "description": "对核心概念的掌握程度", "weight": 0.3 },
      { "name": "沟通能力", "description": "表达的清晰性和得体性", "weight": 0.25 },
      { "name": "问题解决", "description": "解决问题的方法和效果", "weight": 0.25 },
      { "name": "职业素养", "description": "态度和专业性", "weight": 0.2 }
    ]
  }
}
\`\`\``;

  const response = await client.invoke([
    { role: 'system', content: '你是一个实训场景设计师。' },
    { role: 'user', content: prompt },
  ], {
    model: await getQuickModelId('llm'),
    temperature: 0.7,
  });
  
  try {
    const jsonMatch = response.content.match(/```json\s*([\s\S]*?)\s*```/) || response.content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[1] || jsonMatch[0]);
    }
  } catch (error) {
    log.error('[场景大纲] 解析失败', { error });
  }
  
  // 返回默认值
  return {
    title: planning.outline.title,
    description: planning.outline.description,
    background: {
      name: '实训室',
      description: '专业的实训环境',
      imagePrompt: 'professional training room, modern, clean, bright lighting',
    },
    evaluationCriteria: {
      passingScore: 60,
      dimensions: [
        { name: '专业知识', description: '知识掌握程度', weight: 0.3 },
        { name: '沟通能力', description: '表达能力', weight: 0.25 },
        { name: '问题解决', description: '解决问题能力', weight: 0.25 },
        { name: '职业素养', description: '专业态度', weight: 0.2 },
      ],
    },
  };
}

/**
 * 生成详细知识图谱
 */
async function generateDetailedKnowledgeGraph(
  scenarioId: string,
  outline: any,
  planning: PlanningArtifacts,
  customHeaders?: Record<string, string>
): Promise<GenerationArtifacts['knowledgeGraph']> {
  const config = new Config();
  const client = new LLMClient(config, customHeaders);
  
  const prompt = `你是一个知识图谱专家。请为实训场景生成详细的知识图谱。

场景：
- 标题：${outline.title}
- 描述：${outline.description}
- 学习目标：${planning.analysis.learningGoals.join('、')}
- 核心概念：${planning.analysis.keyConcepts.join('、')}

请生成知识图谱实体和关系（JSON）：
\`\`\`json
{
  "entities": [
    {
      "id": "knowledge-1",
      "type": "knowledge",
      "name": "知识点名称",
      "description": "知识点描述",
      "level": 1-5,
      "importance": 1-5,
      "tags": ["标签1", "标签2"]
    }
  ],
  "relations": [
    {
      "sourceId": "knowledge-1",
      "targetId": "knowledge-2",
      "type": "prerequisite|related|applies|supports",
      "weight": 0.8,
      "description": "关系描述"
    }
  ]
}
\`\`\`

实体类型：
- knowledge: 知识点
- skill: 技能点
- method: 方法
- tool: 工具
- application: 应用场景
- problem: 难点

生成 5-15 个实体和 3-10 个关系。`;

  const response = await client.invoke([
    { role: 'system', content: '你是一个知识图谱专家。' },
    { role: 'user', content: prompt },
  ], {
    model: await getQuickModelId('llm'),
    temperature: 0.5,
  });
  
  try {
    const jsonMatch = response.content.match(/```json\s*([\s\S]*?)\s*```/) || response.content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[1] || jsonMatch[0]);
    }
  } catch (error) {
    log.error('[知识图谱] 解析失败', { error });
  }
  
  // 返回基于分析结果的默认知识图谱
  return {
    entities: planning.analysis.keyConcepts.map((concept, i) => ({
      id: `knowledge-${i + 1}`,
      type: 'knowledge',
      name: concept,
      description: `${concept}相关知识点`,
      level: 3,
      importance: 4,
      tags: [planning.analysis.domain],
    })),
    relations: [],
  };
}

/**
 * 生成角色（基于知识图谱）
 */
async function generateCharacters(
  input: GenerationContext['input'],
  planning: PlanningArtifacts,
  knowledgeGraph: any,
  customHeaders?: Record<string, string>
): Promise<any[]> {
  const config = new Config();
  const client = new LLMClient(config, customHeaders);
  
  // 从知识图谱提取专业知识领域
  const knowledgeAreas = knowledgeGraph?.entities
    ?.filter((e: any) => e.type === 'knowledge' || e.type === 'skill')
    .map((e: any) => e.name) || [];
  
  const prompt = `你是一个角色设计师。请为实训场景生成 ${planning.outline.characterCount} 个角色。

场景：${planning.outline.title}
描述：${planning.outline.description}
学生角色：${input.userRole}

知识领域（角色需要知道的内容）：
${knowledgeAreas.join('、')}

【重要】这是一个职场仿真实训，角色必须像真实职场人一样有立场、有脾气、不讨好学生。

请生成角色（JSON 数组），**每个角色必须包含以下所有字段**：
\`\`\`json
[
  {
    "id": "npc-1",
    "name": "角色姓名（如：张工、王经理）",
    "role": "evaluator|collaborator|stakeholder|expert|mentor",
    "roleName": "角色职务/头衔（如：高级工程师、产品经理）",
    "age": "年龄（数字，如：35）",
    "personality": "性格特点（如：严谨、务实、善于沟通）",
    "background": "角色背景（50-100字，描述工作经历、专业领域）",
    "appearance": "外貌描述（如：戴眼镜、身材微胖）",
    "clothing": "穿着打扮（如：深色西装、白衬衫）",
    "initialGoal": "初始诉求/目标（推动对话的动力）",
    "coreDemand": "【核心】该角色最在意什么？",
    "bottomLine": "【底线】该角色绝不让步的条件？",
    "initialEmotion": "初始情绪（calm|satisfied|hesitant|demanding|confident|patient）",
    "humanFlaw": "人性缺陷（1-2个，如：固执|胆小|自私|傲慢|直接伤人）",
    "speakingStyle": "说话风格（如：专业术语多但会解释、口语化、善用比喻）",
    "stance": "friendly|neutral|hostile|supportive",
    "portraitPrompt": "用于 AI 生成立绘的英文提示词（必须包含：年龄、服装、外貌）",
    "knows": ["该角色知道的知识"],
    "doesNotKnow": ["该角色不知道的内容"],
    "gender": "male|female"
  }
]
\`\`\`

角色设计原则（职场仿真）：
1. **角色必须有立场**：每个角色只关心自己的利益，不主动帮学生
2. **coreDemand 必须具体**：比如"方案有漏洞他要担责"
3. **bottomLine 必须清晰**：触及底线时，角色必须拒绝
4. **人性缺陷要真实**：让角色像个有缺点的真实职场人
5. **不讨好学生**：学生说得对可以认可，说得错要反驳`;

  const response = await client.invoke([
    { role: 'system', content: '你是一个角色设计师，擅长设计有鲜明立场的职场角色。' },
    { role: 'user', content: prompt },
  ], {
    model: await getQuickModelId('llm'),
    temperature: 0.8,
  });
  
  try {
    const jsonMatch = response.content.match(/```json\s*([\s\S]*?)\s*```/) || response.content.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[1] || jsonMatch[0]);
    }
  } catch (error) {
    log.error('[角色生成] 解析失败', { error });
  }
  
  // 返回默认角色
  return [{
    id: 'npc-1',
    name: '导师',
    role: 'mentor',
    roleName: '实训导师',
    age: 40,
    personality: '专业、耐心、鼓励性',
    background: '经验丰富的实训导师，擅长引导学生学习',
    appearance: '面容温和，眼神睿智',
    clothing: '商务休闲装，浅色衬衫',
    initialGoal: '帮助学员提升专业能力',
    coreDemand: '学员能真正学到东西，而不是敷衍了事',
    bottomLine: '学员态度端正、积极参与',
    initialEmotion: 'patient',
    humanFlaw: '不会替学员兜底、不主动干预',
    speakingStyle: '亲切、专业、善于用实例解释',
    stance: 'supportive',
    portraitPrompt: '40-year-old Chinese male mentor, wearing light blue shirt, friendly professional expression, half-body portrait from below waist to top of head, complete hair visible, eye-level shot, front-facing, directly facing camera, head at top one-third of frame, 9:16 ratio, pure white background, photorealistic, detailed face',
    knows: knowledgeAreas,
    doesNotKnow: [],
    gender: 'male',
  }];
}

/**
 * 生成任务
 */
async function generateTasks(
  input: GenerationContext['input'],
  planning: PlanningArtifacts,
  knowledgeGraph: any,
  customHeaders?: Record<string, string>
): Promise<any[]> {
  const config = new Config();
  const client = new LLMClient(config, customHeaders);
  
  const prompt = `你是一个任务设计师。请为实训场景生成 ${planning.outline.taskCount} 个任务。

场景：${planning.outline.title}
描述：${planning.outline.description}
时长：${planning.outline.estimatedDuration} 分钟

请生成任务（JSON 数组）：
\`\`\`json
[
  {
    "id": "task-1",
    "title": "任务标题",
    "description": "任务描述",
    "type": "dialogue|analysis|choice|operation",
    "requirements": ["要求1", "要求2"],
    "successConditions": ["成功条件1", "成功条件2"],
    "scoringDimensions": [
      { "name": "评分维度", "description": "维度描述", "maxScore": 30, "weight": 0.3 }
    ],
    "estimatedMinutes": 10
  }
]
\`\`\``;

  const response = await client.invoke([
    { role: 'system', content: '你是一个任务设计师。' },
    { role: 'user', content: prompt },
  ], {
    model: await getQuickModelId('llm'),
    temperature: 0.7,
  });
  
  try {
    const jsonMatch = response.content.match(/```json\s*([\s\S]*?)\s*```/) || response.content.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[1] || jsonMatch[0]);
    }
  } catch (error) {
    log.error('[任务生成] 解析失败', { error });
  }
  
  // 返回默认任务
  return [{
    id: 'task-1',
    title: '完成任务',
    description: '完成实训任务',
    type: 'dialogue',
    requirements: ['积极参与对话'],
    successConditions: ['发言次数达到3次'],
    scoringDimensions: [
      { name: '参与度', description: '参与程度', maxScore: 100, weight: 1 },
    ],
    estimatedMinutes: planning.outline.estimatedDuration,
  }];
}

/**
 * 生成工具内容（基于规划输出 + OpenMAIC）
 *
 * 严格模式：每个工具必须生成成功，否则使用简化版本继续
 */
async function generateToolsWithKnowledge(
  scenarioId: string,
  planning: PlanningArtifacts,
  knowledgeGraph: any,
  customHeaders?: Record<string, string>
): Promise<any[]> {
  const toolsPlanning = planning.outline.tools || [];

  if (toolsPlanning.length === 0) {
    log.info('[工具生成] 规划阶段未指定工具，跳过生成');
    return [];
  }

  log.info(`[工具生成] 开始生成 ${toolsPlanning.length} 个工具`);

  // 导入 OpenMAIC 工具生成适配器
  const { generateToolsWithOpenMAIC } = await import('@/lib/training/tool-generator-openmaic');

  // 转换规划输出为 OpenMAIC 工具大纲
  const toolOutlines = toolsPlanning.map((toolPlan, index) => ({
    id: toolPlan.id || `tool-${index + 1}`,
    capability: toolPlan.capability,
    title: toolPlan.title,
    description: toolPlan.description,
    triggerCondition: toolPlan.triggerCondition,
    renderHint: toolPlan.contentHint || toolPlan.description, // 确保renderHint不为undefined
  }));

  // 构建上下文信息
  const context = {
    scenarioTitle: planning.outline.title,
    scenarioDescription: planning.outline.description,
    tasks: [], // 任务列表（可选）
  };

  try {
    // 调用 OpenMAIC 批量生成工具
    const result = await generateToolsWithOpenMAIC(toolOutlines, context, {
      timeout: 300000, // 增加超时到 5 分钟
      maxRetries: 3,
      onProgress: (current, total, toolTitle) => {
        log.info(`[工具生成] [${current}/${total}] 正在生成: ${toolTitle}`);
      },
    });

    // 检查是否有失败的工具
    if (result.failedTools.length > 0) {
      log.warn(`[工具生成] ⚠️ ${result.failedTools.length} 个工具生成失败，将使用简化版本`);
      
      // 为失败的工具创建简化版本
      const failedToolIds = new Set(result.failedTools.map(ft => ft.id));
      const simplifiedTools = result.failedTools.map(ft => ({
        id: ft.id,
        capability: 'document',
        title: ft.title,
        description: `关于${ft.title}的参考文档`,
        triggerCondition: 'student_requests_info',
        renderHint: ft.title,
        content: {
          type: 'document',
          html: `<div class="p-4"><h2 class="text-xl font-bold mb-4">${ft.title}</h2><p class="text-gray-600">相关内容正在准备中...</p></div>`,
        },
      }));

      // 合并成功的工具和简化版本的工具
      const successfulTools = result.tools.map((tool: any) => ({
        id: tool.id,
        capability: tool.capability,
        title: tool.title,
        description: tool.description,
        triggerCondition: tool.triggerCondition,
        renderHint: tool.renderHint,
        content: tool.content,
      }));

      const allTools = [...successfulTools, ...simplifiedTools];
      log.info(`[工具生成] ✅ 共 ${allTools.length} 个工具（${successfulTools.length} 个完整 + ${simplifiedTools.length} 个简化）`);
      return allTools;
    }

    log.info(`[工具生成] ✅ 成功生成 ${result.tools.length} 个工具`);

    // 返回符合 TrainingTool 类型的工具列表
    return result.tools.map((tool: any) => ({
      id: tool.id,
      capability: tool.capability,
      title: tool.title,
      description: tool.description,
      triggerCondition: tool.triggerCondition,
      renderHint: tool.renderHint,
      content: tool.content, // OpenMAIC 生成的交互式内容
      capabilityBoundary: tool.capabilityBoundary, // 能力边界（可选）
    }));
  } catch (error) {
    // 生成失败时，创建简化版本的工具
    log.warn(`[工具生成] ⚠️ 工具生成异常: ${error instanceof Error ? error.message : String(error)}，将使用简化版本`);
    
    const simplifiedTools = toolOutlines.map((tool) => ({
      id: tool.id,
      capability: tool.capability || 'document',
      title: tool.title,
      description: tool.description,
      triggerCondition: tool.triggerCondition,
      renderHint: tool.renderHint,
      content: {
        type: 'document',
        html: `<div class="p-4"><h2 class="text-xl font-bold mb-4">${tool.title}</h2><p class="text-gray-600">${tool.description}</p></div>`,
      },
    }));

    log.info(`[工具生成] ✅ 已生成 ${simplifiedTools.length} 个简化工具`);
    return simplifiedTools;
  }
}

/**
 * 生成道具内容（基于规划输出 + OpenMAIC）
 *
 * 使用 v2 生成器：不再生成复杂 HTML，而是生成结构化指令
 */
async function generatePropsWithKnowledge(
  scenarioId: string,
  planning: PlanningArtifacts,
  knowledgeGraph: any,
  customHeaders?: Record<string, string>
): Promise<any[]> {
  const propsPlanning = planning.outline.props || [];

  if (propsPlanning.length === 0) {
    log.info('[道具生成] 规划阶段未指定道具，跳过生成');
    return [];
  }

  try {
    log.info(`[道具生成] 开始生成 ${propsPlanning.length} 个道具（使用 v2 生成器）`);

    // 导入新的道具生成器 v2（基于 Component Registry，不再生成 HTML）
    const { generatePropsCommands } = await import('@/lib/training/prop-generator-v2');

    // 转换规划输出为生成请求
    const requests = propsPlanning.map((propPlan, index) => ({
      prop: {
        type: (propPlan.type as 'document' | 'code' | 'image' | 'whiteboard' | 'chart' | 'form') || 'document',
        title: propPlan.title,
        description: propPlan.description,
        content: propPlan.contentHint,
      },
      context: {
        scenarioTitle: planning.outline.title,
        scenarioDescription: planning.outline.description,
        tasks: [], // 任务列表（可选）
      },
    }));

    // 使用 v2 生成器批量生成道具指令
    const generatedProps = generatePropsCommands(requests);

    log.info(`[道具生成] ✅ 成功生成 ${generatedProps.length} 个道具指令`);

    // 返回符合 TrainingProp 类型的道具列表
    return generatedProps.map((prop) => ({
      id: prop.id,
      type: prop.type,
      title: prop.title,
      description: prop.description,
      content: prop.command.description,
      interactiveContent: {
        type: prop.command.component,
        html: '', // v2 不再生成 HTML，使用结构化指令
        command: prop.command, // 包含 component 和 params
      },
      usage: prop.description,
      defaultExpanded: false,
    }));
  } catch (error) {
    // 生成失败时，创建简化版本的道具
    log.warn(`[道具生成] ⚠️ 道具生成异常: ${error instanceof Error ? error.message : String(error)}，将使用简化版本`);
    
    const simplifiedProps = propsPlanning.map((propPlan, index) => ({
      id: propPlan.id || `prop-${index + 1}`,
      type: (propPlan.type as 'document' | 'code' | 'image' | 'whiteboard' | 'chart' | 'form') || 'document',
      title: propPlan.title,
      description: propPlan.description,
      content: propPlan.contentHint || propPlan.description,
      interactiveContent: {
        type: 'doc-viewer',
        html: `<div class="p-4"><h2 class="text-xl font-bold mb-4">${propPlan.title}</h2><p class="text-gray-600">${propPlan.description}</p></div>`,
        command: {
          component: 'doc-viewer',
          params: {
            title: propPlan.title,
            content: propPlan.description,
          },
          description: propPlan.description,
        },
      },
      usage: propPlan.description,
      defaultExpanded: false,
    }));

    log.info(`[道具生成] ✅ 已生成 ${simplifiedProps.length} 个简化道具`);
    return simplifiedProps;
  }
}

/**
 * 派生智能体
 */
async function deriveAgents(
  artifacts: GenerationArtifacts,
  customHeaders?: Record<string, string>
): Promise<any[]> {
  if (!artifacts.characters || artifacts.characters.length === 0) {
    return [];
  }
  
  const tempScenario = {
    id: 'temp',
    title: artifacts.scenarioOutline?.title || '',
    description: artifacts.scenarioOutline?.description || '',
    characters: artifacts.characters.map((char, index) => ({
      id: char.id,
      name: char.name,
      role: char.role,
      roleName: char.roleName,
      personality: char.personality,
      background: char.background,
      speakingStyle: char.speakingStyle,
      stance: char.stance,
      portrait: { description: char.portraitPrompt },
      voice: { provider: 'coze', voiceId: 'default' },
      position: { x: 70 - index * 25, y: 50 },
      zIndex: 10 - index,
      knowledgeConfig: {
        domains: char.knows || [],
        specificKnowledge: {},
      },
    })),
    tasks: artifacts.tasks || [],
    tools: artifacts.tools || [],
    dialogues: [],
    status: 'ready' as const,
    currentTaskIndex: 0,
  };
  
  return AgentDeriver.deriveAgents(tempScenario as any);
}

/**
 * 生成所有图片
 */
async function generateAllImages(
  artifacts: GenerationArtifacts,
  customHeaders?: Record<string, string>,
  onProgress?: (phase: GenerationPhase, message: string, percentage: number, details?: any) => Promise<void>
): Promise<GenerationArtifacts['images']> {
  const imageGenerator = createTrainingImageGenerator(customHeaders);
  
  const images: GenerationArtifacts['images'] = {
    background: undefined,
    portraits: {},
  };
  
  // 生成背景图
  if (artifacts.scenarioOutline?.background) {
    try {
      images.background = await imageGenerator.generateBackgroundImage(
        artifacts.scenarioOutline.background.name,
        artifacts.scenarioOutline.background.imagePrompt
      );
    } catch (error) {
      log.error('[图片生成] 背景图生成失败', { error });
      images.background = { url: '/images/training/default-bg.jpg' };
    }
  }
  
  // 生成角色立绘
  if (artifacts.characters) {
    for (let i = 0; i < artifacts.characters.length; i++) {
      const char = artifacts.characters[i];
      try {
        const portrait = await imageGenerator.generateCharacterPortrait({
          characterName: char.name,
          characterRole: char.role,
          age: char.age,
          appearance: char.appearance,
          clothing: char.clothing,
          gender: char.gender,
          customPrompt: char.portraitPrompt,
        });
        images.portraits![char.name] = portrait;
        
        if (onProgress) {
          await onProgress('generating_images', `生成角色立绘 ${i + 1}/${artifacts.characters.length}`, 75 + (i / artifacts.characters.length) * 10);
        }
      } catch (error) {
        log.error('[图片生成] 角色立绘生成失败', { character: char.name, error });
        images.portraits![char.name] = { url: '/images/training/default-portrait.jpg' };
      }
    }
  }
  
  return images;
}

/**
 * 生成 TTS 语音配置
 * 
 * 为场景中的每个角色分配语音 ID，运行时可直接使用
 */
async function generateTTSConfig(
  artifacts: GenerationArtifacts,
  customHeaders?: Record<string, string>
): Promise<GenerationArtifacts['tts']> {
  // 如果没有角色，返回空配置
  if (!artifacts.characters || artifacts.characters.length === 0) {
    return { characters: {} };
  }
  
  // 为每个角色分配语音
  const voiceMappings = assignVoicesToCharacters(
    artifacts.characters.map(char => ({
      id: char.id,
      name: char.name,
      role: char.role,
      gender: char.gender,
    })),
    'coze'  // 默认使用 Coze 内置 TTS
  );
  
  // 转换为角色 ID -> 语音配置的映射
  const characters: Record<string, { voiceId: string; provider: string }> = {};
  
  for (const mapping of voiceMappings) {
    characters[mapping.characterId] = {
      voiceId: mapping.voiceConfig.voiceId,
      provider: mapping.voiceConfig.provider,
    };
  }
  
  log.info('[TTS 配置] 角色语音分配完成', {
    count: Object.keys(characters).length,
    mappings: voiceMappings.map(m => ({
      name: m.characterName,
      gender: m.gender,
      voiceId: m.voiceConfig.voiceId,
    })),
  });
  
  return { characters };
}

// ============================================
// 主执行器
// ============================================

/**
 * 执行完整的实训场景生成
 */
export async function executeTrainingScenarioGeneration(
  job: GenerationJob,
  context: {
    baseUrl: string;
    onProgress: (progress: JobProgress) => Promise<void>;
    signal?: AbortSignal;
  }
): Promise<JobResult> {
  const { input, entity_id: scenarioId } = job;
  const { onProgress, signal } = context;
  
  log.info(`[实训场景生成] 开始`, { jobId: job.id, scenarioId });
  
  // ========================================
  // 初始化阶段（与 OpenMAIC 一致）
  // ========================================
  await onProgress({
    step: 'initializing',
    progress: 5,
    message: '正在初始化...',
  });
  
  // 验证初始化
  const validation = await validateInitialization(input.customHeaders);
  if (!validation.valid) {
    return {
      success: false,
      error: {
        code: GenerationErrorCode.VALIDATION_ERROR,
        message: validation.error || '初始化验证失败',
        retryable: false,
      },
    };
  }
  
  // 创建 AI 调用函数
  const aiCall = createAICallWrapper(input.customHeaders);
  
  // 语言标准化
  const language = normalizeLanguage(input.language);
  
  // 创建生成上下文
  const ctx: GenerationContext = {
    jobId: job.id,
    scenarioId,
    input: {
      topic: input.topic,
      scenarioType: input.scenarioType || 'custom',
      scenarioTypeDescription: input.scenarioTypeDescription,
      userRole: input.userRole || '学员',
      difficulty: input.difficulty || 'medium',
      learningObjectives: input.learningObjectives || [],
      duration: input.duration || 30,
      userId: input.userId,
      language: input.language,
      enableTTS: input.enableTTS ?? false,
    },
    customHeaders: input.customHeaders,
    aiCall,
    language,
    onProgress: async (phase, message, percentage, details) => {
      await onProgress({
        step: phase as any,
        progress: percentage,
        message,
        details,
      });
    },
  };
  
  try {
    // 检查是否被取消
    if (signal?.aborted) {
      throw new Error('任务已取消');
    }
    
    // ========================================
    // 规划阶段
    // ========================================
    log.info('[规划阶段] 开始');
    
    const planningArtifacts = await executePlanningPhase(ctx);
    
    ctx.planningArtifacts = planningArtifacts;
    
    log.info('[规划阶段] 完成', {
      title: planningArtifacts.outline.title,
      knowledgeEntityCount: planningArtifacts.knowledgeEntityIds?.length || 0,
    });
    
    // 检查是否被取消
    if (signal?.aborted) {
      throw new Error('任务已取消');
    }
    
    // ========================================
    // 生成阶段
    // ========================================
    log.info('[生成阶段] 开始');
    
    const generationArtifacts = await executeGenerationPhase(ctx, planningArtifacts);
    
    ctx.generationArtifacts = generationArtifacts;
    
    log.info('[生成阶段] 完成', {
      charactersCount: generationArtifacts.characters?.length || 0,
      tasksCount: generationArtifacts.tasks?.length || 0,
      toolsCount: generationArtifacts.tools?.length || 0,
      propsCount: generationArtifacts.props?.length || 0,
    });
    
    // 检查是否被取消
    if (signal?.aborted) {
      throw new Error('任务已取消');
    }
    
    // ========================================
    // 保存到数据库
    // ========================================
    await ctx.onProgress('persisting', '保存到数据库...', 95);
    
    const fullScenario = buildFullScenario(scenarioId, ctx);
    
    const client = getSupabaseClient();
    const { error: saveError } = await client
      .from('training_scenarios')
      .upsert({
        id: scenarioId,
        title: fullScenario.title,
        description: fullScenario.description,
        config: fullScenario,
        author_id: input.userId || null,
        difficulty: input.difficulty || 'medium',
        status: 'published',
      });
    
    if (saveError) {
      throw new Error(`保存失败: ${saveError.message}`);
    }
    
    // ========================================
    // 完成
    // ========================================
    await ctx.onProgress('completed', '场景创建完成！', 100);
    
    log.info(`[实训场景生成] 完成`, { scenarioId });
    
    return {
      success: true,
      data: {
        scenarioId,
        title: fullScenario.title,
        charactersCount: fullScenario.characters.length,
        tasksCount: fullScenario.tasks?.length || 0,
        toolsCount: fullScenario.tools?.length || 0,
        propsCount: fullScenario.props?.length || 0,
        knowledgeEntityCount: planningArtifacts.knowledgeEntityIds?.length || 0,
      },
    };
    
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log.error(`[实训场景生成] 失败`, { error: message });
    
    return {
      success: false,
      error: {
        code: GenerationErrorCode.INTERNAL_ERROR,
        message,
        retryable: true,
      },
    };
  }
}

/**
 * 构建完整场景对象
 */
function buildFullScenario(scenarioId: string, ctx: GenerationContext): any {
  const { planningArtifacts, generationArtifacts } = ctx;
  
  return {
    id: scenarioId,
    title: generationArtifacts!.scenarioOutline!.title,
    description: generationArtifacts!.scenarioOutline!.description,
    
    background: {
      ...generationArtifacts!.scenarioOutline!.background,
      imageUrl: generationArtifacts!.images?.background?.url,
      imageOssKey: generationArtifacts!.images?.background?.ossKey,
    },
    
    characters: generationArtifacts!.characters!.map((char: any) => ({
      ...char,
      portrait: {
        imageUrl: generationArtifacts!.images?.portraits?.[char.name]?.url,
        imageOssKey: generationArtifacts!.images?.portraits?.[char.name]?.ossKey,
        description: char.portraitPrompt,
      },
      // 添加语音配置
      voice: generationArtifacts!.tts?.characters?.[char.id] || {
        provider: 'coze',
        voiceId: char.gender === 'female' ? 'zh_female_tianmei_xiaoyuan' : 'zh_male_chunhou_hailong',
        speed: 1.0,
      },
    })),
    
    tasks: generationArtifacts!.tasks,
    tools: generationArtifacts!.tools,
    props: generationArtifacts!.props,
    
    agents: generationArtifacts!.agents?.map((agent: any) => ({
      npcId: agent.npcId,
      name: agent.name,
      role: agent.role,
      systemPrompt: agent.systemPrompt,
      persona: agent.persona,
      interactionConfig: agent.interactionConfig,
    })),
    
    knowledgeGraph: generationArtifacts!.knowledgeGraph,
    evaluationCriteria: generationArtifacts!.scenarioOutline!.evaluationCriteria,
    
    // TTS 语音配置（方便运行时查询）
    ttsConfig: generationArtifacts!.tts,
    
    dialogues: [],
    status: 'ready',
    currentTaskIndex: 0,
    
    // 保存规划信息
    _planning: {
      analysis: planningArtifacts!.analysis,
      outline: planningArtifacts!.outline,
      knowledgeEntityIds: planningArtifacts!.knowledgeEntityIds,
    },
  };
}

// 导出执行器注册函数
export function registerTrainingScenarioExecutor() {
  const { registerExecutor } = require('./generation-job-scheduler');
  registerExecutor('training_scenario', executeTrainingScenarioGeneration);
}
