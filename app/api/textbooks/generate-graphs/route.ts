import { NextRequest, NextResponse } from 'next/server';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';
import { getQuickModelId } from '@/lib/server/model-config-service';

// POST /api/textbooks/generate-graphs - 生成知识图谱、问题图谱、能力图谱
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { chapter_id, content } = body;

    if (!chapter_id || !content) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const client = new LLMClient(config, customHeaders);
    
    // 使用统一模型配置服务获取模型 ID
    const modelId = await getQuickModelId('llm');

    // 并行生成三种图谱
    const [knowledgeGraph, problemGraph, abilityGraph] = await Promise.all([
      generateKnowledgeGraph(client, content, modelId),
      generateProblemGraph(client, content, modelId),
      generateAbilityGraph(client, content, modelId),
    ]);

    // 保存到数据库
    const supabase = getSupabaseClient();
    await supabase
      .from('chapters')
      .update({
        knowledge_graph: knowledgeGraph,
        problem_graph: problemGraph,
        ability_graph: abilityGraph,
      })
      .eq('id', chapter_id);

    return NextResponse.json({
      knowledge_graph: knowledgeGraph,
      problem_graph: problemGraph,
      ability_graph: abilityGraph,
    });
  } catch (error) {
    console.error('生成图谱失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '生成失败' },
      { status: 500 }
    );
  }
}

async function generateKnowledgeGraph(client: LLMClient, content: string, modelId: string) {
  const messages = [
    {
      role: 'system' as const,
      content: `你是一位知识图谱专家。请分析文本内容，提取知识点并构建知识图谱。
输出格式（JSON）：
{
  "nodes": [
    {"id": "k1", "label": "知识点名称", "type": "concept|formula|theorem|example"}
  ],
  "edges": [
    {"source": "k1", "target": "k2", "label": "关系描述"}
  ]
}
最多提取15个知识点，关系要准确。`,
    },
    {
      role: 'user' as const,
      content: content.substring(0, 2000),
    },
  ];

  const response = await client.invoke(messages, {
    model: modelId,
    temperature: 0.5,
  });

  try {
    const jsonMatch = response.content.match(/\{[\s\S]*\}/);
    return jsonMatch ? JSON.parse(jsonMatch[0]) : { nodes: [], edges: [] };
  } catch {
    return { nodes: [], edges: [] };
  }
}

async function generateProblemGraph(client: LLMClient, content: string, modelId: string) {
  const messages = [
    {
      role: 'system' as const,
      content: `你是一位教育专家。请分析文本内容，提取可能的问题并构建问题图谱。
输出格式（JSON）：
{
  "nodes": [
    {"id": "p1", "label": "问题内容", "type": "basic|applied|extended"}
  ],
  "edges": [
    {"source": "p1", "target": "p2", "label": "前置关系"}
  ]
}
最多提取10个问题，形成问题链。`,
    },
    {
      role: 'user' as const,
      content: content.substring(0, 2000),
    },
  ];

  const response = await client.invoke(messages, {
    model: modelId,
    temperature: 0.6,
  });

  try {
    const jsonMatch = response.content.match(/\{[\s\S]*\}/);
    return jsonMatch ? JSON.parse(jsonMatch[0]) : { nodes: [], edges: [] };
  } catch {
    return { nodes: [], edges: [] };
  }
}

async function generateAbilityGraph(client: LLMClient, content: string, modelId: string) {
  const messages = [
    {
      role: 'system' as const,
      content: `你是一位教育评估专家。请分析文本内容，提取学习者可获得的能力并构建能力图谱。
输出格式（JSON）：
{
  "nodes": [
    {"id": "a1", "label": "能力名称", "level": 1}
  ],
  "edges": [
    {"source": "a1", "target": "a2"}
  ]
}
level从1到5，1为基础，5为精通。形成能力层级。`,
    },
    {
      role: 'user' as const,
      content: content.substring(0, 2000),
    },
  ];

  const response = await client.invoke(messages, {
    model: modelId,
    temperature: 0.5,
  });

  try {
    const jsonMatch = response.content.match(/\{[\s\S]*\}/);
    return jsonMatch ? JSON.parse(jsonMatch[0]) : { nodes: [], edges: [] };
  } catch {
    return { nodes: [], edges: [] };
  }
}
