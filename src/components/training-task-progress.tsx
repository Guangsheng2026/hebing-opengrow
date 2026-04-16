'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle, Clock, AlertCircle, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * 任务进度组件
 *
 * 用于显示异步任务的生成进度
 */

// 生成阶段定义（与 training-scenario-job-runner.ts 的 step 对齐）
const GENERATION_STEPS = [
  { phase: 'queued', label: '排队中', icon: Clock },
  { phase: 'initializing', label: '初始化', icon: Clock },
  { phase: 'generating_outline', label: '场景生成', icon: Clock },
  { phase: 'generating_agents', label: '派生智能体', icon: Clock },
  { phase: 'assigning_voices', label: '分配语音', icon: Clock },
  { phase: 'generating_images', label: '图片生成(后台)', icon: Clock },
  { phase: 'generating_tools', label: '生成工具', icon: Clock },
  { phase: 'generating_cover', label: '封面生成(后台)', icon: Clock },
  { phase: 'persisting', label: '保存数据库', icon: CheckCircle },
  { phase: 'completed', label: '完成', icon: CheckCircle },
] as const;

interface TrainingTaskProgressProps {
  jobId: string;
  onComplete?: (result: any) => void;
  onError?: (error: string) => void;
  onCancel?: () => void;
  compact?: boolean;
}

