/**
 * 场景开始 - 获取开场解说
 * 
 * 设计理念：
 * - 解说员作为发言队列的第一个角色
 * - 履行开场义务：介绍时间地点、基本事实、在场角色、宣布开始
 * - 返回 TTS 音频 URL
 */

import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@/lib/logger';
import { generateTTS, type VoiceConfig } from '@/lib/training/tts-service';
import { buildNarratorPrompt } from '@/lib/training/prompts/prompt-builder';
import { AIDialogueService } from '@/lib/training/ai-dialogue-service';
import type { TrainingScenario, TrainingCharacter } from '@/lib/training/types';

const log = createLogger('training-scene-start');

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { scenarioId, sessionId } = body;

    if (!scenarioId) {
      return NextResponse.json({ error: '缺少 scenarioId' }, { status: 400 });
    }

    log.info('[场景开始]', { scenarioId, sessionId });

    // 获取场景数据（从数据库或缓存）
    const { getScenarioById } = await import('@/lib/training/scenario-service');
    const scenario = await getScenarioById(scenarioId);
    
    if (!scenario) {
      return NextResponse.json({ error: '场景不存在' }, { status: 404 });
    }

    // 创建 AI 对话服务
    const customHeaders = Object.fromEntries(request.headers.entries());
    const dialogueService = new AIDialogueService(customHeaders);
    
    // ⭐ 构建解说员提示词（使用新模板）
    const narratorPrompt = buildNarratorPrompt({
      scenario: scenario,
      presentCharacterIds: scenario.characters.map(c => c.id),
      studentRole: scenario.userRole || '学员',
      recentDialogues: [],
      triggerType: 'scene_start',
      triggerReason: '场景开始，请履行开场义务：介绍时间地点、基本事实、在场角色、宣布开始发言',
    });
    
    log.info('[场景开始] 解说员提示词已构建', { promptLength: narratorPrompt.length });
    
    // ⭐ 解说员固定配音（甜美女声）
    const narratorVoiceConfig = {
      provider: 'coze' as const,
      voiceId: 'zh_female_tianmei',  // 甜美女声，适合解说
      speed: 0.95,
      pitch: 1.0,
    };
    
    // 创建解说员角色
    const narratorCharacter: TrainingCharacter = {
      id: 'narrator',
      name: '解说员',
      role: 'mentor' as const,
      portrait: { imageUrl: '', description: '解说员' },
      personality: '客观、描述性',
      background: '场景解说员',
      voice: narratorVoiceConfig,
      position: { x: 0, y: 0 },
      zIndex: 0,
    };
    
    // 生成解说员内容
    const narratorStream = dialogueService.generateResponseStreamWithPrompt(
      narratorPrompt,
      narratorCharacter,
      scenario,
      scenario.tasks?.[0] || undefined,
      [],  // 空对话历史
      '',  // 无学生消息
      scenario.userRole || '学员',
      scenario.userRole || '学员'
    );
    
    // 完全缓冲模式
    let narratorContent = '';
    for await (const chunk of narratorStream) {
      narratorContent += chunk;
    }
    
    log.info('[场景开始] 解说员内容已生成', { 
      contentLength: narratorContent.length, 
      preview: narratorContent.slice(0, 100) 
    });
    
    if (!narratorContent.trim()) {
      return NextResponse.json({
        success: true,
        narration: null,
        message: '解说员返回空白内容',
      });
    }

    // 生成 TTS
    let audioUrl: string | null = null;
    let audioDuration = 0;
    
    try {
      const ttsResult = await generateTTS(narratorContent, narratorVoiceConfig, { customHeaders });
      
      if (ttsResult.audioUrl) {
        audioUrl = ttsResult.audioUrl;
        audioDuration = ttsResult.duration || 0;
        log.info('[场景开始] TTS 已生成', { duration: audioDuration });
      }
    } catch (ttsError) {
      log.warn('[场景开始] TTS 生成失败', { error: String(ttsError) });
    }

    return NextResponse.json({
      success: true,
      narration: {
        id: `narration-${Date.now()}`,
        content: narratorContent,
        audioUrl,
        audioDuration,
      },
    });

  } catch (error) {
    log.error('[场景开始失败]', { error });
    return NextResponse.json({ 
      error: '场景开始失败',
      message: error instanceof Error ? error.message : '未知错误',
    }, { status: 500 });
  }
}
