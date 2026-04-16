'use client';

/**
 * 实训场景创作页面（AI 对话引导模式）
 * 
 * 用户通过与 AI 对话，逐步确定实训场景的配置：
 * 1. AI 自动提示知识库中的专业信息（培养目标、毕业要求）
 * 2. 共同商定选择课程章节的教学目标
 * 3. 最终总结提示词，开始创建
 */

import { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useUser } from '@/lib/textbook/UserContext';
import { motion, AnimatePresence } from 'motion/react';
import {
  GraduationCap,
  Sparkles,
  Loader2,
  ArrowLeft,
  Send,
  BookOpen,
  Target,
  Users,
  CheckCircle,
  FileText,
  Network,
  Wand2,
  Bot,
  User,
} from 'lucide-react';
import TrainingTaskProgress from '@/components/training-task-progress';
import { MajorTagSelector } from '@/components/major-tag-selector';
import { authFetch } from '@/lib/utils/auth-fetch';
import { cn } from '@/lib/utils';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  suggestions?: string[];
  chapters?: Chapter[];
  objectives?: Objective[];
  finalPrompt?: string;
}

interface Chapter {
  id: string;
  title: string;
  description?: string;
  hours?: number;
}

interface Objective {
  id: string;
  content: string;
  weight?: number;
}

interface CourseInfo {
  id: string;
  name: string;
  code: string;
  major_id: string;
  major_name: string;
}

type ConversationStage = 'greeting' | 'knowledge_prompt' | 'chapter_selection' | 'objective_selection' | 'summary' | 'ready';

// 包装组件，提供 Suspense 边界
export default function TrainingCreateAIPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-morning-orange animate-spin" />
      </div>
    }>
      <TrainingCreateAIContent />
    </Suspense>
  );
}

function TrainingCreateAIContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();
  
  const courseId = searchParams.get('courseId');
  
  // 课程信息
  const [courseInfo, setCourseInfo] = useState<CourseInfo | null>(null);
  const [loading, setLoading] = useState(true);
  
  // 对话状态
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [stage, setStage] = useState<ConversationStage>('greeting');
  
  // 选择状态
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);
  const [selectedObjectives, setSelectedObjectives] = useState<Objective[]>([]);
  const [finalPrompt, setFinalPrompt] = useState('');
  
  // 专业标签
  const [majorTagId, setMajorTagId] = useState<string>('');
  const [majorTagName, setMajorTagName] = useState<string>('');
  const [majorTagPath, setMajorTagPath] = useState<string>('');
  
  // 创建状态
  const [isCreating, setIsCreating] = useState(false);
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const [createdScenario, setCreatedScenario] = useState<any>(null);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // 获取课程信息
  useEffect(() => {
    if (courseId) {
      fetchCourseInfo();
    } else {
      setLoading(false);
      // 添加欢迎消息
      addAssistantMessage('您好！我是实训设计助手。\n\n请告诉我您想为哪门课程创建实训场景？或者直接描述您想要的实训内容。');
    }
  }, [courseId]);

  // 自动滚动到底部
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // 获取课程信息
  const fetchCourseInfo = async () => {
    try {
      const response = await authFetch(`/api/courses/${courseId}`);
      const data = await response.json();
      
      if (data.success) {
        setCourseInfo(data.data);
        // 开始对话
        startConversation(data.data);
      } else {
        setLoading(false);
        addAssistantMessage('获取课程信息失败。请直接描述您想要的实训场景。');
      }
    } catch (error) {
      console.error('获取课程失败:', error);
      setLoading(false);
      addAssistantMessage('获取课程信息失败。请直接描述您想要的实训场景。');
    }
  };

  // 开始对话
  const startConversation = async (course: CourseInfo) => {
    setLoading(false);
    
    // 调用 AI 开始对话
    await sendMessage('', course);
  };

  // 发送消息
  const sendMessage = async (content: string, course?: CourseInfo) => {
    if (!content && messages.length > 0) return;
    
    // 添加用户消息
    if (content) {
      const userMessage: Message = {
        id: Date.now().toString(),
        role: 'user',
        content,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, userMessage]);
      setInput('');
    }
    
    setIsThinking(true);
    
    try {
      const response = await authFetch('/api/training/create-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, content ? { role: 'user', content } : {}].filter(m => m.role),
          context: {
            courseId: course?.id || courseId,
            courseName: course?.name || courseInfo?.name,
            majorId: course?.major_id || courseInfo?.major_id,
            majorName: course?.major_name || courseInfo?.major_name,
            selectedChapter,
            selectedObjectives: selectedObjectives.map(o => o.content),
            conversationStage: stage,
          },
        }),
      });
      
      const data = await response.json();
      
      if (data.success) {
        const { message, stage: newStage, suggestions, chapters, objectives, finalPrompt } = data.data;
        
        // 更新阶段
        if (newStage) {
          setStage(newStage as ConversationStage);
        }
        
        // 添加 AI 回复
        addAssistantMessage(message, suggestions, chapters, objectives, finalPrompt);
        
        // 如果有最终提示词，保存
        if (finalPrompt) {
          setFinalPrompt(finalPrompt);
        }
      } else {
        addAssistantMessage('抱歉，处理出错了。请重试。');
      }
    } catch (error) {
      console.error('发送消息失败:', error);
      addAssistantMessage('抱歉，网络出错了。请重试。');
    } finally {
      setIsThinking(false);
    }
  };

  // 添加助手消息
  const addAssistantMessage = (
    content: string, 
    suggestions?: string[], 
    chapters?: Chapter[], 
    objectives?: Objective[],
    finalPrompt?: string
  ) => {
    const message: Message = {
      id: (Date.now() + 1).toString(),
      role: 'assistant',
      content,
      timestamp: new Date(),
      suggestions,
      chapters,
      objectives,
      finalPrompt,
    };
    setMessages(prev => [...prev, message]);
  };

  // 选择章节
  const selectChapter = (chapter: Chapter) => {
    setSelectedChapter(chapter);
    sendMessage(`我选择章节：${chapter.title}`);
  };

  // 选择目标
  const toggleObjective = (objective: Objective) => {
    const isSelected = selectedObjectives.some(o => o.id === objective.id);
    if (isSelected) {
      setSelectedObjectives(prev => prev.filter(o => o.id !== objective.id));
    } else {
      setSelectedObjectives(prev => [...prev, objective]);
    }
  };

  // 确认目标选择
  const confirmObjectives = () => {
    if (selectedObjectives.length > 0) {
      const content = `我选择的教学目标：\n${selectedObjectives.map(o => `- ${o.content}`).join('\n')}`;
      sendMessage(content);
    }
  };

  // 点击建议
  const clickSuggestion = (suggestion: string) => {
    sendMessage(suggestion);
  };

  // 开始创建
  const handleCreate = async () => {
    if (!finalPrompt) {
      alert('请先完成对话，确定实训场景配置');
      return;
    }
    
    setIsCreating(true);
    setCurrentJobId(null);
    
    try {
      // 创建异步任务
      const response = await fetch('/api/training/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: selectedChapter?.title || '实训场景',
          scenarioType: 'custom',
          scenarioTypeDescription: finalPrompt,
          courseId,
          userId: user?.id,
          nickname: user?.nickname,
          // 专业标签
          majorTagId,
          majorTagName,
          majorTagPath,
          // 可选参数
          userRole: '学员',
          difficulty: 'medium',
          learningObjectives: selectedObjectives.map(o => o.content),
          duration: 30,
        }),
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || '创建任务失败');
      }
      
      const data = await response.json();
      
      // 保存任务 ID
      setCurrentJobId(data.jobId);
      
    } catch (error: any) {
      console.error('创建任务失败:', error);
      alert(error.message || '创建任务失败，请重试');
      setIsCreating(false);
    }
  };
  
  // 任务完成回调
  const handleTaskComplete = (result: any) => {
    console.log('任务完成:', result);
    setCreatedScenario(result.scenario);
    setIsCreating(false);
  };
  
  // 任务错误回调
  const handleTaskError = (error: string) => {
    console.error('任务失败:', error);
    alert(`任务失败: ${error}`);
    setIsCreating(false);
    setCurrentJobId(null);
  };
  
  // 取消任务
  const handleCancelTask = () => {
    setIsCreating(false);
    setCurrentJobId(null);
    setCreatedScenario(null);
  };

  // 渲染消息内容
  const renderMessageContent = (message: Message) => {
    return (
      <div className="space-y-3">
        {/* 主要内容 */}
        <div className="prose prose-sm max-w-none">
          {message.content.split('\n').map((line, i) => (
            <p key={i} className="mb-1 last:mb-0">{line}</p>
          ))}
        </div>
        
        {/* 章节选择 */}
        {message.chapters && message.chapters.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="text-sm text-warm-wood/60">请选择章节：</p>
            <div className="grid gap-2">
              {message.chapters.map((chapter, index) => (
                <button
                  key={chapter.id || `chapter-${index}`}
                  onClick={() => selectChapter(chapter)}
                  className={cn(
                    'w-full text-left px-4 py-3 rounded-xl border transition-all',
                    selectedChapter?.id === chapter.id
                      ? 'border-morning-orange bg-morning-orange/10 text-warm-wood'
                      : 'border-warm-wood/20 hover:border-morning-orange/50 text-warm-wood/80'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{chapter.title}</span>
                    {chapter.hours && (
                      <span className="text-xs text-warm-wood/50">{chapter.hours}学时</span>
                    )}
                  </div>
                  {chapter.description && (
                    <p className="text-sm text-warm-wood/50 mt-1">{chapter.description}</p>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
        
        {/* 目标选择 */}
        {message.objectives && message.objectives.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="text-sm text-warm-wood/60">请选择教学目标（可多选）：</p>
            <div className="space-y-2">
              {message.objectives.map((objective, index) => {
                const isSelected = selectedObjectives.some(o => o.id === objective.id);
                return (
                  <button
                    key={objective.id || `obj-${index}`}
                    onClick={() => toggleObjective(objective)}
                    className={cn(
                      'w-full text-left px-4 py-3 rounded-xl border transition-all',
                      isSelected
                        ? 'border-mint-green bg-mint-green/10 text-warm-wood'
                        : 'border-warm-wood/20 hover:border-mint-green/50 text-warm-wood/80'
                    )}
                  >
                    <div className="flex items-start gap-2">
                      {isSelected && <CheckCircle className="w-4 h-4 text-mint-green mt-0.5" />}
                      <span>{objective.content}</span>
                    </div>
                  </button>
                );
              })}
            </div>
            {selectedObjectives.length > 0 && (
              <button
                onClick={confirmObjectives}
                className="mt-2 w-full py-2 bg-morning-orange text-white rounded-xl font-medium hover:bg-morning-orange/90 transition-colors"
              >
                确认选择（{selectedObjectives.length} 个目标）
              </button>
            )}
          </div>
        )}
        
        {/* 建议按钮 */}
        {message.suggestions && message.suggestions.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-3">
            {message.suggestions.map((suggestion, i) => (
              <button
                key={i}
                onClick={() => clickSuggestion(suggestion)}
                className="px-3 py-1.5 text-sm bg-warm-wood/5 text-warm-wood/70 rounded-full hover:bg-warm-wood/10 transition-colors"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}
        
        {/* 最终提示词 */}
        {message.finalPrompt && (
          <div className="mt-4 p-4 bg-sky-blue/10 border border-sky-blue/20 rounded-xl">
            <p className="text-sm text-warm-wood/60 mb-2">📋 生成的实训场景提示词：</p>
            <p className="text-sm text-warm-wood">{message.finalPrompt}</p>
          </div>
        )}
      </div>
    );
  };

  // 创建成功界面
  if (createdScenario) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white rounded-2xl shadow-lg p-8 max-w-md w-full text-center"
        >
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-mint-green/20 flex items-center justify-center">
            <CheckCircle className="w-8 h-8 text-mint-green" />
          </div>
          <h2 className="text-xl font-bold text-warm-wood mb-2">实训场景创建成功！</h2>
          <p className="text-warm-wood/60 mb-6">{createdScenario.title}</p>
          <div className="flex gap-3">
            <button
              onClick={() => router.push('/teacher/training')}
              className="flex-1 px-4 py-3 bg-morning-orange text-white rounded-xl font-medium hover:bg-morning-orange/90 transition-colors"
            >
              前往管理
            </button>
            <button
              onClick={() => router.push(`/student/training/${createdScenario.id}`)}
              className="flex-1 px-4 py-3 border border-warm-wood/20 text-warm-wood rounded-xl font-medium hover:bg-warm-wood/5 transition-colors"
            >
              立即预览
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream-white flex flex-col">
      {/* 顶部导航 */}
      <header className="bg-white border-b border-warm-wood/10 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center gap-4">
          <button
            onClick={() => router.back()}
            className="p-2 hover:bg-warm-wood/5 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-warm-wood" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-warm-wood">AI 实训设计助手</h1>
              {courseInfo && (
                <p className="text-xs text-warm-wood/50">{courseInfo.name}</p>
              )}
            </div>
          </div>
          <div className="ml-auto">
            {stage === 'ready' && (
              <button
                onClick={handleCreate}
                disabled={isCreating}
                className="flex items-center gap-2 px-4 py-2 bg-morning-orange text-white rounded-xl font-medium hover:bg-morning-orange/90 disabled:opacity-50 transition-colors"
              >
                {isCreating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    任务已创建
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    开始创建
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 对话区域 */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-6 py-8">
          {loading ? (
            <div className="flex items-center justify-center h-64">
              <Loader2 className="w-8 h-8 text-morning-orange animate-spin" />
            </div>
          ) : (
            <div className="space-y-6">
              <AnimatePresence>
                {messages.map((message) => (
                  <motion.div
                    key={message.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className={cn(
                      'flex gap-3',
                      message.role === 'user' ? 'flex-row-reverse' : ''
                    )}
                  >
                    {/* 头像 */}
                    <div className={cn(
                      'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
                      message.role === 'user'
                        ? 'bg-morning-orange/10'
                        : 'bg-gradient-to-br from-morning-orange to-morning-orange/80'
                    )}>
                      {message.role === 'user' ? (
                        <User className="w-5 h-5 text-morning-orange" />
                      ) : (
                        <Bot className="w-5 h-5 text-white" />
                      )}
                    </div>
                    
                    {/* 消息内容 */}
                    <div className={cn(
                      'max-w-[80%] rounded-2xl px-4 py-3',
                      message.role === 'user'
                        ? 'bg-morning-orange text-white'
                        : 'bg-white border border-warm-wood/10'
                    )}>
                      {renderMessageContent(message)}
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
              
              {/* AI 思考中 */}
              {isThinking && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex gap-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center">
                    <Bot className="w-5 h-5 text-white" />
                  </div>
                  <div className="bg-white border border-warm-wood/10 rounded-2xl px-4 py-3">
                    <div className="flex items-center gap-2 text-warm-wood/60">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span className="text-sm">思考中...</span>
                    </div>
                  </div>
                </motion.div>
              )}
              
              {/* 任务进度 */}
              {isCreating && currentJobId && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="flex gap-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center">
                    <Bot className="w-5 h-5 text-white" />
                  </div>
                  <div className="flex-1">
                    <TrainingTaskProgress
                      jobId={currentJobId}
                      onComplete={handleTaskComplete}
                      onError={handleTaskError}
                      compact={true}
                    />
                  </div>
                </motion.div>
              )}
              
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>
      </main>

      {/* 专业标签选择区域（仅在准备创建时显示） */}
      {stage === 'ready' && (
        <div className="bg-white border-t border-warm-wood/10">
          <div className="max-w-3xl mx-auto px-6 py-4">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-sm text-warm-wood/60">
                <BookOpen className="w-4 h-4" />
                <span>专业标签</span>
              </div>
              <div className="flex-1 max-w-xs">
                <MajorTagSelector
                  value={majorTagId}
                  onChange={(id, name, path) => {
                    setMajorTagId(id);
                    setMajorTagName(name);
                    setMajorTagPath(path);
                  }}
                  placeholder="选择专业标签增强提示词"
                />
              </div>
              {majorTagName && (
                <div className="flex items-center gap-2 px-3 py-1.5 bg-mint-green/10 text-mint-green rounded-lg text-sm">
                  <CheckCircle className="w-4 h-4" />
                  <span>{majorTagName}</span>
                </div>
              )}
            </div>
            <p className="text-xs text-warm-wood/40 mt-2">
              选择专业标签可以增强 AI 提示词，生成更贴合专业特点的实训场景
            </p>
          </div>
        </div>
      )}

      {/* 输入区域 */}
      <footer className="bg-white border-t border-warm-wood/10 sticky bottom-0">
        <div className="max-w-3xl mx-auto px-6 py-4">
          <div className="flex items-end gap-3">
            <div className="flex-1 relative">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (input.trim() && !isThinking) {
                      sendMessage(input.trim());
                    }
                  }
                }}
                placeholder="输入您的回复..."
                rows={1}
                className="w-full px-4 py-3 bg-cream-white border border-warm-wood/20 rounded-xl resize-none focus:ring-2 focus:ring-morning-orange/50 focus:border-morning-orange/50 transition-all"
                style={{ minHeight: '48px', maxHeight: '120px' }}
              />
            </div>
            <button
              onClick={() => input.trim() && !isThinking && sendMessage(input.trim())}
              disabled={!input.trim() || isThinking}
              className="p-3 bg-morning-orange text-white rounded-xl disabled:opacity-50 disabled:cursor-not-allowed hover:bg-morning-orange/90 transition-colors"
            >
              <Send className="w-5 h-5" />
            </button>
          </div>
          <p className="text-xs text-warm-wood/40 mt-2 text-center">
            按 Enter 发送，Shift + Enter 换行
          </p>
        </div>
      </footer>
    </div>
  );
}
