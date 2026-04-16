'use client';

import { useState, useCallback } from 'react';
import type { ToolComponent } from '@/lib/training/task-tool-mapping';
import { cn } from '@/lib/utils';
import {
  BookOpen,
  FileText,
  Wrench,
  Calculator,
  Database,
  MessageSquare,
  BarChart3,
  Code,
  Users,
  Settings,
  CheckCircle,
  Clock,
  Lock
} from 'lucide-react';

/**
 * 工具槽组件
 * 
 * 展示当前任务可用的工具槽位：
 * - 未解锁（锁定状态）
 * - 可用（可点击）
 * - 已使用（显示使用状态）
 */

interface ToolSlotProps {
  /** 工具组件 */
  tool: ToolComponent;
  
  /** 是否解锁 */
  isUnlocked?: boolean;
  
  /** 是否已使用 */
  isUsed?: boolean;
  
  /** 是否正在使用 */
  isActive?: boolean;
  
  /** 点击回调 */
  onClick?: (tool: ToolComponent) => void;
  
  /** 禁用状态 */
  disabled?: boolean;
  
  /** 样式 */
  className?: string;
}

/**
 * 工具图标映射
 */
const TOOL_ICONS: Record<string, React.ReactNode> = {
  'reference_card': <BookOpen className="w-5 h-5" />,
  'document': <FileText className="w-5 h-5" />,
  'form': <FileText className="w-5 h-5" />,
  'calculator': <Calculator className="w-5 h-5" />,
  'record_table': <Database className="w-5 h-5" />,
  'interactive_html': <Code className="w-5 h-5" />,
  'system_interface': <Settings className="w-5 h-5" />,
  'phone_interface': <MessageSquare className="w-5 h-5" />,
  'email_client': <MessageSquare className="w-5 h-5" />,
  'chat_window': <MessageSquare className="w-5 h-5" />,
  'chart': <BarChart3 className="w-5 h-5" />,
  'whiteboard': <Code className="w-5 h-5" />,
  'comparison_table': <BarChart3 className="w-5 h-5" />,
  'formula': <Calculator className="w-5 h-5" />,
  'flowchart': <Users className="w-5 h-5" />,
};

/**
 * 工具背景色映射
 */
const TOOL_BG_COLORS: Record<string, string> = {
  'reference_card': 'bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800',
  'document': 'bg-gray-50 dark:bg-gray-950/30 border-gray-200 dark:border-gray-800',
  'form': 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800',
  'calculator': 'bg-green-50 dark:bg-green-950/30 border-green-200 dark:border-green-800',
  'record_table': 'bg-purple-50 dark:bg-purple-950/30 border-purple-200 dark:border-purple-800',
  'interactive_html': 'bg-cyan-50 dark:bg-cyan-950/30 border-cyan-200 dark:border-cyan-800',
  'system_interface': 'bg-slate-50 dark:bg-slate-950/30 border-slate-200 dark:border-slate-800',
  'phone_interface': 'bg-teal-50 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800',
  'email_client': 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800',
  'chat_window': 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800',
  'chart': 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800',
  'whiteboard': 'bg-orange-50 dark:bg-orange-950/30 border-orange-200 dark:border-orange-800',
  'comparison_table': 'bg-pink-50 dark:bg-pink-950/30 border-pink-200 dark:border-pink-800',
  'formula': 'bg-yellow-50 dark:bg-yellow-950/30 border-yellow-200 dark:border-yellow-800',
  'flowchart': 'bg-lime-50 dark:bg-lime-950/30 border-lime-200 dark:border-lime-800',
};

/**
 * 工具文字色映射
 */
const TOOL_TEXT_COLORS: Record<string, string> = {
  'reference_card': 'text-blue-600 dark:text-blue-400',
  'document': 'text-gray-600 dark:text-gray-400',
  'form': 'text-amber-600 dark:text-amber-400',
  'calculator': 'text-green-600 dark:text-green-400',
  'record_table': 'text-purple-600 dark:text-purple-400',
  'interactive_html': 'text-cyan-600 dark:text-cyan-400',
  'system_interface': 'text-slate-600 dark:text-slate-400',
  'phone_interface': 'text-teal-600 dark:text-teal-400',
  'email_client': 'text-indigo-600 dark:text-indigo-400',
  'chat_window': 'text-emerald-600 dark:text-emerald-400',
  'chart': 'text-rose-600 dark:text-rose-400',
  'whiteboard': 'text-orange-600 dark:text-orange-400',
  'comparison_table': 'text-pink-600 dark:text-pink-400',
  'formula': 'text-yellow-600 dark:text-yellow-400',
  'flowchart': 'text-lime-600 dark:text-lime-400',
};

