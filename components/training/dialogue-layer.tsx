'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { GraduationCap, BookOpen } from 'lucide-react';
import { DialogueMessage, TrainingCharacter, DialogueState, ChoiceOption } from '@/lib/training/types';
import { cn } from '@/lib/utils';

/**
 * 对话层组件
 * 
 * 显示对话内容、选项、输入框
 * 支持逐字显示效果和 TTS 语音播放
 */

interface DialogueLayerProps {
  // 对话历史
  dialogues: DialogueMessage[];
  
  // 角色列表（用于获取角色信息）
  characters: TrainingCharacter[];
  
  // 对话状态
  dialogueState: DialogueState;
  
  // 事件回调
  onChoiceSelect: (choiceId: string) => void;
  onTextInput: (text: string) => void;
  
  // 样式
  className?: string;
}

// TTS 语音缓存
const ttsCache = new Map<string, string>();

/**
 * 解析对话内容（处理 JSON 数组格式）
 * 后端可能返回："[{\"type\":\"action\",...},{\"type\":\"text\",\"content\":\"xxx\"}]" 或纯文本
 * 
 * 支持的格式：
 * 1. 纯文本：直接返回
 * 2. JSON 数组：提取 type="text" 的 content，过滤掉 action 等其他类型
 * 3. 单个 JSON 对象：提取 content
 */
function parseDialogueContent(content: string): string {
  if (!content) return '';
  
  // 快速检测是否可能是 JSON 格式
  const trimmed = content.trim();
  if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) {
    return content;  // 纯文本，直接返回
  }
  
  try {
    // 去除可能的 markdown 代码块标记
    let cleaned = trimmed;
    if (cleaned.startsWith('```json')) {
      cleaned = cleaned.slice(7);
    } else if (cleaned.startsWith('```')) {
      cleaned = cleaned.slice(3);
    }
    if (cleaned.endsWith('```')) {
      cleaned = cleaned.slice(0, -3);
    }
    cleaned = cleaned.trim();
    
    // 尝试解析 JSON 数组
    if (cleaned.startsWith('[')) {
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed)) {
        // ⭐ 提取所有 type="text" 的内容，忽略 action 等其他类型
        const textItems = parsed.filter(item => item.type === 'text' && item.content);
        if (textItems.length > 0) {
          return textItems.map(t => t.content).join(' ');
        }
        // 如果没有 text 类型的内容，返回空字符串（不显示动作）
        console.log('[DialogueLayer] JSON 数组中没有 text 类型内容，已过滤');
        return '';
      }
    } else if (cleaned.startsWith('{')) {
      // 单个对象
      const parsed = JSON.parse(cleaned);
      // 只有 text 类型才返回 content
      if (parsed.type === 'text' && parsed.content) {
        return parsed.content;
      }
      // action 等其他类型返回空
      if (parsed.type === 'action') {
        console.log('[DialogueLayer] 过滤掉 action 类型:', parsed.name);
        return '';
      }
    }
  } catch (e) {
    // 解析失败，返回原始内容
    console.warn('[DialogueLayer] JSON 解析失败，返回原始内容', e);
  }
  
  return content;
}

/**
 * 过滤对话内容中的动作描写
 * 移除括号内的内容（如：(微笑)、【思考】等）
 */
function filterActionText(text: string): string {
  // ⭐ 先解析可能的 JSON 格式
  const parsedText = parseDialogueContent(text);
  
  // 移除全角括号【】内容
  let filtered = parsedText.replace(/【[^】]*】/g, '');
  // 移除半角括号()内容
  filtered = filtered.replace(/\([^)]*\)/g, '');
  // 移除中文括号（）内容
  filtered = filtered.replace(/（[^）]*）/g, '');
  // 清理多余空格
  filtered = filtered.replace(/\s+/g, ' ').trim();
  return filtered;
}

/**
 * 估算文本阅读/朗读时间（毫秒）
 * 中文：约 200ms/字，英文：约 100ms/词
 */
function estimateReadTime(text: string): number {
  const chineseChars = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
  const englishWords = (text.match(/[a-zA-Z]+/g) || []).length;
  const baseTime = chineseChars * 200 + englishWords * 100;
  // 至少 2 秒，最多 30 秒
  return Math.max(2000, Math.min(30000, baseTime));
}

