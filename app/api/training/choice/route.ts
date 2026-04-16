/**
 * POST /api/training/choice
 * 
 * 提交选择并获取 AI 角色响应
 */

import { NextRequest, NextResponse } from 'next/server';
import { HeaderUtils } from 'coze-coding-dev-sdk';
import { createAIDialogueService } from '@/lib/training/ai-dialogue-service';
import { generateMockScenario } from '@/lib/training/mock-data';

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

    // MVP 阶段：使用模拟场景
    const scenario = generateMockScenario();
    const task = scenario.tasks.find(t => t.id === taskId) || scenario.tasks[0];
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const dialogueService = createAIDialogueService(customHeaders);

    // 获取学生选择的内容
    const choiceText = scenario.tasks[0]?.config?.type === 'choice'
      ? (scenario.tasks[0].config as any).options?.find((o: any) => o.id === choiceId)?.text
      : choiceId;

    // 选择一个合适的角色回复
    // 优先选择评审专家
    const character = scenario.characters.find(c => c.role === 'evaluator') || scenario.characters[0];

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
