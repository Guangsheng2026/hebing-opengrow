'use client';

import { useState, useCallback, useRef } from 'react';
import { generateUUID } from '@/lib/core';

export interface StreamMessage {
  id: string;
  speakerId: string;
  speakerName: string;
  content: string;
  timestamp: number;
  type: 'text' | 'action' | 'system' | 'dialogue';
  isComplete?: boolean;
}

export interface CharacterUpdate {
  characterId: string;
  characterName: string;
  satisfaction: number;
  emotion: string;
}

export interface ChallengeUpdate {
  challengeId: string;
  status: 'locked' | 'available' | 'active' | 'completed' | 'failed';
  progress: { current: number; checkpoints: string[] };
}

interface UseStreamDialogueOptions {
  onMessage?: (message: StreamMessage) => void;
  onCharacterUpdate?: (update: CharacterUpdate) => void;
  onChallengeUpdate?: (update: ChallengeUpdate) => void;
  onChallengeUnlock?: (data: { challengeId: string; title: string; description: string }) => void;
  onComplete?: () => void;
  onError?: (error: Error) => void;
}

/**
 * 流式对话 Hook
 * 
 * 使用 SSE 与服务器进行流式对话
 */
export function useStreamDialogue(options: UseStreamDialogueOptions = {}) {
  const [isStreaming, setIsStreaming] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const sendMessage = useCallback(async (params: {
    sessionId: string;
    sceneId?: string;
    characterStates?: Array<{
      characterId: string;
      characterName: string;
      satisfaction: number;
      emotion: string;
    }>;
    currentChallengeId?: string;
    title?: string;
    message: string;
  }) => {
    // 取消之前的请求
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsStreaming(true);

    try {
      const response = await fetch('/api/immersive-training/dialogue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP error: ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('无法获取响应流');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      // 创建 NPC 消息的累积缓冲区
      let currentNpcMessage: StreamMessage | null = null;

      while (true) {
        const { done, value } = await reader.read();
        
        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        
        // 处理缓冲区中的所有完整事件
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // 保留不完整的行

        for (const line of lines) {
          if (line.startsWith('event: ')) {
            const eventType = line.slice(7).trim();
            
            // 等待下一个 data 行
            continue;
          }
          
          if (line.startsWith('data: ')) {
            const dataStr = line.slice(6).trim();
            
            try {
              const data = JSON.parse(dataStr);
              
              // 根据数据结构判断事件类型
              if (data.speakerId === 'student') {
                // 用户消息确认
                options.onMessage?.({
                  ...data,
                  isComplete: true,
                });
              } else if (data.speakerId && data.content) {
                // NPC 消息
                currentNpcMessage = {
                  id: data.id || generateUUID(),
                  speakerId: data.speakerId,
                  speakerName: data.speakerName,
                  content: data.content,
                  timestamp: data.timestamp || Date.now(),
                  type: 'dialogue',
                  isComplete: false,
                };
                options.onMessage?.(currentNpcMessage);
              } else if (data.characterId && data.satisfaction !== undefined) {
                // 角色状态更新
                options.onCharacterUpdate?.({
                  characterId: data.characterId,
                  characterName: data.characterName,
                  satisfaction: data.satisfaction,
                  emotion: data.emotion,
                });
              } else if (data.challengeId && data.status) {
                // 挑战更新
                options.onChallengeUpdate?.({
                  challengeId: data.challengeId,
                  status: data.status,
                  progress: data.progress || { current: 0, checkpoints: [] },
                });
              } else if (data.challengeId && data.title) {
                // 挑战解锁
                options.onChallengeUnlock?.({
                  challengeId: data.challengeId,
                  title: data.title,
                  description: data.description,
                });
              } else if (data.sessionId) {
                // 完成信号
                if (currentNpcMessage) {
                  currentNpcMessage.isComplete = true;
                  options.onMessage?.(currentNpcMessage);
                  currentNpcMessage = null;
                }
                options.onComplete?.();
              }
            } catch (e) {
              // 忽略解析错误，继续处理下一条
            }
          }
        }
      }

      // 处理剩余的缓冲区
      if (buffer.trim()) {
        try {
          const data = JSON.parse(buffer);
          if (data.sessionId) {
            options.onComplete?.();
          }
        } catch (e) {
          // 忽略
        }
      }

    } catch (error) {
      if ((error as Error).name === 'AbortError') {
        // 请求被取消，不算错误
        return;
      }
      options.onError?.(error as Error);
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  }, [options]);

  const cancel = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsStreaming(false);
    }
  }, []);

  return {
    sendMessage,
    cancel,
    isStreaming,
  };
}
