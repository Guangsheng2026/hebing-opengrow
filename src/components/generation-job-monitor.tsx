'use client';

import { useState, useEffect, useCallback } from 'react';
import { Loader2, CheckCircle, XCircle, Clock, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';

interface JobStatus {
  id: string;
  job_type: string;
  entity_type: string;
  entity_id: string;
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled' | 'retrying';
  step: string;
  progress: number;
  message: string;
  error?: string;
  created_at: string;
  updated_at: string;
  started_at?: string;
  completed_at?: string;
}

interface GenerationJobMonitorProps {
  textbookId?: string;
  chapterId?: string;
  onJobComplete?: (job: JobStatus) => void;
  onJobFailed?: (job: JobStatus) => void;
  compact?: boolean;
}

const JOB_TYPE_LABELS: Record<string, string> = {
  textbook_full: '完整教材生成',
  textbook_outline: '大纲生成',
  chapter_content: '内容生成',
  chapter_images: '配图生成',
  chapter_exercises: '习题生成',
  chapter_graphs: '图谱生成',
  chapter_classroom: '互动课堂生成',
  resource_image: '图片生成',
  resource_audio: '音频生成',
  resource_video: '视频生成',
};

const STATUS_ICONS = {
  queued: Clock,
  running: Loader2,
  succeeded: CheckCircle,
  failed: XCircle,
  cancelled: XCircle,
  retrying: RefreshCw,
};

const STATUS_COLORS = {
  queued: 'text-gray-500 bg-gray-50',
  running: 'text-blue-600 bg-blue-50',
  succeeded: 'text-green-600 bg-green-50',
  failed: 'text-red-600 bg-red-50',
  cancelled: 'text-gray-600 bg-gray-50',
  retrying: 'text-yellow-600 bg-yellow-50',
};

export function GenerationJobMonitor({
  textbookId,
  chapterId,
  onJobComplete,
  onJobFailed,
  compact = false,
}: GenerationJobMonitorProps) {
  const [jobs, setJobs] = useState<JobStatus[]>([]);
  const [expanded, setExpanded] = useState(!compact);
  const [isPolling, setIsPolling] = useState(false);

  // 获取任务列表
  const fetchJobs = useCallback(async () => {
    if (!textbookId && !chapterId) return;
    
    try {
      const params = new URLSearchParams();
      if (textbookId) {
        params.set('entityType', 'textbook');
        params.set('entityId', textbookId);
      } else if (chapterId) {
        params.set('entityType', 'chapter');
        params.set('entityId', chapterId);
      }
      
      const response = await fetch(`/api/generation/jobs?${params}`);
      const data = await response.json();
      
      if (data.success && data.jobs) {
        setJobs(data.jobs);
        
        // 检查是否有完成的任务
        data.jobs.forEach((job: JobStatus) => {
          if (job.status === 'succeeded') {
            onJobComplete?.(job);
          } else if (job.status === 'failed') {
            onJobFailed?.(job);
          }
        });
      }
    } catch (error) {
      console.error('Failed to fetch jobs:', error);
    }
  }, [textbookId, chapterId, onJobComplete, onJobFailed]);

  // 轮询任务状态
  useEffect(() => {
    fetchJobs();
    
    // 检查是否有运行中的任务
    const hasRunningJobs = jobs.some(j => j.status === 'running' || j.status === 'queued');
    
    if (hasRunningJobs && !isPolling) {
      setIsPolling(true);
      const interval = setInterval(fetchJobs, 3000);
      return () => {
        clearInterval(interval);
        setIsPolling(false);
      };
    } else if (!hasRunningJobs) {
      setIsPolling(false);
    }
  }, [fetchJobs, jobs, isPolling]);

  // 重试任务
  const retryJob = async (jobId: string) => {
    try {
      const response = await fetch(`/api/generation/jobs/${jobId}/retry`, {
        method: 'POST',
      });
      const data = await response.json();
      
      if (data.success) {
        fetchJobs();
      }
    } catch (error) {
      console.error('Failed to retry job:', error);
    }
  };

  // 取消任务
  const cancelJob = async (jobId: string) => {
    try {
      const response = await fetch(`/api/generation/jobs/${jobId}/cancel`, {
        method: 'POST',
      });
      const data = await response.json();
      
      if (data.success) {
        fetchJobs();
      }
    } catch (error) {
      console.error('Failed to cancel job:', error);
    }
  };

  // 过滤活跃任务
  const activeJobs = jobs.filter(j => 
    j.status === 'running' || j.status === 'queued' || j.status === 'retrying'
  );
  const completedJobs = jobs.filter(j => 
    j.status === 'succeeded' || j.status === 'failed' || j.status === 'cancelled'
  );

  if (jobs.length === 0) {
    return null;
  }

  // 紧凑模式：只显示进度条
  if (compact && activeJobs.length > 0) {
    const job = activeJobs[0];
    const StatusIcon = STATUS_ICONS[job.status];
    
    return (
      <div className="flex items-center gap-2 text-sm">
        <StatusIcon className={cn(
          'w-4 h-4',
          job.status === 'running' && 'animate-spin'
        )} />
        <span className="text-muted-foreground">
          {JOB_TYPE_LABELS[job.job_type] || job.job_type}
        </span>
        <span className="text-muted-foreground">
          {job.progress}%
        </span>
        <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
          <div 
            className="h-full bg-blue-500 transition-all duration-300"
            style={{ width: `${job.progress}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-card border rounded-lg overflow-hidden">
      {/* 标题栏 */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/50 transition-colors"
      >
        <div className="flex items-center gap-2">
          {activeJobs.length > 0 && (
            <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
          )}
          <span className="font-medium">生成任务</span>
          {activeJobs.length > 0 && (
            <span className="text-sm text-muted-foreground">
              ({activeJobs.length} 个进行中)
            </span>
          )}
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="w-4 h-4 text-muted-foreground" />
        )}
      </button>

      {/* 任务列表 */}
      {expanded && (
        <div className="border-t divide-y">
          {/* 活跃任务 */}
          {activeJobs.map(job => (
            <JobItem
              key={job.id}
              job={job}
              onCancel={() => cancelJob(job.id)}
            />
          ))}
          
          {/* 已完成任务 */}
          {completedJobs.length > 0 && (
            <div className="bg-muted/30">
              <div className="px-4 py-2 text-sm text-muted-foreground">
                已完成 ({completedJobs.length})
              </div>
              {completedJobs.slice(0, 5).map(job => (
                <JobItem
                  key={job.id}
                  job={job}
                  onRetry={job.status === 'failed' ? () => retryJob(job.id) : undefined}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// 单个任务项
function JobItem({ 
  job, 
  onRetry, 
  onCancel 
}: { 
  job: JobStatus;
  onRetry?: () => void;
  onCancel?: () => void;
}) {
  const StatusIcon = STATUS_ICONS[job.status];
  
  return (
    <div className={cn(
      'px-4 py-3 flex items-start gap-3',
      job.status === 'running' && 'bg-blue-50/50'
    )}>
      <StatusIcon className={cn(
        'w-5 h-5 mt-0.5 shrink-0',
        STATUS_COLORS[job.status],
        job.status === 'running' && 'animate-spin'
      )} />
      
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm">
            {JOB_TYPE_LABELS[job.job_type] || job.job_type}
          </span>
          <span className={cn(
            'text-xs px-1.5 py-0.5 rounded',
            STATUS_COLORS[job.status]
          )}>
            {job.status === 'queued' ? '排队中' :
             job.status === 'running' ? '进行中' :
             job.status === 'succeeded' ? '完成' :
             job.status === 'failed' ? '失败' :
             job.status === 'cancelled' ? '已取消' :
             job.status === 'retrying' ? '重试中' : job.status}
          </span>
        </div>
        
        <p className="text-sm text-muted-foreground mt-1">
          {job.message}
        </p>
        
        {/* 进度条 */}
        {(job.status === 'running' || job.status === 'queued') && (
          <div className="mt-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
              <span>{job.step}</span>
              <span>{job.progress}%</span>
            </div>
            <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
              <div 
                className={cn(
                  'h-full transition-all duration-300',
                  job.status === 'running' ? 'bg-blue-500' : 'bg-gray-400'
                )}
                style={{ width: `${job.progress}%` }}
              />
            </div>
          </div>
        )}
        
        {/* 错误信息 */}
        {job.error && (
          <p className="text-xs text-red-600 mt-1 bg-red-50 px-2 py-1 rounded">
            {job.error}
          </p>
        )}
        
        {/* 操作按钮 */}
        <div className="flex items-center gap-2 mt-2">
          {job.status === 'failed' && onRetry && (
            <button
              onClick={onRetry}
              className="text-xs text-blue-600 hover:underline"
            >
              重试
            </button>
          )}
          {(job.status === 'queued' || job.status === 'running') && onCancel && (
            <button
              onClick={onCancel}
              className="text-xs text-red-600 hover:underline"
            >
              取消
            </button>
          )}
        </div>
      </div>
      
      {/* 时间 */}
      <span className="text-xs text-muted-foreground shrink-0">
        {formatTime(job.updated_at)}
      </span>
    </div>
  );
}

// 格式化时间
function formatTime(isoString: string): string {
  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  
  if (diffMins < 1) return '刚刚';
  if (diffMins < 60) return `${diffMins} 分钟前`;
  if (diffMins < 1440) return `${Math.floor(diffMins / 60)} 小时前`;
  return date.toLocaleDateString();
}

// 创建任务的 Hook
export function useGenerationJob() {
  const [currentJob, setCurrentJob] = useState<JobStatus | null>(null);
  const [isPolling, setIsPolling] = useState(false);

  // 创建任务
  const createJob = useCallback(async (params: {
    type: string;
    entityType: 'textbook' | 'chapter' | 'classroom';
    entityId: string;
    input?: Record<string, unknown>;
    dependsOn?: string[];
  }) => {
    try {
      const response = await fetch('/api/generation/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      
      const data = await response.json();
      
      if (data.success && data.job) {
        setCurrentJob(data.job);
        setIsPolling(true);
        return data.job;
      }
      
      throw new Error(data.error || '创建任务失败');
    } catch (error) {
      console.error('Failed to create job:', error);
      throw error;
    }
  }, []);

  // 轮询任务状态
  useEffect(() => {
    if (!isPolling || !currentJob) return;
    
    const pollJob = async () => {
      try {
        const response = await fetch(`/api/generation/jobs?id=${currentJob.id}`);
        const data = await response.json();
        
        if (data.success && data.job) {
          setCurrentJob(data.job);
          
          // 任务完成或失败，停止轮询
          if (data.job.status === 'succeeded' || 
              data.job.status === 'failed' || 
              data.job.status === 'cancelled') {
            setIsPolling(false);
          }
        }
      } catch (error) {
        console.error('Failed to poll job:', error);
      }
    };
    
    const interval = setInterval(pollJob, 3000);
    return () => clearInterval(interval);
  }, [isPolling, currentJob]);

  return {
    createJob,
    currentJob,
    isPolling,
  };
}