export default function TrainingTaskProgress({
  jobId,
  onComplete,
  onError,
  onCancel,
  compact = false,
}: TrainingTaskProgressProps) {
  const [job, setJob] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  // 轮询任务状态
  // 注意：onComplete/onError 通过 ref 保存，避免因依赖变化导致轮询重置
  const onCompleteRef = useRef(onComplete);
  const onErrorRef = useRef(onError);
  onCompleteRef.current = onComplete;
  onErrorRef.current = onError;

  useEffect(() => {
    let mounted = true;
    let pollInterval: NodeJS.Timeout;

    const pollJob = async () => {
      try {
        const response = await fetch(`/api/training/jobs/${jobId}`);
        if (!response.ok) {
          throw new Error('查询任务状态失败');
        }
        const data = await response.json();

        if (!mounted) return;

        setJob(data);

        // 检查任务状态
        if (data.status === 'succeeded') {
          clearInterval(pollInterval);
          onCompleteRef.current?.(data.result);
        } else if (data.status === 'failed') {
          clearInterval(pollInterval);
          const errorMsg = data.error?.message || '任务执行失败';
          setError(errorMsg);
          onErrorRef.current?.(errorMsg);
        } else if (data.status === 'cancelled') {
          clearInterval(pollInterval);
          onErrorRef.current?.('任务已取消');
        }
      } catch (err) {
        console.error('轮询任务状态失败:', err);
        if (mounted) {
          setError('查询任务状态失败');
        }
      }
    };

    // 立即查询一次
    pollJob();

    // 定期轮询
    pollInterval = setInterval(pollJob, 2000);

    return () => {
      mounted = false;
      clearInterval(pollInterval);
    };
  }, [jobId]);

  // 获取当前步骤索引
  const getCurrentStepIndex = () => {
    if (!job) return -1;
    return GENERATION_STEPS.findIndex(step => step.phase === job.step);
  };

  const currentStepIndex = getCurrentStepIndex();

  if (error) {
    return (
      <div className={cn(
        "bg-destructive/10 border border-destructive/20 rounded-2xl p-6",
        compact && "p-4"
      )}>
        <div className={cn(
          "flex items-center gap-3",
          compact ? "mb-2" : "mb-4"
        )}>
          <XCircle className={cn("text-destructive", compact ? "w-4 h-4" : "w-6 h-6")} />
          <h3 className={cn("font-bold text-destructive", compact ? "text-sm" : "text-lg")}>
            {compact ? '任务失败' : '任务失败'}
          </h3>
        </div>
        {!compact && (
          <p className="text-sm text-destructive/80 mb-4">{error}</p>
        )}
        {!compact && (
          <button
            onClick={onCancel}
            className="px-4 py-2 bg-destructive/20 text-destructive rounded-lg hover:bg-destructive/30 transition-colors"
          >
            关闭
          </button>
        )}
      </div>
    );
  }

  if (!job) {
    return (
      <div className={cn(
        "bg-muted/50 border border-border rounded-2xl p-6",
        compact && "p-4"
      )}>
        <div className="flex items-center justify-center gap-3">
          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-muted-foreground">加载任务信息...</p>
        </div>
      </div>
    );
  }

  // 获取当前步骤
  const currentStep = GENERATION_STEPS[currentStepIndex];

  return (
    <div className={cn(
      "bg-card border border-border rounded-2xl p-6 space-y-6",
      compact && "p-4 space-y-4"
    )}>
      {/* 标题 */}
      <div className={cn(
        "flex items-center justify-between",
        compact && "gap-4"
      )}>
        <div className="flex-1">
          <h3 className={cn(
            "font-bold text-foreground",
            compact ? "text-sm" : "text-lg"
          )}>
            {compact ? '生成进度' : '正在生成实训场景'}
          </h3>
          {!compact && (
            <p className="text-sm text-muted-foreground mt-1">
              {job.status === 'running' && '任务执行中...'}
              {job.status === 'queued' && '任务排队中...'}
              {job.status === 'retrying' && '任务重试中...'}
            </p>
          )}
          {compact && currentStep && (
            <p className="text-xs text-muted-foreground mt-1">
              {currentStep.label}
            </p>
          )}
        </div>
        {job.progress !== undefined && (
          <div className={cn(
            "text-right",
            compact && "flex-shrink-0"
          )}>
            <div className={cn(
              "font-bold text-primary",
              compact ? "text-lg" : "text-2xl"
            )}>
              {job.progress}%
            </div>
            {!compact && (
              <div className="text-xs text-muted-foreground">完成进度</div>
            )}
          </div>
        )}
      </div>

      {/* 进度条 */}
      <div className={cn(
        "relative rounded-full overflow-hidden",
        compact ? "h-2" : "h-3",
        "bg-muted"
      )}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${job.progress || 0}%` }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className={cn(
            "absolute inset-y-0 left-0 rounded-full",
            "bg-gradient-to-r from-primary via-primary/80 to-primary/60"
          )}
        />
      </div>

      {/* 紧凑模式：只显示当前步骤信息 */}
      {compact && job.message && (
        <p className="text-xs text-muted-foreground/80">
          {job.message}
        </p>
      )}

      {/* 完整模式：显示所有步骤 */}
      {!compact && (
        <div className="space-y-2">
          {GENERATION_STEPS.map((step, index) => {
            const isCurrent = index === currentStepIndex;
            const isCompleted = index < currentStepIndex;
            const isPending = index > currentStepIndex;

            const StepIcon = step.icon;

            return (
              <motion.div
                key={step.phase}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.05 }}
                className={cn(
                  'flex items-center gap-3 p-3 rounded-xl transition-all',
                  isCurrent && 'bg-primary/10 border border-primary/20',
                  isCompleted && 'bg-success/10 border border-success/20',
                  isPending && 'bg-muted/30 border border-transparent'
                )}
              >
                {/* 图标 */}
                <div
                  className={cn(
                    'w-8 h-8 rounded-lg flex items-center justify-center',
                    isCompleted && 'bg-success text-success-foreground',
                    isCurrent && 'bg-primary text-primary-foreground',
                    isPending && 'bg-muted text-muted-foreground'
                  )}
                >
                  {isCompleted ? (
                    <CheckCircle className="w-5 h-5" />
                  ) : isCurrent ? (
                    <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <StepIcon className="w-5 h-5" />
                  )}
                </div>

                {/* 文本 */}
                <div className="flex-1 min-w-0">
                  <p
                    className={cn(
                      'text-sm font-medium',
                      isCurrent && 'text-foreground',
                      isCompleted && 'text-success-foreground',
                      isPending && 'text-muted-foreground'
                    )}
                  >
                    {step.label}
                  </p>
                  {isCurrent && job.message && (
                    <p className="text-xs text-muted-foreground/80 mt-0.5 truncate">
                      {job.message}
                    </p>
                  )}
                </div>

                {/* 状态 */}
                {isPending && (
                  <div className="w-2 h-2 rounded-full bg-muted-foreground/30" />
                )}
                {isCurrent && (
                  <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                )}
                {isCompleted && (
                  <CheckCircle className="w-5 h-5 text-success" />
                )}
              </motion.div>
            );
          })}
        </div>
      )}

      {/* 错误信息 */}
      {!compact && job.status === 'retrying' && job.retryCount !== undefined && job.retryCount > 0 && (
        <div className="bg-warning/10 border border-warning/20 rounded-xl p-3 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-warning" />
          <div className="flex-1">
            <p className="text-sm font-medium text-warning-foreground">任务正在重试</p>
            <p className="text-xs text-warning-foreground/80">
              已重试 {job.retryCount} 次
            </p>
          </div>
        </div>
      )}

      {/* 取消按钮 */}
      {!compact && ['queued', 'running'].includes(job.status) && onCancel && (
        <button
          onClick={onCancel}
          className="w-full px-4 py-2 border border-border rounded-lg text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-all"
        >
          取消任务
        </button>
      )}
    </div>
  );
}
