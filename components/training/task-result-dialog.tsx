/**
 * 章节切换对话框
 * 
 * 设计原则（沉浸式实训 v4.1）：
 * 1. 仅在任务完成时弹出，引导进入下一阶段
 * 2. 不再显示"任务未完成"弹窗（沉浸式体验不打断）
 * 3. 最后一关完成时显示"通关"
 * 4. 评分由能力评估系统负责，此处只做章节切换
 */

'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ArrowRight, Trophy, CheckCircle } from 'lucide-react';

/**
 * 任务结果（简化版，仅完成状态）
 */
export interface TaskResult {
  /** 是否完成（始终为 true，因为只有完成时才弹窗） */
  completed: boolean;
  /** 是否失败（保留字段，沉浸式模式下不再使用） */
  failed?: boolean;
  /** 反馈信息 */
  reason: string;
  /** 可选：行为类型（保留兼容） */
  behaviorType?: string;
}

interface TaskResultDialogProps {
  /** 是否显示 */
  open: boolean;
  /** 任务结果 */
  result: TaskResult | null;
  /** 是否是最后一个任务 */
  isLastTask: boolean;
  /** 当前任务索引（从0开始） */
  currentTaskIndex: number;
  /** 总任务数 */
  totalTasks: number;
  /** 下一阶段回调 */
  onNextTask: () => void;
  /** 重新开始回调 */
  onRestart: () => void;
  /** 退出回调 */
  onExit: () => void;
}

export function TaskResultDialog({
  open,
  result,
  isLastTask,
  currentTaskIndex,
  totalTasks,
  onNextTask,
  onRestart,
  onExit,
}: TaskResultDialogProps) {
  if (!result) return null;

  return (
    <Dialog open={open} onOpenChange={() => { /* 禁止关闭 */ }}>
      <DialogContent 
        className="sm:max-w-md" 
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="text-xl flex items-center gap-2 text-green-600">
            <CheckCircle className="h-6 w-6 text-green-500" />
            {isLastTask ? '🎉 恭喜通关！' : '✅ 阶段完成！'}
          </DialogTitle>
          <DialogDescription className="text-base pt-4 whitespace-pre-wrap">
            {result.reason}
          </DialogDescription>
        </DialogHeader>

        {/* 任务进度提示 */}
        <div className="text-sm text-muted-foreground text-center py-2">
          <span className="flex items-center justify-center gap-2">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-green-100 text-green-600 text-xs font-medium">
              {currentTaskIndex + 1}
            </span>
            <span>/</span>
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-600 text-xs font-medium">
              {totalTasks}
            </span>
            <span className="ml-2">
              {isLastTask ? '全部完成' : `还有 ${totalTasks - currentTaskIndex - 1} 个阶段`}
            </span>
          </span>
        </div>

        <DialogFooter className="flex gap-2 sm:gap-2">
          <Button variant="outline" onClick={onRestart}>
            重来一次
          </Button>
          <Button onClick={onNextTask}>
            {isLastTask ? (
              <>
                <Trophy className="h-4 w-4 mr-2" />
                查看评估报告
              </>
            ) : (
              <>
                进入下一阶段
                <ArrowRight className="h-4 w-4 ml-2" />
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default TaskResultDialog;
