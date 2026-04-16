/**
 * POST /api/immersive-training/chat-stream
 * 
 * 沉浸式实训流式对话 API
 * 
 * 流程：
 * 1. 从数据库加载沉浸式场景
 * 2. 调用 NPC 对话生成服务
 * 3. 流式返回 AI 回复
 * 4. 调用场景评判器进行评估
 */

import { NextRequest, NextResponse } from 'next/server';
import { HeaderUtils } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';
import { createSceneJudge, type SceneJudgeContext } from '@/lib/immersive-training/scene-judge';
import { streamNPCDialogue, generateOpeningDialogue, type NPCDialogueContext } from '@/lib/immersive-training/npc-dialogue-service';
import type { DialogueMessage, SceneCharacter, SceneChallenge } from '@/lib/immersive-training/types';

const log = createLogger('immersive-chat-stream');

export const dynamic = 'force-dynamic';

/**
 * 加载沉浸式场景数据
 */
async function loadImmersiveScene(sceneId: string, sessionId?: string) {
  const client = getSupabaseClient();
  
  // 如果有会话 ID，优先从会话中获取场景快照
  if (sessionId) {
    const { data: sessionData } = await client
      .from('immersive_sessions')
      .select('scene_snapshot, dialogues, character_states, current_challenge_id, completed_challenge_ids')
      .eq('id', sessionId)
      .single();

    if (sessionData?.scene_snapshot) {
      return {
        scene: sessionData.scene_snapshot,
        sessionDialogues: sessionData.dialogues || [],
        sessionCharacterStates: sessionData.character_states || [],
        currentChallengeId: sessionData.current_challenge_id,
        completedChallengeIds: sessionData.completed_challenge_ids || [],
      };
    }
  }

  // 从场景表加载
  const { data: sceneData, error } = await client
    .from('immersive_scenes')
    .select('*')
    .eq('id', sceneId)
    .single();

  if (error || !sceneData) {
    return null;
  }

  return {
    scene: {
      id: sceneData.id,
      title: sceneData.title,
      description: sceneData.description,
      setting: sceneData.setting,
      characters: sceneData.characters || [],
      challenges: sceneData.challenges || [],
      props: sceneData.props || [],
      meta: sceneData.meta,
    },
    sessionDialogues: [],
    sessionCharacterStates: [],
    currentChallengeId: undefined,
    completedChallengeIds: [],
  };
}

/**
 * 保存会话状态
 */
