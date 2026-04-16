'use client';

import { cn } from '@/lib/utils';
import type { PTC_TaskDef, PTC_ProgressMonitor } from '@/lib/training/ptc/ptc-types';
import {
  CheckCircle2,
  Circle,
  Lock,
  Target,
  FileText,
  MessageSquare,
  TrendingUp,
  AlertCircle,
} from 'lucide-react';

/**
 * PTC 任务面板组件
 *
 * 核心改进：
 * - 量化进度展示（已获材料/所需材料/当前分数）
 * - 过关条件可视化
 * - 任务间递进关系
 */

interface PTCTaskPanelProps {
  /** PTC 任务列表 */
  tasks: PTC_TaskDef[];
  /** 任务进度监听 */
  progressMonitors?: PTC_ProgressMonitor[];
  /** 当前任务索引 */
  currentTaskIndex: number;
  /** 已获取的材料 ID 集合 */
  acquiredMaterialIds?: Set<string>;
  /** 任务点击回调 */
  onTaskClick?: (taskId: string) => void;
  /** 样式 */
  className?: string;
}

export function PTCTaskPanel({
  tasks,
  progressMonitors,
  currentTaskIndex,
  acquiredMaterialIds = new Set(),
  onTaskClick,
  className,
}: PTCTaskPanelProps) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="flex items-center gap-2 px-2">
        <Target className="w-4 h-4 text-[var(--morning-orange)]" />
        <h3 className="text-sm font-medium text-[var(--warm-wood)]">任务进度</h3>
        <span className="text-xs text-[var(--warm-wood)]/60">
          {currentTaskIndex + 1}/{tasks.length}
        </span>
      </div>

      <div className="space-y-2">
        {tasks.map((task, idx) => {
          const isCurrent = idx === currentTaskIndex;
          const isLocked = idx > currentTaskIndex;
          const isCompleted = idx < currentTaskIndex;
          const monitor = progressMonitors?.find(m => m.taskId === task.id);

          return (
            <PTCTaskItem
              key={task.id}
              task={task}
              monitor={monitor}
              isCurrent={isCurrent}
              isLocked={isLocked}
              isCompleted={isCompleted}
              acquiredMaterialIds={acquiredMaterialIds}
              onClick={() => !isLocked && onTaskClick?.(task.id)}
            />
          );
        })}
      </div>
    </div>
  );
}

// ============================================
// 任务项组件
// ============================================

interface PTCTaskItemProps {
  task: PTC_TaskDef;
  monitor?: PTC_ProgressMonitor;
  isCurrent: boolean;
  isLocked: boolean;
  isCompleted: boolean;
  acquiredMaterialIds: Set<string>;
  onClick: () => void;
}

