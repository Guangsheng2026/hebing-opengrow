/**
 * 获取下一个发言者
 * 
 * 设计理念：
 * - 前端控制节奏，每段发言完成后请求下一段
 * - 返回单个发言者的内容 + TTS
 * - 支持圆桌讨论模式
 * - 包含任务评估逻辑
 */

import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@/lib/logger';
import { createAICallWrapper } from '@/lib/training/ai-call-wrapper';
import { DialogueScheduler } from '@/lib/training/dialogue-scheduler';
import { generateNarration } from '@/lib/training/narrator-service';
import { generateTTS, assignVoiceToCharacter } from '@/lib/training/tts-service';
import { getScenarioById } from '@/lib/training/scenario-service';
import { buildNPCPrompt } from '@/lib/training/prompts/prompt-builder';
import { TaskJudge } from '@/lib/training/task-state-machine';
import type { TrainingScenario, DialogueMessage, TrainingCharacter } from '@/lib/training/types';

const log = createLogger('training-next-turn');

/**
 * 简单的句子分割函数
 */
function splitIntoSentences(text: string): string[] {
  const sentences = text.split(/(?<=[。！？.!?])/g)
    .map(s => s.trim())
    .filter(s => s.length >= 5);
  return sentences.length > 0 ? sentences : [text];
}

/**
 * 调度结果（简化版，供 API 返回）
 */
interface ScheduleResult {
  mode: 'narration' | 'npc_dialogue' | 'wait_for_user';
  narration?: { content: string };
  character?: TrainingCharacter;
  content?: string;
}

/**
 * 调度下一个发言者
 */