export function DialogueLayer({
  dialogues,
  characters,
  dialogueState,
  onChoiceSelect,
  onTextInput,
  className,
}: DialogueLayerProps) {
  // ⭐ 滚动锚点
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  // ⭐ 自动滚动到最新消息
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [dialogues]);
  
  // ⭐ 使用最新的对话，而不是依赖 currentIndex
  // ⭐⭐ 对齐 PBL：显示所有消息，不只是当前消息
  // 最后一条消息激活打字机效果
  const latestMessage = dialogues.length > 0 ? dialogues[dialogues.length - 1] : null;
  
  // 如果没有对话，显示开始按钮
  const hasNoDialogues = dialogues.length === 0;
  
  // 过滤并解析消息内容
  const processedDialogues = dialogues.map(d => ({
    ...d,
    filteredContent: filterActionText(d.content),
  })).filter(d => d.filteredContent && d.filteredContent.trim() !== '');  // 过滤空内容
  
  return (
    <div className={cn(
      'fixed bottom-0 left-0 right-0 z-40',  // ⭐ fixed 定位，确保在所有元素之上
      'bg-gradient-to-t from-black/90 via-black/70 to-transparent',
      'p-4 md:p-6 pb-20',  // 底部留出控制栏空间
      'flex flex-col justify-end',  // 底部对齐
      className
    )}>
      <div className="max-w-4xl mx-auto w-full max-h-[35vh] overflow-y-auto">
        {/* 没有对话时：显示开始按钮（底部居中） */}
        {hasNoDialogues && (
          <div className="text-center py-8">
            <div className="text-white text-xl mb-4">场景已准备就绪</div>
            <div className="text-slate-400 mb-6">点击下方按钮开始实训</div>
            <button
              onClick={() => onTextInput('')}  // ⭐ 发送空消息触发旁白
              className={cn(
                'px-8 py-4 rounded-xl font-medium text-lg',
                'bg-primary text-primary-foreground',
                'hover:bg-primary/90 transition-all',
                'animate-pulse cursor-pointer'
              )}
            >
              开始实训
            </button>
          </div>
        )}
        
        {/* ⭐⭐ 只显示最新一条消息（类似 OpenMAIC），避免遮挡角色立绘 */}
        {!hasNoDialogues && (() => {
          const latestDialogue = processedDialogues[processedDialogues.length - 1];
          if (!latestDialogue) return null;
          
          const speaker = characters.find(c => c.id === latestDialogue.speakerId);
          const isStudent = latestDialogue.speakerId === 'student';
          
          return (
            <DialogueBox
              key={latestDialogue.id}
              message={{ ...latestDialogue, content: latestDialogue.filteredContent }}
              speaker={speaker}
              isActive={dialogueState.isPlaying}
              isStudent={isStudent}
            />
          );
        })()}
        
        {/* 滚动锚点 */}
        <div ref={messagesEndRef} />
      </div>
      
      {/* 底部输入区域 */}
      <div className="max-w-4xl mx-auto w-full">
        {/* 选择选项 */}
        {!hasNoDialogues && dialogueState.waitingForInput && dialogueState.inputType === 'choice' && (
          <ChoiceBox
            choices={dialogueState.choices || []}
            onSelect={onChoiceSelect}
          />
        )}
        
        {/* 文本输入（有对话时显示） */}
        {!hasNoDialogues && dialogueState.waitingForInput && dialogueState.inputType === 'text' && (
          <InputBox onSubmit={onTextInput} />
        )}
      </div>
    </div>
  );
}

/**
 * 对话框组件
 */
interface DialogueBoxProps {
  message: DialogueMessage;
  speaker?: TrainingCharacter;
  isActive: boolean;
  audioUrl?: string | null;  // ⭐ 接收外部传入的音频 URL（来自后端 SSE）
  isStudent?: boolean;  // ⭐ 是否是学生消息
}

