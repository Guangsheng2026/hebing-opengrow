'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Send, Loader2, Mic, Settings, ChevronDown, X, Sparkles } from 'lucide-react';
import type { DialogueMessage, SceneCharacter, SceneChallenge } from '@/lib/immersive-training/types';
import type { StreamEvent } from '@/lib/immersive-training/chat-stream-bridge';

interface ImmersiveSceneProps {
  /** 会话 ID */
  sessionId: string;
  /** 场景 ID */
  scenarioId: string;
  /** 场景标题 */
  title: string;
  /** 场景描述 */
  description?: string;
  /** 背景图 URL */
  backgroundUrl?: string;
  /** 角色列表 */
  characters: SceneCharacter[];
  /** 初始对话历史 */
  initialDialogues?: DialogueMessage[];
  /** 当前任务 */
  currentTask?: SceneChallenge;
  /** 用户名称 */
  userName: string;
  /** 用户角色 */
  userRole?: string;
  /** 初始角色状态 */
  initialCharacterStates?: { characterId: string; satisfaction: number; emotion: string }[];
  /** 完成回调 */
  onComplete?: (evaluationReport: any) => void;
  /** 状态变更回调 */
  onStateChange?: (state: { dialogues: DialogueMessage[]; characterStates: any[] }) => void;
}

/**
 * 沉浸式场景主组件
 * 
 * 包含：背景层、角色层、对话框层、输入层
 */
