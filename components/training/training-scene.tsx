'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { TrainingScenario, TrainingCharacter, DialogueMessage, DialogueState, TrainingTask, ChoiceOption, TrainingTool } from '@/lib/training/types';
import { BackgroundLayer } from './background-layer';
import { CharacterLayer } from './character-layer';
import { DialogueLayer } from './dialogue-layer';
import { TaskPanel } from './task-panel';
import { TaskActionPanel } from './task-action-panel';
import { Controls } from './controls';
import { PropsContainer } from './props-container';
import { ToolsContainer } from './tools-container';
import { ChatHistory } from './chat-history';  // ⭐ 新增：聊天记录组件
import { cn } from '@/lib/utils';
import { X, ChevronDown, ChevronUp, Settings } from 'lucide-react';

/**
 * TrainingScene 主组件
 * 
 * 沉浸式实训场景容器，完全独立于课堂系统（Stage/Scene）
 * 
 * 核心设计原则：
 * 1. 全屏沉浸式体验
 * 2. 角色立绘 + 对话 + 任务的分离渲染
 * 3. 自动播放 + 手动交互的结合
 */

interface TrainingSceneProps {
  // 场景数据
  scenario: TrainingScenario;
  
  // 会话 ID（如果学生已经开始）
  sessionId?: string;
  
  // 当前对话历史
  dialogues?: DialogueMessage[];
  
  // 对话状态（外部控制）
  dialogueState?: Partial<DialogueState>;
  
  // 选择选项
  choices?: ChoiceOption[];
  
  // ⭐ 尝试次数（对齐 PBL）
  attemptCount?: number;
  maxAttempts?: number;
  
  // 事件回调
  onDialogueComplete?: (messageId: string) => void;
  onAllDialoguesComplete?: () => void;  // 所有对话播放完成
  onChoiceSelect?: (choiceId: string) => void;
  onTextInput?: (text: string) => void;
  onTaskAction?: (action: string, data: Record<string, any>) => void;  // 任务操作回调
  onToolUse?: (toolId: string) => void;  // 工具使用回调
  onPause?: () => void;
  onResume?: () => void;
  
  // 样式
  className?: string;
  
  // ⭐ 是否隐藏右上角任务面板（PTC场景用浮动面板代替）
  hideTaskPanel?: boolean;
}

