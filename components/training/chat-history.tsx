/**
 * 聊天记录展示组件
 * 
 * 显示完整的对话历史，包括：
 * - 用户输入
 * - NPC 发言
 * - 旁白
 * - 系统消息
 */

import { useState, useRef, useEffect } from 'react';
import { DialogueMessage, TrainingCharacter } from '@/lib/training/types';
import { cn } from '@/lib/utils';
import { 
  MessageSquare, 
  User, 
  BookOpen, 
  ChevronLeft, 
  ChevronRight,
  ScrollText 
} from 'lucide-react';

interface ChatHistoryProps {
  dialogues: DialogueMessage[];
  characters?: TrainingCharacter[];
  isVisible: boolean;
  onToggle: () => void;
}

/**
 * 聊天记录展示组件
 */
export function ChatHistory({ dialogues, characters, isVisible, onToggle }: ChatHistoryProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  
  // 自动滚动到最新消息
  useEffect(() => {
    if (scrollRef.current && isVisible) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [dialogues, isVisible]);
  
  // 获取角色信息
  const getCharacterName = (speakerId: string): string => {
    if (speakerId === 'student' || speakerId === 'user') return '我';
    if (speakerId === 'narrator') return '旁白';
    const character = characters?.find(c => c.id === speakerId);
    return character?.name || speakerId;
  };
  
  // 获取角色头像颜色
  const getCharacterColor = (speakerId: string): string => {
    if (speakerId === 'student' || speakerId === 'user') return 'bg-blue-500';
    if (speakerId === 'narrator') return 'bg-amber-500';
    
    const character = characters?.find(c => c.id === speakerId);
    if (!character) return 'bg-slate-500';
    
    // 根据角色类型分配颜色
    switch (character.role) {
      case 'evaluator': return 'bg-purple-500';
      case 'collaborator': return 'bg-green-500';
      case 'stakeholder': return 'bg-red-500';
      case 'expert': return 'bg-cyan-500';
      case 'mentor': return 'bg-indigo-500';
      default: return 'bg-slate-500';
    }
  };
  
  // 判断消息类型
  const getMessageType = (message: DialogueMessage): 'user' | 'npc' | 'narration' | 'system' => {
    if (message.speakerId === 'student' || message.speakerId === 'user') return 'user';
    if (message.type === 'narration' || message.speakerId === 'narrator') return 'narration';
    if (message.type === 'evaluator_feedback' || message.type === 'mentor_feedback') return 'system';
    return 'npc';
  };
  
  // 格式化时间
  const formatTime = (timestamp: string): string => {
    try {
      const date = new Date(timestamp);
      return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };
  
  return (
    <>
      {/* 切换按钮 */}
      <button
        onClick={onToggle}
        className={cn(
          "fixed top-1/2 -translate-y-1/2 z-40",
          "bg-white/90 dark:bg-slate-800/90 backdrop-blur-sm",
          "border border-slate-200 dark:border-slate-700",
          "rounded-lg shadow-lg p-2",
          "hover:bg-white dark:hover:bg-slate-700 transition-all",
          isVisible ? "right-[320px]" : "right-0"
        )}
        title={isVisible ? "隐藏聊天记录" : "显示聊天记录"}
      >
        {isVisible ? (
          <ChevronRight className="w-5 h-5 text-slate-600 dark:text-slate-300" />
        ) : (
          <ChevronLeft className="w-5 h-5 text-slate-600 dark:text-slate-300" />
        )}
      </button>
      
      {/* 聊天记录面板 */}
      <div
        className={cn(
          "fixed top-0 right-0 h-full w-80 z-30",
          "bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm",
          "border-l border-slate-200 dark:border-slate-700",
          "shadow-xl transition-transform duration-300",
          isVisible ? "translate-x-0" : "translate-x-full"
        )}
      >
        {/* 标题栏 */}
        <div className="sticky top-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-700 p-4">
          <div className="flex items-center gap-2">
            <ScrollText className="w-5 h-5 text-primary" />
            <h3 className="font-semibold text-lg">对话记录</h3>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            共 {dialogues.length} 条消息
          </p>
        </div>
        
        {/* 消息列表 */}
        <div 
          ref={scrollRef}
          className="h-[calc(100%-80px)] overflow-y-auto p-4 space-y-3"
        >
          {dialogues.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">
              <MessageSquare className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p>暂无对话记录</p>
              <p className="text-sm mt-1">开始实训后，对话会显示在这里</p>
            </div>
          ) : (
            dialogues.map((message, index) => {
              const type = getMessageType(message);
              const speakerName = getCharacterName(message.speakerId);
              const speakerColor = getCharacterColor(message.speakerId);
              
              return (
                <div
                  key={message.id || index}
                  className={cn(
                    "rounded-lg p-3",
                    type === 'user' && "bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800",
                    type === 'npc' && "bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700",
                    type === 'narration' && "bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800",
                    type === 'system' && "bg-purple-50 dark:bg-purple-900/20 border border-purple-100 dark:border-purple-800"
                  )}
                >
                  {/* 消息头部 */}
                  <div className="flex items-center gap-2 mb-2">
                    {/* 头像 */}
                    <div className={cn(
                      "w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-medium",
                      speakerColor
                    )}>
                      {type === 'user' && <User className="w-3 h-3" />}
                      {type === 'narration' && <BookOpen className="w-3 h-3" />}
                      {type === 'npc' && speakerName.charAt(0)}
                      {type === 'system' && '📊'}
                    </div>
                    
                    {/* 名称 */}
                    <span className={cn(
                      "font-medium text-sm",
                      type === 'narration' && "text-amber-700 dark:text-amber-300"
                    )}>
                      {speakerName}
                    </span>
                    
                    {/* 时间 */}
                    {message.timestamp && (
                      <span className="text-xs text-muted-foreground ml-auto">
                        {formatTime(message.timestamp)}
                      </span>
                    )}
                  </div>
                  
                  {/* 消息内容 */}
                  <div className={cn(
                    "text-sm leading-relaxed",
                    type === 'narration' && "text-amber-900 dark:text-amber-100 italic"
                  )}>
                    {message.content}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}

export default ChatHistory;
