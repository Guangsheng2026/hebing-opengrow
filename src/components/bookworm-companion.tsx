'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Send, Settings, Sparkles, Lightbulb, HelpCircle, BookOpen, GripVertical, Loader2, Maximize2, Minimize2, Brain, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import Image from 'next/image';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  thinking?: string; // 深度思考内容
  isThinkingExpanded?: boolean; // 思考内容是否展开
}

interface Memory {
  master_name?: string;
  bookworm_name?: string;
  first_met_at?: string;
  total_chat_count?: number;
  weak_subjects?: string[];
  strong_subjects?: string[];
  streak_days?: number;
  learning_goals?: Array<{ goal: string; deadline?: string }>;
  birthday?: string;
  speaking_style?: string;
  recent_topics?: string[];
}

interface SocialBinding {
  platform: string;
  platform_user_name: string;
}

type BookwormMood = 'default' | 'happy' | 'thinking' | 'confused';

interface BookwormCompanionProps {
  textbookId?: string;
  textbookTitle?: string;
  currentChapter?: {
    id: string;
    title: string;
    content?: string;
  };
  studentId?: string;
}

export function BookwormCompanion({ 
  textbookId, 
  textbookTitle = '教材',
  currentChapter,
  studentId = 'demo-student'
}: BookwormCompanionProps) {
  // 基础状态
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // 书虫表情状态
  const [mood, setMood] = useState<BookwormMood>('default');
  
  // 专注模式
  const [isFullscreen, setIsFullscreen] = useState(false);

  // 深度思考状态
  const [deepThinkingMode, setDeepThinkingMode] = useState(false);
  const [currentThinking, setCurrentThinking] = useState(''); // 当前正在流式输出的思考内容
  const [isThinking, setIsThinking] = useState(false); // 是否正在思考

  // 记忆状态
  const [memory, setMemory] = useState<Memory | null>(null);
  const [showMemory, setShowMemory] = useState(false);
  
  // 社交绑定状态
  const [socialBindings, setSocialBindings] = useState<SocialBinding[]>([]);

  // 拖拽
  const [position, setPosition] = useState({ x: 24, y: typeof window !== 'undefined' ? window.innerHeight - 100 : 600 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [hasMoved, setHasMoved] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // 加载记忆
  useEffect(() => {
    if (studentId) {
      loadMemory();
      loadSocialBindings();
    }
  }, [studentId]);

  const loadMemory = async () => {
    try {
      const res = await fetch(`/api/bookworm/memory?student_id=${studentId}`);
      const data = await res.json();
      if (res.ok) setMemory(data.memory);
    } catch (error) {
      console.error('加载记忆失败:', error);
    }
  };

  const loadSocialBindings = async () => {
    try {
      const res = await fetch(`/api/social/bind?userId=${studentId}`);
      const data = await res.json();
      if (data.success) setSocialBindings(data.bindings || []);
    } catch (error) {
      console.error('加载社交绑定失败:', error);
    }
  };

  // 欢迎消息 - 更自然
  useEffect(() => {
    if (isOpen && messages.length === 0) {
      const bookwormName = memory?.bookworm_name || '书虫';
      let welcomeContent = '';
      
      if (!memory?.master_name) {
        // 首次见面 - 更自然
        welcomeContent = `嗨！我是${bookwormName} 🐛 我最喜欢啃书本了，所以知道很多知识。\n\n你叫什么名字呀？`;
      } else {
        // 已认识 - 自然打招呼
        const days = memory.first_met_at 
          ? Math.floor((Date.now() - new Date(memory.first_met_at).getTime()) / (1000 * 60 * 60 * 24))
          : 0;
        
        const greetings = [
          `${memory.master_name}！你来啦 👋`,
          days > 1 ? `咱们有${days}天没见了呢～` : '',
          currentChapter ? `\n\n我看你在学「${currentChapter.title}」，这块有什么不懂的？` : '\n\n今天想聊什么？'
        ];
        welcomeContent = greetings.filter(Boolean).join('');
      }
      
      setMessages([{
        id: 'welcome',
        role: 'assistant',
        content: welcomeContent,
        timestamp: new Date()
      }]);
    }
  }, [isOpen, memory, currentChapter, messages.length]);

  // 滚动到底部
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // 拖拽逻辑
  const handleButtonMouseDown = useCallback((e: React.MouseEvent) => {
    if (isOpen) return;
    e.preventDefault();
    setIsDragging(true);
    setHasMoved(false);
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      setDragOffset({
        x: e.clientX - rect.left - rect.width / 2,
        y: e.clientY - rect.top - rect.height / 2
      });
    }
  }, [isOpen]);

  const handlePanelMouseDown = useCallback((e: React.MouseEvent) => {
    if (!(e.target as HTMLElement).closest('[data-drag-handle]')) return;
    e.preventDefault();
    setIsDragging(true);
    setHasMoved(false);
    const rect = panelRef.current?.getBoundingClientRect();
    if (rect) {
      setDragOffset({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      setHasMoved(true);
      const size = isOpen ? { w: 400, h: 520 } : { w: 56, h: 56 };
      setPosition({
        x: Math.max(0, Math.min(window.innerWidth - size.w, e.clientX - dragOffset.x)),
        y: Math.max(0, Math.min(window.innerHeight - size.h, e.clientY - dragOffset.y))
      });
    };

    const handleMouseUp = () => {
      if (isDragging && !hasMoved && !isOpen) setIsOpen(true);
      setIsDragging(false);
    };

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, hasMoved, dragOffset, isOpen]);

  // 发送消息（支持流式输出和深度思考）
  const sendMessage = async (text: string = input, useDeepThinking: boolean = false) => {
    if (!text.trim() || isLoading) return;

    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text.trim(),
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);
    
    // 重置思考状态
    setCurrentThinking('');
    setIsThinking(useDeepThinking);
    if (useDeepThinking) {
      setMood('thinking');
    }

    // 创建助手消息占位符
    const assistantMessageId = `assistant-${Date.now()}`;
    
    try {
      const response = await fetch('/api/bookworm/chat-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text.trim(),
          textbookId,
          textbookTitle,
          currentChapter: currentChapter ? {
            id: currentChapter.id,
            title: currentChapter.title,
            content: currentChapter.content
          } : null,
          studentId,
          history: messages.slice(-8).map(m => ({ role: m.role, content: m.content })),
          deepThinking: useDeepThinking
        })
      });

      if (!response.ok) {
        throw new Error('请求失败');
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('无法读取响应');
      }

      const decoder = new TextDecoder();
      let replyContent = '';
      let thinkingContent = '';
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        
        // 解析 SSE 事件
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // 保留不完整的行
        
        let currentEvent = '';
        
        for (const line of lines) {
          if (line.startsWith('event: ')) {
            currentEvent = line.slice(7);
          } else if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              if (currentEvent === 'thinking') {
                // 深度思考内容（逐字输出）
                thinkingContent += data.content;
                setCurrentThinking(thinkingContent);
              } else if (currentEvent === 'thinking_end') {
                // 思考结束
                setIsThinking(false);
              } else if (currentEvent === 'reply') {
                // 回复内容（逐字输出）
                replyContent += data.content;
                
                // 实时更新消息
                setMessages(prev => {
                  const existing = prev.find(m => m.id === assistantMessageId);
                  if (existing) {
                    return prev.map(m => m.id === assistantMessageId 
                      ? { ...m, content: replyContent, thinking: thinkingContent || undefined }
                      : m
                    );
                  } else {
                    return [...prev, {
                      id: assistantMessageId,
                      role: 'assistant',
                      content: replyContent,
                      thinking: thinkingContent || undefined,
                      timestamp: new Date()
                    }];
                  }
                });
              } else if (currentEvent === 'done') {
                // 完成
                replyContent = data.reply || replyContent;
                
                setMessages(prev => {
                  const existing = prev.find(m => m.id === assistantMessageId);
                  if (existing) {
                    return prev.map(m => m.id === assistantMessageId 
                      ? { ...m, content: replyContent, thinking: thinkingContent || undefined }
                      : m
                    );
                  } else {
                    return [...prev, {
                      id: assistantMessageId,
                      role: 'assistant',
                      content: replyContent,
                      thinking: thinkingContent || undefined,
                      timestamp: new Date()
                    }];
                  }
                });
              } else if (currentEvent === 'error') {
                throw new Error(data.message || '出了点小问题');
              }
            } catch (e) {
              // JSON 解析错误，忽略
            }
          }
        }
      }

      // 根据回复内容判断表情
      const content = replyContent.toLowerCase();
      if (content.includes('开心') || content.includes('太好了') || content.includes('哈哈') || content.includes('！')) {
        setMood('happy');
      } else if (content.includes('让我想想') || content.includes('嗯') || content.includes('这个嘛')) {
        setMood('thinking');
      } else if (content.includes('啊') || content.includes('不太确定') || content.includes('？')) {
        setMood('confused');
      } else {
        setMood('default');
      }
      
      // 静默刷新记忆
      loadMemory();
      
    } catch (error) {
      setMessages(prev => [...prev, {
        id: `error-${Date.now()}`,
        role: 'assistant',
        content: '出了点小问题，能再说一遍吗？🐛',
        timestamp: new Date()
      }]);
    } finally {
      setIsLoading(false);
      setIsThinking(false);
      setCurrentThinking('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const bookwormName = memory?.bookworm_name || '书虫';
  const masterName = memory?.master_name;
  const streak = memory?.streak_days || 0;
  const days = memory?.first_met_at 
    ? Math.floor((Date.now() - new Date(memory.first_met_at).getTime()) / (1000 * 60 * 60 * 24))
    : 0;

  const moodImages = {
    default: '/bookworm/default.jpeg',
    happy: '/bookworm/happy.jpeg',
    thinking: '/bookworm/thinking.jpeg',
    confused: '/bookworm/confused.jpeg',
  };

  return (
    <>
      {/* 悬浮按钮 */}
      <motion.button
        ref={buttonRef}
        onMouseDown={handleButtonMouseDown}
        className={cn(
          "fixed z-40 w-14 h-14 rounded-full",
          "bg-gradient-to-br from-amber-100 to-orange-100",
          "border-2 border-amber-200/50",
          "shadow-lg shadow-amber-900/10",
          "flex items-center justify-center overflow-hidden",
          "hover:scale-105 active:scale-95 transition-transform duration-150",
          "cursor-grab active:cursor-grabbing",
          isOpen && "hidden"
        )}
        style={{ left: position.x, top: position.y }}
        whileHover={{ rotate: [0, -5, 5, 0] }}
        transition={{ duration: 0.3 }}
      >
        <Image
          src={moodImages[mood]}
          alt="书虫"
          width={48}
          height={48}
          className="object-contain transition-all duration-300"
        />
        {streak > 0 && (
          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.5 bg-orange-500 text-white text-[8px] font-bold rounded-full">
            🔥{streak}
          </span>
        )}
      </motion.button>

      {/* 对话面板 */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={panelRef}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className={cn(
              "fixed z-50 flex flex-col overflow-hidden",
              isFullscreen 
                ? "inset-0 rounded-none bg-gradient-to-b from-amber-50/95 to-orange-50/95"
                : "w-[400px] h-[520px] bg-white rounded-2xl border border-gray-100"
            )}
            style={isFullscreen ? undefined : { 
              left: Math.min(position.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 420),
              top: Math.min(position.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 540),
            }}
          >
            {/* 专注模式背景装饰 */}
            {isFullscreen && (
              <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute top-20 left-20 w-64 h-64 bg-amber-200/20 rounded-full blur-3xl" />
                <div className="absolute bottom-20 right-20 w-96 h-96 bg-orange-200/20 rounded-full blur-3xl" />
              </div>
            )}
            
            {/* 头部 */}
            <div 
              onMouseDown={handlePanelMouseDown}
              data-drag-handle
              className={cn(
                "px-4 py-3 border-b cursor-grab active:cursor-grabbing select-none",
                isFullscreen 
                  ? "bg-amber-100/50 border-amber-200/50"
                  : "bg-gradient-to-r from-amber-50 to-orange-50 border-orange-100"
              )}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {/* 书虫头像 */}
                  <div className="relative w-10 h-10">
                    <Image
                      src={moodImages[mood]}
                      alt={bookwormName}
                      fill
                      className="object-contain transition-all duration-300"
                    />
                    {mood !== 'default' && (
                      <div className="absolute inset-0 animate-pulse">
                        <div className="absolute inset-0 bg-amber-300/20 rounded-full" />
                      </div>
                    )}
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-800">{bookwormName}</h3>
                    <p className="text-xs text-gray-500">
                      {masterName ? `${masterName}的学习伴侣` : '你的学习伴侣'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setShowMemory(!showMemory)}
                    className={cn(
                      "p-1.5 rounded-lg transition-colors text-xs",
                      showMemory ? "bg-amber-100 text-amber-700" : "hover:bg-white/50 text-gray-400"
                    )}
                  >
                    {days > 0 && <span className="px-1">🎯{days}天</span>}
                  </button>
                  {/* 专注模式切换 */}
                  <button
                    onClick={() => setIsFullscreen(!isFullscreen)}
                    className="p-1.5 hover:bg-white/50 rounded-lg transition-colors"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="w-4 h-4 text-gray-500" />
                    ) : (
                      <Maximize2 className="w-4 h-4 text-gray-400" />
                    )}
                  </button>
                  {!isFullscreen && <GripVertical className="w-4 h-4 text-gray-300 mx-1" />}
                  <button onClick={() => setIsOpen(false)} className="p-1.5 hover:bg-white/50 rounded-lg">
                    <X className="w-5 h-5 text-gray-400" />
                  </button>
                </div>
              </div>
            </div>

            {/* 记忆面板 */}
            <AnimatePresence>
              {showMemory && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="border-b border-gray-100 bg-gray-50/50"
                >
                  <div className="p-3 text-xs space-y-1.5">
                    {masterName && <div className="flex justify-between"><span className="text-gray-500">我是</span><span className="font-medium">{masterName}</span></div>}
                    {memory?.bookworm_name && <div className="flex justify-between"><span className="text-gray-500">它叫</span><span className="font-medium">{memory.bookworm_name}</span></div>}
                    {memory?.birthday && <div className="flex justify-between"><span className="text-gray-500">生日</span><span className="font-medium">{memory.birthday} 🔮</span></div>}
                    {days > 0 && <div className="flex justify-between"><span className="text-gray-500">认识</span><span className="font-medium">{days}天了</span></div>}
                    {streak > 0 && <div className="flex justify-between"><span className="text-gray-500">连续学习</span><span className="font-medium">{streak}天 🔥</span></div>}
                    {memory?.weak_subjects && memory.weak_subjects.length > 0 && <div className="flex justify-between"><span className="text-gray-500">薄弱项</span><span className="font-medium">{memory.weak_subjects.join('、')}</span></div>}
                    {memory?.strong_subjects && memory.strong_subjects.length > 0 && <div className="flex justify-between"><span className="text-gray-500">擅长</span><span className="font-medium">{memory.strong_subjects.join('、')}</span></div>}
                    {memory?.learning_goals && memory.learning_goals.length > 0 && <div className="flex justify-between"><span className="text-gray-500">目标</span><span className="font-medium">{memory.learning_goals[0].goal}</span></div>}
                    {socialBindings.length > 0 && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">绑定</span>
                        <span className="font-medium">
                          {socialBindings.map(b => b.platform === 'qq' ? 'QQ' : b.platform === 'feishu' ? '飞书' : '钉钉').join('、')}
                        </span>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 消息区域 */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50/50">
              {messages.map((msg) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn("flex flex-col", msg.role === 'user' ? "items-end" : "items-start")}
                >
                  {/* 思考过程（如果有） */}
                  {msg.role === 'assistant' && msg.thinking && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="w-full max-w-[95%] mb-2"
                    >
                      <details className="group">
                        <summary className="flex items-center gap-1.5 text-xs text-gray-400 cursor-pointer hover:text-gray-600 transition-colors">
                          <Brain className="w-3 h-3" />
                          <span>深度思考过程</span>
                          <ChevronDown className="w-3 h-3 group-open:hidden" />
                          <ChevronUp className="w-3 h-3 hidden group-open:block" />
                        </summary>
                        <div className="mt-2 p-3 bg-gradient-to-br from-purple-50/80 to-blue-50/80 rounded-xl border border-purple-100/50 text-xs text-gray-600 leading-relaxed whitespace-pre-wrap animate-fadeIn">
                          {msg.thinking}
                        </div>
                      </details>
                    </motion.div>
                  )}
                  
                  {/* 主消息内容 */}
                  <div
                    className={cn(
                      "max-w-[85%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed",
                      msg.role === 'user'
                        ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-br-md"
                        : "bg-white shadow-sm border border-gray-100 text-gray-700 rounded-bl-md"
                    )}
                  >
                    {msg.role === 'assistant' && msg.id !== 'welcome' && (
                      <span className="text-xs text-amber-600 font-medium block mb-1">{bookwormName}</span>
                    )}
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>
                </motion.div>
              ))}
              
              {/* 正在思考中（深度思考模式） */}
              {isThinking && currentThinking && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex flex-col items-start"
                >
                  <div className="w-full max-w-[95%] mb-2">
                    <div className="flex items-center gap-1.5 text-xs text-purple-500 mb-2">
                      <Brain className="w-3 h-3 animate-pulse" />
                      <span>正在深度思考...</span>
                    </div>
                    <div className="p-3 bg-gradient-to-br from-purple-50/80 to-blue-50/80 rounded-xl border border-purple-100/50 text-xs text-gray-600 leading-relaxed whitespace-pre-wrap">
                      {currentThinking}
                      <span className="inline-block w-1.5 h-3 bg-purple-400 animate-pulse ml-0.5" />
                    </div>
                  </div>
                </motion.div>
              )}
              
              {isLoading && !isThinking && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-start items-end gap-2">
                  <div className="w-8 h-8 shrink-0">
                    <Image
                      src="/bookworm/thinking.jpeg"
                      alt="思考中"
                      width={32}
                      height={32}
                      className="object-contain animate-pulse"
                    />
                  </div>
                  <div className="bg-white px-4 py-3 rounded-2xl rounded-bl-md shadow-sm border border-gray-100">
                    <div className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
                      <span className="text-sm text-gray-500">...</span>
                    </div>
                  </div>
                </motion.div>
              )}
              
              <div ref={messagesEndRef} />
            </div>

            {/* 快捷提示 */}
            {messages.length <= 1 && !masterName && (
              <div className="px-4 py-2 border-t border-gray-100 bg-white">
                <p className="text-xs text-gray-400">
                  💡 告诉我你的名字，或者给我取个名字吧
                </p>
              </div>
            )}

            {/* 输入区域 */}
            <div className="p-3 border-t border-gray-100 bg-white">
              {/* 深度思考模式提示 */}
              {deepThinkingMode && (
                <div className="flex items-center gap-2 mb-2 px-2 py-1.5 bg-purple-50 rounded-lg">
                  <Brain className="w-3.5 h-3.5 text-purple-500" />
                  <span className="text-xs text-purple-600">深度思考模式已开启</span>
                  <button
                    onClick={() => setDeepThinkingMode(false)}
                    className="ml-auto text-xs text-purple-400 hover:text-purple-600"
                  >
                    关闭
                  </button>
                </div>
              )}
              
              <div className="flex items-end gap-2">
                {/* 深度思考按钮 */}
                <button
                  onClick={() => setDeepThinkingMode(!deepThinkingMode)}
                  className={cn(
                    "p-2.5 rounded-xl transition-all",
                    deepThinkingMode
                      ? "bg-gradient-to-r from-purple-500 to-blue-500 text-white shadow-md shadow-purple-500/20"
                      : "bg-gray-100 text-gray-400 hover:bg-purple-50 hover:text-purple-500"
                  )}
                  title={deepThinkingMode ? "关闭深度思考" : "开启深度思考模式"}
                >
                  <Brain className="w-4 h-4" />
                </button>
                
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage(input, deepThinkingMode);
                    }
                  }}
                  placeholder={deepThinkingMode ? `深度思考中问${bookwormName}...` : `问${bookwormName}...`}
                  rows={1}
                  className="flex-1 resize-none px-4 py-2.5 bg-gray-50 rounded-xl text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 max-h-24"
                  style={{ minHeight: '40px' }}
                />
                <button
                  onClick={() => sendMessage(input, deepThinkingMode)}
                  disabled={!input.trim() || isLoading}
                  className={cn(
                    "p-2.5 rounded-xl transition-all",
                    input.trim() && !isLoading
                      ? deepThinkingMode
                        ? "bg-gradient-to-r from-purple-500 to-blue-500 text-white shadow-md shadow-purple-500/20"
                        : "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md shadow-orange-500/20"
                      : "bg-gray-100 text-gray-300"
                  )}
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
