'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { TrainingScene } from '@/components/training';
import { EvaluationFeedback } from '@/components/training/evaluation-feedback';
import { CapabilityEvaluationFeedback } from '@/components/training/capability-evaluation-feedback';
import { ScenarioComplete } from '@/components/training/scenario-complete';
import { IntroductionPlayer } from '@/components/training/introduction-player';
import { MentorAssistant } from '@/components/training/mentor-assistant';
import { MainScreenRenderer, MainScreenContent } from '@/components/training/main-screen-renderer';
import { HTMLRenderContainer } from '@/components/training/html-render-container';
import { StructuredToolRenderer } from '@/components/training/structured-tool-renderer';
import TaskResultDialog from '@/components/training/task-result-dialog';
import { useAuth } from '@/lib/hooks/use-auth';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';
import { 
  TrainingScenario, 
  TrainingTool,
  DialogueMessage, 
  DialogueState,
  ChoiceOption 
} from '@/lib/training/types';
import type { CapabilityEvaluationReport } from '@/lib/capability-model/types';
import { PTCMaterialsContainer } from '@/components/training/ptc-materials-container';
import { PTCFloatingPanel } from '@/components/training/ptc-floating-panel';
import { PTCTaskPanel } from '@/components/training/ptc-task-panel';
import { PTCScoringDisplay } from '@/components/training/ptc-scoring-display';
import type { PTC_ValidatedScene, PTC_RuntimeConfig } from '@/lib/training/ptc/ptc-types';

/**
 * 任务评估结果
 */
interface TaskEvaluationResult {
  taskId: string;
  isCompleted: boolean;
  isPassed?: boolean;
  score: number;
  feedback: string;
  strengths?: string[];
  improvements?: string[];
  dimensionScores?: Record<string, number>;
}

/**
 * 实训页面
 * 
 * MVP 阶段：展示一个完整的实训场景，验证核心交互流程
 */

