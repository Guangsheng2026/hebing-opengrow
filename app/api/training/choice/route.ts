/**
 * POST /api/training/choice
 * 
 * 提交选择并获取 AI 角色响应
 */

import { NextRequest, NextResponse } from 'next/server';
import { HeaderUtils } from 'coze-coding-dev-sdk';
import { createAIDialogueService } from '@/lib/training/ai-dialogue-service';
import { getSupabaseClient } from '@/storage/database';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { sessionId, taskId, choiceId } = body;

    if (!sessionId || !taskId || !choiceId) {
      return NextResponse.json(
        { error: '缺少必要参数' },
        { status: 400 }
      );
    }

    // 从数据库获取场景，如果没有则返回错误
    const client = getSupabaseClient();
    const { data: scenarioData } = await client
      .from('training_scenarios')
      .select('config')
      .eq('id', sessionId)
      .single();

    if (!scenarioData?.config) {
      return NextResponse.json(
        { error: '场景不存在' },
        { status: 404 }
      );
    }
    const scenario = scenarioData.config;
    const task = scenario.tasks?.find((t: any) => t.id === taskId) || scenario.tasks?.[0];
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const dialogueService = createAIDialogueService(customHeaders);

    // 获取学生选择的内容
    const choiceText = task?.config?.type === 'choice'
      ? (task.config as any).options?.find((o: any) => o.id === choiceId)?.text
      : choiceId;

    // 选择一个合适的角色回复
    const character = scenario.characters?.find((c: any) => c.role === 'evaluator') || scenario.characters?.[0];

    // 生成 AI 响应
    const response = await dialogueService.generateResponse(
      character,
      scenario,
      task,
      scenario.dialogues,
      `我选择：${choiceText}`
    );

    // 构建对话消息
    const dialogue = {
      id: `dialogue-${Date.now()}`,
      speakerId: response.characterId,
      speakerName: character.name,
      content: response.content,
      type: 'dialogue' as const,
      timestamp: new Date().toISOString(),
      expression: response.expression,
    };

    return NextResponse.json({
      success: true,
      dialogues: [dialogue],
    });
  } catch (error) {
    console.error('提交选择失败:', error);
    return NextResponse.json(
      { error: '提交选择失败' },
      { status: 500 }
    );
  }
}
