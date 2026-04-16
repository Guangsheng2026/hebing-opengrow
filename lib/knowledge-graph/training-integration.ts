/**
 * 知识图谱引擎 - 实训系统集成
 * 
 * 提供实训场景与知识图谱的桥接能力：
 * 1. 从实训场景自动创建/关联知识实体
 * 2. 为 NPC 对话生成提供知识背景
 * 3. 为工具生成提供知识依据
 */

import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import {
  createEntities,
  createRelation,
  getSubgraph,
  getNPCDialogueContext,
  getToolGenerationContext,
  queryEntities,
} from './knowledge-graph-service';
import { getQuickModelId } from '@/lib/server/model-config-service';
import type {
  KnowledgeEntity,
  KnowledgeEntityType,
  NPCDialogueContext,
  ToolGenerationContext,
} from './types';

// ==================== 类型定义 ====================

/**
 * 实训场景知识图谱集成配置
 */
export interface TrainingScenarioKnowledgeConfig {
  scenarioId: string;
  title: string;
  description?: string;
  theme?: string;
  tasks?: Array<{
    id: string;
    title: string;
    description: string;
    type: string;
  }>;
  characters?: Array<{
    id: string;
    name: string;
    role: string;
    personality: string;
    background: string;
  }>;
}

/**
 * 知识图谱增强的 NPC 对话提示
 */
export interface EnhancedNPCPrompt {
  systemPrompt: string;
  contextPrompt: string;
  availableTopics: string[];
  suggestedQuestions: string[];
}

/**
 * 知识图谱增强的工具生成提示
 */
export interface EnhancedToolPrompt {
  systemPrompt: string;
  contextPrompt: string;
  suggestedTools: string[];
  referenceContent: string;
}

// ==================== 核心功能 ====================

/**
 * 从实训场景创建知识实体
 * 使用 LLM 分析场景，提取知识实体并建立关联
 */
export async function createKnowledgeFromScenario(
  config: TrainingScenarioKnowledgeConfig,
  customHeaders?: Record<string, string>
): Promise<KnowledgeEntity[]> {
  const llmConfig = new Config();
  const client = new LLMClient(llmConfig, customHeaders);
  
  // 1. 使用 LLM 提取知识实体
  const extractionPrompt = `你是一个知识图谱专家。请分析以下实训场景，提取其中的知识实体。

实训场景：
- 标题：${config.title}
- 描述：${config.description || '无'}
- 主题：${config.theme || '无'}

任务列表：
${config.tasks?.map(t => `- ${t.title}: ${t.description}`).join('\n') || '无'}

角色列表：
${config.characters?.map(c => `- ${c.name}(${c.role}): ${c.background}`).join('\n') || '无'}

请提取以下类型的知识实体：
1. knowledge（知识点）：场景中涉及的核心概念、原理
2. skill（技能点）：学生需要掌握的技能
3. method（方法）：可以使用的分析方法、解决方法
4. tool（工具）：可以使用的工具、软件
5. application（应用场景）：知识点可以应用的场景
6. problem（难点）：学生可能遇到的困难、问题

输出格式（JSON数组）：
[
  {
    "type": "knowledge|skill|method|tool|application|problem",
    "name": "实体名称",
    "description": "实体描述",
    "level": 1-5,
    "importance": 1-5,
    "tags": ["标签1", "标签2"]
  }
]

最多提取20个实体。`;

  const response = await client.invoke([
    { role: 'system', content: '你是一个知识图谱专家，擅长从场景描述中提取结构化知识。' },
    { role: 'user', content: extractionPrompt },
  ], {
    model: await getQuickModelId('llm'),
    temperature: 0.3,
  });

  // 2. 解析 LLM 响应
  let entities: Array<{
    type: KnowledgeEntityType;
    name: string;
    description?: string;
    level?: number;
    importance?: number;
    tags?: string[];
  }> = [];

  try {
    const jsonMatch = response.content.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      entities = JSON.parse(jsonMatch[0]);
    }
  } catch (error) {
    console.error('解析知识实体失败:', error);
  }

  if (entities.length === 0) {
    return [];
  }

  // 3. 创建实体
  const createdEntities = await createEntities(entities);

  // 4. 创建场景-实体关联
  const supabase = (await import('@/storage/database/supabase-client')).getSupabaseClient();
  
  const scenarioLinks = createdEntities.map(entity => ({
    entity_id: entity.id,
    scenario_id: config.scenarioId,
    role: entity.type === 'skill' ? 'skill' as const 
        : entity.type === 'tool' ? 'tool' as const 
        : 'objective' as const,
    relevance: (entity.importance || 3) / 5,
  }));

  await supabase.from('entity_scenarios').insert(scenarioLinks);

  // 5. 创建实体之间的关系
  await createRelationsFromAnalysis(client, createdEntities);

  return createdEntities;
}

/**
 * 分析实体并创建关系
 */