function DialogueBox({ message, speaker, isActive, audioUrl: externalAudioUrl, isStudent }: DialogueBoxProps) {
  const [displayedText, setDisplayedText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  
  // ⭐ 判断消息类型
  const isEvaluatorFeedback = message.type === 'evaluator_feedback' || message.type === 'mentor_feedback';
  const isMentorFeedback = false;  // 导师反馈只来自 MentorAssistant 组件
  const isNarration = message.type === 'narration' || message.speakerId === 'narrator';  // ⭐ 旁白消息
  
  // 过滤后的对话内容（移除动作描写）
  const filteredContent = filterActionText(message.content);

  // 逐字显示效果
  useEffect(() => {
    if (!isActive) {
      setDisplayedText(filteredContent);
      return;
    }
    
    setDisplayedText('');
    setIsTyping(true);
    
    let index = 0;
    const text = filteredContent;
    // 放慢打字速度：80ms/字，让学生有时间阅读
    const interval = setInterval(() => {
      if (index < text.length) {
        setDisplayedText(text.slice(0, index + 1));
        index++;
      } else {
        clearInterval(interval);
        setIsTyping(false);
      }
    }, 80); // 每 80ms 显示一个字
    
    return () => clearInterval(interval);
  }, [filteredContent, isActive]);

  // ⭐ 播放外部传入的音频（来自后端 SSE）
  // 注意：不再在前端生成 TTS，音频由后端 chat-stream 统一生成
  useEffect(() => {
    if (externalAudioUrl && isActive && ttsEnabled) {
      // 停止之前的音频
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      
      // 播放新音频
      audioRef.current = new Audio(externalAudioUrl);
      audioRef.current.play().catch(() => {
        // 自动播放可能被浏览器阻止
      });
      setIsPlaying(true);
      
      audioRef.current.onended = () => {
        setIsPlaying(false);
      };
    }
    
    return () => {
      if (audioRef.current && !isActive) {
        audioRef.current.pause();
        audioRef.current = null;
        setIsPlaying(false);
      }
    };
  }, [externalAudioUrl, isActive, ttsEnabled]);

  // 播放/暂停语音
  const toggleAudio = () => {
    if (!audioRef.current) return;
    
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current.play();
    }
    setIsPlaying(!isPlaying);
  };
  
  return (
    <div className={cn(
      'backdrop-blur-sm rounded-2xl p-4 md:p-6',
      isStudent 
        ? 'bg-blue-900/80 border-2 border-blue-500/50'  // ⭐ 学生消息：蓝色边框
        : isMentorFeedback 
          ? 'bg-blue-900/80 border-2 border-blue-500/50'  // 导师反馈：蓝色边框（与 MentorAssistant 一致）
          : isNarration
            ? 'bg-amber-900/60 border border-amber-500/30'  // ⭐ 旁白：暖色调背景
            : 'bg-slate-800/80'  // 普通对话
    )}>
      {/* 发言者名称 */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className={cn(
            'w-10 h-10 rounded-full flex items-center justify-center font-bold',
            isStudent 
              ? 'bg-gradient-to-br from-green-500 to-emerald-600 text-white'  // ⭐ 学生：绿色渐变头像
              : isMentorFeedback 
                ? 'bg-gradient-to-br from-blue-500 to-indigo-600 text-white'  // 导师：蓝色渐变头像
                : isNarration
                  ? 'bg-gradient-to-br from-amber-500 to-orange-600 text-white'  // ⭐ 旁白：橙色渐变
                  : 'bg-primary text-primary-foreground'
          )}>
            {isStudent 
              ? <span>我</span>
              : isMentorFeedback 
                ? <GraduationCap className="w-5 h-5" /> 
                : isNarration
                  ? <BookOpen className="w-5 h-5" />  // ⭐ 旁白：书本图标
                  : (speaker?.name.charAt(0) || '?')
            }
          </div>
          <div>
            <div className={cn(
              'font-medium',
              isStudent 
                ? 'text-green-300'  // ⭐ 学生：绿色
                : isMentorFeedback 
                  ? 'text-blue-300' 
                  : isNarration
                    ? 'text-amber-300 italic'  // ⭐ 旁白：斜体
                    : 'text-white'
            )}>
              {isStudent 
                ? '我（学生）'  // ⭐ 学生
                : isMentorFeedback 
                  ? '导师' 
                  : isNarration
                    ? '旁白'  // ⭐ 旁白
                    : (speaker?.name || '未知角色')
              }
            </div>
            <div className={cn(
              'text-sm',
              isStudent 
                ? 'text-green-400/80'  // ⭐ 学生：绿色
                : isMentorFeedback 
                  ? 'text-blue-400/80' 
                  : isNarration
                    ? 'text-amber-400/70 italic'  // ⭐ 旁白：斜体
                    : 'text-slate-400'
            )}>
              {isStudent 
                ? '实训学员'  // ⭐ 学生
                : isMentorFeedback 
                  ? '教学助手' 
                  : isNarration
                    ? '场景描述'  // ⭐ 旁白
                    : (
                      speaker?.role === 'evaluator' && '评审专家' ||
                      speaker?.role === 'collaborator' && '协作者' ||
                      speaker?.role === 'stakeholder' && '需求方' ||
                      speaker?.role === 'expert' && '领域专家' ||
                      speaker?.role === 'mentor' && '导师' ||
                      ''
                    )
              }
            </div>
          </div>
        </div>
        
        {/* 语音控制 */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setTtsEnabled(!ttsEnabled)}
            className={cn(
              'p-2 rounded-lg transition-colors',
              ttsEnabled ? 'bg-primary/20 text-primary' : 'bg-slate-700 text-slate-400'
            )}
            title={ttsEnabled ? '关闭语音' : '开启语音'}
          >
            {ttsEnabled ? (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
              </svg>
            )}
          </button>
          
          {externalAudioUrl && ttsEnabled && (
            <button
              onClick={toggleAudio}
              className={cn(
                'p-2 rounded-lg transition-colors',
                isPlaying ? 'bg-primary text-primary-foreground' : 'bg-slate-700 text-slate-300'
              )}
              title={isPlaying ? '暂停' : '播放'}
            >
              {isPlaying ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              )}
            </button>
          )}
        </div>
      </div>
      
      {/* 对话内容 */}
      <div className="text-white text-lg leading-relaxed">
        {displayedText}
        {isTyping && (
          <span className="inline-block w-2 h-5 ml-1 bg-white/70 animate-pulse" />
        )}
      </div>
    </div>
  );
}

