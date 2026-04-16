import { NextResponse } from 'next/server';
import { DialogueMessage } from '@/lib/training/types';

/**
 * POST /api/training/chat
 * 
 * 学生发言，获取 AI 角色流式响应
 * 
 * 请求体：
 * - sessionId: 会话 ID
 * - message: 学生消息
 * 
 * 响应：SSE 流式输出
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { sessionId, message } = body;
    
    if (!sessionId || !message) {
      return NextResponse.json(
        { error: '缺少必要参数' },
        { status: 400 }
      );
    }
    
    // MVP 阶段：返回模拟响应
    const aiResponse: DialogueMessage = {
      id: `dialogue-${Date.now()}`,
      speakerId: 'char-architect',
      speakerName: '李架构师',
      content: `感谢你的发言。"${message.slice(0, 50)}..." 这个观点很有价值。让我们继续深入讨论这个问题。`,
      type: 'dialogue',
      timestamp: new Date().toISOString(),
    };
    
    return NextResponse.json({
      success: true,
      dialogues: [aiResponse],
    });
  } catch (error) {
    console.error('聊天失败:', error);
    return NextResponse.json(
      { error: '聊天失败' },
      { status: 500 }
    );
  }
}
