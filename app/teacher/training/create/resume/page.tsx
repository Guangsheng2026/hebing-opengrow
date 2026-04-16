'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle, Clock, AlertCircle, ArrowRight, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * 实训场景续生成任务监控页面
 *
 * 功能：
 * 1. 显示后台续生成任务的进度
 * 2. 任务完成后自动更新场景数据
 * 3. 提供重新生成失败工具的选项
 */

interface ToolProgress {
  id: string;
  title: string;
  status: 'pending' | 'generating' | 'success' | 'failed';
  error?: string;
}

export default function ResumeTrainingPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gradient-to-b from-cream-white to-cream-white/80 flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-morning-orange border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-warm-wood/60">加载中...</p>
        </div>
      </div>
    }>
      <ResumeTrainingContent />
    </Suspense>
  );
}

function ResumeTrainingContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  
  const jobId = searchParams.get('jobId') || '';
  const scenarioId = searchParams.get('scenarioId') || '';
  
  const [job, setJob] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  
  // 轮询任务状态
  useEffect(() => {
    if (!jobId) return;
    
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
          setCompleted(true);
        } else if (data.status === 'failed') {
          clearInterval(pollInterval);
          const errorMsg = data.error?.message || '任务执行失败';
          setError(errorMsg);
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
  
  const handleViewScenario = () => {
    if (scenarioId) {
      router.push(`/student/training/${scenarioId}`);
    }
  };
  
  const handleGoBack = () => {
    router.push('/teacher/training');
  };
  
  const handleRetry = () => {
    // 重新开始创建
    router.push('/teacher/training/create');
  };
  
  if (!jobId) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 text-destructive mx-auto mb-4" />
          <p className="text-muted-foreground">无效的任务ID</p>
        </div>
      </div>
    );
  }
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/50">
      {/* 头部 */}
      <div className="border-b border-border bg-card/50 backdrop-blur-sm">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <button
            onClick={handleGoBack}
            className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            返回列表
          </button>
          
          <h1 className="text-lg font-bold text-foreground">工具续生成</h1>
          
          <div className="w-20" />
        </div>
      </div>
      
      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* 主内容 */}
        <div className="space-y-6">
          {/* 说明卡片 */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-card border border-border rounded-2xl p-6"
          >
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-warning/10 flex items-center justify-center flex-shrink-0">
                <RefreshCw className="w-6 h-6 text-warning" />
              </div>
              <div className="flex-1">
                <h2 className="text-lg font-bold text-foreground mb-2">
                  后台续生成进行中
                </h2>
                <p className="text-sm text-muted-foreground">
                  系统正在后台继续生成之前失败的工具。生成完成后场景将自动更新，请稍候...
                </p>
              </div>
            </div>
          </motion.div>
          
          {/* 进度显示 */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-card border border-border rounded-2xl p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-medium text-muted-foreground mb-1">
                  生成进度
                </h3>
                {job && (
                  <p className="text-2xl font-bold text-primary">
                    {job.progress}%
                  </p>
                )}
              </div>
              
              {job && job.step && (
                <div className="flex items-center gap-2 px-3 py-1.5 bg-muted/50 rounded-full">
                  <Clock className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">
                    {job.step === 'generating_tools' && '生成工具中...'}
                    {job.step === 'persisting' && '保存数据中...'}
                    {job.step === 'completed' && '已完成'}
                  </span>
                </div>
              )}
            </div>
            
            {/* 进度条 */}
            {job && (
              <div className="relative h-2 bg-muted rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${job.progress || 0}%` }}
                  transition={{ duration: 0.5, ease: 'easeOut' }}
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-primary via-primary/80 to-primary/60 rounded-full"
                />
              </div>
            )}
            
            {job && job.message && (
              <p className="text-xs text-muted-foreground mt-3">
                {job.message}
              </p>
            )}
          </motion.div>
          
          {/* 完成状态 */}
          <AnimatePresence>
            {completed && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="bg-success/10 border border-success/20 rounded-2xl p-6"
              >
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-success/20 flex items-center justify-center flex-shrink-0">
                    <CheckCircle className="w-6 h-6 text-success" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-foreground mb-2">
                      续生成完成！
                    </h3>
                    <p className="text-sm text-muted-foreground mb-4">
                      所有工具已成功生成，场景已更新。您可以立即查看或继续创建新场景。
                    </p>
                    
                    <div className="flex gap-3">
                      <button
                        onClick={handleViewScenario}
                        className="flex items-center gap-2 px-4 py-2 bg-success text-success-foreground rounded-lg font-medium hover:bg-success/90 transition-colors"
                      >
                        立即查看
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      
                      <button
                        onClick={handleRetry}
                        className="px-4 py-2 border border-border text-foreground rounded-lg font-medium hover:bg-muted transition-colors"
                      >
                        创建新场景
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          
          {/* 错误状态 */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="bg-destructive/10 border border-destructive/20 rounded-2xl p-6"
              >
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-destructive/20 flex items-center justify-center flex-shrink-0">
                    <AlertCircle className="w-6 h-6 text-destructive" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-destructive mb-2">
                      续生成失败
                    </h3>
                    <p className="text-sm text-muted-foreground mb-4">
                      {error}
                    </p>
                    
                    <div className="flex gap-3">
                      <button
                        onClick={handleRetry}
                        className="flex items-center gap-2 px-4 py-2 bg-destructive text-destructive-foreground rounded-lg font-medium hover:bg-destructive/90 transition-colors"
                      >
                        <RefreshCw className="w-4 h-4" />
                        重新创建
                      </button>
                      
                      <button
                        onClick={handleGoBack}
                        className="px-4 py-2 border border-border text-foreground rounded-lg font-medium hover:bg-muted transition-colors"
                      >
                        返回列表
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
