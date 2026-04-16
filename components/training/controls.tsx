'use client';

import { cn } from '@/lib/utils';

/**
 * 控制栏组件
 * 
 * 播放/暂停/设置等控制按钮
 */

interface ControlsProps {
  // 是否暂停
  isPaused: boolean;
  
  // 事件回调
  onPause: () => void;
  onResume: () => void;
  
  // 样式
  className?: string;
}

export function Controls({
  isPaused,
  onPause,
  onResume,
  className,
}: ControlsProps) {
  return (
    <div className={cn(
      'flex items-center gap-2',
      className
    )}>
      {/* 暂停/播放按钮 */}
      <button
        onClick={isPaused ? onResume : onPause}
        className={cn(
          'w-10 h-10 rounded-full flex items-center justify-center',
          'bg-slate-800/80 backdrop-blur-sm border border-slate-600',
          'text-white hover:bg-slate-700/80 transition-all duration-300'
        )}
        title={isPaused ? '继续' : '暂停'}
      >
        {isPaused ? (
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
            <path d="M8 5v14l11-7z" />
          </svg>
        ) : (
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
            <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
          </svg>
        )}
      </button>
      
      {/* 设置按钮（占位） */}
      <button
        className={cn(
          'w-10 h-10 rounded-full flex items-center justify-center',
          'bg-slate-800/80 backdrop-blur-sm border border-slate-600',
          'text-white hover:bg-slate-700/80 transition-all duration-300'
        )}
        title="设置"
      >
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M19.14 12.94c.04-.31.06-.63.06-.94 0-.31-.02-.63-.06-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z" />
        </svg>
      </button>
    </div>
  );
}