function PTCTaskItem({
  task,
  monitor,
  isCurrent,
  isLocked,
  isCompleted,
  acquiredMaterialIds,
  onClick,
}: PTCTaskItemProps) {
  // 计算材料获取进度
  const requiredMats = task.requiredMaterials || [];
  const acquiredMats = requiredMats.filter(id => acquiredMaterialIds.has(id));
  const materialProgress = requiredMats.length > 0
    ? Math.round((acquiredMats.length / requiredMats.length) * 100)
    : 0;

  // 过关条件进度
  const passConditionsMet = (task.passConditions || []).filter(c => c.met).length;
  const totalPassConditions = (task.passConditions || []).length;
  const conditionProgress = totalPassConditions > 0
    ? Math.round((passConditionsMet / totalPassConditions) * 100)
    : 0;

  const overallProgress = monitor?.progressPercent || Math.round((materialProgress + conditionProgress) / 2);

  return (
    <button
      onClick={onClick}
      disabled={isLocked}
      className={cn(
        'w-full text-left rounded-lg border transition-all p-3',
        isCurrent && 'border-[var(--morning-orange)]/30 bg-[var(--morning-orange)]/5',
        isCompleted && 'border-[var(--mint-green)]/20 bg-[var(--mint-green)]/5',
        isLocked && 'border-[var(--warm-wood)]/10 opacity-50 cursor-not-allowed',
        !isCurrent && !isCompleted && !isLocked && 'border-[var(--warm-wood)]/10 hover:border-[var(--warm-wood)]/20',
      )}
    >
      {/* 头部：序号 + 标题 + 状态 */}
      <div className="flex items-center gap-2">
        {/* 状态图标 */}
        {isCompleted ? (
          <CheckCircle2 className="w-4 h-4 text-[var(--mint-green)] flex-shrink-0" />
        ) : isLocked ? (
          <Lock className="w-4 h-4 text-[var(--warm-wood)]/30 flex-shrink-0" />
        ) : isCurrent ? (
          <Target className="w-4 h-4 text-[var(--morning-orange)] flex-shrink-0" />
        ) : (
          <Circle className="w-4 h-4 text-[var(--warm-wood)]/40 flex-shrink-0" />
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[var(--warm-wood)]/60">
              第{task.sequence}阶段
            </span>
            <span className={cn(
              'text-sm font-medium truncate',
              isCurrent ? 'text-[var(--morning-orange)]' : 'text-[var(--warm-wood)]'
            )}>
              {task.title}
            </span>
          </div>
        </div>

        {/* 过关分数 */}
        <span className={cn(
          'text-xs px-1.5 py-0.5 rounded flex-shrink-0',
          isCompleted
            ? 'bg-[var(--mint-green)]/10 text-[var(--mint-green)]'
            : 'bg-[var(--warm-wood)]/10 text-[var(--warm-wood)]/60'
        )}>
          及格 {task.passScore}分
        </span>
      </div>

      {/* 当前任务的详细信息 */}
      {isCurrent && (
        <div className="mt-2 space-y-2 pl-6">
          {/* 任务目标 */}
          <p className="text-xs text-[var(--warm-wood)]/70">
            {task.objective}
          </p>

          {/* 材料获取进度 */}
          {requiredMats.length > 0 && (
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-xs text-[var(--warm-wood)]/60">
                <FileText className="w-3 h-3" />
                <span>所需材料：{acquiredMats.length}/{requiredMats.length}</span>
              </div>
              <div className="h-1.5 bg-[var(--warm-wood)]/10 rounded-full overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    materialProgress === 100
                      ? 'bg-[var(--mint-green)]'
                      : 'bg-[var(--morning-orange)]'
                  )}
                  style={{ width: `${materialProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* 过关条件 */}
          {task.passConditions.length > 0 && (
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-xs text-[var(--warm-wood)]/60">
                <TrendingUp className="w-3 h-3" />
                <span>过关条件</span>
              </div>
              {task.passConditions.map((cond, ci) => (
                <div key={ci} className="flex items-center gap-1.5 pl-3">
                  {cond.met ? (
                    <CheckCircle2 className="w-3 h-3 text-[var(--mint-green)]" />
                  ) : (
                    <Circle className="w-3 h-3 text-[var(--warm-wood)]/30" />
                  )}
                  <span className={cn(
                    'text-xs',
                    cond.met ? 'text-[var(--mint-green)]' : 'text-[var(--warm-wood)]/50'
                  )}>
                    {cond.description}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* 总体进度 */}
          <div className="flex items-center gap-2">
            <div className="flex-1 h-2 bg-[var(--warm-wood)]/10 rounded-full overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  overallProgress >= 100
                    ? 'bg-[var(--mint-green)]'
                    : overallProgress >= 50
                    ? 'bg-[var(--morning-orange)]'
                    : 'bg-[var(--warm-wood)]/40'
                )}
                style={{ width: `${Math.min(100, overallProgress)}%` }}
              />
            </div>
            <span className="text-xs text-[var(--warm-wood)]/60">
              {overallProgress}%
            </span>
          </div>
        </div>
      )}
    </button>
  );
}
