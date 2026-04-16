'use client';

/**
 * 导师对话组件
 * 
 * 功能：
 * - 流式对话
 * - 多轮对话历史
 * - 能力画像个性化指导
 */

import React, { useState, useRef, useEffect } from 'react';
import { CAPABILITY_DIMENSIONS } from '@/lib/capability-model';
import type { CapabilityDimensionId } from '@/lib/capability-model/types';

interface MentorChatProps {
  studentId: string;
  scenarioId?: string;
  trainingSessionId?: string;
  evaluationReport?: any;
  onClose?: () => void;
}

interface Message {
  id: string;
  role: 'student' | 'mentor';
  content: string;
  timestamp: string;
  isStreaming?: boolean;
}

export function MentorChat({
  studentId,
  scenarioId,
  trainingSessionId,
  evaluationReport,
  onClose,
}: MentorChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // 自动滚动到底部
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // 初始化：如果是评估反馈，自动发送
  useEffect(() => {
    if (evaluationReport) {
      handleSend(true);
    }
  }, [evaluationReport]);

  // 发送消息
  const handleSend = async (isInitial = false) => {
    const messageContent = isInitial ? '请对本次评估给予反馈' : input.trim();
    if (!messageContent || isLoading) return;

    // 添加学生消息
    const studentMessage: Message = {
      id: `student_${Date.now()}`,
      role: 'student',
      content: messageContent,
      timestamp: new Date().toISOString(),
    };
    setMessages(prev => [...prev, studentMessage]);
    setInput('');
    setIsLoading(true);

    // 添加导师消息占位
    const mentorMessageId = `mentor_${Date.now()}`;
    setMessages(prev => [
      ...prev,
      {
        id: mentorMessageId,
        role: 'mentor',
        content: '',
        timestamp: new Date().toISOString(),
        isStreaming: true,
      },
    ]);

    try {
      // 调用流式 API
      const response = await fetch('/api/training/mentor-chat-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: isInitial ? 'evaluation_feedback' : 'continue_chat',
          studentId,
          scenarioId,
          trainingSessionId,
          evaluationReport: isInitial ? evaluationReport : undefined,
          question: messageContent,
          sessionId,
        }),
      });

      if (!response.ok) {
        throw new Error('请求失败');
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('无法读取响应');
      }

      const decoder = new TextDecoder();
      let fullContent = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));

              if (data.type === 'session') {
                setSessionId(data.sessionId);
              } else if (data.type === 'content') {
                fullContent += data.content;
                setMessages(prev =>
                  prev.map(msg =>
                    msg.id === mentorMessageId
                      ? { ...msg, content: fullContent }
                      : msg
                  )
                );
              } else if (data.type === 'done') {
                setMessages(prev =>
                  prev.map(msg =>
                    msg.id === mentorMessageId
                      ? { ...msg, isStreaming: false, content: fullContent }
                      : msg
                  )
                );
              } else if (data.type === 'error') {
                throw new Error(data.error);
              }
            } catch (e) {
              // 忽略解析错误
            }
          }
        }
      }
    } catch (error) {
      console.error('导师对话错误', error);
      setMessages(prev =>
        prev.map(msg =>
          msg.id === mentorMessageId
            ? {
                ...msg,
                content: '抱歉，我遇到了一些问题，请稍后再试。',
                isStreaming: false,
              }
            : msg
        )
      );
    } finally {
      setIsLoading(false);
    }
  };

  // 处理键盘事件
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl h-[80vh] flex flex-col">
        {/* 头部 */}
        <div className="flex items-center justify-between p-4 border-b">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
              <span className="text-xl">👨‍🏫</span>
            </div>
            <div>
              <h3 className="font-semibold text-gray-800">导师对话</h3>
              <p className="text-xs text-gray-500">专业指导，助你成长</p>
            </div>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 transition"
            >
              ✕
            </button>
          )}
        </div>

        {/* 消息列表 */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && !evaluationReport && (
            <div className="text-center text-gray-500 py-8">
              <p className="mb-2">👋 你好！我是你的实训导师。</p>
              <p>有什么问题可以随时问我，我会尽力帮助你。</p>
            </div>
          )}

          {messages.map(msg => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'student' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[80%] rounded-xl px-4 py-3 ${
                  msg.role === 'student'
                    ? 'bg-blue-500 text-white'
                    : 'bg-gray-100 text-gray-800'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.content}</p>
                {msg.isStreaming && (
                  <span className="inline-block w-2 h-4 bg-gray-400 animate-pulse ml-1" />
                )}
              </div>
            </div>
          ))}

          <div ref={messagesEndRef} />
        </div>

        {/* 输入区域 */}
        <div className="p-4 border-t">
          <div className="flex gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="输入你的问题..."
              className="flex-1 border rounded-xl px-4 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
              rows={1}
              disabled={isLoading}
            />
            <button
              onClick={() => handleSend()}
              disabled={isLoading || !input.trim()}
              className={`px-6 py-2 rounded-xl font-medium transition ${
                isLoading || !input.trim()
                  ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                  : 'bg-blue-500 text-white hover:bg-blue-600'
              }`}
            >
              {isLoading ? '发送中...' : '发送'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default MentorChat;