export function ImmersiveScene({
  sessionId,
  scenarioId,
  title,
  description,
  backgroundUrl,
  characters,
  initialDialogues = [],
  currentTask,
  userName,
  userRole,
  initialCharacterStates = [],
  onComplete,
  onStateChange,
}: ImmersiveSceneProps) {
  // 状态
  const [dialogues, setDialogues] = useState<DialogueMessage[]>(initialDialogues);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [currentCharacter, setCurrentCharacter] = useState<SceneCharacter | null>(null);
  const [typingContent, setTypingContent] = useState('');
  const [showTaskPanel, setShowTaskPanel] = useState(true);
  const [characterStates, setCharacterStates] = useState(initialCharacterStates);

  // 引用
  const dialogueEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // 自动滚动到底部
  useEffect(() => {
    dialogueEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [dialogues, typingContent]);

  // 聚焦输入框
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // 发送消息
  const sendMessage = useCallback(async () => {
    if (!inputMessage.trim() || isLoading) return;

    const message = inputMessage.trim();
    setInputMessage('');
    setIsLoading(true);

    // 添加用户消息
    const userMsg: DialogueMessage = {
      id: `user-${Date.now()}`,
      speakerId: 'student',
      speakerName: userName,
      content: message,
      timestamp: String(Date.now()),
      type: 'dialogue',
    };

    setDialogues(prev => [...prev, userMsg]);

    try {
      // 调用沉浸式流式对话 API
      const response = await fetch('/api/immersive-training/chat-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          scenarioId,
          message,
          dialogues: [...dialogues, userMsg],
          userName,
          userRole,
          action: 'chat',
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || '发送失败');
      }

      // 处理流式响应
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let fullContent = '';
      let characterInfo: { characterId: string; characterName: string } | null = null;

      while (true) {
        const { done, value } = await reader!.read();
        if (done) break;

        const text = decoder.decode(value, { stream: true });
        const lines = text.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const event = JSON.parse(line.slice(6));

              switch (event.type) {
                case 'character':
                  characterInfo = event.character || null;
                  // 找到对应角色
                  if (characterInfo) {
                    const char = characters.find(c => c.id === characterInfo!.characterId);
                    if (char) setCurrentCharacter(char);
                  }
                  break;

                case 'content':
                  fullContent += event.content || '';
                  setTypingContent(fullContent);
                  break;

                case 'question':
                  // 显示引导问题
                  console.log('[引导问题]', event.question);
                  break;

                case 'judge':
                  // 处理评判结果
                  if (event.result) {
                    console.log('[评判结果]', event.result);
                    if (event.result.isScenarioComplete) {
                      // 场景完成，触发完成回调
                      onComplete?.(event.result);
                    }
                  }
                  break;

                case 'scenario_complete':
                  // 场景完成
                  setTimeout(() => {
                    onComplete?.(event.finalScore);
                  }, 1500);
                  break;

                case 'done':
                  // 添加 NPC 消息
                  if (characterInfo && fullContent) {
                    const npcMsg: DialogueMessage = {
                      id: `npc-${Date.now()}`,
                      speakerId: characterInfo.characterId,
                      speakerName: characterInfo.characterName,
                      content: fullContent,
                      timestamp: String(Date.now()),
                      type: 'dialogue',
                    };
                    setDialogues(prev => [...prev, npcMsg]);
                  }
                  setTypingContent('');
                  setCurrentCharacter(null);
                  break;
              }
            } catch (e) {
              console.error('[解析事件失败]', e);
            }
          }
        }
      }

      // 更新状态
      onStateChange?.({
        dialogues: [...dialogues, userMsg],
        characterStates,
      });

    } catch (error) {
      console.error('[发送消息失败]', error);
      // 显示错误提示
      const errorMsg: DialogueMessage = {
        id: `error-${Date.now()}`,
        speakerId: 'system',
        speakerName: '系统',
        content: error instanceof Error ? error.message : '发送失败，请重试',
        timestamp: String(Date.now()),
        type: 'system',
      };
      setDialogues(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  }, [inputMessage, isLoading, dialogues, sessionId, scenarioId, userName, userRole, characters, characterStates, onStateChange]);

  // 处理键盘事件
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  // 完成实训
  const handleComplete = async () => {
    try {
      const response = await fetch(`/api/immersive-training/sessions/${sessionId}/complete`, {
        method: 'POST',
      });

      const result = await response.json();

      if (result.success) {
        onComplete?.(result.data.evaluationReport);
      }
    } catch (error) {
      console.error('[完成实训失败]', error);
    }
  };

  return (
    <div className="relative w-full h-screen overflow-hidden bg-gray-900">
      {/* 背景层 */}
      <div 
        className="absolute inset-0 bg-cover bg-center"
        style={{
          backgroundImage: backgroundUrl 
            ? `url(${backgroundUrl})` 
            : 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
        }}
      >
        {/* 暗色遮罩 */}
        <div className="absolute inset-0 bg-black/40" />
      </div>

      {/* 顶部栏 */}
      <div className="absolute top-0 left-0 right-0 z-20 bg-gradient-to-b from-black/60 to-transparent p-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-white">{title}</h1>
            {description && (
              <p className="text-sm text-white/70 line-clamp-1">{description}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowTaskPanel(!showTaskPanel)}
              className="p-2 rounded-full bg-white/20 hover:bg-white/30 text-white transition-colors"
            >
              <Sparkles className="w-5 h-5" />
            </button>
            <button
              onClick={handleComplete}
              className="px-4 py-2 rounded-full bg-orange-500 hover:bg-orange-600 text-white text-sm font-medium transition-colors"
            >
              结束实训
            </button>
          </div>
        </div>
      </div>

      {/* 角色层 */}
      <div className="absolute inset-0 z-10 pointer-events-none">
        <AnimatePresence>
          {characters.map((char, index) => (
            <motion.div
              key={char.id}
              initial={{ opacity: 0, x: 50 }}
              animate={{ 
                opacity: currentCharacter?.id === char.id ? 1 : 0.7,
                x: 0,
                scale: currentCharacter?.id === char.id ? 1.05 : 1,
              }}
              transition={{ duration: 0.5 }}
              className="absolute bottom-32"
              style={{
                left: `${15 + index * 20}%`,
                transform: 'translateX(-50%)',
              }}
            >
              <div className="text-center">
                <div className="w-32 h-32 rounded-full bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center mb-2 shadow-xl border-4 border-white/20">
                  <span className="text-4xl">
                    {char.portrait?.imageUrl ? (
                      <img 
                        src={char.portrait.imageUrl} 
                        alt={char.name}
                        className="w-full h-full rounded-full object-cover"
                      />
                    ) : (
                      char.name.charAt(0)
                    )}
                  </span>
                </div>
                <p className="text-white font-medium text-sm drop-shadow-lg">
                  {char.name}
                </p>
                {char.role && (
                  <p className="text-white/60 text-xs">{char.role}</p>
                )}
                {/* 情绪指示 */}
                {currentCharacter?.id === char.id && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="mt-1 inline-block px-2 py-0.5 rounded-full bg-white/20 text-white text-xs"
                  >
                    发言中...
                  </motion.div>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* 任务面板 */}
      <AnimatePresence>
        {showTaskPanel && currentTask && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="absolute top-20 right-4 z-20 w-72 bg-white/95 backdrop-blur-sm rounded-xl shadow-2xl overflow-hidden"
          >
            <div className="p-4 border-b border-gray-100">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-gray-900">{currentTask.title}</h3>
                <button
                  onClick={() => setShowTaskPanel(false)}
                  className="p-1 rounded-full hover:bg-gray-100 text-gray-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4">
              <p className="text-sm text-gray-600">{currentTask.description}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 对话层 */}
      <div className="absolute inset-0 z-10 flex flex-col justify-end pointer-events-none">
        <div className="flex-1 overflow-y-auto p-4 pb-32 pointer-events-auto">
          <div className="max-w-3xl mx-auto space-y-4">
            {dialogues.map((dialogue) => (
              <motion.div
                key={dialogue.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className={`
                  flex ${dialogue.speakerId === 'student' ? 'justify-end' : 'justify-start'}
                `}
              >
                <div
                  className={`
                    max-w-[80%] rounded-2xl px-4 py-3 shadow-lg
                    ${dialogue.speakerId === 'student'
                      ? 'bg-orange-500 text-white rounded-br-md'
                      : dialogue.speakerId === 'system'
                      ? 'bg-gray-500 text-white'
                      : 'bg-white/95 backdrop-blur-sm text-gray-900 rounded-bl-md'
                    }
                  `}
                >
                  {dialogue.speakerId !== 'student' && dialogue.speakerId !== 'system' && (
                    <p className="text-xs font-medium mb-1 opacity-70">
                      {dialogue.speakerName}
                    </p>
                  )}
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">
                    {dialogue.content}
                  </p>
                </div>
              </motion.div>
            ))}

            {/* 正在输入的 NPC 消息 */}
            {typingContent && currentCharacter && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex justify-start"
              >
                <div className="bg-white/95 backdrop-blur-sm text-gray-900 rounded-2xl rounded-bl-md px-4 py-3 shadow-lg max-w-[80%]">
                  <p className="text-xs font-medium mb-1 opacity-70">
                    {currentCharacter.name}
                  </p>
                  <p className="text-sm leading-relaxed">
                    {typingContent}
                    <span className="inline-block w-2 h-4 bg-orange-500 ml-1 animate-pulse" />
                  </p>
                </div>
              </motion.div>
            )}

            <div ref={dialogueEndRef} />
          </div>
        </div>
      </div>

      {/* 输入层 */}
      <div className="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/80 to-transparent p-4">
        <div className="max-w-3xl mx-auto">
          <div className="bg-white/95 backdrop-blur-sm rounded-2xl shadow-xl flex items-end gap-3 p-3">
            <textarea
              ref={inputRef}
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="输入你的回复..."
              disabled={isLoading}
              rows={1}
              className="flex-1 bg-transparent resize-none text-gray-900 placeholder-gray-400 focus:outline-none disabled:opacity-50"
              style={{
                maxHeight: '120px',
              }}
            />
            <button
              onClick={sendMessage}
              disabled={!inputMessage.trim() || isLoading}
              className={`
                p-3 rounded-full transition-all
                ${inputMessage.trim() && !isLoading
                  ? 'bg-orange-500 text-white hover:bg-orange-600 active:scale-95'
                  : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                }
              `}
            >
              {isLoading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Send className="w-5 h-5" />
              )}
            </button>
          </div>
          <p className="text-center text-white/50 text-xs mt-2">
            按 Enter 发送，Shift + Enter 换行
          </p>
        </div>
      </div>
    </div>
  );
}

export default ImmersiveScene;