export default function TrainingPage() {
  const params = useParams();
  const router = useRouter();
  const { user, logout } = useAuth();
  const scenarioId = params.id as string;
  
  // 场景数据
  const [scenario, setScenario] = useState<TrainingScenario | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  
  // 对话历史
  const [dialogues, setDialogues] = useState<DialogueMessage[]>([]);
  const dialoguesRef = useRef<DialogueMessage[]>([]);  // 用于在回调中获取最新对话
  
  // ⭐⭐ 工具操作暂存区：学生操作工具时只记录，不触发 NPC；学生主动发言时附带
  const pendingToolOpsRef = useRef<Array<{ operation: string; result: any; timestamp: number }>>([]);
  
  // 同步 ref
  useEffect(() => {
    dialoguesRef.current = dialogues;
  }, [dialogues]);
  
  // 加载状态
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // 当前对话状态
  const [dialogueState, setDialogueState] = useState<DialogueState>({
    currentSpeakerId: null,
    isPlaying: false,
    isGenerating: false,
    waitingForInput: false,
    inputType: 'none',
  });
  
  // 当前任务的选择选项
  const [currentChoices, setCurrentChoices] = useState<ChoiceOption[]>([]);
  
  // 是否已经完成初始选择（用于区分初始对话和后续对话）
  const [hasCompletedInitialChoice, setHasCompletedInitialChoice] = useState(false);
  
  // ⭐ 任务评估结果
  const [taskEvaluation, setTaskEvaluation] = useState<TaskEvaluationResult | null>(null);
  const [showEvaluation, setShowEvaluation] = useState(false);
  
  // ⭐⭐ 简化任务结果状态（对齐PBL）
  const [taskResult, setTaskResult] = useState<{
    completed: boolean;
    failed: boolean;
    reason: string;
    behaviorType?: 'professional' | 'learning' | 'casual' | 'passive' | 'disruptive' | 'avoidant';
  } | null>(null);
  const [showTaskResult, setShowTaskResult] = useState(false);
  const [attemptCount, setAttemptCount] = useState(0);
  const [maxAttempts] = useState(15); // 最大尝试次数（对齐PBL）
  
  // ⭐ 能力评估报告
  const [capabilityReport, setCapabilityReport] = useState<CapabilityEvaluationReport | null>(null);
  const [useCapabilityEvaluation, setUseCapabilityEvaluation] = useState(true); // 是否使用能力评估
  
  // ⭐ 所有任务的评估历史
  const [evaluationHistory, setEvaluationHistory] = useState<TaskEvaluationResult[]>([]);
  
  // ⭐ 实训完成状态
  const [isScenarioCompleted, setIsScenarioCompleted] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  
  // ⭐ 开场介绍状态
  const [showIntroduction, setShowIntroduction] = useState(false);
  // ⭐ 介绍是否已最小化（收起后可重新打开）
  const [introductionMinimized, setIntroductionMinimized] = useState(false);
  
  // ⭐ 动作系统状态
  const [pendingActions, setPendingActions] = useState<Array<{ type: string; name?: string; params?: any }>>([]);
  const [activeToolId, setActiveToolId] = useState<string | null>(null);
  const [toolData, setToolData] = useState<any>(null);
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [toolLoading, setToolLoading] = useState(false);  // ⭐ 工具加载状态
  
  // ⭐ 主屏渲染状态（导师助手的 HTML/白板内容）
  const [mainScreenContent, setMainScreenContent] = useState<MainScreenContent | null>(null);

  // ⭐⭐ PTC-Agent 状态
  const [ptcScene, setPtcScene] = useState<PTC_ValidatedScene | null>(null);
  const [ptcRuntime, setPtcRuntime] = useState<PTC_RuntimeConfig | null>(null);
  const [unlockedMaterialIds, setUnlockedMaterialIds] = useState<string[]>([]);

  // 是否为 PTC 场景
  const isPtcScenario = !!(scenario?.ptcData?.validatedScene);

  // 从 scenario.ptcData 初始化 PTC 状态
  useEffect(() => {
    if (scenario?.ptcData) {
      try {
        const vs = typeof scenario.ptcData.validatedScene === 'string' 
          ? JSON.parse(scenario.ptcData.validatedScene) 
          : scenario.ptcData.validatedScene;
        const rc = typeof scenario.ptcData.runtimeConfig === 'string'
          ? JSON.parse(scenario.ptcData.runtimeConfig)
          : scenario.ptcData.runtimeConfig;
        setPtcScene(vs as PTC_ValidatedScene);
        setPtcRuntime(rc as PTC_RuntimeConfig);
        setUnlockedMaterialIds(scenario.ptcData.unlockedMaterialIds || 
          (vs as PTC_ValidatedScene).materials?.filter(m => m.layer === 'basic').map(m => m.id) || []);
      } catch (e) {
        console.error('[PTC] 解析 ptcData 失败', e);
      }
    }
  }, [scenario?.ptcData]);

  // ========================================
  // 工具内容动态生成
  // ========================================
  
  useEffect(() => {
    // 当 activeToolId 变化时，检查工具内容是否为空，为空则动态生成
    if (!activeToolId || !scenario) return;
    
    const tool = scenario.tools?.find(t => t.id === activeToolId);
    if (!tool) return;
    
    // 如果工具已有内容，不需要生成
    if (tool.content?.html) return;
    
    // 动态生成工具内容
    const generateToolContent = async () => {
      setToolLoading(true);
      try {
        const response = await fetch('/api/training/tools/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            toolOutline: {
              id: tool.id,
              capability: tool.capability,
              title: tool.title,
              description: tool.description,
              triggerCondition: tool.triggerCondition,
              renderHint: tool.renderHint,
            },
            scenarioContext: {
              title: scenario.title,
              description: scenario.description,
              topic: (scenario as any).topic || '',
              userRole: (scenario as any).userRole || '学员',
              characters: scenario.characters,
              tasks: scenario.tasks,
              currentTaskIndex: scenario.currentTaskIndex,
            },
          }),
        });
        
        const data = await response.json();
        
        if (data.success && data.tool?.content) {
          // 更新 scenario 中的工具内容
          setScenario(prev => {
            if (!prev) return prev;
            return {
              ...prev,
              tools: prev.tools?.map(t => 
                t.id === activeToolId 
                  ? { ...t, content: data.tool.content }
                  : t
              ),
            };
          });
          console.log('[工具内容生成成功]', tool.title);
        } else {
          console.error('[工具内容生成失败]', data.error);
        }
      } catch (err) {
        console.error('[工具内容生成错误]', err);
      } finally {
        setToolLoading(false);
      }
    };
    
    generateToolContent();
  }, [activeToolId, scenario?.id]);  // 只在 activeToolId 或 scenario.id 变化时触发

  // ========================================
  // 自动保存会话
  // ========================================
  
  useEffect(() => {
    // 当对话变化时自动保存
    if (sessionId && dialogues.length > 0) {
      saveSession();
    }
  }, [dialogues, sessionId]);
  
  /**
   * 保存会话到数据库
   */
  const saveSession = useCallback(async () => {
    if (!sessionId) return;
    
    try {
      await fetch('/api/training/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          updates: {
            dialogues: dialogues.slice(-100), // 只保存最近100条
            current_task_index: scenario?.currentTaskIndex || 0,
          },
        }),
      });
    } catch (err) {
      console.error('保存会话失败:', err);
    }
  }, [sessionId, dialogues, scenario?.currentTaskIndex]);
  
  /**
   * ⭐ 保存评估结果到数据库
   */
  const saveEvaluation = useCallback(async (evaluation: TaskEvaluationResult) => {
    if (!sessionId || !scenarioId) return;
    
    try {
      await fetch('/api/training/evaluation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          scenarioId,
          taskId: evaluation.taskId,
          isCompleted: evaluation.isCompleted,
          score: evaluation.score,
          feedback: evaluation.feedback,
          strengths: evaluation.strengths,
          improvements: evaluation.improvements,
          dimensionScores: evaluation.dimensionScores,
        }),
      });
      console.log('[评估结果已保存]', evaluation.taskId);
    } catch (err) {
      console.error('保存评估结果失败:', err);
    }
  }, [sessionId, scenarioId]);
  
  /**
   * ⭐ 保存实训完成状态
   */
  const saveScenarioCompletion = useCallback(async (score: number) => {
    if (!sessionId || !scenarioId) return;
    
    try {
      await fetch('/api/training/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          scenarioId,
          updates: {
            status: 'completed',
            final_score: score,
            completed_at: new Date().toISOString(),
          },
        }),
      });
      console.log('[实训完成状态已保存]', score);
    } catch (err) {
      console.error('保存完成状态失败:', err);
    }
  }, [sessionId, scenarioId]);
  
  /**
   * ⭐ 获取能力评估报告
   */
  const fetchCapabilityEvaluation = useCallback(async (): Promise<CapabilityEvaluationReport | null> => {
    if (!sessionId || !scenarioId || !scenario) return null;
    
    try {
      const response = await fetch('/api/training/capability-evaluation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenarioId,
          sessionId,
          studentId: sessionId, // 使用 sessionId 作为临时 studentId
          taskId: scenario.tasks[scenario.currentTaskIndex]?.id,
          evaluationType: 'task',
          dialogues: dialoguesRef.current,
        }),
      });
      
      const data = await response.json();
      
      if (data.success && data.report) {
        console.log('[能力评估报告获取成功]', data.evaluationId);
        setCapabilityReport(data.report);
        return data.report;
      } else {
        console.warn('[能力评估失败]', data.error);
        return null;
      }
    } catch (err) {
      console.error('获取能力评估失败:', err);
      return null;
    }
  }, [sessionId, scenarioId, scenario]);
  
  /**
   * ⭐ 关闭评估反馈，继续当前任务
   */
  // ============================================================
  // ⭐⭐ 简化任务处理函数（对齐PBL）
  // ============================================================
  
  /**
   * 进入下一阶段（任务完成后）
   */
  const handleGoToNextTask = useCallback(() => {
    setShowTaskResult(false);
    setTaskResult(null);
    
    if (!scenario) return;
    
    const nextTaskIndex = scenario.currentTaskIndex + 1;
    const isLastTask = nextTaskIndex >= scenario.tasks.length;
    
    console.log('[handleGoToNextTask]', { nextTaskIndex, isLastTask, totalTasks: scenario.tasks.length });
    
    if (isLastTask) {
      // ⭐ 所有任务完成 - 触发能力评估并生成报告
      setIsScenarioCompleted(true);
      setFinalScore(0);  // 分数由能力评估系统计算
      saveScenarioCompletion(0);
      
      // ⭐⭐ 触发能力评估（生成教学报告）
      generateCapabilityEvaluation();
    } else {
      // 更新场景状态，进入下一任务
      setScenario(prev => prev ? {
        ...prev,
        currentTaskIndex: nextTaskIndex,
        tasks: prev.tasks.map((task, idx) => ({
          ...task,
          status: idx < nextTaskIndex ? 'completed' as const :
                  idx === nextTaskIndex ? 'available' as const : 'locked' as const
        }))
      } : null);
      
      // 重置尝试次数
      setAttemptCount(0);
    }
  }, [scenario, taskResult]);
  
  /**
   * ⭐⭐ 生成能力评估报告（实训完成时调用）
   */
  const generateCapabilityEvaluation = useCallback(async () => {
    if (!sessionId || !scenarioId || !scenario) {
      console.warn('[能力评估] 缺少必要参数');
      return;
    }
    
    // 使用真实的用户 ID
    const studentId = user?.id || 'anonymous';
    
    try {
      console.log('[能力评估] 开始生成评估报告...', {
        sessionId,
        scenarioId,
        studentId,
        dialogueCount: dialogues.length,
      });
      
      const response = await fetch('/api/training/capability-evaluation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenarioId,
          sessionId,
          studentId,  // 使用真实用户 ID
          evaluationType: 'final',
          dialogues,  // 传递所有对话历史
        }),
      });
      
      const result = await response.json();
      
      if (result.success && result.report) {
        console.log('[能力评估] 评估报告生成成功', result.report);
        
        // ⭐ 将 CapabilityEvaluationReport 转换为 TaskEvaluation 格式
        const report = result.report;
        const taskEvaluation: TaskEvaluationResult = {
          taskId: report.taskId || 'final',
          isCompleted: report.passed,
          isPassed: report.passed,
          score: report.overallScore,
          feedback: report.summary,
          strengths: report.strengths,
          improvements: report.improvements,
          dimensionScores: report.capabilityDetails?.reduce((acc: Record<string, number>, d: any) => {
            acc[d.dimensionId] = d.score;
            return acc;
          }, {}) || {},
        };
        
        // 更新页面显示的评估报告
        setEvaluationHistory(prev => [...prev, taskEvaluation]);
        
        // 更新最终分数
        setFinalScore(report.overallScore);
        
        // ⭐⭐ 显示评估报告弹窗
        setShowEvaluation(true);
      } else {
        // ⭐ 评估失败时，基于对话内容生成本地评估（不造假，但给出合理推断）
        console.warn('[能力评估] 评估报告生成失败，使用本地推断', result.error);
        
        const localEval = generateLocalEvaluation(dialogues, scenario);
        setEvaluationHistory(prev => [...prev, localEval]);
        setFinalScore(localEval.score);
      }
    } catch (err) {
      console.error('[能力评估] 请求失败，使用本地推断', err);
      
      const localEval = generateLocalEvaluation(dialogues, scenario);
      setEvaluationHistory(prev => [...prev, localEval]);
      setFinalScore(localEval.score);
    }
  }, [sessionId, scenarioId, scenario, dialogues]);
  
  /**
   * ⭐ 本地评估推断（AI 评估不可用时的降级方案）
   * 基于对话内容进行合理推断，不造假数据
   */
  function generateLocalEvaluation(
    allDialogues: DialogueMessage[],
    scenario: TrainingScenario | null
  ): TaskEvaluationResult {
    const studentDialogues = allDialogues.filter(d => d.speakerId === 'student');
    const totalChars = studentDialogues.reduce((sum, d) => sum + d.content.length, 0);
    const avgLength = studentDialogues.length > 0 ? totalChars / studentDialogues.length : 0;
    
    // 基础分数计算（合理推断）
    let score = 35; // 有参与就有基础分
    
    if (studentDialogues.length >= 8) score += 15;
    else if (studentDialogues.length >= 4) score += 10;
    else if (studentDialogues.length >= 2) score += 5;
    
    if (avgLength >= 80) score += 15;
    else if (avgLength >= 40) score += 10;
    
    const hasQuestion = studentDialogues.some(d => d.content.includes('?') || d.content.includes('？'));
    const hasProposal = studentDialogues.some(d => 
      d.content.includes('建议') || d.content.includes('方案') || 
      d.content.includes('可以') || d.content.includes('应该')
    );
    if (hasQuestion) score += 5;
    if (hasProposal) score += 10;
    
    score = Math.min(100, score);
    const passed = score >= 60;
    
    const strengths: string[] = [];
    const improvements: string[] = [];
    
    if (studentDialogues.length >= 6) strengths.push(`积极参与互动，共发言${studentDialogues.length}次`);
    else improvements.push('建议更主动地与角色交流');
    
    if (hasProposal) strengths.push('提出了具体的方案或建议');
    else improvements.push('尝试提出自己的方案和建议');
    
    if (hasQuestion) strengths.push('主动提出问题');
    else improvements.push('可以尝试主动提问');
    
    return {
      taskId: 'final',
      isCompleted: true,
      isPassed: passed,
      score,
      feedback: `在"${scenario?.title || '实训'}"中，学生共发言${studentDialogues.length}次，${passed ? '达到及格标准' : '未达到及格标准'}。${strengths.length > 0 ? strengths.join('；') + '。' : ''}${improvements.length > 0 ? improvements.join('；') + '。' : ''}`,
      strengths,
      improvements,
      dimensionScores: {
        practical_operation: Math.min(100, score + 5),
        communication: Math.min(100, score),
        problem_solving: Math.min(100, score - 3),
      },
    };
  }
  
  /**
   * 重新开始当前任务
   * ⭐ 对齐 PBL：重试时清空对话历史，重新开始当前任务
   * 
   * 注意：triggerSceneStart 需要在依赖数组中，但为了避免循环依赖，
   * 这里使用函数引用模式
   */
  const handleRestartTask = useCallback(() => {
    console.log('[重新开始任务] 当前任务索引:', scenario?.currentTaskIndex);
    
    // 1. 关闭弹窗
    setShowTaskResult(false);
    setTaskResult(null);
    
    // 2. 重置尝试次数
    setAttemptCount(0);
    
    // 3. 清空对话历史（重新开始）
    setDialogues([]);
    
    // 4. 重置对话状态
    setDialogueState({
      currentSpeakerId: null,
      isPlaying: false,
      isGenerating: false,
      waitingForInput: false,
      inputType: 'none',
    });
    
    // 5. 发送空消息触发场景开始（不依赖 triggerSceneStart）
    // 延迟后通过 SSE 触发 NPC 重新介绍
    setTimeout(async () => {
      if (scenario && sessionId) {
        try {
          setDialogueState(prev => ({
            ...prev,
            waitingForInput: false,
            isGenerating: true,
          }));
          
          // 调用 API 触发场景开始
          await fetch('/api/training/chat-stream', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sessionId,
              scenarioId: scenario.id,
              message: '',  // 空消息触发场景开始
              dialogues: [],
              activeCharacterIds: scenario.activeCharacterIds,
              presenceHistory: scenario.presenceHistory,
            }),
          });
        } catch (err) {
          console.error('[重新开始任务] 触发场景失败:', err);
        }
      }
    }, 500);
  }, [scenario, sessionId]);  // 移除 triggerSceneStart 依赖
  
  /**
   * 退出实训
   */
  const handleExitTraining = useCallback(() => {
    router.push('/student');
  }, [router]);

  const handleEvaluationClose = useCallback(() => {
    setShowEvaluation(false);
    // 不清除 taskEvaluation，保留评估结果供 NPC 引导使用
  }, []);
  
  /**
   * ⭐ 进入下一任务（任务完成后）
   */
  const handleNextTask = useCallback(() => {
    setShowEvaluation(false);
    
    if (!scenario) return;
    
    const nextTaskIndex = scenario.currentTaskIndex + 1;
    const isLastTask = nextTaskIndex >= scenario.tasks.length;
    
    if (isLastTask) {
      // 所有任务完成 - 显示完成页面
      setIsScenarioCompleted(true);
    } else {
      // 更新场景状态，进入下一任务
      setScenario(prev => prev ? {
        ...prev,
        currentTaskIndex: nextTaskIndex,
        tasks: prev.tasks.map((task, idx) => ({
          ...task,
          status: idx < nextTaskIndex ? 'completed' as const :
                  idx === nextTaskIndex ? 'available' as const : 'locked' as const
        }))
      } : null);
      
      // 清空对话历史（可选，保留上下文）
      // setDialogues([]);
    }
    
    setTaskEvaluation(null);
  }, [scenario]);
  
  // ========================================
  // 初始化
  // ========================================
  
  useEffect(() => {
    loadScenario();
  }, []);
  
  /**
   * 自动触发场景开始（触发旁白）
   */
  /**
   * 播放音频并等待完成
   */
  const playAudioAndWait = async (audioUrl: string, duration: number): Promise<void> => {
    return new Promise((resolve) => {
      const audio = new Audio(audioUrl);
      
      audio.onended = () => resolve();
      audio.onerror = () => resolve();
      
      audio.play().catch(() => resolve());
      
      // 超时保护
      setTimeout(() => {
        audio.pause();
        resolve();
      }, (duration + 5) * 1000);
    });
  };
  
  /**
   * 打字机效果（估算阅读时间）
   */
  const typewriterEffect = async (text: string): Promise<void> => {
    // 按 200 字/分钟的阅读速度估算
    const readTime = Math.max(2000, (text.length / 200) * 60 * 1000);
    await new Promise(resolve => setTimeout(resolve, Math.min(readTime, 10000)));
  };
  
  /**
   * 获取下一个发言者
   */
  const fetchNextTurn = useCallback(async (
    scenarioData: TrainingScenario, 
    currentSessionId: string, 
    currentDialogues: DialogueMessage[]
  ) => {
    try {
      setDialogueState(prev => ({ ...prev, isGenerating: true }));
      
      const response = await fetch('/api/training/next-turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenarioId: scenarioData.id,
          sessionId: currentSessionId,
          dialogues: currentDialogues,
          userName: (scenarioData as any)?.userName || '同学',
          userRole: (scenarioData as any)?.userRole || '学生',
        }),
      });
      
      if (!response.ok) {
        throw new Error('获取下一轮发言失败');
      }
      
      const data = await response.json();
      
      if (data.mode === 'wait_for_user') {
        // 等待用户输入
        setDialogueState(prev => ({
          ...prev,
          waitingForInput: true,
          inputType: 'text',
          isGenerating: false,
        }));
        return;
      }
      
      if (data.mode === 'narration' && data.narration) {
        // 显示旁白
        const narrationMessage: DialogueMessage = {
          id: data.narration.id,
          speakerId: 'narrator',
          speakerName: '旁白',
          content: data.narration.content,
          type: 'narration',
          timestamp: new Date().toISOString(),
        };
        
        setDialogues(prev => [...prev, narrationMessage]);
        
        if (data.narration.audioUrl) {
          await playAudioAndWait(data.narration.audioUrl, data.narration.audioDuration);
        } else {
          await typewriterEffect(data.narration.content);
        }
        
        // 继续请求下一个
        await fetchNextTurn(scenarioData, currentSessionId, [...currentDialogues, narrationMessage]);
        return;
      }
      
      if (data.mode === 'npc_dialogue' && data.dialogue) {
        // 显示 NPC 发言
        const dialogueMessage: DialogueMessage = {
          id: data.dialogue.id,
          speakerId: data.dialogue.characterId,
          speakerName: data.dialogue.characterName,
          content: data.dialogue.content,
          type: 'dialogue',
          timestamp: new Date().toISOString(),
        };
        
        setDialogues(prev => [...prev, dialogueMessage]);
        
        // 播放分句音频
        if (data.dialogue.audioSegments && data.dialogue.audioSegments.length > 0) {
          for (const segment of data.dialogue.audioSegments) {
            await playAudioAndWait(segment.audioUrl, segment.duration);
          }
        } else {
          await typewriterEffect(data.dialogue.content);
        }
        
        // 继续请求下一个
        await fetchNextTurn(scenarioData, currentSessionId, [...currentDialogues, dialogueMessage]);
        return;
      }
      
      // 默认：等待用户输入
      setDialogueState(prev => ({
        ...prev,
        waitingForInput: true,
        inputType: 'text',
        isGenerating: false,
      }));
      
    } catch (error) {
      console.error('获取下一轮发言失败:', error);
      setDialogueState(prev => ({
        ...prev,
        waitingForInput: true,
        inputType: 'text',
        isGenerating: false,
      }));
    }
  }, []);
  
  /**
   * 自动触发场景开始（触发旁白）
   * 
   * 新设计：逐段请求，前端控制显示节奏
   */
  const triggerSceneStart = useCallback(async (scenarioData: TrainingScenario, currentSessionId: string) => {
    try {
      setDialogueState(prev => ({
        ...prev,
        waitingForInput: false,
        isGenerating: true,
      }));
      
      // ⭐ 新方案：调用 scene-start API 只获取旁白
      const response = await fetch('/api/training/scene-start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          scenarioId: scenarioData.id,
          sessionId: currentSessionId,
        }),
      });
      
      if (!response.ok) {
        // ⭐ 不抛异常，改为降级：跳过旁白，直接开始NPC对话
        console.warn('场景开始API失败，跳过旁白直接开始');
        setDialogueState(prev => ({
          ...prev,
          waitingForInput: true,
          inputType: 'text',
          isGenerating: false,
        }));
        return;
      }
      
      const data = await response.json();
      
      if (data.success && data.narration) {
        // 显示旁白
        const narrationMessage: DialogueMessage = {
          id: data.narration.id,
          speakerId: 'narrator',
          speakerName: '旁白',
          content: data.narration.content,
          type: 'narration',
          timestamp: new Date().toISOString(),
        };
        
        setDialogues(prev => [...prev, narrationMessage]);
        
        // 播放音频（如果有）
        if (data.narration.audioUrl) {
          await playAudioAndWait(data.narration.audioUrl, data.narration.audioDuration);
        } else {
          // 没有音频，用打字机效果显示文字
          await typewriterEffect(data.narration.content);
        }
        
        // 旁白完成后，请求第一个 NPC 发言
        await fetchNextTurn(scenarioData, currentSessionId, [narrationMessage]);
      } else {
        // 没有旁白，直接请求 NPC 发言
        await fetchNextTurn(scenarioData, currentSessionId, []);
      }
      
    } catch (error) {
      console.error('触发场景开始失败:', error);
      // 失败时也允许用户输入
      setDialogueState(prev => ({
        ...prev,
        waitingForInput: true,
        inputType: 'text',
        isGenerating: false,
      }));
    }
  }, [fetchNextTurn]);

  /**
   * 加载场景
   */
  const loadScenario = async () => {
    if (!scenarioId) return;
    
    try {
      setIsLoading(true);
      setError(null);
      
      // 使用 URL 参数中的场景 ID
      const response = await fetch(`/api/training/scenario/${scenarioId}`);
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || '加载场景失败');
      }
      
      setScenario(data.scenario);
      // ⭐ 安全网：过滤掉 speakerId === 'student' 的初始对话
      // 这些是 LLM 生成大纲时可能生成的学生消息，不是学生真正输入的
      const safeDialogues = (data.scenario.dialogues || []).filter(
        (d: DialogueMessage) => d.speakerId !== 'student'
      );
      setDialogues(safeDialogues);
      setSessionId(data.session?.id || `session-${Date.now()}`);
      
      // ⭐ 检查是否有开场介绍
      if (data.scenario.introduction) {
        if (!data.scenario.introduction.played) {
          // 首次查看：全屏展示
          setShowIntroduction(true);
        } else {
          // 已看过：允许通过顶部按钮重新打开
          setIntroductionMinimized(true);
        }
      }
      
      // 如果没有对话历史，自动触发场景开始（让旁白先发言）
      // ⭐ 使用过滤后的 safeDialogues 判断（已移除幽灵学生消息）
      if (safeDialogues.length === 0) {
        // ⭐ 自动发送空消息来触发场景开始旁白
        setTimeout(() => {
          triggerSceneStart(data.scenario, data.session?.id || `session-${Date.now()}`);
        }, 500);
      } else {
        // 有对话历史，设置等待输入状态
        setDialogueState(prev => ({
          ...prev,
          waitingForInput: true,
          inputType: 'text',
        }));
      }
      
      // 注意：不在这里设置选项，等对话播放完成后再设置
    } catch (err) {
      console.error('加载场景失败:', err);
      setError(err instanceof Error ? err.message : '加载场景失败');
    } finally {
      setIsLoading(false);
    }
  };
  
  /**
   * 对话播放完成回调
   */
  const handleAllDialoguesComplete = useCallback(() => {
    console.log('所有对话播放完成');
    
    // 如果已经完成过初始选择，显示文本输入让用户继续发言
    if (hasCompletedInitialChoice) {
      setDialogueState(prev => ({
        ...prev,
        waitingForInput: true,
        inputType: 'text',
      }));
      return;
    }
    
    // 初始对话完成，设置选项
    if (scenario?.tasks?.[0]) {
      setChoicesForTask(scenario.tasks[0]);
    }
  }, [scenario, hasCompletedInitialChoice]);
  
  /**
   * 根据任务设置选择选项
   */
  const setChoicesForTask = (task: TrainingScenario['tasks'][0]) => {
    if (task.type === 'analysis') {
      // 分析任务的选项
      setCurrentChoices([
        {
          id: 'choice-1',
          text: 'Token 存储在 LocalStorage 存在 XSS 攻击风险',
          feedback: '正确！这是一个重要的安全隐患。',
        },
        {
          id: 'choice-2',
          text: '单点登录服务没有考虑高可用性',
          feedback: '正确！单点故障会导致系统不可用。',
        },
        {
          id: 'choice-3',
          text: 'Token 过期时间 7 天太长，增加安全风险',
          feedback: '正确！长期有效的 Token 泄露后影响更大。',
        },
        {
          id: 'choice-4',
          text: '没有发现明显问题',
          feedback: '再仔细看看？提示：关注存储和过期时间。',
        },
      ]);
      
      setDialogueState(prev => ({
        ...prev,
        waitingForInput: true,
        inputType: 'choice',
      }));
    }
  };
  
  /**
   * ⭐ 开场介绍完成处理（开始实训 / 跳过）
   */
  const handleIntroductionComplete = useCallback(async () => {
    setShowIntroduction(false);
    setIntroductionMinimized(true);
    
    // 标记开场介绍已播放
    if (scenario?.introduction) {
      try {
        await fetch(`/api/training/scenario/${scenarioId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ introductionPlayed: true }),
        });
      } catch (error) {
        console.error('保存开场介绍状态失败:', error);
      }
    }
  }, [scenario, scenarioId]);

  /**
   * ⭐ 介绍最小化（收起，可重新打开）
   */
  const handleIntroductionMinimize = useCallback(() => {
    setIntroductionMinimized(true);
  }, []);

  /**
   * ⭐ 重新打开介绍
   */
  const handleReopenIntroduction = useCallback(() => {
    setIntroductionMinimized(false);
    setShowIntroduction(true);
  }, []);

  // ========================================
  // 事件处理
  // ========================================
  
  /**
   * 对话播放完成
   */
  const handleDialogueComplete = useCallback((messageId: string) => {
    console.log('对话播放完成:', messageId);
  }, []);
  
  /**
   * 选择选项
   */
  const handleChoiceSelect = useCallback(async (choiceId: string) => {
    if (!sessionId || !scenario) return;
    
    // 标记已完成初始选择
    setHasCompletedInitialChoice(true);
    
    // 立即清空选项并切换到文本输入模式
    setCurrentChoices([]);
    setDialogueState(prev => ({
      ...prev,
      waitingForInput: false,
      isGenerating: true,
      inputType: 'text', // 准备后续显示文本输入
    }));
    
    // 添加学生选择到对话历史
    const studentMessage: DialogueMessage = {
      id: `student-${Date.now()}`,
      speakerId: 'student',
      speakerName: '学生',
      content: currentChoices.find(c => c.id === choiceId)?.text || '',
      type: 'dialogue',
      timestamp: new Date().toISOString(),
    };
    setDialogues(prev => [...prev, studentMessage]);
    
    try {
      // 发送选择到后端
      const response = await fetch('/api/training/choice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          taskId: scenario.tasks[scenario.currentTaskIndex]?.id,
          choiceId,
        }),
      });
      
      const data = await response.json();
      
      if (data.success && data.dialogues) {
        // 添加 AI 响应到对话历史
        setDialogues(prev => [...prev, ...data.dialogues]);
      }
    } catch (err) {
      console.error('提交选择失败:', err);
    } finally {
      setDialogueState(prev => ({
        ...prev,
        isGenerating: false,
      }));
    }
  }, [sessionId, scenario, currentChoices]);
  
  /**
   * 文本输入（流式）
   */
  const handleTextInput = useCallback(async (text: string) => {
    if (!sessionId || !scenario) return;
    
    // ⭐⭐ 对齐PBL：先检查尝试次数（在发送消息前检查！）
    const newAttemptCount = attemptCount + 1;
    setAttemptCount(newAttemptCount);
    
    // 检查是否超过最大尝试次数
    if (newAttemptCount >= maxAttempts) {
      setTaskResult({
        completed: false,
        failed: true,
        reason: `您已达到最大尝试次数（${maxAttempts}次），任务失败。请重新开始，仔细分析任务要求和完成条件。`,
      });
      setShowTaskResult(true);
      return;  // ⭐ 直接返回，不继续处理消息
    }
    
    // 提醒剩余机会（对齐PBL）
    const remainingAttempts = maxAttempts - newAttemptCount;
    if (remainingAttempts <= 3 && remainingAttempts > 0) {
      console.log(`⚠️ 提醒：您还有 ${remainingAttempts} 次尝试机会`);
    }
    
    // 获取用户角色信息
    const userName = (scenario as any)?.userName || '同学';
    const userRole = (scenario as any)?.userRole || '学生';
    
    // ⭐⭐ 附带学生在浏览工具时的操作记录（静默收集，此处发出）
    const toolOps = pendingToolOpsRef.current.splice(0);
    let effectiveText = text;
    if (toolOps.length > 0) {
      const toolOpsSummary = toolOps.map(op => 
        `[工具操作: ${op.operation}] ${typeof op.result === 'string' ? op.result : JSON.stringify(op.result)}`
      ).join('\n');
      effectiveText = `${text}\n\n[我之前在工具中的操作记录]\n${toolOpsSummary}`;
      console.log('[附带工具操作记录]', toolOps.length, '条');
    }
    
    try {
      setDialogueState(prev => ({
        ...prev,
        waitingForInput: false,
        isGenerating: true,
      }));
      
      // 添加用户消息到对话历史
      const userMessage: DialogueMessage = {
        id: `user-${Date.now()}`,
        speakerId: 'student',
        speakerName: userName,
        content: text,
        type: 'dialogue',
        timestamp: new Date().toISOString(),
      };
      
      // 更新状态
      setDialogues(prev => [...prev, userMessage]);
      
      // 使用 ref 获取最新的对话历史
      const currentDialogues = [...dialoguesRef.current, userMessage];
      
      // ⭐⭐ 定义 SSE 处理函数（用于前端驱动循环）
      const processSSE = async (response: Response, isContinuation: boolean = false) => {
        // 如果是延续（圆桌讨论后续），不需要再添加用户消息
        if (!isContinuation) {
          // 初始请求时，用户消息已在外部添加
        }
        
        const reader = response.body?.getReader();
        if (!reader) {
          throw new Error('无法读取响应流');
        }
        
        const decoder = new TextDecoder();
        let buffer = '';
        let currentDialogue: DialogueMessage | null = null;
        let currentContent = '';
        
        // 音频播放队列（按句子索引排序）
        const localAudioQueue: Map<number, { audioUrl: string; duration: number; text: string }> = new Map();
        let localPlayingIndex = -1;  // ⭐ 从 -1 开始，先检查解说员音频
        let localAudioElement: HTMLAudioElement | null = null;
        let localIsAudioPlaying = false;
        
        // ⭐⭐ 新增：保存下一个发言人信息（在音频播放完成后使用）
        let pendingNextAgent: { id: string; name: string } | null = null;
        let pendingWaitingForStudent = false;
        let pendingConsecutiveCount = 0;
        let isSSEComplete = false;  // SSE 流是否结束
        
        // 停止当前音频
        const stopCurrentAudio = () => {
          if (localAudioElement) {
            localAudioElement.pause();
            localAudioElement.currentTime = 0;
            localAudioElement = null;
          }
          localIsAudioPlaying = false;
        };
        
        // ⭐⭐ 新增：请求下一个发言人
        const requestNextSpeaker = async () => {
          if (!pendingNextAgent || pendingWaitingForStudent) {
            console.log('[请求下一个] 不需要请求', { 
              pendingNextAgent, 
              pendingWaitingForStudent 
            });
            return;
          }
          
          console.log('[请求下一个] 开始请求', pendingNextAgent, '计数:', pendingConsecutiveCount);
          
          try {
            // ⭐ 使用 dialoguesRef.current 获取最新对话列表，避免过时闭包问题
            const latestDialogues = dialoguesRef.current;
            const response = await fetch('/api/training/chat-stream', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                sessionId,
                scenarioId: scenario?.id,
                message: '',  // 空消息触发下一个代理
                dialogues: latestDialogues,
                targetAgentId: pendingNextAgent.id,  // 指定下一个发言者
                consecutiveNPCCount: pendingConsecutiveCount,  // ⭐ 传递计数
                activeCharacterIds: scenario?.activeCharacterIds,
                presenceHistory: scenario?.presenceHistory,
              }),
            });
            
            // 重置状态
            pendingNextAgent = null;
            
            // 继续处理 SSE 流
            processSSE(response, true);
          } catch (err) {
            console.error('[请求下一个] 失败:', err);
          }
        };
        
        // 播放下一个音频
        const playNextAudio = () => {
          if (localIsAudioPlaying) return;
          
          // ⭐ 先检查解说员音频（索引 -1），然后从 0 开始播放 NPC 音频
          let audioData = localAudioQueue.get(localPlayingIndex);
          
          // ⭐ 如果当前索引没有数据，尝试跳到下一个有效索引
          if (!audioData && localPlayingIndex === -1) {
            // 解说员音频不存在，跳到 0
            localPlayingIndex = 0;
            audioData = localAudioQueue.get(0);
          }
          
          // ⭐⭐ 如果没有更多音频，检查是否需要请求下一个发言人
          if (!audioData) {
            console.log('[音频播放] 队列为空，检查是否请求下一个', {
              isSSEComplete,
              pendingNextAgent,
              pendingWaitingForStudent,
            });
            
            // ⭐⭐ SSE 流结束且有下一个发言人，发起请求
            if (isSSEComplete && pendingNextAgent && !pendingWaitingForStudent) {
              requestNextSpeaker();
            }
            return;
          }
          
          stopCurrentAudio();
          
          localAudioElement = new Audio(audioData.audioUrl);
          localIsAudioPlaying = true;
          
          localAudioElement.play().catch(err => {
            console.warn('音频播放失败:', err);
            localIsAudioPlaying = false;
            // 移除已播放的
            localAudioQueue.delete(localPlayingIndex);
            // 下一个索引
            localPlayingIndex = localPlayingIndex === -1 ? 0 : localPlayingIndex + 1;
            playNextAudio();
          });
          
          localAudioElement.onended = () => {
            localIsAudioPlaying = false;
            // 移除已播放的
            localAudioQueue.delete(localPlayingIndex);
            console.log('[音频播放] 完成，索引:', localPlayingIndex);
            // 下一个索引
            localPlayingIndex = localPlayingIndex === -1 ? 0 : localPlayingIndex + 1;
            // ⭐⭐ 继续播放下一个音频（如果没有音频，会检查是否请求下一个发言人）
            playNextAudio();
          };
        };
        
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            // ⭐⭐ SSE 流结束，设置标记
            isSSEComplete = true;
            console.log('[SSE] 流结束，检查是否需要请求下一个发言人', {
              pendingNextAgent,
              pendingWaitingForStudent,
              queueSize: localAudioQueue.size,
              isPlaying: localIsAudioPlaying,
            });
            
            // ⭐⭐ 触发 playNextAudio 检查是否需要请求下一个发言人
            // 如果音频队列为空且没有在播放，playNextAudio 会检查并请求
            if (localAudioQueue.size === 0 && !localIsAudioPlaying) {
              playNextAudio();
            }
            break;
          }
          
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              if (data.type === 'character') {
                // 创建新的对话消息
                currentDialogue = {
                  id: `dialogue-${Date.now()}`,
                  speakerId: data.characterId,
                  speakerName: data.characterName,
                  content: '',
                  type: 'dialogue',
                  timestamp: new Date().toISOString(),
                };
                currentContent = '';
                // 重置音频队列
                localAudioQueue.clear();
                localPlayingIndex = 0;
              } else if (data.type === 'presence_event') {
                // ⭐ 角色进场/离场事件
                const event = data.event;
                console.log('[角色状态变化]', event.type, event.characterName, event.reason);
                
                // 更新场景的在场角色列表
                setScenario(prev => {
                  if (!prev) return prev;
                  
                  let newActiveCharacterIds: string[];
                  if (event.type === 'enter') {
                    // 进场：添加到列表
                    newActiveCharacterIds = [...(prev.activeCharacterIds || prev.characters.map(c => c.id)), event.characterId];
                  } else {
                    // 离场：从列表移除
                    newActiveCharacterIds = (prev.activeCharacterIds || prev.characters.map(c => c.id)).filter(id => id !== event.characterId);
                  }
                  
                  // 添加到历史记录
                  const newPresenceHistory = [...(prev.presenceHistory || []), event];
                  
                  return {
                    ...prev,
                    activeCharacterIds: newActiveCharacterIds,
                    presenceHistory: newPresenceHistory,
                  };
                });
              } else if (data.type === 'narration') {
                // ⭐ 旁白消息：描述场景、推动剧情
                console.log('[收到旁白]', data.content, data.triggerType);
                
                // 创建旁白消息
                const narrationDialogue: DialogueMessage = {
                  id: `narration-${Date.now()}`,
                  speakerId: 'narrator',
                  speakerName: '旁白',
                  content: data.content,
                  type: 'narration',  // 特殊类型，用于样式区分
                  timestamp: new Date().toISOString(),
                };
                
                // 添加到对话列表
                setDialogues(prev => [...prev, narrationDialogue]);
              } else if (data.type === 'character_actions') {
                // ⭐ 角色动作：旁白描述的角色状态变化
                console.log('[角色动作]', data.actions);
                // 可以在 UI 上显示角色的动作/表情变化
              } else if (data.type === 'material_unlocked') {
                // ⭐ PTC 材料解锁事件
                console.log('[PTC 材料解锁]', data.material?.title);

                // 添加材料解锁通知消息
                const unlockDialogue: DialogueMessage = {
                  id: `material-unlock-${Date.now()}`,
                  speakerId: 'system',
                  speakerName: '系统提示',
                  content: `🔓 获得关键材料：${data.material?.title || '未知材料'}${data.npcDelivery ? '\n' + data.npcDelivery : ''}`,
                  type: 'system' as any,
                  timestamp: new Date().toISOString(),
                };
                setDialogues(prev => [...prev, unlockDialogue]);

                // ⭐⭐ PTC：更新材料解锁状态
                if (data.material?.id) {
                  setUnlockedMaterialIds(prev => 
                    prev.includes(data.material.id) ? prev : [...prev, data.material.id]
                  );
                }

                // 更新场景的工具/材料状态
                setScenario(prev => {
                  if (!prev) return prev;
                  const updatedTools: TrainingTool[] = (prev.tools || []).map(tool => {
                    if (tool.id === data.material?.id) {
                      return { ...tool, status: 'available' };
                    }
                    return tool;
                  });
                  // 如果工具列表中没有该材料，添加它
                  if (!updatedTools.find(t => t.id === data.material?.id) && data.material) {
                    updatedTools.push({
                      id: data.material.id,
                      capability: 'reference',
                      title: data.material.title,
                      description: `${data.material.type} - ${(data.material.keyPoints || []).slice(0, 2).join('、')}`,
                      triggerCondition: { taskPhase: 0, triggerType: 'on_event', eventDescription: '通过NPC对话获取' },
                      content: { type: 'html', html: data.material.content },
                      status: 'available',
                      icon: 'file',
                    } as TrainingTool);
                  }
                  // 同步更新 ptcData 中的已解锁材料
                  const updatedPtcData = prev.ptcData ? {
                    ...prev.ptcData,
                    unlockedMaterialIds: data.material?.id 
                      ? [...(prev.ptcData.unlockedMaterialIds || []), data.material.id]
                      : prev.ptcData.unlockedMaterialIds,
                  } : prev.ptcData;
                  return { ...prev, tools: updatedTools, ptcData: updatedPtcData };
                });
              } else if (data.type === 'content' && currentDialogue) {
                // ⭐⭐ 过滤 JSON 格式内容（防止显示原始 JSON 代码）
                let contentToAdd = data.content;
                
                // 检测是否是 JSON 格式（以 [ 或 { 开头，或 ```json）
                const trimmed = contentToAdd.trim();
                if (trimmed.startsWith('[') || trimmed.startsWith('{') || 
                    trimmed.startsWith('```json') || trimmed.startsWith('```')) {
                  console.warn('[过滤 JSON 内容]', contentToAdd.slice(0, 50));
                  // 不添加 JSON 格式内容
                  continue;
                }
                
                // 追加内容
                currentContent += contentToAdd;
                currentDialogue.content = currentContent;
                // 实时更新对话列表
                setDialogues(prev => {
                  const filtered = prev.filter(d => d.id !== currentDialogue!.id);
                  return [...filtered, currentDialogue!];
                });
              } else if (data.type === 'actions') {
                // ⭐ 收到动作列表，执行动作
                console.log('[收到动作]', data.actions);
                // 暂时只记录动作，具体执行逻辑由动作执行器处理
                // 动作包括：tool_open, tool_update, html_render, spotlight, show_message 等
                setPendingActions(data.actions);
              } else if (data.type === 'audio') {
                // 收到音频，添加到队列并尝试播放
                // ⭐ 支持两种格式：
                // 1. NPC 音频：有 sentenceIndex
                // 2. 解说员音频：有 speakerId === 'narrator'
                if (data.speakerId === 'narrator') {
                  // 解说员音频：用固定索引 -1 标识
                  localAudioQueue.set(-1, {
                    audioUrl: data.audioUrl,
                    duration: data.duration,
                    text: data.text || '',
                  });
                  console.log('[收到解说员音频]', data.duration);
                } else if (data.sentenceIndex !== undefined) {
                  // NPC 音频
                  localAudioQueue.set(data.sentenceIndex, {
                    audioUrl: data.audioUrl,
                    duration: data.duration,
                    text: data.text || '',
                  });
                }
                // 尝试播放下一个
                playNextAudio();
              } else if (data.type === 'roundtable_turn') {
                // ⭐ 圆桌讨论：角色切换事件
                console.log('[圆桌讨论角色切换]', data);
                
                // 保存之前的对话（如果有）
                const prevDialogue = currentDialogue;
                if (prevDialogue && currentContent) {
                  setDialogues(prev => {
                    const filtered = prev.filter(d => d.id !== prevDialogue.id);
                    return [...filtered, { ...prevDialogue, content: currentContent }];
                  });
                }
                
                // 创建新角色的对话
                currentDialogue = {
                  id: `dialogue-${Date.now()}`,
                  speakerId: data.characterId,
                  speakerName: data.characterName,
                  content: '',
                  type: 'dialogue' as const,
                  timestamp: new Date().toISOString(),
                };
                currentContent = '';
                
                // 重置音频队列
                localAudioQueue.clear();
                localPlayingIndex = 0;
                
                // 发送角色切换日志（用于调试）
                console.log(`[圆桌讨论] ${data.characterName} 开始发言`);
              } else if (data.type === 'roundtable_end') {
                // ⭐ 圆桌讨论结束事件
                console.log('[圆桌讨论结束]', data);
                // 不再重复添加对话，流式更新已经处理过了
              } else if (data.type === 'roundtable_info') {
                // ⭐⭐ 只保存下一个发言人信息，不立即请求
                // 在音频播放完成后（playNextAudio 的 onended 回调）会检查并请求
                pendingNextAgent = data.nextAgent || null;
                pendingWaitingForStudent = data.waitingForStudent || false;
                pendingConsecutiveCount = data.consecutiveNPCCount || 0;
                
                console.log('[圆桌讨论信息] 保存', {
                  nextAgent: pendingNextAgent,
                  waitingForStudent: pendingWaitingForStudent,
                  consecutiveCount: pendingConsecutiveCount,
                  queueSize: localAudioQueue.size,
                  isPlaying: localIsAudioPlaying,
                });
              } else if (data.type === 'complete') {
                // ⭐⭐ 流式更新已完成，不再重复添加对话！
                // 对话已经通过 type: 'content' 事件实时更新到列表中
                // 这里只处理评估结果
                
                // ⭐ 处理能力评估结果（新的能力评估引擎）
                if (data.capabilityEvaluation) {
                  console.log('[能力评估结果]', data.capabilityEvaluation);
                  
                  // 设置能力评估报告
                  setCapabilityReport({
                    id: `eval-${Date.now()}`,
                    scenarioId: scenario?.id || '',
                    sessionId: sessionId || '',
                    studentId: sessionId || '',
                    evaluationType: 'task',
                    ...data.capabilityEvaluation,
                    evaluatedAt: new Date().toISOString(),
                  });
                  
                  // 显示能力评估反馈（如果用户需要查看）
                  // 这里不自动弹窗，用户可以通过按钮主动查看
                }
                
                // ⭐⭐ 沉浸式任务结果处理（仅任务完成时弹窗切换章节）
                //
                // 设计原则：沉浸式体验优先
                // - 后端静默评估，只有 isCompleted=true 才发 taskJudgment
                // - 前端只在任务通过时弹出章节切换对话框
                // - 任务未通过时不弹窗，NPC 通过对话自然引导
                // - 最后一关通过时弹窗提示"通关"
                if (data.taskJudgment) {
                  const judgment = data.taskJudgment;
                  const isCompleted = judgment.isCompleted === true;
                  
                  // 防御性检查：学生至少发言2次才允许弹出任务结果
                  const currentStudentSpeakCount = dialoguesRef.current.filter(d => d.speakerId === 'student').length;
                  const hasEnoughInteraction = currentStudentSpeakCount >= 2;
                  
                  if (isCompleted && hasEnoughInteraction) {
                    setTaskResult({
                      completed: true,
                      failed: false,
                      reason: judgment.feedback || '恭喜完成本阶段任务！',
                    });
                    setShowTaskResult(true);
                    
                    console.log('[章节切换弹窗] 任务完成', {
                      taskId: judgment.taskId,
                      isPassed: judgment.isPassed,
                      studentSpeakCount: currentStudentSpeakCount,
                    });
                  } else if (isCompleted) {
                    console.log('[章节切换] 任务完成但发言不足，暂不弹窗', {
                      studentSpeakCount: currentStudentSpeakCount,
                    });
                  }
                }
                
                // 静默评估结果仅用于 NPC 引导，不触发弹窗
                if (data.taskEvaluation) {
                  console.log('[静默评估] 记录NPC引导信息', {
                    behaviorType: data.taskEvaluation.behaviorType,
                  });
                }
              } else if (data.type === 'error') {
                console.error('流式错误:', data.message);
                throw new Error(data.message);
              }
            } catch (parseError) {
              console.error('解析 SSE 数据失败:', parseError);
            }
          }
        }
      }
      };
      
      // ⭐⭐ 发起初始请求并处理 SSE 流
      const response = await fetch('/api/training/chat-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          sessionId, 
          scenarioId: scenario.id,
          message: effectiveText,
          userName,
          userRole,
          dialogues: currentDialogues,
          lastEvaluation: taskEvaluation,
          activeCharacterIds: scenario.activeCharacterIds,
          presenceHistory: scenario.presenceHistory,
        }),
      });
      
      if (!response.ok) {
        throw new Error('请求失败');
      }
      
      // 处理 SSE 流
      await processSSE(response);
    } catch (err) {
      console.error('发送消息失败:', err);
    } finally {
      setDialogueState(prev => ({
        ...prev,
        isGenerating: false,
        waitingForInput: true,  // 恢复等待输入状态
      }));
    }
  }, [sessionId, scenario]);
  
  /**
   * 任务操作处理
   * ⭐ 不触发 NPC 发言，只记录操作
   */
  const handleTaskAction = useCallback(async (action: string, data: Record<string, any>) => {
    if (!sessionId || !scenario) return;
    
    console.log('[任务操作]', action, data);
    // ⭐ 不触发 handleTextInput，避免 NPC 扎堆发言
    // 任务操作的结果会在学生主动发言时自然融入对话
  }, [sessionId, scenario]);
  
  /**
   * ⭐ 动作执行器
   * 处理 NPC 输出的动作：tool_open, tool_update, html_render, spotlight, show_message
   */
  useEffect(() => {
    if (pendingActions.length === 0) return;
    
    const executeActions = async () => {
      for (const action of pendingActions) {
        console.log('[执行动作]', action);
        
        switch (action.name || action.type) {
          case 'tool_open':
            // 打开工具
            setActiveToolId(action.params?.toolId || 'default-tool');
            setToolData(action.params?.data || null);
            break;
            
          case 'tool_update':
            // 更新工具数据
            setToolData((prev: any) => ({ ...prev, ...action.params?.data }));
            break;
            
          case 'html_render':
            // 渲染 HTML 内容
            setHtmlContent(action.params?.html || action.params?.content || '');
            break;
            
          case 'spotlight':
            // 高亮元素（暂未实现）
            console.log('[spotlight] 高亮元素:', action.params?.elementId);
            break;
            
          case 'show_message':
            // 显示消息通知（暂未实现）
            console.log('[show_message] 消息:', action.params?.message);
            break;
            
          default:
            console.warn('[未知动作]', action);
        }
      }
      
      // 清空待执行动作
      setPendingActions([]);
    };
    
    executeActions();
  }, [pendingActions]);
  
  /**
   * ⭐ 用户操作工具后的反馈
   * 学生在工具中浏览/操作只是了解场景，不触发 NPC 发言
   * 工具操作记录保存在本地，学生主动发言时作为上下文附带
   */
  const handleToolOperation = useCallback(async (operation: string, result: any) => {
    if (!sessionId || !scenario) return;
    
    console.log('[工具操作-静默记录]', operation, result);
    // ⭐⭐ 不调用 handleTextInput！学生点击工具是了解场景，不应触发 NPC 发言
    // 工具操作记录保存到 ref，下次学生主动发言时附带
    pendingToolOpsRef.current.push({
      operation,
      result,
      timestamp: Date.now(),
    });
  }, [sessionId, scenario]);
  
  /**
   * ⭐ 用户使用工具回调
   * 学生点击工具时，只打开/切换工具面板，不触发 NPC 发言
   * 避免点击工具箱导致所有 NPC 一起说话的混乱
   */
  const handleToolUse = useCallback(async (toolId: string) => {
    if (!scenario) return;
    
    const tool = scenario.tools?.find(t => t.id === toolId);
    const toolName = tool?.title || toolId;
    
    console.log('[使用工具]', toolId, toolName);
    
    // ⭐ 只设置活跃工具，不触发 NPC 对话
    // 工具的具体操作结果（如提交表单、选择选项）通过 handleToolOperation 反馈给 NPC
    setActiveToolId(toolId);
  }, [scenario]);
  
  /**
   * ⭐ 监听 HTML 渲染容器的 postMessage
   * 接收用户在 HTML 中的操作结果
   */
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      // 安全检查：只接受来自当前页面的消息
      if (event.source !== window) return;
      
      // 检查消息类型
      if (event.data?.type === 'tool_operation') {
        console.log('[收到工具操作]', event.data);
        handleToolOperation(event.data.operation, event.data.result);
      }
    };
    
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [handleToolOperation]);
  
  // ========================================
  // 渲染
  // ========================================
  
  // 加载中
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-900">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-white text-lg">加载实训场景...</p>
        </div>
      </div>
    );
  }
  
  // 错误
  if (error || !scenario) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-900">
        <div className="text-center">
          <div className="text-6xl mb-4">😔</div>
          <p className="text-white text-lg mb-4">{error || '场景加载失败'}</p>
          <button
            onClick={loadScenario}
            className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors"
          >
            重试
          </button>
        </div>
      </div>
    );
  }
  
  // 正常渲染
  return (
    <div className="w-screen h-screen overflow-hidden bg-black relative">
      {/* ⭐ 退出实训按钮（左上角） */}
      <button
        onClick={() => {
          if (confirm('确定要退出实训吗？当前进度将不会保存。')) {
            // 根据用户角色跳转到对应首页
            const userStr = localStorage.getItem('user');
            let homePath = '/auth';
            if (userStr) {
              try {
                const u = JSON.parse(userStr);
                if (u.role === 'teacher') homePath = '/teacher';
                else if (u.role === 'student') homePath = '/student';
                else if (u.role === 'platform_admin') homePath = '/platform/portal';
                else if (u.role === 'tenant_admin') homePath = '/tenant/dashboard';
              } catch {}
            }
            router.push(homePath);
          }
        }}
        className="absolute top-4 left-4 z-50 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/50 backdrop-blur-md border border-white/10 text-white/70 hover:text-white hover:bg-black/70 text-sm font-medium transition-all duration-200"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
        </svg>
        退出实训
      </button>

      {/* 用户导航（右上角） */}
      <div className="absolute top-4 right-4 z-50">
        <UserAvatarDropdown
          user={user ? {
            id: user.id,
            nickname: user.nickname,
            avatar: user.avatar,
            real_name: user.real_name,
            email: user.email,
          } : null}
          onLogout={() => {
            logout();
          }}
          showName={false}
        />
      </div>

      {/* ⭐ 开场介绍播放器（支持最小化/重新打开） */}
      {showIntroduction && scenario?.introduction && (
        <IntroductionPlayer
          introduction={{ ...scenario.introduction, played: false }}
          onComplete={handleIntroductionComplete}
          onMinimize={handleIntroductionMinimize}
          autoPlay={true}
        />
      )}
      
      {/* ⭐ 重新打开场景介绍按钮（介绍关闭/最小化后显示） */}
      {introductionMinimized && !showIntroduction && !isScenarioCompleted && scenario?.introduction && (
        <button
          onClick={handleReopenIntroduction}
          className="fixed top-3 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 px-3 py-1.5 rounded-full shadow-lg bg-black/60 backdrop-blur-md border border-white/10 text-white/80 hover:text-white hover:bg-black/70 text-xs font-medium transition-all duration-200 hover:scale-105"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
          <span>场景介绍</span>
          <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      )}
      
      {/* ⭐ 实训完成页面 */}
      {isScenarioCompleted ? (
        isPtcScenario && ptcScene?.scoring ? (
          <PTCScoringDisplay
            scoringEngine={ptcRuntime?.scoringEngine}
            scoringDef={ptcScene.scoring}
            finalScore={finalScore}
            isPassed={finalScore >= (ptcRuntime?.scoringEngine?.passingScore || ptcScene.scoring?.totalPassingScore || 60)}
            currentScore={finalScore}
            summary={evaluationHistory.length > 0 ? evaluationHistory[evaluationHistory.length - 1].feedback : ''}
            strengths={evaluationHistory.length > 0 ? evaluationHistory[evaluationHistory.length - 1].strengths || [] : []}
            improvements={evaluationHistory.length > 0 ? evaluationHistory[evaluationHistory.length - 1].improvements || [] : []}
            dimensionScores={evaluationHistory.length > 0 ? evaluationHistory[evaluationHistory.length - 1].dimensionScores || {} : {}}
            isLoading={evaluationHistory.length === 0}
            onRestart={() => {
              setIsScenarioCompleted(false);
              setEvaluationHistory([]);
              setDialogues([]);
              setFinalScore(0);
              setUnlockedMaterialIds(
                ptcScene.materials?.filter(m => m.layer === 'basic').map(m => m.id) || []
              );
              setScenario(prev => prev ? {
                ...prev,
                currentTaskIndex: 0,
                tasks: prev.tasks.map((task, idx) => ({
                  ...task,
                  status: idx === 0 ? 'available' as const : 'locked' as const
                }))
              } : null);
            }}
            onExit={() => window.close()}
          />
        ) : (
        <ScenarioComplete
          scenarioTitle={scenario.title}
          scenarioDescription={scenario.description}
          finalScore={finalScore}
          evaluationHistory={evaluationHistory}
          sessionId={sessionId || undefined}
          onExit={() => window.close()}
          onRestart={() => {
            // 重新开始：重置状态
            setIsScenarioCompleted(false);
            setEvaluationHistory([]);
            setDialogues([]);
            setFinalScore(0);
            setScenario(prev => prev ? {
              ...prev,
              currentTaskIndex: 0,
              tasks: prev.tasks.map((task, idx) => ({
                ...task,
                status: idx === 0 ? 'available' as const : 'locked' as const
              }))
            } : null);
          }}
        />
        )
      ) : (
        <>
          <TrainingScene
            scenario={scenario}
            sessionId={sessionId || undefined}
            dialogues={dialogues}
            dialogueState={dialogueState}
            choices={currentChoices}
            attemptCount={attemptCount}
            maxAttempts={maxAttempts}
            hideTaskPanel={isPtcScenario}
            onDialogueComplete={handleDialogueComplete}
            onAllDialoguesComplete={handleAllDialoguesComplete}
            onChoiceSelect={handleChoiceSelect}
            onTextInput={handleTextInput}
            onTaskAction={handleTaskAction}
            onToolUse={handleToolUse}
          />
          
          {/* ⭐⭐ PTC-Agent 浮动面板：材料 + 任务 + 评分 */}
          {isPtcScenario && ptcScene && (
            <PTCFloatingPanel
              ptcScene={ptcScene}
              ptcRuntime={ptcRuntime}
              unlockedMaterialIds={unlockedMaterialIds}
              onMaterialClick={(materialId: string) => {
                setActiveToolId(materialId);
              }}
              currentTaskIndex={scenario?.currentTaskIndex || 0}
              isScenarioCompleted={isScenarioCompleted}
              finalScore={finalScore}
            />
          )}
          
          {/* ⭐ 工具面板（NPC 通过 tool_open 动作触发，渲染真正的交互界面） */}
          {activeToolId && scenario?.tools && (() => {
            const tool = scenario.tools.find(t => t.id === activeToolId);
            if (!tool) return null;
            
            // ⭐ 支持两种内容格式：
            // 1. HTML格式：{ html, css, js }
            // 2. 结构化数据格式：{ data, type }
            const content = tool.content as any;
            const isHTMLFormat = content?.html !== undefined;
            const isDataFormat = content?.data !== undefined;
            
            return (
              <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 backdrop-blur-sm">
                <div className="bg-white dark:bg-slate-800 rounded-lg shadow-2xl w-[95vw] h-[90vh] overflow-hidden flex flex-col">
                  {/* 工具标题栏 */}
                  <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-700 shrink-0 bg-slate-50 dark:bg-slate-900">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">
                        {tool.capability === 'reference' && '📚'}
                        {tool.capability === 'manipulation' && '📝'}
                        {tool.capability === 'simulation' && '🖥️'}
                        {tool.capability === 'communication' && '📞'}
                        {tool.capability === 'analysis' && '📊'}
                      </span>
                      <h3 className="font-semibold text-lg">{tool.title}</h3>
                    </div>
                    {/* ⭐ 醒目的关闭按钮 */}
                    <button
                      onClick={() => {
                        setActiveToolId(null);
                        setToolData(null);
                      }}
                      className="flex items-center gap-2 px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg transition-colors font-medium"
                    >
                      <span>✕</span>
                      关闭
                    </button>
                  </div>
                  
                  {/* 工具内容区域 */}
                  <div className="flex-1 overflow-auto">
                    {toolLoading ? (
                      <div className="p-8 text-center text-slate-500">
                        <div className="animate-spin w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full mx-auto mb-4"></div>
                        <p>正在生成工具内容...</p>
                        <p className="text-sm mt-2">{tool.description}</p>
                      </div>
                    ) : isHTMLFormat ? (
                      // HTML 格式：直接渲染
                      <HTMLRenderContainer
                        html={content.html}
                        css={content.css}
                        js={content.js}
                        showClose={false}
                        className="h-full min-h-[400px]"
                      />
                    ) : isDataFormat ? (
                      // 结构化数据格式：转换为 HTML 渲染
                      <StructuredToolRenderer
                        type={content.type}
                        data={content.data}
                        tool={tool}
                      />
                    ) : (
                      <div className="p-8 text-center text-slate-500">
                        <p>工具内容加载中...</p>
                        <p className="text-sm mt-2">{tool.description}</p>
                      </div>
                    )}
                  </div>
                  
                  {/* 工具说明 */}
                  <div className="p-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-400 shrink-0">
                    💡 {tool.description}
                  </div>
                </div>
              </div>
            );
          })()}
          
          {/* ⭐ HTML 渲染容器（万能渲染能力） */}
          {htmlContent && (
            <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 backdrop-blur-sm">
              <div className="w-[95vw] h-[90vh] overflow-hidden bg-white rounded-lg shadow-2xl flex flex-col">
                {/* 标题栏和关闭按钮 */}
                <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50 shrink-0">
                  <h3 className="font-semibold text-lg">交互内容</h3>
                  <button
                    onClick={() => setHtmlContent(null)}
                    className="flex items-center gap-2 px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg transition-colors font-medium"
                  >
                    <span>✕</span>
                    关闭
                  </button>
                </div>
                <iframe
                  srcDoc={htmlContent}
                  className="w-full flex-1 border-0"
                  sandbox="allow-scripts allow-forms allow-modals"
                  title="交互内容"
                />
              </div>
            </div>
          )}
          
          {/* ⭐ 任务评估反馈弹窗 */}
          {showEvaluation && taskEvaluation && (
            useCapabilityEvaluation ? (
              <CapabilityEvaluationFeedback
                evaluation={taskEvaluation}
                capabilityReport={capabilityReport ?? undefined}
                onFetchCapabilityReport={fetchCapabilityEvaluation}
                onClose={handleEvaluationClose}
                onNextTask={handleNextTask}
                isLastTask={scenario ? scenario.currentTaskIndex >= scenario.tasks.length - 1 : false}
                studentId={sessionId || undefined}
                scenarioId={scenarioId}
                sessionId={sessionId || undefined}
              />
            ) : (
              <EvaluationFeedback
                evaluation={taskEvaluation}
                onClose={handleEvaluationClose}
                onNextTask={handleNextTask}
                isLastTask={scenario ? scenario.currentTaskIndex >= scenario.tasks.length - 1 : false}
              />
            )
          )}
          
          {/* ⭐⭐ 任务结果弹窗（简化版，对齐PBL） */}
          <TaskResultDialog
            open={showTaskResult}
            result={taskResult}
            isLastTask={scenario ? scenario.currentTaskIndex >= scenario.tasks.length - 1 : false}
            currentTaskIndex={scenario?.currentTaskIndex || 0}
            totalTasks={scenario?.tasks.length || 0}
            onNextTask={handleGoToNextTask}
            onRestart={handleRestartTask}
            onExit={handleExitTraining}
          />
          
          {/* ⭐ 导师助手（点击头像呼出，独立于场景 NPC） */}
          {!isScenarioCompleted && !showIntroduction && scenario && sessionId && (
            <MentorAssistant
              scenarioId={scenarioId}
              sessionId={sessionId}
              studentId={user?.id}
              taskContext={scenario.tasks[scenario.currentTaskIndex] ? {
                title: scenario.tasks[scenario.currentTaskIndex].title,
                description: scenario.tasks[scenario.currentTaskIndex].description,
              } : undefined}
              mentorConfig={{
                name: '导师',
                style: 'socratic',
              }}
              onMainScreenRender={(content) => {
                console.log('[主屏渲染] 收到渲染请求', content.type);
                setMainScreenContent(content);
              }}
              onMainScreenClose={() => {
                console.log('[主屏渲染] 关闭渲染');
                setMainScreenContent(null);
              }}
            />
          )}
          
          {/* ⭐ 主屏渲染区（导师助手触发的 HTML/白板渲染） */}
          {mainScreenContent && (
            <MainScreenRenderer
              content={mainScreenContent}
              title={mainScreenContent.type === 'html' ? '交互演示' : '白板'}
              onClose={() => setMainScreenContent(null)}
            />
          )}
        </>
      )}
    </div>
  );
}
