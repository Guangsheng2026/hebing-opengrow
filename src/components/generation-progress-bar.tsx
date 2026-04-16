'use client';

import { Loader2, CheckCircle, Image as ImageIcon, FileQuestion, FileText } from 'lucide-react';
import { cn } from '@/lib/utils';

interface GenerationProgressProps {
  phase: 'idle' | 'content' | 'images' | 'exercises' | 'complete';
  progress?: {
    phase: string;
    progress: number;
    message: string;
  };
  imageProgress?: {
    current: number;
    total: number;
  };
  compact?: boolean;
}

const PHASE_CONFIG = {
  idle: { icon: FileText, label: '等待生成', color: 'gray' },
  content: { icon: FileText, label: '内容生成', color: 'blue' },
  images: { icon: ImageIcon, label: '配图生成', color: 'amber' },
  exercises: { icon: FileQuestion, label: '习题生成', color: 'green' },
  complete: { icon: CheckCircle, label: '生成完成', color: 'green' },
};

export function GenerationProgressBar({ 
  phase, 
  progress,
  imageProgress,
  compact = false 
}: GenerationProgressProps) {
  if (phase === 'idle') return null;

  const config = PHASE_CONFIG[phase];
  const Icon = config.icon;
  const progressValue = progress?.progress || 0;
  const message = progress?.message || `${config.label}中...`;

  if (compact) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 bg-white/90 backdrop-blur-sm border border-gray-200 rounded-lg shadow-sm">
        {phase === 'complete' ? (
          <CheckCircle className="w-4 h-4 text-green-500" />
        ) : (
          <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
        )}
        <span className="text-sm text-gray-700">{message}</span>
        {phase !== 'complete' && (
          <div className="w-20 h-1.5 bg-gray-200 rounded-full overflow-hidden">
            <div 
              className={cn(
                'h-full transition-all duration-300',
                phase === 'content' && 'bg-blue-500',
                phase === 'images' && 'bg-amber-500',
                phase === 'exercises' && 'bg-green-500'
              )}
              style={{ width: `${progressValue}%` }}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="p-4 bg-gradient-to-r from-gray-50 to-white border border-gray-200 rounded-xl shadow-sm">
      {/* 阶段指示器 */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {phase === 'complete' ? (
            <CheckCircle className="w-5 h-5 text-green-500" />
          ) : (
            <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
          )}
          <span className="font-medium text-gray-800">{config.label}</span>
        </div>
        <span className="text-sm text-gray-500">{progressValue}%</span>
      </div>

      {/* 进度条 */}
      <div className="h-2 bg-gray-200 rounded-full overflow-hidden mb-3">
        <div 
          className={cn(
            'h-full transition-all duration-300',
            phase === 'content' && 'bg-gradient-to-r from-blue-400 to-blue-500',
            phase === 'images' && 'bg-gradient-to-r from-amber-400 to-amber-500',
            phase === 'exercises' && 'bg-gradient-to-r from-green-400 to-green-500',
            phase === 'complete' && 'bg-gradient-to-r from-green-400 to-green-500'
          )}
          style={{ width: `${progressValue}%` }}
        />
      </div>

      {/* 消息 */}
      <p className="text-sm text-gray-600">{message}</p>

      {/* 图片生成细分进度 */}
      {phase === 'images' && imageProgress && (
        <div className="mt-2 flex items-center gap-2 text-xs text-amber-600">
          <ImageIcon className="w-3.5 h-3.5" />
          <span>正在生成第 {imageProgress.current}/{imageProgress.total} 张配图</span>
        </div>
      )}

      {/* 阶段步骤指示 */}
      <div className="mt-4 flex items-center justify-between">
        <PhaseStep 
          label="内容" 
          status={phase === 'content' ? 'active' : ['images', 'exercises', 'complete'].includes(phase) ? 'done' : 'pending'} 
        />
        <div className="flex-1 h-0.5 bg-gray-200 mx-1">
          {['images', 'exercises', 'complete'].includes(phase) && (
            <div className="h-full bg-blue-500 w-full" />
          )}
        </div>
        <PhaseStep 
          label="配图" 
          status={phase === 'images' ? 'active' : ['exercises', 'complete'].includes(phase) ? 'done' : 'pending'} 
        />
        <div className="flex-1 h-0.5 bg-gray-200 mx-1">
          {['exercises', 'complete'].includes(phase) && (
            <div className="h-full bg-amber-500 w-full" />
          )}
        </div>
        <PhaseStep 
          label="习题" 
          status={phase === 'exercises' ? 'active' : phase === 'complete' ? 'done' : 'pending'} 
        />
      </div>
    </div>
  );
}

function PhaseStep({ label, status }: { label: string; status: 'pending' | 'active' | 'done' }) {
  return (
    <div className={cn(
      'flex items-center gap-1 text-xs font-medium',
      status === 'pending' && 'text-gray-400',
      status === 'active' && 'text-blue-600',
      status === 'done' && 'text-green-600'
    )}>
      {status === 'done' && <CheckCircle className="w-3 h-3" />}
      {status === 'active' && <Loader2 className="w-3 h-3 animate-spin" />}
      <span>{label}</span>
    </div>
  );
}
