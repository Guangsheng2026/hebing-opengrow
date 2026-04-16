/**
 * POST /api/training/tts
 * 
 * 为角色对话生成语音
 */

import { NextRequest, NextResponse } from 'next/server';
import { HeaderUtils } from 'coze-coding-dev-sdk';
import { generateTTS, type VoiceConfig } from '@/lib/training/tts-service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { text, voiceId, provider = 'coze', speed = 1.0 } = body;

    if (!text) {
      return NextResponse.json(
        { error: '缺少文本内容' },
        { status: 400 }
      );
    }

    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);

    // 构建语音配置
    const voiceConfig: VoiceConfig = {
      provider,
      voiceId: voiceId || 'zh_male_chunhou_hailong',
      speed,
    };

    // 生成语音
    const result = await generateTTS(text, voiceConfig, { customHeaders });

    return NextResponse.json({
      success: true,
      audioUrl: result.audioUrl,
      duration: result.duration,
    });
  } catch (error) {
    console.error('TTS 生成失败:', error);
    return NextResponse.json(
      { error: 'TTS 生成失败' },
      { status: 500 }
    );
  }
}
