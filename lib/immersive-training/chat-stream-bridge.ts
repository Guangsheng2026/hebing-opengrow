/**
 * 流式对话桥接服务
 * 
 * 封装与 /api/training/chat-stream 的通信
 * 提供统一的流式对话接口给前端使用
 */

import type { DialogueMessage } from './types';

export interface StreamDialogueParams {
  /** 会话 ID */
  sessionId: string;
  /** 场景 ID */
  scenarioId: string;
  /** 用户消息 */
  message: string;
  /** 目标角色 ID（可选） */
  characterId?: string;
  /** 用户名称 */
  userName?: string;
  /** 用户角色 */
  userRole?: string;
  /** 客户端对话历史 */
  dialogues: DialogueMessage[];
  /** 上一次评估结果 */
  lastEvaluation?: any;
}

export interface StreamEvent {
  /** 事件类型 */
  type: 'character' | 'content' | 'presence_event' | 'audio' | 'task_update' | 'done' | 'error';
  /** 角色信息 */
  character?: {
    characterId: string;
    characterName: string;
  };
  /** 内容 */
  content?: string;
  /** 进场/离场事件 */
  presenceEvent?: {
    type: 'enter' | 'leave';
    characterId: string;
    characterName: string;
    reason: string;
  };
  /** 音频信息 */
  audio?: {
    sentenceIndex: number;
    text: string;
    audioUrl: string;
    duration: number;
  };
  /** 任务更新 */
  taskUpdate?: {
    taskId: string;
    status: string;
    progress?: number;
  };
  /** 完整消息（done 事件时） */
  fullMessage?: DialogueMessage;
  /** 错误信息 */
  error?: string;
}

/**
 * 流式对话生成器
 * 
 * @param params 对话参数
 * @param onEvent 事件回调
 */
export async function streamDialogue(
  params: StreamDialogueParams,
  onEvent?: (event: StreamEvent) => void
): Promise<DialogueMessage | null> {
  const { 
    sessionId, 
    scenarioId, 
    message, 
    characterId, 
    userName,
    userRole,
    dialogues,
    lastEvaluation,
  } = params;

  try {
    const response = await fetch('/api/training/chat-stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sessionId,
        scenarioId,
        message,
        characterId,
        userName,
        userRole,
        dialogues,
        lastEvaluation,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || '请求失败');
    }

    if (!response.body) {
      throw new Error('响应体为空');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    
    let fullContent = '';
    let characterInfo: StreamEvent['character'] | null = null;

    while (true) {
      const { done, value } = await reader.read();
      
      if (done) {
        break;
      }

      const text = decoder.decode(value, { stream: true });
      const lines = text.split('\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const eventData = JSON.parse(line.slice(6));
            
            // 构建事件对象
            const event: StreamEvent = {
              type: eventData.type,
            };

            switch (eventData.type) {
              case 'character':
                characterInfo = eventData;
                event.character = eventData;
                break;

              case 'content':
                fullContent += eventData.content;
                event.content = eventData.content;
                break;

              case 'presence_event':
                event.presenceEvent = eventData.event;
                break;

              case 'audio':
                event.audio = {
                  sentenceIndex: eventData.sentenceIndex,
                  text: eventData.text,
                  audioUrl: eventData.audioUrl,
                  duration: eventData.duration,
                };
                break;

              case 'task_update':
                event.taskUpdate = eventData;
                break;

              case 'done':
                event.type = 'done';
                break;
            }

            // 触发回调
            onEvent?.(event);

          } catch (e) {
            console.error('[解析 SSE 事件失败]', e);
          }
        }
      }
    }

    // 构建完整消息
    if (characterInfo) {
      const dialogueMessage: DialogueMessage = {
        id: `msg-${Date.now()}`,
        speakerId: characterInfo.characterId,
        speakerName: characterInfo.characterName,
        content: fullContent,
        timestamp: String(Date.now()),
        type: 'dialogue',
      };

      return dialogueMessage;
    }

    return null;

  } catch (error) {
    console.error('[流式对话失败]', error);
    
    const errorEvent: StreamEvent = {
      type: 'error',
      error: error instanceof Error ? error.message : '对话失败',
    };
    
    onEvent?.(errorEvent);
    return null;
  }
}

/**
 * 简化版流式对话（仅返回 Promise）
 */
export async function sendDialogueMessage(
  params: StreamDialogueParams
): Promise<{
  success: boolean;
  message?: DialogueMessage;
  error?: string;
}> {
  return new Promise((resolve) => {
    let fullContent = '';
    let characterInfo: StreamEvent['character'] | null = null;

    streamDialogue(params, (event) => {
      switch (event.type) {
        case 'character':
          characterInfo = event.character || null;
          break;
        case 'content':
          fullContent += event.content || '';
          break;
        case 'error':
          resolve({
            success: false,
            error: event.error,
          });
          break;
        case 'done':
          if (characterInfo) {
            resolve({
              success: true,
              message: {
                id: `msg-${Date.now()}`,
                speakerId: characterInfo.characterId,
                speakerName: characterInfo.characterName,
                content: fullContent,
                timestamp: String(Date.now()),
                type: 'dialogue',
              },
            });
          } else {
            resolve({
              success: false,
              error: '未获取到角色信息',
            });
          }
          break;
      }
    });
  });
}

/**
 * 获取 SSE 流式响应的 fetch 选项
 */
export function getStreamFetchOptions(params: StreamDialogueParams): RequestInit {
  return {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  };
}
