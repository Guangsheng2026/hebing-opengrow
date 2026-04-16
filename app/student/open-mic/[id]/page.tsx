'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Play,
  Pause,
  Square,
  MessageSquare,
  Send,
  Users,
  Loader2,
  Volume2,
  VolumeX,
  Crown,
  Sparkles,
  Mic,
  MicOff,
} from 'lucide-react';
import type { OpenMicSessionWithDetails } from '@/lib/modules/open-mic/types';
import Link from 'next/link';
import { authFetch } from '@/lib/utils/auth-fetch';
import { AvatarDisplay } from '@/components/ui/avatar-display';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface DialogueMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  senderColor: string;
  senderAvatar?: string;
  senderIsHost?: boolean;
  content: string;
  timestamp: number;
}

interface TTSEvent {
  participantId: string;
  content: string;
  voice?: string;
}

const PARTICIPANT_COLORS = [
  '#FF8C42', // 晨光橙 - 主持人
  '#4CAF50', // 乐观绿
  '#2196F3', // 谨慎蓝
  '#9C27B0', // 中立紫
];

// TTS 播放状态
type TTSState = 'idle' | 'playing' | 'paused';

export default function OpenMicStudentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params);
  const router = useRouter();
  const [session, setSession] = useState<OpenMicSessionWithDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [isDiscussing, setIsDiscussing] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isCueUser, setIsCueUser] = useState(false);
  const [currentSpeech, setCurrentSpeech] = useState<{ participantId: string; content: string } | null>(null);
  const [streamingContent, setStreamingContent] = useState<string>('');
  const [streamingAgentId, setStreamingAgentId] = useState<string | null>(null);
  const [dialogues, setDialogues] = useState<DialogueMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [thinkingState, setThinkingState] = useState<{ stage: string; agentId?: string; agentName?: string } | null>(null);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [ttsState, setTtsState] = useState<TTSState>('idle');
  const [ttsQueue, setTtsQueue] = useState<TTSEvent[]>([]);

  const dialogueRef = useRef<HTMLDivElement>(null);
  const readerRef = useRef<ReadableStreamDefaultReader | null>(null);
  const speechRef = useRef<SpeechSynthesisUtterance | null>(null);
  const isPausedRef = useRef(false); // 使用 ref 追踪暂停状态，确保 consumeStream 能实时获取最新值

  useEffect(() => {
    loadSession(id);
    return () => {
      // 清理 TTS
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, [id]);

  const loadSession = async (sessionId: string) => {
    try {
      const response = await authFetch(`/api/open-mic/sessions/${sessionId}`);
      const data = await response.json();
      if (data.success) {
        setSession(data.session);
      } else if (response.status === 401) {
        router.push('/auth');
      }
    } catch (error) {
      console.error('Failed to load session:', error);
    } finally {
      setLoading(false);
    }
  };

  // 播放 TTS
  const playTTS = useCallback((text: string, voiceId?: string) => {
    if (!ttsEnabled || typeof window === 'undefined' || !window.speechSynthesis) return;

    // 停止当前播放
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.rate = 1.0;
    utterance.pitch = 1;
    utterance.volume = 1;

    // 尝试选择中文语音
    const voices = window.speechSynthesis.getVoices();
    const zhVoice = voices.find(v => v.lang.includes('zh') && v.localService);
    if (zhVoice) {
      utterance.voice = zhVoice;
    }

    utterance.onstart = () => setTtsState('playing');
    utterance.onend = () => {
      setTtsState('idle');
      setCurrentSpeech(null);
      // 播放队列中的下一条
      playNextInQueue();
    };
    utterance.onerror = () => setTtsState('idle');

    speechRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  }, [ttsEnabled]);

  // 暂停 TTS
  const pauseTTS = useCallback(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.pause();
    setTtsState('paused');
  }, []);

  // 恢复 TTS
  const resumeTTS = useCallback(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.resume();
    setTtsState('playing');
  }, []);

  // 播放队列中的下一条
  const playNextInQueue = useCallback(() => {
    setTtsQueue(prev => {
      if (prev.length > 0) {
        const next = prev[0];
        playTTS(next.content, next.voice);
        return prev.slice(1);
      }
      return prev;
    });
  }, [playTTS]);

  // 添加到 TTS 队列
  const queueTTS = useCallback((event: TTSEvent) => {
    if (ttsQueue.length === 0 && ttsState === 'idle') {
      // 立即播放
      playTTS(event.content, event.voice);
    } else {
      // 加入队列
      setTtsQueue(prev => [...prev, event]);
    }
  }, [ttsQueue, ttsState, playTTS]);

  // 开始讨论
  const handleStartDiscussion = async () => {
    if (!session) return;

    setIsDiscussing(true);
    setIsPaused(false);
    isPausedRef.current = false; // 重置暂停状态
    setDialogues([]);
    setIsCueUser(false);
    setTtsQueue([]);

    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('accessToken');
      const response = await fetch(`/api/open-mic/sessions/${id}/dialogue-stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : '',
          'X-Test-Mode': 'true',
        },
        body: JSON.stringify({ turnCount: 6 }),
      });

      if (!response.ok) {
        const error = await response.json();
        toast.error(error.error || '启动讨论失败');
        setIsDiscussing(false);
        return;
      }

      consumeStream(response);
    } catch (error) {
      console.error('Start discussion failed:', error);
      toast.error('启动讨论失败');
      setIsDiscussing(false);
    }
  };

  // 消费 SSE 流
  const consumeStream = async (response: Response) => {
    const reader = response.body?.getReader();
    if (!reader) return;
    readerRef.current = reader;

    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        // 使用 ref 确保能获取最新暂停状态
        if (isPausedRef.current) {
          await new Promise(resolve => setTimeout(resolve, 100));
          continue;
        }

        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data: ')) continue;

          try {
            const data = JSON.parse(trimmed.slice(6));
            handleStreamEvent(data);
          } catch (e) {
            // 忽略解析错误
          }
        }
      }
    } catch (error) {
      console.error('Stream error:', error);
    } finally {
      setThinkingState(null);
      setStreamingContent('');
      setStreamingAgentId(null);
    }
  };

  // 处理流事件
  const handleStreamEvent = (data: any) => {
    if (data.type === 'thinking') {
      setThinkingState({ stage: data.stage, agentId: data.agentId, agentName: data.agentName });
      setStreamingContent('');
      setStreamingAgentId(null);
    } else if (data.type === 'streaming') {
      setStreamingAgentId(data.participantId);
      setStreamingContent(prev => prev + data.content);
      setCurrentSpeech({ participantId: data.participantId, content: streamingContent + data.content });
    } else if (data.type === 'dialogue_complete') {
      setThinkingState(null);
      setStreamingContent('');
      setStreamingAgentId(null);
      setCurrentSpeech(null);

      const participant = session?.participants?.find((p: any) => p.id === data.participantId);
      const isHost = participant?.role === 'moderator' || data.isHost;

      const newDialogue: DialogueMessage = {
        id: data.id,
        senderId: data.participantId,
        senderName: data.participantName,
        senderRole: participant?.role || 'debater',
        senderColor: data.participantColor || participant?.metadata?.color || '#888',
        senderAvatar: participant?.avatar_url,
        senderIsHost: isHost,
        content: data.content,
        timestamp: Date.now(),
      };
      setDialogues(prev => [...prev, newDialogue]);
    } else if (data.type === 'tts_ready') {
      // 排队等待 TTS 播放
      queueTTS({
        participantId: data.participantId,
        content: data.content,
        voice: data.voice,
      });
    } else if (data.type === 'complete') {
      setThinkingState(null);
      setCurrentSpeech(null);
      setIsCueUser(data.waitingForUser);
      if (data.waitingForUser) {
        toast.success('AI角色讨论完毕，你可以随时发言！');
      }
    } else if (data.type === 'error') {
      toast.error(data.message);
    }
  };

  // 发送用户消息
  const handleSendMessage = async () => {
    if (!inputValue.trim() || isSending) return;

    const message = inputValue.trim();
    setInputValue('');
    setIsSending(true);
    setIsCueUser(false);

    // 添加用户消息到对话列表
    const userMessage: DialogueMessage = {
      id: `user-${Date.now()}`,
      senderId: 'current-user',
      senderName: '我',
      senderRole: 'user',
      senderColor: '#FF8C42',
      senderAvatar: '/avatars/student-male.jpeg',
      content: message,
      timestamp: Date.now(),
    };
    setDialogues(prev => [...prev, userMessage]);

    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('accessToken');
      const response = await fetch(`/api/open-mic/sessions/${id}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : '',
          'X-Test-Mode': 'true',
        },
        body: JSON.stringify({
          userMessage: message,
          conversationHistory: dialogues.map(d => ({
            sender: d.senderName,
            content: d.content,
          })),
        }),
      });

      if (!response.ok) throw new Error('发送失败');

      consumeStream(response);
    } catch (error) {
      console.error('Send message failed:', error);
      toast.error('发送消息失败');
    } finally {
      setIsSending(false);
    }
  };

  // 记录当前对话数量，用于暂停后恢复
  const completedDialogueCountRef = useRef(0);

  // 暂停/继续
  const handlePauseResume = async () => {
    if (!isPaused) {
      // 暂停
      setIsPaused(true);
      isPausedRef.current = true;
      
      // 取消 SSE 流
      if (readerRef.current) {
        readerRef.current.cancel();
        readerRef.current = null;
      }
      
      // 停止 TTS
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      setTtsQueue([]);
      setTtsState('idle');
      
      // 记录当前对话数
      completedDialogueCountRef.current = dialogues.length;
      
      toast.info('讨论已暂停');
    } else {
      // 继续
      setIsPaused(false);
      isPausedRef.current = false;
      
      // 重新发起请求，继续讨论
      const token = localStorage.getItem('authToken') || localStorage.getItem('accessToken');
      const response = await fetch(`/api/open-mic/sessions/${id}/dialogue-stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : '',
          'X-Test-Mode': 'true',
        },
        body: JSON.stringify({ 
          turnCount: 4,
          resumeFrom: completedDialogueCountRef.current, // 从断点继续
          conversationHistory: dialogues.map(d => ({
            speaker: d.senderName,
            content: d.content,
          })),
        }),
      });

      if (!response.ok) {
        toast.error('恢复讨论失败');
        return;
      }

      toast.success('讨论继续中...');
      consumeStream(response);
    }
  };

  // 停止讨论
  const handleStopDiscussion = async () => {
    // 停止 TTS
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setTtsQueue([]);
    setTtsState('idle');
    isPausedRef.current = false; // 重置暂停状态
    
    if (readerRef.current) {
      readerRef.current.cancel();
      readerRef.current = null;
    }
    setIsDiscussing(false);
    setIsPaused(false);
    setIsCueUser(false);
    setThinkingState(null);
    setCurrentSpeech(null);
    setStreamingContent('');
    setStreamingAgentId(null);

    if (dialogues.length > 0) {
      try {
        await authFetch(`/api/open-mic/sessions/${id}/dialogues`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dialogues }),
        });
        toast.success('讨论记录已保存');
      } catch (e) {
        console.error('Save dialogues failed:', e);
      }
    }

    loadSession(id);
  };

  // 滚动到最新消息
  useEffect(() => {
    if (dialogueRef.current) {
      dialogueRef.current.scrollTop = dialogueRef.current.scrollHeight;
    }
  }, [dialogues, streamingContent]);

  // 加载语音
  useEffect(() => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      const loadVoices = () => {
        window.speechSynthesis.getVoices();
      };
      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-amber-50 to-orange-50">
        <Loader2 className="w-8 h-8 text-amber-600 animate-spin" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-b from-amber-50 to-orange-50">
        <p className="text-gray-600 mb-4">会话不存在</p>
        <Link href="/student/open-mic" className="text-amber-600 hover:underline">
          返回列表
        </Link>
      </div>
    );
  }

  const participants = session.participants || [];

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50 to-orange-50 flex flex-col">
      {/* Header */}
      <header className="bg-white/90 backdrop-blur-md border-b border-amber-200 px-4 py-3 flex items-center gap-4 sticky top-0 z-50">
        <Link href="/student/open-mic" className="p-2 hover:bg-amber-100 rounded-xl transition-colors">
          <ArrowLeft className="w-5 h-5 text-amber-700" />
        </Link>
        <div className="flex-1">
          <h1 className="font-serif text-lg font-semibold text-amber-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            {session.topic}
          </h1>
          <p className="text-xs text-amber-600">{participants.length} 位参与者</p>
        </div>
        <div className="flex items-center gap-2">
          {/* TTS 开关 */}
          <button
            onClick={() => setTtsEnabled(!ttsEnabled)}
            className={cn(
              'p-2 rounded-xl transition-all',
              ttsEnabled 
                ? 'bg-green-100 text-green-600 hover:bg-green-200' 
                : 'bg-gray-100 text-gray-400 hover:bg-gray-200'
            )}
            title={ttsEnabled ? '关闭语音' : '开启语音'}
          >
            {ttsEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>

          {!isDiscussing ? (
            <button
              onClick={handleStartDiscussion}
              className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-full font-medium shadow-lg hover:shadow-xl transition-all hover:scale-105"
            >
              <Play className="w-4 h-4" />
              开始讨论
            </button>
          ) : (
            <>
              <button
                onClick={handlePauseResume}
                className="p-2.5 bg-white hover:bg-amber-100 rounded-xl shadow transition-all"
              >
                {isPaused || ttsState === 'paused' ? (
                  <Play className="w-5 h-5 text-amber-600" />
                ) : (
                  <Pause className="w-5 h-5 text-amber-600" />
                )}
              </button>
              <button
                onClick={handleStopDiscussion}
                className="p-2.5 bg-white hover:bg-red-100 rounded-xl shadow transition-all"
              >
                <Square className="w-5 h-5 text-red-500" />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Participants Bar */}
      <div className="bg-white/70 backdrop-blur-sm border-b border-amber-100 px-4 py-3">
        <div className="flex items-center gap-4 overflow-x-auto pb-1">
          {participants.map((p: any, idx: number) => {
            const color = p.metadata?.color || PARTICIPANT_COLORS[idx % PARTICIPANT_COLORS.length];
            const isHost = p.role === 'moderator' || p.metadata?.isHost;
            const isSpeaking = streamingAgentId === p.id || currentSpeech?.participantId === p.id;

            return (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className={cn(
                  'flex items-center gap-2 px-3 py-2 rounded-xl transition-all shrink-0',
                  isSpeaking 
                    ? 'shadow-lg' 
                    : 'bg-white/80 shadow-sm hover:shadow-md'
                )}
                style={{ 
                  backgroundColor: isSpeaking ? `${color}20` : undefined,
                  boxShadow: isSpeaking ? `0 0 0 2px ${color}` : undefined,
                }}
              >
                <div className="relative">
                  <div className="w-10 h-10 rounded-full overflow-hidden" style={{ boxShadow: `0 0 0 2px ${color}` }}>
                    <AvatarDisplay 
                      src={p.avatar_url || '/avatars/teacher-female.jpeg'} 
                      alt={p.name} 
                    />
                  </div>
                  {isSpeaking && (
                    <div 
                      className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full animate-pulse"
                      style={{ backgroundColor: color }}
                    />
                  )}
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center gap-1">
                    {isHost && <Crown className="w-3 h-3 text-amber-500" />}
                    <span className="text-sm font-medium text-gray-800">{p.name}</span>
                  </div>
                  <span className="text-[10px] text-gray-500">
                    {p.role === 'moderator' ? '主持人' : p.role === 'debater' ? '辩手' : '观察员'}
                  </span>
                </div>
              </motion.div>
            );
          })}
          
          {/* 当前用户 */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-xl transition-all shrink-0',
              'bg-white/80 shadow-sm'
            )}
          >
            <div className="w-10 h-10 rounded-full overflow-hidden" style={{ boxShadow: '0 0 0 2px #FF8C42' }}>
              <AvatarDisplay src="/avatars/student-male.jpeg" alt="我" />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-medium text-amber-700">我</span>
              <span className="text-[10px] text-gray-500">参与者</span>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Dialogue Area */}
      <div ref={dialogueRef} className="flex-1 overflow-y-auto p-4 space-y-4">
        {dialogues.length === 0 && !isDiscussing && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center justify-center h-full text-center py-20"
          >
            <div className="w-24 h-24 bg-gradient-to-br from-amber-100 to-orange-100 rounded-full flex items-center justify-center mb-6">
              <MessageSquare className="w-12 h-12 text-amber-400" />
            </div>
            <h2 className="text-xl font-serif text-amber-800 mb-2">开放麦讨论</h2>
            <p className="text-amber-600 mb-4 max-w-md">
              与 AI 角色一起讨论「{session.topic}」话题，分享你的观点，听听不同的声音
            </p>
            <p className="text-amber-500 text-sm">
              点击「开始讨论」开启对话，你可以随时加入发言
            </p>
          </motion.div>
        )}

        <AnimatePresence>
          {dialogues.map((d, idx) => {
            const isUser = d.senderId === 'current-user';
            
            return (
              <motion.div
                key={d.id}
                initial={{ opacity: 0, x: isUser ? 50 : -50, scale: 0.9 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.3, ease: 'easeOut' }}
                className={cn('flex gap-3', isUser && 'flex-row-reverse')}
              >
                {/* Avatar */}
                <div className="shrink-0 flex flex-col items-center gap-1">
                  <div className="w-10 h-10 rounded-full overflow-hidden" style={{ boxShadow: `0 0 0 2px ${d.senderColor}` }}>
                    <AvatarDisplay
                      src={d.senderAvatar || (isUser ? '/avatars/student-male.jpeg' : '/avatars/teacher-female.jpeg')}
                      alt={d.senderName}
                    />
                  </div>
                  {d.senderIsHost && <Crown className="w-3 h-3 text-amber-500" />}
                </div>

                {/* Content */}
                <div className={cn('max-w-[75%]', isUser && 'items-end')}>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="text-xs font-semibold" style={{ color: d.senderColor }}>
                      {d.senderName}
                    </span>
                    {d.senderRole !== 'user' && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">
                        {d.senderRole === 'moderator' ? '主持人' : d.senderRole === 'debater' ? '辩手' : '观察员'}
                      </span>
                    )}
                    <span className="text-[10px] text-gray-400">
                      {new Date(d.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  
                  <div
                    className={cn(
                      'px-4 py-3 rounded-2xl text-sm leading-relaxed shadow-sm',
                      isUser
                        ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-tr-sm'
                        : 'bg-white text-gray-800 rounded-tl-sm'
                    )}
                    style={!isUser ? { borderLeft: `4px solid ${d.senderColor}` } : undefined}
                  >
                    {d.content}
                  </div>

                  {/* Replay TTS button */}
                  {!isUser && ttsEnabled && (
                    <button
                      onClick={() => playTTS(d.content)}
                      className="mt-1 text-[10px] text-gray-400 hover:text-amber-500 flex items-center gap-1"
                    >
                      <Volume2 className="w-3 h-3" />
                      朗读
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {/* Streaming indicator */}
        {streamingAgentId && streamingContent && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex gap-3"
          >
            <div className="shrink-0">
              <div className="w-10 h-10 rounded-full overflow-hidden animate-pulse" style={{ boxShadow: `0 0 0 2px ${PARTICIPANT_COLORS[0]}` }}>
                <AvatarDisplay
                  src={session?.participants?.find((p: any) => p.id === streamingAgentId)?.avatar_url || '/avatars/teacher-female.jpeg'}
                  alt="Speaking"
                />
              </div>
            </div>
            <div className="max-w-[75%]">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-xs font-medium text-amber-600">
                  {session?.participants?.find((p: any) => p.id === streamingAgentId)?.name || 'AI'}
                </span>
                <div className="flex gap-0.5 items-center">
                  <Volume2 className="w-3 h-3 text-amber-500" />
                  <div className="flex gap-0.5">
                    {[0, 1, 2].map(i => (
                      <motion.div
                        key={i}
                        animate={{ height: [4, 10, 4] }}
                        transition={{ repeat: Infinity, duration: 0.5, delay: i * 0.1 }}
                        className="w-1 rounded-full bg-amber-400"
                      />
                    ))}
                  </div>
                </div>
              </div>
              <div 
                className="bg-white shadow-lg px-4 py-3 rounded-2xl rounded-tl-sm text-sm text-gray-800 border-l-4 border-amber-400"
              >
                {streamingContent}
                <span className="inline-block w-0.5 h-4 bg-amber-400 ml-1 animate-pulse align-middle" />
              </div>
            </div>
          </motion.div>
        )}

        {/* Thinking indicator */}
        {thinkingState && !streamingAgentId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex items-center gap-3 text-gray-500 bg-white/50 rounded-xl px-4 py-3"
          >
            <div className="flex gap-1">
              {[0, 1, 2].map(i => (
                <motion.div
                  key={i}
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{ repeat: Infinity, duration: 1, delay: i * 0.2 }}
                  className="w-2 h-2 rounded-full bg-amber-400"
                />
              ))}
            </div>
            <span className="text-sm">
              {thinkingState.agentName || 'AI'} 正在{thinkingState.stage === 'opening' ? '开场...' : thinkingState.stage === 'summarizing' ? '总结...' : '思考...'}
            </span>
          </motion.div>
        )}
      </div>

      {/* User Input Area */}
      <div className="bg-white/90 backdrop-blur-md border-t border-amber-200 p-4">
        <div className="flex items-center gap-3">
          <div className="flex-1 flex items-center gap-3 bg-amber-50 rounded-full px-4 py-2.5 border border-amber-200 focus-within:border-amber-400 focus-within:ring-2 focus-within:ring-amber-100 transition-all">
            <MessageSquare className="w-5 h-5 text-amber-500 shrink-0" />
            <input
              type="text"
              value={inputValue}
              onChange={e => setInputValue(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              placeholder={isDiscussing ? '输入你的观点，按Enter发送（可随时发言）...' : '开始讨论后可以随时发言'}
              disabled={!isDiscussing || isSending}
              className="flex-1 bg-transparent border-none outline-none text-sm text-gray-700 placeholder:text-gray-400"
            />
            {isSending && (
              <Loader2 className="w-4 h-4 text-amber-500 animate-spin shrink-0" />
            )}
          </div>
          <button
            onClick={handleSendMessage}
            disabled={!isDiscussing || !inputValue.trim() || isSending}
            className={cn(
              'w-12 h-12 rounded-full flex items-center justify-center transition-all shrink-0 shadow-lg',
              isDiscussing && inputValue.trim()
                ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:scale-105'
                : 'bg-gray-200 text-gray-400 cursor-not-allowed'
            )}
          >
            <Send className="w-5 h-5" />
          </button>
        </div>

        {/* Cue user prompt */}
        <AnimatePresence>
          {isCueUser && isDiscussing && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-3 text-center"
            >
              <span className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-100 to-orange-100 text-amber-700 rounded-full text-sm font-medium shadow-md">
                <Users className="w-4 h-4" />
                你可以随时发言，分享你的观点！
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
