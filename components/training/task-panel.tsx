'use client';

import { useState } from 'react';
import { TrainingTask, TaskStatus } from '@/lib/training/types';
import { cn } from '@/lib/utils';
import { CheckCircle, Circle, Clock, AlertCircle, XCircle, Lock, ChevronRight, ChevronDown, Info } from 'lucide-react';
import { IntroductionPanel } from './introduction-panel';

/**
 * 任务面板组件
 * 
 * 显示当前任务目标和进度
 * 支持动态进度更新（来自任务判定器）
 * v2.0 增强：支持展示任务内涵数据
 */

interface TaskPanelProps {
  // 当前任务
  task: TrainingTask;
  
  // 任务索引
  taskIndex: number;
  
  // 总任务数
  totalTasks: number;
  
  // 动态进度（来自任务判定器）
  progress?: number;
  
  // 判定反馈
  feedback?: string;
  
  // 任务状态列表（用于显示所有任务状态）
  taskStatuses?: Array<{ id: string; title: string; status: TaskStatus; type: string }>;
  
  // ⭐ 尝试次数（对齐 PBL）
  attemptCount?: number;
  maxAttempts?: number;
  
  // 样式
  className?: string;
}

export function TaskPanel({
  task,
  taskIndex,
  totalTasks,
  progress,
  feedback,
  taskStatuses,
  attemptCount = 0,
  maxAttempts = 15,
  className,
}: TaskPanelProps) {
  // v2.0 新增：内涵展示状态
  const [showConnotation, setShowConnotation] = useState(false);
  
  // 判断是否有内涵数据
  const hasConnotation = task.positioning || task.objective || task.motivation || task.guidance;
  
  // 任务类型图标
  const getTaskIcon = (type: TrainingTask['type']) => {
    switch (type) {
      case 'choice':
        return '📋';
      case 'input':
        return '✍️';
      case 'operation':
        return '🔧';
      case 'analysis':
        return '🔍';
      case 'design':
        return '🎨';
      case 'discussion':
        return '💬';
      default:
        return '📌';
    }
  };
  
  // 任务类型名称
  const getTaskTypeName = (type: TrainingTask['type']) => {
    switch (type) {
      case 'choice':
        return '选择题';
      case 'input':
        return '文本输入';
      case 'operation':
        return '操作任务';
      case 'analysis':
        return '分析任务';
      case 'design':
        return '设计任务';
      case 'discussion':
        return '讨论任务';
      default:
        return '任务';
    }
  };
  
  // 任务状态图标
  const getStatusIcon = (status: TaskStatus) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="w-4 h-4 text-green-400" />;
      case 'in_progress':
        return <Clock className="w-4 h-4 text-blue-400 animate-pulse" />;
      case 'failed':
        return <XCircle className="w-4 h-4 text-red-400" />;
      case 'available':
        return <Circle className="w-4 h-4 text-amber-400" />;
      case 'locked':
        return <Lock className="w-4 h-4 text-slate-500" />;
      default:
        return <Circle className="w-4 h-4 text-slate-400" />;
    }
  };
  
  // 任务状态颜色
  const getStatusColor = (status: TaskStatus) => {
    switch (status) {
      case 'completed':
        return 'text-green-400';
      case 'in_progress':
        return 'text-blue-400';
      case 'failed':
        return 'text-red-400';
      case 'available':
        return 'text-amber-400';
      case 'locked':
        return 'text-slate-500';
      default:
        return 'text-slate-400';
    }
  };
  
  // 计算显示进度（优先使用动态进度）
  const displayProgress = progress !== undefined ? progress : task.status === 'completed' ? 100 : 0;
  const displayPercent = Math.round(displayProgress);
  
  return (
    <div className={cn(
      'bg-slate-900/90 backdrop-blur-sm rounded-2xl p-4',
      'border border-slate-700',
      'max-w-xs',
      className
    )}>
      {/* 进度 + 尝试次数（对齐 PBL） */}
      <div className="flex items-center justify-between mb-3">
        <span className="text-slate-400 text-sm">任务进度</span>
        <div className="flex items-center gap-3">
          {/* ⭐ 尝试次数显示（对齐 PBL） */}
          <span className={cn(
            'text-sm font-medium',
            attemptCount >= maxAttempts - 3 ? 'text-red-400' : 'text-amber-400'
          )}>
            尝试: {attemptCount}/{maxAttempts}
          </span>
          <span className="text-primary font-medium">
            {taskIndex + 1} / {totalTasks}
          </span>
        </div>
      </div>
      
      {/* 进度条（动态） */}
      <div className="w-full h-2 bg-slate-700 rounded-full mb-4 overflow-hidden">
        <div 
          className={cn(
            'h-full rounded-full transition-all duration-500',
            displayPercent >= 100 ? 'bg-green-400' : displayPercent >= 60 ? 'bg-blue-400' : 'bg-primary'
          )}
          style={{ width: `${Math.min(100, displayPercent)}%` }}
        />
      </div>
      
      {/* 进度百分比（动态） */}
      {progress !== undefined && progress < 100 && (
        <div className="text-center text-xs text-slate-400 mb-2 -mt-2">
          完成度：{displayPercent}%
        </div>
      )}
      
      {/* 任务标题 */}
      <div className="flex items-start gap-3">
        <span className="text-2xl">{getTaskIcon(task.type)}</span>
        <div className="flex-1">
          <div className="text-white font-medium mb-1">
            {task.title}
          </div>
          <div className="text-slate-400 text-sm">
            {getTaskTypeName(task.type)}
          </div>
        </div>
        {getStatusIcon(task.status)}
      </div>
      
      {/* 任务描述 */}
      <div className="mt-3 pt-3 border-t border-slate-700">
        <div className="text-slate-300 text-sm">
          {task.description}
        </div>
      </div>
      
      {/* 判定反馈（如果有） */}
      {feedback && task.status !== 'completed' && (
        <div className={cn(
          'mt-3 p-3 rounded-lg',
          task.status === 'failed' ? 'bg-red-900/30 border border-red-700' : 'bg-blue-900/30 border border-blue-700'
        )}>
          <div className="flex items-start gap-2">
            <AlertCircle className={cn('w-4 h-4 mt-0.5 flex-shrink-0', getStatusColor(task.status))} />
            <div className="text-sm text-slate-300">
              {feedback}
            </div>
          </div>
        </div>
      )}
      
      {/* 必做标记 */}
      {task.required && (
        <div className="mt-2 flex items-center gap-1 text-amber-400 text-xs">
          <span>⚠️</span>
          <span>必须完成</span>
        </div>
      )}
      
      {/* 任务列表概览（如果有） */}
      {taskStatuses && taskStatuses.length > 1 && (
        <div className="mt-4 pt-3 border-t border-slate-700">
          <div className="text-slate-400 text-xs mb-2">任务概览</div>
          <div className="space-y-1">
            {taskStatuses.slice(0, 5).map((s, idx) => (
              <div 
                key={s.id} 
                className={cn(
                  'flex items-center gap-2 text-sm py-1',
                  idx === taskIndex ? 'text-white' : 'text-slate-400',
                  s.status === 'locked' && 'opacity-50'
                )}
              >
                {getStatusIcon(s.status)}
                <span className="flex-1 truncate">{s.title}</span>
                {idx === taskIndex && <ChevronRight className="w-3 h-3 text-primary" />}
              </div>
            ))}
            {taskStatuses.length > 5 && (
              <div className="text-slate-500 text-xs text-center">
                还有 {taskStatuses.length - 5} 个任务
              </div>
            )}
          </div>
        </div>
      )}
      
      {/* v2.0 新增：任务内涵展示 */}
      {hasConnotation && (
        <div className="mt-4 pt-3 border-t border-slate-700">
          <button
            onClick={() => setShowConnotation(!showConnotation)}
            className={cn(
              'w-full flex items-center justify-between py-2 px-3 rounded-lg transition-colors',
              'hover:bg-slate-800/50 text-left'
            )}
          >
            <div className="flex items-center gap-2 text-slate-300">
              <Info className="w-4 h-4" />
              <span className="text-sm font-medium">任务内涵</span>
            </div>
            {showConnotation ? (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400" />
            )}
          </button>
          
          {showConnotation && (
            <div className="mt-2 p-3 bg-slate-800/50 rounded-lg">
              <IntroductionPanel
                currentTask={task}
                mode="task"
                className="text-slate-300"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