export function TrainingScene({
  scenario,
  sessionId,
  dialogues: externalDialogues,
  dialogueState: externalDialogueState,
  choices: externalChoices,
  attemptCount = 0,
  maxAttempts = 15,
  hideTaskPanel = false,
  onDialogueComplete,
  onAllDialoguesComplete,
  onChoiceSelect,
  onTextInput,
  onTaskAction,
  onToolUse,
  onPause,
  onResume,
  className,
}: TrainingSceneProps) {
  // ========================================
  // 状态管理
  // ========================================
  
  // 对话历史（内部状态，但会同步外部传入的 dialogues）
  const [dialogues, setDialogues] = useState<DialogueMessage[]>(externalDialogues || scenario.dialogues || []);
  
  // 当前对话状态（支持外部控制）
  const [internalDialogueState, setInternalDialogueState] = useState<DialogueState>({
    currentSpeakerId: null,
    isPlaying: false,
    isGenerating: false,
    waitingForInput: false,
    inputType: 'none',
  });
  
  // 选择选项（支持外部传入）
  const [internalChoices, setInternalChoices] = useState<ChoiceOption[]>([]);
  const choices = externalChoices || internalChoices;
  
  // 当前显示的消息索引（用于逐字显示）
  const [currentMessageIndex, setCurrentMessageIndex] = useState(-1);
  
  // 是否暂停
  const [isPaused, setIsPaused] = useState(false);
  
  // 操作面板状态
  const [showActionPanel, setShowActionPanel] = useState(false);
  
  // ⭐ 聊天记录显示状态
  const [showChatHistory, setShowChatHistory] = useState(false);
  
  // 当前任务
  const currentTask = scenario.tasks[scenario.currentTaskIndex] || null;
  
  // 获取当前任务相关的角色 ID 列表
  // ⭐ 过滤掉学生角色，只显示 NPC 立绘（学生由真人扮演，不渲染立绘）
  const npcCharacters = scenario.characters.filter(c => c.id !== 'student' && !(c as any).isStudentRole);
  
  // ⭐ 使用场景的 activeCharacterIds 字段判断角色是否在场
  // 如果没有 activeCharacterIds，默认所有 NPC 都在场
  const presentCharacterIds = scenario.activeCharacterIds 
    ? npcCharacters.filter(c => scenario.activeCharacterIds!.includes(c.id)).map(c => c.id)
    : npcCharacters.map(c => c.id);
  
  // 使用 ref 保存最新的对话列表和播放函数
  const dialoguesRef = useRef(dialogues);
  const currentMessageIndexRef = useRef(currentMessageIndex);
  const playNextDialogueRef = useRef<() => void>(() => {});
  
  // 同步 ref
  useEffect(() => {
    dialoguesRef.current = dialogues;
  }, [dialogues]);

  useEffect(() => {
    currentMessageIndexRef.current = currentMessageIndex;
  }, [currentMessageIndex]);
  
  // 合并外部和内部状态
  // ⭐ 注意：isPlaying 和 currentSpeakerId 由内部状态管理，外部状态不能覆盖
  const dialogueState: DialogueState = {
    ...externalDialogueState,
    ...internalDialogueState,
    // 保留内部管理的播放状态
    isPlaying: internalDialogueState.isPlaying,
    currentSpeakerId: internalDialogueState.currentSpeakerId,
    choices, // 添加 choices 到 dialogueState
  };

  /**
   * 播放 TTS 音频
   */
  const playTTS = useCallback((audioUrl: string, onComplete: () => void) => {
    const audio = new Audio(audioUrl);
    audio.onended = onComplete;
    audio.onerror = () => {
      console.error('TTS 播放失败');
      onComplete();
    };
    audio.play().catch(err => {
      console.error('TTS 播放错误:', err);
      onComplete();
    });
  }, []);

  /**
   * ⭐⭐ 唯一的对话同步和播放逻辑（合并两个 useEffect，避免重复触发）
   */
  useEffect(() => {
    if (!externalDialogues) return;
    
    const prevLength = dialoguesRef.current.length;
    const newLength = externalDialogues.length;
    
    // 同步对话列表
    setDialogues(externalDialogues);
    dialoguesRef.current = externalDialogues;
    
    // ⭐ 只处理新增的消息
    if (newLength <= prevLength || isPaused) return;
    
    const newMessage = externalDialogues[newLength - 1];
    if (!newMessage || newMessage.speakerId === 'student') return;
    
    console.log('[TrainingScene] 新 NPC 消息，开始播放', {
      speakerId: newMessage.speakerId,
      speakerName: newMessage.speakerName,
      contentLength: newMessage.content?.length || 0,
    });
    
    // ⭐ 设置播放状态
    setInternalDialogueState(prev => ({
      ...prev,
      currentSpeakerId: newMessage.speakerId,
      isPlaying: true,
      waitingForInput: false,
    }));
    
    // ⭐ 计算阅读时间并设置恢复定时器
    const estimateReadTime = (text: string): number => {
      const chineseChars = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
      const englishWords = (text.match(/[a-zA-Z]+/g) || []).length;
      return Math.max(2000, Math.min(30000, chineseChars * 200 + englishWords * 100));
    };
    
    const waitTime = estimateReadTime(newMessage.content || '');
    
    const timer = setTimeout(() => {
      console.log('[TrainingScene] 消息播放完成，恢复等待输入');
      setInternalDialogueState(prev => ({
        ...prev,
        isPlaying: false,
        waitingForInput: true,
        inputType: 'text',
      }));
      onDialogueComplete?.(newMessage.id);
    }, waitTime);
    
    // ⭐ 清理函数
    return () => {
      clearTimeout(timer);
    };
  }, [externalDialogues, isPaused, onDialogueComplete]);

  // ========================================
  // 自动播放逻辑
  // ========================================
  
  /**
   * 开始播放下一条对话
   * 使用 ref 获取最新状态，避免闭包问题
   */
  const playNextDialogue = useCallback(() => {
    if (isPaused) return;
    
    const currentDialogues = dialoguesRef.current;
    const currentIndex = currentMessageIndexRef.current;
    
    if (!currentDialogues || currentDialogues.length === 0) return;
    
    const nextIndex = currentIndex + 1;
    
    // 检查是否还有下一条对话
    if (nextIndex >= currentDialogues.length) {
      // 所有对话播放完毕
      setInternalDialogueState(prev => ({
        ...prev,
        isPlaying: false,
        // 如果有选项，显示选择；否则显示文本输入
        waitingForInput: true,
        inputType: choices && choices.length > 0 ? 'choice' : 'text',
      }));
      // 通知外部：对话播放完成
      onAllDialoguesComplete?.();
      return;
    }
    
    const nextMessage = currentDialogues[nextIndex];
    
    // 更新状态：正在播放
    setInternalDialogueState(prev => ({
      ...prev,
      currentSpeakerId: nextMessage.speakerId,
      isPlaying: true,
      waitingForInput: false,
    }));
    
    setCurrentMessageIndex(nextIndex);
    
    // 如果是学生消息，等待输入
    if (nextMessage.speakerId === 'student') {
      setInternalDialogueState(prev => ({
        ...prev,
        isPlaying: false,
        waitingForInput: true,
        inputType: 'text',
      }));
      return;
    }
    
    // 计算文本阅读时间（用于没有 TTS 时的等待时间）
    const estimateReadTime = (text: string): number => {
      const chineseChars = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
      const englishWords = (text.match(/[a-zA-Z]+/g) || []).length;
      // 中文 250ms/字，英文 120ms/词，确保阅读时间充足
      const baseTime = chineseChars * 250 + englishWords * 120;
      // 至少 3 秒，最多 45 秒
      return Math.max(3000, Math.min(45000, baseTime));
    };
    
    // 如果是角色消息，自动播放 TTS
    if (nextMessage.audioUrl) {
      playTTS(nextMessage.audioUrl, () => {
        onDialogueComplete?.(nextMessage.id);
        setInternalDialogueState(prev => ({ ...prev, isPlaying: false }));
        // 延迟后自动播放下一条（增加延迟到 1.5 秒）
        setTimeout(() => playNextDialogueRef.current(), 1500);
      });
    } else {
      // 没有音频，根据文本长度计算等待时间
      const waitTime = estimateReadTime(nextMessage.content);
      setTimeout(() => {
        onDialogueComplete?.(nextMessage.id);
        setInternalDialogueState(prev => ({ ...prev, isPlaying: false }));
        playNextDialogueRef.current();
      }, waitTime);
    }
  }, [isPaused, choices, onDialogueComplete, onAllDialoguesComplete, playTTS]);
  
  // ⭐ 同步 playNextDialogue 到 ref
  useEffect(() => {
    playNextDialogueRef.current = playNextDialogue;
  }, [playNextDialogue]);

  // ========================================
  // 事件处理
  // ========================================
  
  const handlePause = () => {
    setIsPaused(true);
    // ⭐ 暂停时停止 TTS 播放
    window.speechSynthesis?.cancel();
    onPause?.();
  };

  const handleResume = () => {
    setIsPaused(false);
    // ⭐⭐ 恢复时重新触发播放（关键修复！）
    // 延迟一帧确保 isPaused 状态已更新
    requestAnimationFrame(() => {
      playNextDialogueRef.current();
    });
    onResume?.();
  };

  const handleChoiceSelect = (choiceId: string) => {
    onChoiceSelect?.(choiceId);
  };

  const handleTextInput = (text: string) => {
    onTextInput?.(text);
  };

  /**
   * 任务操作处理
   */
  const handleTaskAction = (action: string, data: Record<string, any>) => {
    console.log('[任务操作]', action, data);
    
    // 将操作转换为对话消息
    const actionMessage: DialogueMessage = {
      id: `action-${Date.now()}`,
      speakerId: 'student',
      speakerName: '学生',
      content: JSON.stringify({ action, data }),
      timestamp: new Date().toISOString(),
      type: 'action',
      metadata: {
        type: 'task_action',
        action,
        data,
      },
    };
    
    setDialogues(prev => [...prev, actionMessage]);
    
    // 通知外部
    onTaskAction?.(action, data);
  };

  // ========================================
  // 自动播放对话（初始化时触发）
  // ========================================
  
  useEffect(() => {
    // 只在有对话且还没开始播放时自动开始
    const shouldStart = dialogues.length > 0 && currentMessageIndex === -1 && !dialogueState.isPlaying && !isPaused;
    
    console.log('[自动播放检查]', {
      dialoguesLength: dialogues.length,
      currentMessageIndex,
      isPlaying: dialogueState.isPlaying,
      isPaused,
      shouldStart,
      firstDialogue: dialogues[0] ? { speakerId: dialogues[0].speakerId, content: dialogues[0].content?.slice(0, 30) } : null,
    });
    
    if (shouldStart) {
      console.log('[自动开始播放对话] 开始执行');
      
      // 延迟 300ms 后开始播放，确保组件已完全挂载
      const timer = setTimeout(() => {
        console.log('[自动开始播放对话] 调用 playNextDialogue');
        playNextDialogueRef.current();
      }, 300);
      
      return () => clearTimeout(timer);
    }
  }, [dialogues.length, currentMessageIndex, dialogueState.isPlaying, isPaused]);

  // ========================================
  // 渲染
  // ========================================
  
  // 获取当前发言角色
  const currentSpeaker = dialogueState.currentSpeakerId
    ? scenario.characters.find(c => c.id === dialogueState.currentSpeakerId)
    : null;

  // 获取当前消息
  const currentMessage = currentMessageIndex >= 0 && currentMessageIndex < dialogues.length
    ? dialogues[currentMessageIndex]
    : null;

  // ⭐ 实训是否已开始（有对话历史说明已开始）
  const isTrainingStarted = dialogues.length > 0;

  return (
    <div className={cn(
      "relative w-full h-full overflow-hidden bg-black",
      className
    )}>
      {/* ⭐ 未开始时的半透明遮罩层（视觉效果，不阻止交互，让DialogueLayer的按钮可点击） */}
      {!isTrainingStarted && (
        <div className="absolute inset-0 z-10 bg-black/50 pointer-events-none" />
      )}

      {/* 背景层 */}
      <BackgroundLayer
        background={scenario.background}
        className="absolute inset-0"
      />
      
      {/* 角色层（仅 NPC） */}
      <CharacterLayer
        characters={npcCharacters}
        activeCharacterId={dialogueState.currentSpeakerId}
        presentCharacterIds={presentCharacterIds}
        className="absolute inset-0 z-30"
      />
      
      {/* 对话层（始终渲染，无对话时显示"开始实训"按钮） */}
      <DialogueLayer
        dialogues={dialogues}
        characters={scenario.characters}
        dialogueState={dialogueState}
        onChoiceSelect={handleChoiceSelect}
        onTextInput={handleTextInput}
        className="absolute bottom-0 left-0 right-0 z-50"
      />
      
      {/* 任务面板（PTC场景使用浮动面板，隐藏此面板避免重复） */}
      {isTrainingStarted && !hideTaskPanel && (
        <TaskPanel
          task={currentTask!}
          taskIndex={scenario.currentTaskIndex}
          totalTasks={scenario.tasks.length}
          attemptCount={attemptCount}
          maxAttempts={maxAttempts}
          className="absolute top-4 right-4 z-30"
        />
      )}
      
      {/* 任务操作面板（点击任务展开） */}
      {showActionPanel && currentTask && (
        <TaskActionPanel
          task={currentTask}
          onComplete={handleTaskAction}
          className="absolute bottom-24 left-1/2 -translate-x-1/2 z-45"
        />
      )}
      
      {/* 控制栏 */}
      <Controls
        isPaused={isPaused}
        onPause={handlePause}
        onResume={handleResume}
        className={cn(
          "fixed bottom-4 left-1/2 -translate-x-1/2 z-50",
          !isTrainingStarted && "opacity-50 pointer-events-none"
        )}
      />
      
      {/* 工具面板（左侧，基于当前任务的工具） */}
      {isTrainingStarted && (
        <ToolsContainer
          tools={[
            ...(currentTask?.tools || []),
            ...(scenario.tools || []),
          ]}
          onToolUse={onToolUse}
        />
      )}
      
      {/* 道具面板（可拖拽） */}
      {isTrainingStarted && scenario.props && scenario.props.length > 0 && (
        <PropsContainer
          props={scenario.props}
          className="absolute z-10"
        />
      )}
      
      {/* ⭐ 聊天记录展示框 */}
      {isTrainingStarted && (
        <ChatHistory
          dialogues={dialogues}
          characters={scenario.characters}
          isVisible={showChatHistory}
          onToggle={() => setShowChatHistory(!showChatHistory)}
        />
      )}
    </div>
  );
}