async function saveSessionState(
  sessionId: string,
  dialogues: DialogueMessage[],
  characterStates: any[],
  currentChallengeId?: string,
  completedChallengeIds?: string[]
) {
  const client = getSupabaseClient();
  
  const updates: any = {
    dialogues,
    character_states: characterStates,
    updated_at: new Date().toISOString(),
  };

  if (currentChallengeId) {
    updates.current_challenge_id = currentChallengeId;
  }

  if (completedChallengeIds !== undefined) {
    updates.completed_challenge_ids = completedChallengeIds;
  }

  // 如果是对话开始，更新状态
  if (dialogues.length === 1 && dialogues[0].speakerId === 'student') {
    updates.status = 'in_progress';
    updates.started_at = new Date().toISOString();
  }

  await client
    .from('immersive_sessions')
    .update(updates)
    .eq('id', sessionId);
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();

  try {
    const body = await request.json();
    const {
      sessionId,
      scenarioId,
      message,
      characterId,
      userName,
      userRole,
      dialogues: clientDialogues,
      action, // 'chat' | 'start' | 'evaluate'
    } = body;

    log.info('[沉浸式对话请求]', {
      sessionId,
      scenarioId,
      message: message?.slice(0, 50),
      action,
    });

    // 验证必要参数
    if (!scenarioId) {
      return new Response(JSON.stringify({ error: '缺少场景 ID' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 加载场景数据
    const sceneData = await loadImmersiveScene(scenarioId, sessionId);
    if (!sceneData) {
      return new Response(JSON.stringify({ error: '场景不存在' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const { scene, sessionDialogues } = sceneData;

    // 构建角色列表
    const characters: SceneCharacter[] = (scene.characters || []).map((char: any) => ({
      id: char.id,
      name: char.name,
      role: char.role,
      roleType: char.roleType || 'evaluator',
      personality: char.personality,
      backstory: char.backstory,
      expertise: char.expertise,
      knows: char.knows,
      doesNotKnow: char.doesNotKnow,
      portrait: char.portrait,
      voice: char.voice,
    }));

    // 构建挑战列表
    const challenges: SceneChallenge[] = (scene.challenges || []).map((task: any) => ({
      id: task.id,
      title: task.title,
      description: task.description,
      status: task.status || 'available',
      successConditions: task.successConditions,
      failureConditions: task.failureConditions,
      progress: task.progress,
      hints: task.hints,
      maxHints: task.maxHints,
    }));

    // 创建场景评判器
    const judgeContext: SceneJudgeContext = {
      scenarioId: scene.id,
      challenges,
      characters,
      studentId: userRole || 'student',
      studentName: userName || '学员',
    };
    const sceneJudge = createSceneJudge(judgeContext);

    // 如果有会话状态，恢复状态
    if (sessionDialogues.length > 0) {
      sceneJudge.restoreState({
        currentChallengeIndex: 0,
        currentChallengeState: 'in_progress',
      });
    }

    // 处理不同操作
    if (action === 'start') {
      // 初始化挑战，生成开场问题
      const initResult = await sceneJudge.initializeChallenge();
      
      // 生成开场对话
      const currentChallenge = sceneJudge.getCurrentChallenge();
      if (currentChallenge) {
        const npcContext: NPCDialogueContext = {
          scenarioId: scene.id,
          scenarioTitle: scene.title,
          scenarioDescription: scene.description,
          character: characters[0],
          currentChallenge,
          studentId: userRole || 'student',
          studentName: userName || '学员',
        };

        const opening = await generateOpeningDialogue(npcContext);
        
        // 保存会话状态
        if (sessionId) {
          await saveSessionState(sessionId, [{
            id: `opening-${Date.now()}`,
            speakerId: opening.characterId,
            speakerName: opening.characterName,
            content: opening.content,
            timestamp: String(Date.now()),
            type: 'dialogue',
          }], []);
        }

        // 返回 SSE 流
        const stream = new ReadableStream({
          async start(controller) {
            const encoder = new TextEncoder();
            
            // 发送开场对话
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'character', character: { characterId: opening.characterId, characterName: opening.characterName } })}\n\n`));
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'content', content: opening.content })}\n\n`));
            
            // 发送开场问题
            if (initResult.questions) {
              for (const q of initResult.questions) {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'question', question: q })}\n\n`));
              }
            }
            
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'done' })}\n\n`));
            controller.close();
          },
        });

        return new Response(stream, {
          headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
          },
        });
      }
    }

    // 如果没有消息，返回错误
    if (!message) {
      return new Response(JSON.stringify({ error: '缺少消息内容' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 添加用户消息到对话历史
    const userMessage: DialogueMessage = {
      id: `user-${Date.now()}`,
      speakerId: 'student',
      speakerName: userName || '学员',
      content: message,
      timestamp: String(Date.now()),
      type: 'dialogue',
    };

    const allDialogues = [...sessionDialogues, userMessage];

    // 选择合适的角色回复
    const targetCharacter = characterId 
      ? characters.find(c => c.id === characterId) 
      : characters.find(c => c.role === 'mentor' || c.roleType === 'mentor') || characters[0];

    if (!targetCharacter) {
      return new Response(JSON.stringify({ error: '没有可用的角色' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 构建 NPC 对话上下文
    const npcContext: NPCDialogueContext = {
      scenarioId: scene.id,
      scenarioTitle: scene.title,
      scenarioDescription: scene.description,
      character: targetCharacter,
      currentChallenge: sceneJudge.getCurrentChallenge() || undefined,
      studentId: userRole || 'student',
      studentName: userName || '学员',
      studentRole: userRole,
    };

    // 创建 SSE 流
    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();
        
        try {
          // 流式生成 NPC 回复
          let fullContent = '';
          let characterInfo = { characterId: targetCharacter.id, characterName: targetCharacter.name };

          for await (const chunk of streamNPCDialogue({
            context: npcContext,
            studentMessage: message,
            dialogues: allDialogues,
            targetCharacterId: characterId,
          })) {
            switch (chunk.type) {
              case 'character':
                if (chunk.character) {
                  characterInfo = chunk.character;
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'character', character: chunk.character })}\n\n`));
                }
                break;
              case 'content':
                if (chunk.content) {
                  fullContent += chunk.content;
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'content', content: chunk.content })}\n\n`));
                }
                break;
              case 'error':
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'error', error: chunk.error })}\n\n`));
                break;
            }
          }

          // 添加 NPC 消息到对话历史
          const npcMessage: DialogueMessage = {
            id: `npc-${Date.now()}`,
            speakerId: characterInfo.characterId,
            speakerName: characterInfo.characterName,
            content: fullContent,
            timestamp: String(Date.now()),
            type: 'dialogue',
          };

          const updatedDialogues = [...allDialogues, npcMessage];

          // 保存会话状态
          if (sessionId) {
            await saveSessionState(sessionId, updatedDialogues, []);
          }

          // 进行评判
          const judgeResult = await sceneJudge.judge(updatedDialogues);

          // 发送评判结果
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'judge', result: judgeResult })}\n\n`));

          // 如果有生成问题，发送问题
          if (judgeResult.questions) {
            for (const q of judgeResult.questions) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'question', question: q })}\n\n`));
            }
          }

          // 如果场景完成，发送完成事件
          if (judgeResult.isScenarioComplete) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'scenario_complete', finalScore: judgeResult.finalScore })}\n\n`));
          }

          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'done' })}\n\n`));
        } catch (error) {
          log.error('[SSE 流错误]', error);
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'error', error: '生成回复失败' })}\n\n`));
        }
        
        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });

  } catch (error) {
    log.error('[沉浸式对话 API 错误]', error);
    return new Response(JSON.stringify({ error: '服务器错误' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
