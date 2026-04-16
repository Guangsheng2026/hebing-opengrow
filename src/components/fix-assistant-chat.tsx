'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Send, Loader2, Trash2, Minimize2, Maximize2, Code2, Sparkles, GripHorizontal, X } from 'lucide-react';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

interface FixAssistantChatProps {
  errorInfo?: {
    id?: string;
    message?: string;
    type?: string;
    category?: string;
    stack?: string;
    errorMessage?: string;
  };
  onClose?: () => void;
}

export function FixAssistantChat({ errorInfo, onClose }: FixAssistantChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  
  // 拖动状态
  const [position, setPosition] = useState({ x: window.innerWidth - 460, y: window.innerHeight - 680 });
  const [size, setSize] = useState({ width: 420, height: 600 });
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  
  const containerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // 自动调整 textarea 高度
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
    }
  }, [input]);

  // 鼠标移动事件（拖动和调整大小）
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        setPosition({
          x: Math.max(0, Math.min(e.clientX - dragOffset.x, window.innerWidth - 100)),
          y: Math.max(0, Math.min(e.clientY - dragOffset.y, window.innerHeight - 100)),
        });
      }
      if (isResizing) {
        setSize({
          width: Math.max(320, Math.min(e.clientX - position.x, 800)),
          height: Math.max(400, Math.min(e.clientY - position.y, 900)),
        });
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      setIsResizing(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    if (isDragging || isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, isResizing, dragOffset, position]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    setIsDragging(true);
    setDragOffset({
      x: e.clientX - position.x,
      y: e.clientY - position.y,
    });
    document.body.style.cursor = 'grabbing';
    document.body.style.userSelect = 'none';
  };

  const handleResizeMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsResizing(true);
    document.body.style.cursor = 'se-resize';
    document.body.style.userSelect = 'none';
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: input.trim(),
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/fix-assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, userMessage].map(m => ({
            role: m.role,
            content: m.content,
          })),
          errorInfo: errorInfo || {},
        }),
      });

      if (!response.ok) {
        throw new Error('Request failed');
      }

      // 处理流式响应
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let assistantContent = '';

      const assistantMessage: Message = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: '',
        timestamp: new Date(),
      };

      setMessages(prev => [...prev, assistantMessage]);

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          assistantContent += chunk;

          setMessages(prev =>
            prev.map(m =>
              m.id === assistantMessage.id
                ? { ...m, content: assistantContent }
                : m
            )
          );
        }
      }
    } catch (error) {
      console.error('Chat error:', error);
      setMessages(prev => [
        ...prev,
        {
          id: `error-${Date.now()}`,
          role: 'assistant',
          content: '抱歉，AI 助手暂时无法响应。请稍后再试。',
          timestamp: new Date(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const clearChat = () => {
    setMessages([]);
  };

  // 最小化时显示悬浮按钮
  if (isMinimized) {
    return (
      <button
        onClick={() => setIsMinimized(false)}
        className="fixed z-50 bottom-6 right-6 flex items-center gap-2 px-4 py-3 rounded-full shadow-lg transition-transform hover:scale-105"
        style={{ 
          backgroundColor: 'var(--warm-wood)',
          color: 'var(--cream-white)',
        }}
      >
        <Sparkles className="w-5 h-5" />
        <span className="font-medium">AI 修复助手</span>
      </button>
    );
  }

  return (
    <div
      ref={containerRef}
      className="fixed z-50 flex flex-col rounded-xl shadow-2xl transition-all duration-200 select-none"
      style={{
        left: isFullscreen ? 0 : position.x,
        top: isFullscreen ? 0 : position.y,
        width: isFullscreen ? '100vw' : size.width,
        height: isFullscreen ? '100vh' : size.height,
        backgroundColor: 'var(--cream-white)',
        border: '2px solid',
        borderColor: 'var(--warm-wood)',
      }}
    >
      {/* 拖动标题栏 */}
      <div
        className="flex items-center justify-between px-4 py-3 rounded-t-xl cursor-grab active:cursor-grabbing"
        style={{ 
          borderBottom: '1px solid',
          borderColor: 'var(--warm-wood)',
          backgroundColor: 'var(--warm-wood)',
          color: 'var(--cream-white)',
        }}
        onMouseDown={handleMouseDown}
      >
        <div className="flex items-center gap-3">
          <GripHorizontal className="w-4 h-4 opacity-60" />
          <div
            className="p-1.5 rounded-lg"
            style={{ backgroundColor: 'var(--morning-orange)' }}
          >
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div>
            <h3 className="font-semibold text-sm">
              AI 修复助手
            </h3>
            <p className="text-xs opacity-70">
              基于真实代码库的智能分析
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setIsMinimized(true)}
            className="p-1.5 rounded-lg hover:bg-white/20 transition-colors"
            title="最小化"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-1.5 rounded-lg hover:bg-white/20 transition-colors"
            title={isFullscreen ? "退出全屏" : "全屏"}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/20 transition-colors"
              title="关闭"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center mb-4"
              style={{ backgroundColor: 'var(--mint-green)', opacity: 0.2 }}
            >
              <Sparkles
                className="w-8 h-8"
                style={{ color: 'var(--mint-green)' }}
              />
            </div>
            <h4 className="font-semibold mb-2" style={{ color: 'var(--warm-wood)' }}>
              智能代码修复助手
            </h4>
            <p className="text-sm mb-4" style={{ color: 'var(--warm-wood)', opacity: 0.6 }}>
              我可以查看项目全部源代码，帮你分析错误并给出修复方案
            </p>
            {errorInfo?.message && (
              <div
                className="w-full p-3 rounded-lg text-left text-xs"
                style={{
                  backgroundColor: 'var(--coral-red)',
                  color: 'var(--cream-white)',
                  opacity: 0.9,
                }}
              >
                <p className="font-medium mb-1">当前错误:</p>
                <p className="truncate">{errorInfo.message}</p>
              </div>
            )}
          </div>
        )}

        {messages.map(message => (
          <div
            key={message.id}
            className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-xl px-4 py-3 ${
                message.role === 'user'
                  ? 'rounded-br-none'
                  : 'rounded-bl-none'
              }`}
              style={{
                backgroundColor:
                  message.role === 'user'
                    ? 'var(--morning-orange)'
                    : 'var(--warm-wood)',
                color: 'var(--cream-white)',
              }}
            >
              <div className="text-sm whitespace-pre-wrap leading-relaxed">
                {renderMarkdown(message.content)}
              </div>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex justify-start">
            <div
              className="rounded-xl rounded-bl-none px-4 py-3"
              style={{ backgroundColor: 'var(--warm-wood)', color: 'var(--cream-white)' }}
            >
              <div className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-sm">正在分析代码...</span>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div
        className="p-4 border-t"
        style={{ borderColor: 'var(--warm-wood)', opacity: 0.3 }}
      >
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="输入你的问题..."
            className="flex-1 resize-none rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2"
            style={{
              borderColor: 'var(--warm-wood)',
              backgroundColor: 'white',
              color: 'var(--warm-wood)',
            }}
            rows={1}
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || isLoading}
            className="p-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ backgroundColor: 'var(--morning-orange)' }}
          >
            <Send className="w-5 h-5 text-white" />
          </button>
        </div>
        {messages.length > 0 && (
          <button
            onClick={clearChat}
            className="mt-2 text-xs flex items-center gap-1 hover:underline"
            style={{ color: 'var(--warm-wood)', opacity: 0.6 }}
          >
            <Trash2 className="w-3 h-3" />
            清除对话
          </button>
        )}
      </div>

      {/* 调整大小手柄 */}
      {!isFullscreen && (
        <div
          className="absolute bottom-0 right-0 w-5 h-5 cursor-se-resize"
          onMouseDown={handleResizeMouseDown}
          style={{}}
        >
          <svg
            className="w-full h-full opacity-30"
            viewBox="0 0 20 20"
            fill="currentColor"
            style={{ color: 'var(--warm-wood)' }}
          >
            <path d="M16 12v6h-2v-4H8v-2h6V8l4 4z" />
          </svg>
        </div>
      )}
    </div>
  );
}

/**
 * 简单的 Markdown 渲染
 */
function renderMarkdown(text: string): React.ReactNode {
  // 代码块
  const codeBlockRegex = /```(\w*)\n([\s\S]*?)```/g;
  // 行内代码
  const inlineCodeRegex = /`([^`]+)`/g;
  // 粗体
  const boldRegex = /\*\*([^*]+)\*\*/g;
  // 标题
  const headerRegex = /^### (.+)$/gm;
  // 列表
  const listRegex = /^- (.+)$/gm;

  let result = text;

  // 处理代码块
  result = result.replace(codeBlockRegex, (_, lang, code) => {
    return `<pre class="bg-slate-800 text-slate-100 p-2 rounded mt-2 mb-2 overflow-x-auto text-xs"><code>${escapeHtml(code.trim())}</code></pre>`;
  });

  // 处理行内代码
  result = result.replace(inlineCodeRegex, (_, code) => {
    return `<code class="bg-slate-800/30 px-1 rounded text-xs">${escapeHtml(code)}</code>`;
  });

  // 处理粗体
  result = result.replace(boldRegex, '<strong>$1</strong>');

  // 处理标题
  result = result.replace(headerRegex, '<h4 class="font-semibold mt-3 mb-1">$1</h4>');

  // 处理列表
  result = result.replace(listRegex, '<li class="ml-4">$1</li>');

  // 处理换行
  result = result.replace(/\n/g, '<br/>');

  return <span dangerouslySetInnerHTML={{ __html: result }} />;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export default FixAssistantChat;
