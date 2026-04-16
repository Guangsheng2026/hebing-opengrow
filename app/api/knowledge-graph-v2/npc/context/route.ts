/**
 * NPC 对话上下文 API
 * POST /api/knowledge-graph-v2/npc/context
 * 
 * 构建 NPC 对话生成所需的完整上下文
 */

import { NextRequest, NextResponse } from 'next/server';
import { npcDialogueContextService } from '@/lib/knowledge-graph-v2';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    const {
      scenarioId,
      taskId,
      characterId,
      studentAvailableTools,
      dialogueHistory,
    } = body;
    
    if (!scenarioId || !taskId || !characterId) {
      return NextResponse.json(
        { error: '缺少必需参数: scenarioId, taskId, characterId' },
        { status: 400 }
      );
    }

    const context = await npcDialogueContextService.buildNPCDialogueContext({
      scenarioId,
      taskId,
      characterId,
      studentAvailableTools: studentAvailableTools || [],
      dialogueHistory: dialogueHistory || [],
    });

    if (!context) {
      return NextResponse.json(
        { error: '无法构建对话上下文，请检查参数是否正确' },
        { status: 404 }
      );
    }

    // 生成增强的 NPC 对话提示
    const enhancedPrompt = await npcDialogueContextService.generateEnhancedNPCPrompt(context);

    return NextResponse.json({
      success: true,
      data: {
        context,
        enhancedPrompt,
      },
    });
  } catch (error) {
    console.error('[API] NPC 对话上下文构建失败:', error);
    return NextResponse.json(
      { error: 'NPC 对话上下文构建失败', message: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}