async function scheduleNextSpeaker(params: {
  scenario: TrainingScenario;
  dialogues: DialogueMessage[];
  aiCallFn: (prompt: string) => Promise<string>;
}): Promise<ScheduleResult> {
  const { scenario, dialogues, aiCallFn } = params;
  
  // 创建调度器
  const scheduler = new DialogueScheduler();
  
  // 构建上下文
  const context = {
    scenario,
    currentTask: scenario.tasks[scenario.currentTaskIndex] || null,
    dialogues,
    lastSpeakerId: dialogues.length > 0 ? dialogues[dialogues.length - 1].speakerId : null,
    speakCounts: {} as Record<string, number>,
    presenceEvents: [],
    previousTaskIndex: 0,
    currentTaskIndex: scenario.currentTaskIndex || 0,
  };
  
  // 计算发言次数
  for (const d of dialogues) {
    context.speakCounts[d.speakerId] = (context.speakCounts[d.speakerId] || 0) + 1;
  }
  
  // 获取调度决策
  const decision = await scheduler.schedule(context);
  
  log.info('[调度决策]', { mode: decision.mode, speakers: decision.speakers.length });
  
  // 如果是旁白模式
  if (decision.mode === 'narrator_only' && decision.narrator) {
    const narrationResult = await generateNarration({
      scenario,
      dialogues,
      triggerType: decision.narrator.triggerType,
      triggerContext: decision.narrator.context,
      aiCallFn,
    });
    
    if (narrationResult.shouldNarrate && narrationResult.content) {
      return {
        mode: 'narration',
        narration: { content: narrationResult.content },
      };
    }
  }
  
  // 如果有 NPC 发言者
  if (decision.speakers.length > 0) {
    const speaker = decision.speakers[0];
    const character = speaker.npc;
    
    // 生成 NPC 发言内容
    const prompt = buildNPCPrompt({
      character,
      scenario,
      recentDialogues: dialogues,
    });
    
    const response = await aiCallFn(prompt);
    
    // 解析响应
    let content = response;
    try {
      const parsed = JSON.parse(response);
      content = parsed.content || parsed.response || response;
    } catch {
      // 如果不是 JSON，直接使用响应
    }
    
    return {
      mode: 'npc_dialogue',
      character,
      content,
    };
  }
  
  // 默认：等待用户输入
  return {
    mode: 'wait_for_user',
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { scenarioId, sessionId, dialogues, userName, userRole } = body;

    if (!scenarioId) {
      return NextResponse.json({ error: '缺少 scenarioId' }, { status: 400 });
    }

    log.info('[下一轮发言]', { scenarioId, sessionId, dialogueCount: dialogues?.length });

    // 获取场景数据
    const scenario = await getScenarioById(scenarioId);
    
    if (!scenario) {
      return NextResponse.json({ error: '场景不存在' }, { status: 404 });
    }

    // 解析对话历史
    const parsedDialogues: DialogueMessage[] = (dialogues || []).map((d: any) => ({
      id: d.id || `msg-${Date.now()}`,
      speakerId: d.speakerId || d.characterId,
      speakerName: d.speakerName || d.characterName,
      content: d.content,
      type: d.type || 'dialogue',
      timestamp: d.timestamp || new Date().toISOString(),
    }));

    // 创建 AI 调用函数
    const customHeaders = Object.fromEntries(request.headers.entries());
    const aiCall = createAICallWrapper(customHeaders);
    
    // ⭐ 创建适配器：AICallFn (systemPrompt, userPrompt) -> (prompt: string) => Promise<string>
    const aiCallAdapter = (prompt: string) => aiCall('你是一个专业的教学实训场景旁白。', prompt);

    // 调用调度器决定下一个发言者
    const scheduleResult = await scheduleNextSpeaker({
      scenario,
      dialogues: parsedDialogues,
      aiCallFn: aiCallAdapter,
    });

    log.info('[调度结果]', { 
      mode: scheduleResult.mode,
      characterId: scheduleResult.character?.id,
      characterName: scheduleResult.character?.name,
    });

    // 如果是等待用户输入，先进行任务评估
    if (scheduleResult.mode === 'wait_for_user') {
      // ⭐ 调用 TaskJudge 评估任务状态
      const currentTask = scenario.tasks[scenario.currentTaskIndex];
      const studentSpeakCount = parsedDialogues.filter(d => d.speakerId === 'student').length;
      
      let taskJudgment = null;
      
      if (currentTask) {
        const judge = new TaskJudge();
        
        taskJudgment = judge.judge({
          task: currentTask,
          scenario,
          dialogues: parsedDialogues,
          studentSpeakCount,
        });
        
        log.info('[任务评估结果]', {
          taskId: currentTask.id,
          isCompleted: taskJudgment.isCompleted,
          isPassed: taskJudgment.isPassed,
          nextAction: taskJudgment.nextAction,
          score: taskJudgment.score,
        });
      }
      
      return NextResponse.json({
        success: true,
        mode: 'wait_for_user',
        message: '等待用户输入',
        taskJudgment,
      });
    }

    // 如果是旁白模式
    if (scheduleResult.mode === 'narration' && scheduleResult.narration) {
      // 生成旁白 TTS
      let audioUrl: string | null = null;
      let audioDuration = 0;
      
      try {
        const ttsResult = await generateTTS(scheduleResult.narration.content, {
          provider: 'coze',
          voiceId: 'zh_female_shuangkuaisisi_moon_bigsfx',
          speed: 1.0,
        });
        
        if (ttsResult.audioUrl) {
          audioUrl = ttsResult.audioUrl;
          audioDuration = ttsResult.duration || 0;
        }
      } catch (ttsError) {
        log.warn('[旁白 TTS 生成失败]', { error: ttsError });
      }

      return NextResponse.json({
        success: true,
        mode: 'narration',
        narration: {
          id: `narration-${Date.now()}`,
          content: scheduleResult.narration.content,
          audioUrl,
          audioDuration,
        },
      });
    }

    // 如果是 NPC 发言
    if (scheduleResult.mode === 'npc_dialogue' && scheduleResult.character && scheduleResult.content) {
      const character = scheduleResult.character;
      const content = scheduleResult.content;

      // 生成分句 TTS
      const sentences = splitIntoSentences(content);
      const audioSegments: Array<{ sentence: string; audioUrl: string; duration: number }> = [];
      
      // 分配音色
      const voiceConfig = assignVoiceToCharacter({
        id: character.id,
        name: character.name,
        role: character.role as any,
        gender: (character as any).gender || 'female',
      }, 'coze');

      for (const sentence of sentences) {
        try {
          const ttsResult = await generateTTS(sentence, voiceConfig.voiceConfig);
          if (ttsResult.audioUrl) {
            audioSegments.push({
              sentence,
              audioUrl: ttsResult.audioUrl,
              duration: ttsResult.duration || 0,
            });
          }
        } catch (ttsError) {
          log.warn('[NPC TTS 生成失败]', { sentence: sentence.slice(0, 20), error: ttsError });
        }
      }

      return NextResponse.json({
        success: true,
        mode: 'npc_dialogue',
        dialogue: {
          id: `dialogue-${Date.now()}`,
          characterId: character.id,
          characterName: character.name,
          characterRole: character.role,
          content,
          audioSegments,
          totalAudioDuration: audioSegments.reduce((sum, s) => sum + s.duration, 0),
        },
      });
    }

    // 默认：等待用户输入
    return NextResponse.json({
      success: true,
      mode: 'wait_for_user',
      message: '等待用户输入',
    });

  } catch (error) {
    log.error('[下一轮发言失败]', { error });
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : '未知错误',
    }, { status: 500 });
  }
}
