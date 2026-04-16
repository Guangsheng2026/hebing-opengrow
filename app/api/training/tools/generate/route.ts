/**
 * 工具内容生成 API
 * 
 * POST /api/training/tools/generate
 * 
 * 根据工具大纲和场景上下文，动态生成工具内容
 */

import { NextRequest, NextResponse } from 'next/server';
import { generateToolsHTML } from '@/lib/training/tool-content-generator';
import type { TrainingToolOutline } from '@/lib/training/types';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    const { toolOutline, scenarioContext } = body as {
      toolOutline: TrainingToolOutline;
      scenarioContext: {
        title: string;
        description: string;
        topic: string;
        userRole: string;
        characters: any[];
        tasks: any[];
        currentTaskIndex: number;
      };
    };

    if (!toolOutline || !scenarioContext) {
      return NextResponse.json(
        { error: '缺少必要参数: toolOutline, scenarioContext' },
        { status: 400 }
      );
    }

    // 验证工具大纲
    if (!toolOutline.capability || !toolOutline.title) {
      return NextResponse.json(
        { error: '工具大纲缺少必要字段: capability, title' },
        { status: 400 }
      );
    }

    // 生成工具内容
    const tools = await generateToolsHTML(
      [toolOutline],
      {
        scenarioTitle: scenarioContext.title,
        scenarioDescription: scenarioContext.description,
        tasks: scenarioContext.tasks || [],
      }
    );

    return NextResponse.json({
      success: true,
      tool: tools[0],
    });
  } catch (error) {
    console.error('[工具内容生成 API] 错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '生成失败' },
      { status: 500 }
    );
  }
}
