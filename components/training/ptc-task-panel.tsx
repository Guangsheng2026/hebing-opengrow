'use client';

import { cn } from '@/lib/utils';
import type { PTC_TaskDef, PTC_ProgressMonitor } from '@/lib/training/ptc/ptc-types';
import {
  CheckCircle2,
  Circle,
  Lock,
  Target,
  FileText,
  TrendingUp,
} from 'lucide-react';

/**
 * PTC 任务面板组件
 *
 * 深色主题，确保在暗色实训背景上清晰可见
 */

interface PTCTaskPanelProps {
  tasks: PTC_TaskDef[];
  progressMonitors?: PTC_ProgressMonitor[];
  currentTaskIndex: number;
  acquiredMaterialIds?: Set<string>;
  onTaskClick?: (taskId: string) => void;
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
    <div className={cn('flex flex-col gap-3', className)}>
      <div className="flex items-center gap-2 px-1">
        <Target className="w-5 h-5 text-[var(--morning-orange)]" />
        <h3 className="text-base font-semibold text-white">任务进度</h3>
        <span className="text-sm text-white/50">
          {currentTaskIndex + 1} / {tasks.length}
        </span>
      </div>

      <div className="space-y-3">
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
  const requiredMats = task.requiredMaterials || [];
  const acquiredMats = requiredMats.filter(id => acquiredMaterialIds.has(id));
  const materialProgress = requiredMats.length > 0
    ? Math.round((acquiredMats.length / requiredMats.length) * 100)
    : 0;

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
        'w-full text-left rounded-lg border transition-all p-4',
        isCurrent && 'border-[var(--morning-orange)]/50 bg-[var(--morning-orange)]/10 shadow-sm',
        isCompleted && 'border-[var(--mint-green)]/30 bg-[var(--mint-green)]/5',
        isLocked && 'border-white/5 opacity-40 cursor-not-allowed',
        !isCurrent && !isCompleted && !isLocked && 'border-white/10 hover:border-white/20',
      )}
    >
      {/* 头部：序号 + 标题 + 状态 */}
      <div className="flex items-center gap-2.5">
        {isCompleted ? (
          <CheckCircle2 className="w-5 h-5 text-[var(--mint-green)] flex-shrink-0" />
        ) : isLocked ? (
          <Lock className="w-5 h-5 text-white/20 flex-shrink-0" />
        ) : isCurrent ? (
          <Target className="w-5 h-5 text-[var(--morning-orange)] flex-shrink-0" />
        ) : (
          <Circle className="w-5 h-5 text-white/30 flex-shrink-0" />
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-white/50">
              第{task.sequence}阶段
            </span>
            <span className={cn(
              'text-base font-semibold truncate',
              isCurrent ? 'text-[var(--morning-orange)]' : 'text-white'
            )}>
              {task.title}
            </span>
          </div>
        </div>

        {/* 过关分数 */}
        <span className={cn(
          'text-sm px-2 py-0.5 rounded flex-shrink-0 font-medium',
          isCompleted
            ? 'bg-[var(--mint-green)]/10 text-[var(--mint-green)]'
            : 'bg-white/10 text-white/60'
        )}>
          及格 {task.passScore}分
        </span>
      </div>

      {/* 当前任务的详细信息 */}
      {isCurrent && (
        <div className="mt-3 space-y-3 pl-7">
          {task.description && (
            <p className="text-sm text-white/80 leading-relaxed">
              {task.description}
            </p>
          )}

          {task.objective && (
            <div className="flex items-start gap-1.5">
              <Target className="w-4 h-4 text-[var(--morning-orange)] mt-0.5 flex-shrink-0" />
              <p className="text-sm text-white/80">
                {task.objective}
              </p>
            </div>
          )}

          {requiredMats.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-sm text-white/60">
                <FileText className="w-4 h-4" />
                <span>所需材料：{acquiredMats.length} / {requiredMats.length}</span>
              </div>
              <div className="h-2 bg-white/10 rounded-full overflow-hidden">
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

          {task.passConditions.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-sm text-white/60 font-medium">
                <TrendingUp className="w-4 h-4" />
                <span>过关条件</span>
              </div>
              {task.passConditions.map((cond, ci) => (
                <div key={ci} className="flex items-center gap-2 pl-4">
                  {cond.met ? (
                    <CheckCircle2 className="w-4 h-4 text-[var(--mint-green)]" />
                  ) : (
                    <Circle className="w-4 h-4 text-white/20" />
                  )}
                  <span className={cn(
                    'text-sm',
                    cond.met ? 'text-[var(--mint-green)]' : 'text-white/40'
                  )}>
                    {cond.description}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-3 pt-1">
            <div className="flex-1 h-2.5 bg-white/10 rounded-full overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  overallProgress >= 100
                    ? 'bg-[var(--mint-green)]'
                    : overallProgress >= 50
                    ? 'bg-[var(--morning-orange)]'
                    : 'bg-white/30'
                )}
                style={{ width: `${Math.min(100, overallProgress)}%` }}
              />
            </div>
            <span className="text-sm font-medium text-white/60 min-w-[36px] text-right">
              {overallProgress}%
            </span>
          </div>
        </div>
      )}
    </button>
  );
}
