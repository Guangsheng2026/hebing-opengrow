/**
 * 场景生成 API
 * POST /api/knowledge-graph-v2/scenarios/generate
 * 
 * 从主题生成完整的知识图谱场景
 */

import { NextRequest, NextResponse } from 'next/server';
import { scenarioGenerator } from '@/lib/knowledge-graph-v2';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    const { topic, description, constraints, options } = body;
    
    if (!topic) {
      return NextResponse.json(
        { error: '缺少必需参数: topic' },
        { status: 400 }
      );
    }

    console.log(`[API] 开始生成场景: ${topic}`);

    const result = await scenarioGenerator.generateFromTopic({
      topic,
      description,
      constraints,
      options,
    });

    return NextResponse.json({
      success: true,
      data: {
        scenario: result.scenario,
        knowledge: result.knowledge,
        tools: result.tools,
        characters: result.characters,
        tasks: result.tasks,
        validation: result.validation,
      },
    });
  } catch (error) {
    console.error('[API] 场景生成失败:', error);
    return NextResponse.json(
      { error: '场景生成失败', message: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}