async function createRelationsFromAnalysis(
  client: LLMClient,
  entities: KnowledgeEntity[]
): Promise<void> {
  if (entities.length < 2) return;

  const relationPrompt = `你是一个知识图谱专家。请分析以下知识实体，建立它们之间的关系。

实体列表：
${entities.map((e, i) => `${i + 1}. [${e.type}] ${e.name}: ${e.description || '无描述'}`).join('\n')}

请识别以下类型的关系：
- prerequisite（前置）：A是B的前置知识
- related（相关）：A与B相关
- applies（应用）：A应用于B
- supports（支撑）：A支撑B

输出格式（JSON数组）：
[
  {
    "sourceIndex": 1,  // 源实体在列表中的序号
    "targetIndex": 2,  // 目标实体在列表中的序号
    "type": "prerequisite|related|applies|supports",
    "weight": 0.8,
    "description": "关系描述"
  }
]

最多创建10个关系。`;

  const response = await client.invoke([
    { role: 'system', content: '你是一个知识图谱专家，擅长建立知识之间的关系。' },
    { role: 'user', content: relationPrompt },
  ], {
    model: await getQuickModelId('llm'),
    temperature: 0.3,
  });

  try {
    const jsonMatch = response.content.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return;

    const relations: Array<{
      sourceIndex: number;
      targetIndex: number;
      type: string;
      weight?: number;
      description?: string;
    }> = JSON.parse(jsonMatch[0]);

    for (const rel of relations) {
      if (rel.sourceIndex < 1 || rel.sourceIndex > entities.length) continue;
      if (rel.targetIndex < 1 || rel.targetIndex > entities.length) continue;

      await createRelation(
        entities[rel.sourceIndex - 1].id,
        entities[rel.targetIndex - 1].id,
        rel.type as 'prerequisite' | 'related' | 'applies' | 'supports',
        {
          weight: rel.weight,
          description: rel.description,
        }
      );
    }
  } catch (error) {
    console.error('创建知识关系失败:', error);
  }
}

/**
 * 为 NPC 生成增强的对话提示
 * 基于知识图谱生成有针对性的系统提示
 */
export async function generateEnhancedNPCPrompt(
  scenarioId: string,
  roleId: string,
  characterInfo: {
    name: string;
    role: string;
    personality: string;
    background: string;
  },
  customHeaders?: Record<string, string>
): Promise<EnhancedNPCPrompt> {
  // 1. 获取知识上下文
  const context = await getNPCDialogueContext(scenarioId, roleId);
  
  // 2. 构建系统提示
  const systemPrompt = buildNPCSystemPrompt(characterInfo, context);
  
  // 3. 构建上下文提示
  const contextPrompt = buildNPCContextPrompt(context);
  
  // 4. 生成可用话题
  const availableTopics = context.relevantEntities
    .slice(0, 5)
    .map(e => e.name);
  
  // 5. 使用 LLM 生成建议问题
  const suggestedQuestions = await generateSuggestedQuestions(
    context,
    characterInfo,
    customHeaders
  );
  
  return {
    systemPrompt,
    contextPrompt,
    availableTopics,
    suggestedQuestions,
  };
}

/**
 * 构建 NPC 系统提示
 */
function buildNPCSystemPrompt(
  characterInfo: {
    name: string;
    role: string;
    personality: string;
    background: string;
  },
  context: NPCDialogueContext
): string {
  const expertiseList = context.relevantEntities
    .filter(e => e.type === 'knowledge' || e.type === 'skill')
    .slice(0, 5)
    .map(e => e.name)
    .join('、');

  const skillList = context.relatedSkills
    .slice(0, 3)
    .map(e => e.name)
    .join('、');

  return `你是${characterInfo.name}，一个${characterInfo.role}角色。

【角色背景】
${characterInfo.background}

【性格特点】
${characterInfo.personality}

【专业知识】
你擅长以下知识领域：${expertiseList || '场景相关知识'}
你可以指导学生掌握以下技能：${skillList || '场景相关技能'}

【对话原则】
1. 基于你的专业知识回答问题，确保准确性
2. 用符合角色身份的方式表达
3. 鼓励学生思考，不要直接给出答案
4. 可以引导学生探索相关知识：${context.relevantEntities.slice(0, 3).map(e => e.name).join('、')}
5. 注意学生可能遇到的困难：${context.potentialProblems.slice(0, 2).map(e => e.name).join('、')}`;
}

/**
 * 构建 NPC 上下文提示
 */
function buildNPCContextPrompt(context: NPCDialogueContext): string {
  const parts: string[] = [];

  if (context.relevantEntities.length > 0) {
    parts.push('【相关知识点】');
    context.relevantEntities.slice(0, 5).forEach(e => {
      parts.push(`- ${e.name}: ${e.description || '无描述'}`);
    });
  }

  if (context.prerequisiteChain.length > 0) {
    parts.push('\n【前置知识链】');
    const chainNames = context.prerequisiteChain.map(e => e.name).join(' → ');
    parts.push(chainNames);
  }

  if (context.relatedSkills.length > 0) {
    parts.push('\n【需要掌握的技能】');
    context.relatedSkills.forEach(e => {
      parts.push(`- ${e.name}`);
    });
  }

  if (context.availableTools.length > 0) {
    parts.push('\n【可用工具/方法】');
    context.availableTools.forEach(e => {
      parts.push(`- ${e.name}: ${e.description || '无描述'}`);
    });
  }

  return parts.join('\n');
}

