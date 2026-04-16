import { NextRequest, NextResponse } from 'next/server';
import { generateUUID, createLogger } from '@/lib/core';

const logger = createLogger('immersive-training:sessions:[id]/turn');

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: sessionId } = await params;
    const body = await request.json();
    const { message } = body;

    if (!message?.trim()) {
      return NextResponse.json(
        { success: false, error: '消息不能为空' },
        { status: 400 }
      );
    }

    // 模拟会话处理
    // 实际应从数据库或共享存储中获取会话
    // 这里简化处理，返回模拟响应

    // 创建新的模拟响应
    const responses = [];
    
    // 获取当前角色
    const characterName = '王总';
    const characterId = 'client-1';
    
    // 根据分析结果生成回复
    const hasGreeting = message.includes('您好') || message.includes('你好') || message.includes('王总');
    const hasIntroduction = message.includes('公司') || message.includes('产品') || message.includes('介绍');
    const hasQuestion = message.includes('？') || message.includes('?');
    
    if (hasGreeting) {
      responses.push({
        id: generateUUID(),
        speakerId: characterId,
        speakerName: characterName,
        content: '你好，请坐。我时间有限，我们直接进入正题吧。你能给我介绍一下你们公司的产品吗？',
        timestamp: Date.now(),
      });
    } else if (hasIntroduction && !hasQuestion) {
      responses.push({
        id: generateUUID(),
        speakerId: characterId,
        speakerName: characterName,
        content: '听起来不错，但我更关心的是产品质量和售后服务能否跟得上。你能详细说说吗？',
        timestamp: Date.now(),
      });
    } else if (hasQuestion) {
      responses.push({
        id: generateUUID(),
        speakerId: characterId,
        speakerName: characterName,
        content: '你的问题问得很好。不过在做决定之前，我需要了解更多细节。请问你们的价格体系是怎样的？',
        timestamp: Date.now(),
      });
    } else {
      responses.push({
        id: generateUUID(),
        speakerId: characterId,
        speakerName: characterName,
        content: '嗯，我听明白了。那关于这个问题，你有什么具体的方案吗？',
        timestamp: Date.now(),
      });
    }

    // 模拟角色满意度变化
    const updatedCharacters = [
      {
        characterId: characterId,
        characterName: characterName,
        satisfaction: 55 + Math.floor(Math.random() * 10),
        emotion: 'neutral',
        impressionScore: 5 + Math.floor(Math.random() * 5),
      },
    ];

    // 模拟挑战更新
    const updatedChallenges = [
      {
        id: 'challenge-1',
        title: '开场介绍',
        description: '向客户介绍你的公司和产品优势',
        status: 'active',
        progress: Math.min(100, 30 + Math.floor(Math.random() * 20)),
        hints: ['从公司实力讲起', '突出产品差异化优势', '了解客户需求'],
      },
      {
        id: 'challenge-2',
        title: '需求挖掘',
        description: '通过提问了解客户的真实需求',
        status: 'locked',
        progress: 0,
        hints: ['开放式提问', '倾听客户反馈', '确认理解'],
      },
    ];

    // 检查是否完成（简化判断）
    const challengeCompletion = {
      challengeId: null as string | null,
      completed: false,
      failed: false,
      message: '',
    };

    // 构建响应
    return NextResponse.json({
      success: true,
      newMessages: responses,
      updatedCharacters,
      updatedChallenges,
      challengeCompletion,
      session: {
        id: sessionId,
        status: 'in_progress',
        completedChallengeIds: [],
      },
    });
  } catch (error) {
    logger.error('处理对话失败', error);
    return NextResponse.json(
      { success: false, error: '处理对话失败' },
      { status: 500 }
    );
  }
}
