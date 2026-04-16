'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/lib/textbook/UserContext';
import { motion } from 'motion/react';
import {
  GraduationCap,
  Sparkles,
  Loader2,
  Check,
  ArrowLeft,
  Wand2,
  Settings2,
  ChevronDown,
  ChevronUp,
  Clock,
  Target,
  Users,
  BookOpen,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { KnowledgeOption } from '@/components/knowledge-option';
import TrainingTaskProgress from '@/components/training-task-progress';

/**
 * 实训场景创作页面（使用异步任务）
 * 
 * 用户只需输入需求描述，AI 自动推理并生成完整场景
 * 采用异步任务机制，避免长时间阻塞
 */

type Difficulty = 'easy' | 'medium' | 'hard';

export default function TrainingCreatePage() {
  const router = useRouter();
  const { user } = useUser();
  
  // 表单状态
  const [prompt, setPrompt] = useState('');
  
  // ⭐ PTC 模式切换（默认开启）
  const [usePTCMode, setUsePTCMode] = useState(true);
  
  // 高级设置（可选）
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [duration, setDuration] = useState(30);
  
  // 知识库选项
  const [knowledgeEnabled, setKnowledgeEnabled] = useState(false);
  const [selectedBooks, setSelectedBooks] = useState<string[]>([]);
  
  // 任务状态
  const [isCreating, setIsCreating] = useState(false);
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const [createdScenario, setCreatedScenario] = useState<any>(null);
  // ⭐ 图片生成状态：场景创建完成后，图片仍在后台生成
  const [imagesReady, setImagesReady] = useState(false);
  const [checkingImages, setCheckingImages] = useState(false);
  
  /**
   * 开始创作
   */
  const handleCreate = async () => {
    if (!prompt.trim()) {
      alert('请描述你想要的实训场景');
      return;
    }
    
    setIsCreating(true);
    setCurrentJobId(null);
    setCreatedScenario(null);
    
    try {
      // ⭐ PTC 模式：使用 PTC-Agent API
      if (usePTCMode) {
        const response = await fetch('/api/training/ptc', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userInput: prompt,
            userRole: '学员',
            difficulty,
            taskCount: 4,
            userId: user?.id,
          }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          if (response.status === 409 && errorData.runningJob) {
            setCurrentJobId(errorData.runningJob.id);
            return;
          }
          throw new Error(errorData.error || '创建失败');
        }

        const data = await response.json();
        if (data.jobId) {
          setCurrentJobId(data.jobId);
        }
        return;
      }

      // 旧模式：使用 jobs API
      const response = await fetch('/api/training/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: prompt,
          scenarioType: 'custom',
          scenarioTypeDescription: prompt,
          userRole: '学员',
          difficulty,
          learningObjectives: [],
          duration,
          userId: user?.id,
          nickname: user?.nickname,
          // 知识库参数
          use_knowledge: knowledgeEnabled,
          book_ids: selectedBooks,
        }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        
        // 409: 已有任务正在运行 → 自动切换到该任务的进度追踪
        if (response.status === 409 && errorData.runningJob) {
          setCurrentJobId(errorData.runningJob.id);
          return; // 不抛出错误，保持 isCreating=true 显示进度
        }
        
        throw new Error(errorData.error || '创建任务失败');
      }
      
      // ⭐ 读取 JSON 响应获取 jobId
      const data = await response.json();
      const jobId = data.jobId;
      
      if (!jobId) {
        throw new Error('无法获取任务 ID');
      }
      
      // 保存任务 ID
      setCurrentJobId(jobId);

    } catch (error: any) {
      console.error('创建任务失败:', error);
      alert(error.message || '创建任务失败，请重试');
      setIsCreating(false);
    }
  };
  
  /**
   * 任务完成回调
   */
  const handleTaskComplete = (result: any) => {
    console.log('任务完成:', result);
    setCreatedScenario(result.scenario);
    setIsCreating(false);
    // ⭐ 开始检查图片是否就绪
    checkImagesReady(result.scenario?.id);
  };

  /**
   * ⭐ 检查场景图片是否生成完成
   * 图片是后台异步生成的，需要轮询检查
   */
  const checkImagesReady = async (scenarioId: string) => {
    if (!scenarioId) return;
    setCheckingImages(true);
    
    let attempts = 0;
    const maxAttempts = 30; // 最多检查30次（约90秒）
    
    const check = async () => {
      try {
        const response = await fetch(`/api/training/scenario/${scenarioId}`);
        if (!response.ok) return;
        const data = await response.json();
        
        const characters = data.scenario?.characters || [];
        const hasPlaceholderPortrait = characters.some(
          (c: any) => !c.portrait?.imageUrl || c.portrait?.imageUrl?.includes('placeholder')
        );
        
        if (!hasPlaceholderPortrait || attempts >= maxAttempts) {
          // 图片已就绪或超时
          setImagesReady(true);
          setCheckingImages(false);
          // 更新场景数据（可能包含新生成的图片URL）
          setCreatedScenario(data.scenario || createdScenario);
          return;
        }
        
        attempts++;
        setTimeout(check, 3000);
      } catch {
        attempts++;
        if (attempts >= maxAttempts) {
          setImagesReady(true); // 超时也允许进入
          setCheckingImages(false);
          return;
        }
        setTimeout(check, 3000);
      }
    };
    
    // 延迟5秒后开始检查（给图片生成一些时间）
    setTimeout(check, 5000);
  };
  
  /**
   * 任务错误回调
   */
  const handleTaskError = (error: string) => {
    console.error('任务失败:', error);
    
    try {
      // 尝试解析错误信息
      const errorObj = JSON.parse(error);
      
      // 检查是否是工具生成失败，并且有续生成任务
      if (errorObj.code === 'TOOL_GENERATION_FAILED_WITH_RESUME' && errorObj.details?.resumeJobId) {
        // 显示友好的错误信息
        const failedTools = errorObj.details.failedTools || [];
        const resumeJobId = errorObj.details.resumeJobId;
        
        // 跳转到续生成任务监控页面
        router.push(`/teacher/training/create/resume?jobId=${resumeJobId}&scenarioId=${createdScenario?.id || ''}`);
        return;
      }
    } catch (e) {
      // 不是 JSON 格式，直接显示错误
    }
    
    alert(`任务失败: ${error}`);
    setIsCreating(false);
    setCurrentJobId(null);
  };
  
  /**
   * 取消任务
   */
  const handleCancelTask = () => {
    setIsCreating(false);
    setCurrentJobId(null);
    setCreatedScenario(null);
    setImagesReady(false);
    setCheckingImages(false);
  };
  
  /**
   * 跳转到生成的场景
   */
  const handleViewScenario = () => {
    if (createdScenario?.id) {
      router.push(`/student/training/${createdScenario.id}`);
    }
  };
  
  /**
   * 返回列表
   */
  const handleBack = () => {
    router.back();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/50">
      {/* 头部 */}
      <div className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <button
            onClick={handleBack}
            className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            返回
          </button>
          
          <h1 className="text-lg font-bold text-foreground">创建实训场景</h1>
          
          <div className="w-20" /> {/* 占位，保持居中 */}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* 左侧：输入表单 */}
          <div className="space-y-6">
            {/* 标题 */}
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary to-primary/80 flex items-center justify-center">
                  <Wand2 className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-foreground">AI 实训创作</h2>
                  <p className="text-sm text-muted-foreground">
                    描述需求，AI 自动生成完整实训场景
                  </p>
                </div>
              </div>
            </div>

            {/* 需求输入 */}
            <div className="space-y-3">
              <label className="text-sm font-medium text-foreground">
                描述你想要的实训场景 <span className="text-destructive">*</span>
              </label>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="例如：创建一个电商客服处理产品质量投诉的实训场景，学生扮演客服主管，需要安抚愤怒的客户并解决问题..."
                className={cn(
                  "w-full min-h-[150px] p-4 bg-card border border-border rounded-xl",
                  "text-sm text-foreground placeholder:text-muted-foreground/50",
                  "focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary",
                  "resize-none transition-all"
                )}
                rows={5}
              />
              <p className="text-xs text-muted-foreground">
                提示：描述场景背景、学生角色、需要完成的核心任务等，越详细效果越好
              </p>
            </div>

            {/* ⭐ PTC 模式切换 */}
            <div className="flex items-center justify-between p-3 bg-card border border-border rounded-xl">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-[var(--morning-orange)]" />
                <div>
                  <span className="text-sm font-medium text-foreground">PTC 智能体模式</span>
                  <p className="text-xs text-muted-foreground">
                    强制三图生成、材料NPC绑定、量化过关判分
                  </p>
                </div>
              </div>
              <button
                onClick={() => setUsePTCMode(!usePTCMode)}
                className={cn(
                  "relative inline-flex h-6 w-11 items-center rounded-full transition-colors",
                  usePTCMode ? "bg-[var(--morning-orange)]" : "bg-muted"
                )}
              >
                <span
                  className={cn(
                    "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                    usePTCMode ? "translate-x-6" : "translate-x-1"
                  )}
                />
              </button>
            </div>

            {/* 高级设置 */}
            <div className="space-y-4">
              <button
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                <Settings2 className="w-4 h-4" />
                高级设置
                {showAdvanced ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              {showAdvanced && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="space-y-4 p-4 bg-muted/30 border border-border rounded-xl"
                >
                  {/* 难度 */}
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-muted-foreground">难度等级</label>
                    <div className="flex gap-2">
                      {(['easy', 'medium', 'hard'] as Difficulty[]).map((level) => (
                        <button
                          key={level}
                          onClick={() => setDifficulty(level)}
                          className={cn(
                            'flex-1 py-2 px-3 text-xs font-medium rounded-lg transition-all',
                            difficulty === level
                              ? 'bg-primary text-white'
                              : 'bg-card border border-border text-muted-foreground hover:border-primary/30'
                          )}
                        >
                          {level === 'easy' && '简单'}
                          {level === 'medium' && '中等'}
                          {level === 'hard' && '困难'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 时长 */}
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-muted-foreground">
                      预计时长：{duration} 分钟
                    </label>
                    <input
                      type="range"
                      min={10}
                      max={60}
                      step={5}
                      value={duration}
                      onChange={(e) => setDuration(parseInt(e.target.value))}
                      className="w-full"
                    />
                  </div>

                  {/* 知识库选项 */}
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-muted-foreground">
                      使用知识库
                    </label>
                    <KnowledgeOption
                      enabled={knowledgeEnabled}
                      onToggle={setKnowledgeEnabled}
                      selectedBooks={selectedBooks}
                      onBookSelect={setSelectedBooks}
                      userId={user?.id || ''}
                    />
                  </div>
                </motion.div>
              )}
            </div>

            {/* 创建按钮 */}
            <button
              onClick={handleCreate}
              disabled={!prompt.trim() || isCreating}
              className={cn(
                'w-full py-3.5 px-6 rounded-xl font-medium transition-all',
                'bg-gradient-to-r from-primary to-primary/80 text-white',
                'hover:shadow-lg hover:shadow-primary/25',
                'disabled:opacity-50 disabled:cursor-not-allowed',
                'flex items-center justify-center gap-2'
              )}
            >
              {isCreating ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  {usePTCMode ? 'PTC 智能体生成中...' : '创建中...'}
                </>
              ) : (
                <>
                  {usePTCMode ? <Zap className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
                  {usePTCMode ? 'PTC 智能体创作' : '开始创作'}
                </>
              )}
            </button>
          </div>

          {/* 右侧：任务进度或结果 */}
          <div className="space-y-6">
            {isCreating && currentJobId && (
              <TrainingTaskProgress
                jobId={currentJobId}
                onComplete={handleTaskComplete}
                onError={handleTaskError}
                onCancel={handleCancelTask}
              />
            )}

            {createdScenario && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-card border border-border rounded-2xl p-6 space-y-6"
              >
                {/* 成功图标 */}
                <div className="flex items-center justify-center">
                  <div className="w-16 h-16 rounded-full bg-success/10 flex items-center justify-center">
                    <Check className="w-8 h-8 text-success" />
                  </div>
                </div>

                {/* 标题 */}
                <div className="text-center space-y-2">
                  <h3 className="text-xl font-bold text-foreground">场景创建成功！</h3>
                  <p className="text-sm text-muted-foreground">
                    {createdScenario.title}
                  </p>
                </div>

                {/* 统计信息 */}
                <div className="grid grid-cols-3 gap-4">
                  <div className="text-center p-3 bg-muted/30 rounded-xl">
                    <div className="text-2xl font-bold text-primary">
                      {createdScenario.characters?.length || 0}
                    </div>
                    <div className="text-xs text-muted-foreground">角色</div>
                  </div>
                  <div className="text-center p-3 bg-muted/30 rounded-xl">
                    <div className="text-2xl font-bold text-primary">
                      {createdScenario.tasks?.length || 0}
                    </div>
                    <div className="text-xs text-muted-foreground">任务</div>
                  </div>
                  <div className="text-center p-3 bg-muted/30 rounded-xl">
                    <div className="text-2xl font-bold text-primary">
                      {createdScenario.tools?.length || 0}
                    </div>
                    <div className="text-xs text-muted-foreground">工具</div>
                  </div>
                </div>

                {/* 操作按钮 */}
                <div className="space-y-2">
                  <button
                    onClick={handleViewScenario}
                    disabled={!imagesReady}
                    className={cn(
                      "w-full py-3 px-6 rounded-xl font-medium transition-all",
                      imagesReady
                        ? "bg-primary text-white hover:shadow-lg hover:shadow-primary/25"
                        : "bg-muted text-muted-foreground cursor-not-allowed"
                    )}
                  >
                    {checkingImages ? (
                      <span className="flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        图片生成中...
                      </span>
                    ) : imagesReady ? (
                      '进入实训'
                    ) : (
                      '准备中...'
                    )}
                  </button>
                  <button
                    onClick={() => {
                      setCreatedScenario(null);
                      setIsCreating(false);
                      setCurrentJobId(null);
                      setImagesReady(false);
                      setCheckingImages(false);
                    }}
                    className="w-full py-3 px-6 rounded-xl font-medium transition-all border border-border text-foreground hover:bg-muted"
                  >
                    再创建一个
                  </button>
                </div>
              </motion.div>
            )}

            {/* 说明卡片 */}
            {!isCreating && !createdScenario && (
              <div className="bg-muted/30 border border-border rounded-2xl p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <GraduationCap className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h4 className="font-medium text-foreground">AI 会自动生成</h4>
                    <p className="text-xs text-muted-foreground">基于你的描述，创建完整的实训场景</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Check className="w-4 h-4 text-success" />
                    场景背景
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Check className="w-4 h-4 text-success" />
                    NPC 角色
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Check className="w-4 h-4 text-success" />
                    学习任务
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Check className="w-4 h-4 text-success" />
                    互动工具
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Check className="w-4 h-4 text-success" />
                    智能评价
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Check className="w-4 h-4 text-success" />
                    角色立绘
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