/**
 * 生成建议问题
 */
async function generateSuggestedQuestions(
  context: NPCDialogueContext,
  characterInfo: { name: string; role: string },
  customHeaders?: Record<string, string>
): Promise<string[]> {
  if (context.relevantEntities.length === 0) {
    return [];
  }

  const llmConfig = new Config();
  const client = new LLMClient(llmConfig, customHeaders);

  const prompt = `你是一个教育专家。基于以下知识背景，为"${characterInfo.name}"这个${characterInfo.role}角色生成3-5个适合学生提问的问题。

知识背景：
${context.relevantEntities.map(e => `- ${e.name}: ${e.description || '无描述'}`).join('\n')}

要求：
1. 问题应该适合该角色回答
2. 问题应该有助于学生理解相关知识
3. 问题应该有探索性，引导学生思考

输出格式（JSON数组）：
["问题1", "问题2", "问题3"]`;

  try {
    const response = await client.invoke([
      { role: 'system', content: '你是一个教育专家。' },
      { role: 'user', content: prompt },
    ], {
      model: await getQuickModelId('llm'),
      temperature: 0.5,
    });

    const jsonMatch = response.content.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
  } catch (error) {
    console.error('生成建议问题失败:', error);
  }

  return [];
}

/**
 * 为工具生成增强的提示
 * 基于知识图谱生成有针对性的工具内容
 */
export async function generateEnhancedToolPrompt(
  scenarioId: string,
  toolType: string,
  customHeaders?: Record<string, string>
): Promise<EnhancedToolPrompt> {
  // 1. 获取知识上下文
  const context = await getToolGenerationContext(scenarioId);
  
  // 2. 构建系统提示
  const systemPrompt = buildToolSystemPrompt(toolType, context);
  
  // 3. 构建上下文提示
  const contextPrompt = buildToolContextPrompt(context);
  
  // 4. 生成建议工具
  const suggestedTools = context.relatedTools.map(t => t.name);
  
  // 5. 生成参考内容
  const referenceContent = generateReferenceContent(context, toolType);
  
  return {
    systemPrompt,
    contextPrompt,
    suggestedTools,
    referenceContent,
  };
}

/**
 * 构建工具系统提示
 */
function buildToolSystemPrompt(
  toolType: string,
  context: ToolGenerationContext
): string {
  const skillList = context.requiredSkills
    .slice(0, 5)
    .map(s => s.name)
    .join('、');

  const methodList = context.availableMethods
    .slice(0, 3)
    .map(m => m.name)
    .join('、');

  return `你是一个${toolType}工具内容生成专家。

【工具目标】
根据实训场景需求，生成${toolType}工具的具体内容。

【相关技能】
${skillList || '场景相关技能'}

【可用方法】
${methodList || '标准方法'}

【生成原则】
1. 内容必须与实训场景紧密相关
2. 使用真实、具体的知识内容
3. 提供有价值的参考资料
4. 考虑学生的知识水平`;
}

/**
 * 构建工具上下文提示
 */
function buildToolContextPrompt(context: ToolGenerationContext): string {
  const parts: string[] = [];

  parts.push('【场景知识背景】');
  context.scenarioEntities.forEach(e => {
    parts.push(`- [${e.type}] ${e.name}: ${e.description || '无描述'}`);
  });

  if (context.requiredSkills.length > 0) {
    parts.push('\n【需要掌握的技能】');
    context.requiredSkills.forEach(s => {
      parts.push(`- ${s.name}: ${s.description || '无描述'}`);
    });
  }

  if (context.applicationScenarios.length > 0) {
    parts.push('\n【应用场景】');
    context.applicationScenarios.forEach(s => {
      parts.push(`- ${s.name}`);
    });
  }

  return parts.join('\n');
}

/**
 * 生成参考内容
 */
function generateReferenceContent(
  context: ToolGenerationContext,
  toolType: string
): string {
  const knowledgeBase = context.scenarioEntities
    .filter(e => ['knowledge', 'concept', 'principle'].includes(e.type))
    .map(e => `### ${e.name}\n${e.description || ''}`)
    .join('\n\n');

  const skillsGuide = context.requiredSkills
    .map(s => `- ${s.name}: ${s.description || ''}`)
    .join('\n');

  return `# 知识背景

${knowledgeBase || '暂无详细知识背景'}

# 技能指南

${skillsGuide || '暂无技能指南'}

# 工具类型：${toolType}

请根据以上知识背景生成${toolType}工具的具体内容。`;
}

// ==================== 导出 ====================

export const TrainingKnowledgeIntegration = {
  createKnowledgeFromScenario,
  generateEnhancedNPCPrompt,
  generateEnhancedToolPrompt,
};

export default TrainingKnowledgeIntegration;