/**
 * 选择框组件
 */
interface ChoiceBoxProps {
  choices: ChoiceOption[];
  onSelect: (choiceId: string) => void;
}

function ChoiceBox({ choices, onSelect }: ChoiceBoxProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  
  return (
    <div className="space-y-3">
      <div className="text-slate-400 text-sm mb-4">请选择你的回答：</div>
      {choices.map((choice) => (
        <button
          key={choice.id}
          onClick={() => {
            setSelectedId(choice.id);
            setTimeout(() => onSelect(choice.id), 300);
          }}
          className={cn(
            'w-full text-left p-4 rounded-xl transition-all duration-300',
            'border-2 hover:border-primary hover:bg-primary/10',
            selectedId === choice.id
              ? 'border-primary bg-primary/20 text-white'
              : 'border-slate-600 bg-slate-800/50 text-slate-200'
          )}
        >
          {choice.text}
        </button>
      ))}
    </div>
  );
}

/**
 * 输入框组件
 */
interface InputBoxProps {
  onSubmit: (text: string) => void;
}

function InputBox({ onSubmit }: InputBoxProps) {
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  
  // 自动聚焦
  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  
  const handleSubmit = () => {
    if (text.trim()) {
      onSubmit(text.trim());
      setText('');
    }
  };
  
  return (
    <div className="space-y-3">
      <div className="text-slate-400 text-sm mb-4">请输入你的回答：</div>
      <div className="flex gap-3">
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
          placeholder="输入后按 Enter 发送..."
          className={cn(
            'flex-1 px-4 py-3 rounded-xl',
            'bg-slate-800/80 border-2 border-slate-600',
            'text-white placeholder:text-slate-500',
            'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20',
            'transition-all duration-300'
          )}
        />
        <button
          onClick={handleSubmit}
          disabled={!text.trim()}
          className={cn(
            'px-6 py-3 rounded-xl font-medium transition-all duration-300',
            text.trim()
              ? 'bg-primary text-primary-foreground hover:bg-primary/90'
              : 'bg-slate-700 text-slate-400 cursor-not-allowed'
          )}
        >
          发送
        </button>
      </div>
    </div>
  );
}