/**
 * 单个工具槽
 */
export function ToolSlot({
  tool,
  isUnlocked = true,
  isUsed = false,
  isActive = false,
  onClick,
  disabled = false,
  className,
}: ToolSlotProps) {
  const bgColor = TOOL_BG_COLORS[tool.component] || 'bg-gray-50 dark:bg-gray-950/30 border-gray-200 dark:border-gray-800';
  const textColor = TOOL_TEXT_COLORS[tool.component] || 'text-gray-600 dark:text-gray-400';
  const Icon = TOOL_ICONS[tool.component] || <Settings className="w-5 h-5" />;

  const handleClick = useCallback(() => {
    if (!disabled && isUnlocked && onClick) {
      onClick(tool);
    }
  }, [disabled, isUnlocked, onClick, tool]);

  return (
    <button
      onClick={handleClick}
      disabled={disabled || !isUnlocked}
      className={cn(
        'relative flex flex-col items-center justify-center p-3 rounded-xl border-2 transition-all duration-200',
        'min-w-[80px] min-h-[80px]',
        bgColor,
        isUnlocked ? 'cursor-pointer hover:scale-105 active:scale-95' : 'cursor-not-allowed opacity-50',
        isActive && 'ring-2 ring-primary ring-offset-2 dark:ring-offset-gray-900',
        disabled && 'opacity-50 cursor-not-allowed',
        className
      )}
      title={tool.description}
    >
      {/* 图标 */}
      <div className={cn('mb-1', textColor)}>
        {Icon}
      </div>
      
      {/* 标签 */}
      <span className={cn(
        'text-xs font-medium text-center line-clamp-1',
        textColor
      )}>
        {tool.label}
      </span>
      
      {/* 状态指示 */}
      {isUsed && (
        <div className="absolute top-1 right-1">
          <CheckCircle className="w-4 h-4 text-green-500" />
        </div>
      )}
      
      {!isUnlocked && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/20 rounded-xl">
          <Lock className="w-5 h-5 text-gray-500" />
        </div>
      )}
    </button>
  );
}

/**
 * 工具槽组
 */
interface ToolSlotGroupProps {
  /** 工具列表 */
  tools: ToolComponent[];
  
  /** 已解锁的工具索引列表 */
  unlockedIndices?: number[];
  
  /** 已使用的工具索引列表 */
  usedIndices?: number[];
  
  /** 当前激活的工具索引 */
  activeIndex?: number;
  
  /** 点击回调 */
  onToolClick?: (tool: ToolComponent, index: number) => void;
  
  /** 禁用状态 */
  disabled?: boolean;
  
  /** 样式 */
  className?: string;
}

export function ToolSlotGroup({
  tools,
  unlockedIndices,
  usedIndices = [],
  activeIndex,
  onToolClick,
  disabled = false,
  className,
}: ToolSlotGroupProps) {
  return (
    <div className={cn(
      'flex flex-wrap gap-2 justify-start',
      className
    )}>
      {tools.map((tool, index) => {
        const isUnlocked = !unlockedIndices || unlockedIndices.includes(index);
        const isUsed = usedIndices.includes(index);
        const isActive = activeIndex === index;

        return (
          <ToolSlot
            key={`${tool.component}-${index}`}
            tool={tool}
            isUnlocked={isUnlocked}
            isUsed={isUsed}
            isActive={isActive}
            disabled={disabled}
            onClick={() => onToolClick?.(tool, index)}
          />
        );
      })}
    </div>
  );
}

/**
 * 迷你工具提示（用于快捷显示）
 */
interface MiniToolTipProps {
  tool: ToolComponent;
  className?: string;
}

export function MiniToolTip({ tool, className }: MiniToolTipProps) {
  const textColor = TOOL_TEXT_COLORS[tool.component] || 'text-gray-600 dark:text-gray-400';
  const Icon = TOOL_ICONS[tool.component] || <Settings className="w-4 h-4" />;

  return (
    <div
      className={cn(
        'inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs',
        'bg-gray-100 dark:bg-gray-800',
        textColor,
        className
      )}
      title={tool.description}
    >
      {Icon}
      <span>{tool.label}</span>
    </div>
  );
}

export default ToolSlot;
