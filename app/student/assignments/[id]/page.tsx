'use client';

import { useState, useEffect, Suspense, use } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/lib/textbook/UserContext';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronRight,
  ChevronLeft,
  Clock,
  Send,
  CheckCircle,
  AlertCircle,
  FileText,
  Award,
  HelpCircle,
  CheckSquare,
  Edit3,
  Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { performLogout } from '@/lib/auth/logout';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';
import type { Assignment, Question, QuestionType, QuestionOption } from '@/lib/modules/assignment/types';

// 答案类型
interface AnswerData {
  questionId: string;
  type: QuestionType;
  answer: string | string[];
}

export default function AssignmentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="text-warm-wood/50">加载中...</div>
      </div>
    }>
      <AssignmentContent assignmentId={resolvedParams.id} />
    </Suspense>
  );
}

function AssignmentContent({ assignmentId }: { assignmentId: string }) {
  const { user, isLoading: userLoading, redirectToAuth } = useUser();
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [answers, setAnswers] = useState<Map<string, AnswerData>>(new Map());
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<any>(null);
  const [showResult, setShowResult] = useState(false);
  const [startTime, setStartTime] = useState<Date | null>(null);
  const router = useRouter();

  // 获取作业详情
  useEffect(() => {
    if (!userLoading && !user) {
      redirectToAuth();
      return;
    }
    if (user && assignmentId) {
      fetchAssignment();
      setStartTime(new Date());
    }
  }, [user, userLoading, assignmentId, router]);

  const fetchAssignment = async () => {
    setIsLoading(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      const res = await fetch(`/api/assignments/${assignmentId}`, {
        credentials: 'include',
        headers,
      });
      const data = await res.json();
      if (data.error) {
        alert(data.error);
        router.push('/student/assignments');
        return;
      }
      setAssignment(data);
      
      // 初始化答案
      const initialAnswers = new Map<string, AnswerData>();
      data.questions?.forEach((q: Question) => {
        initialAnswers.set(q.id, {
          questionId: q.id,
          type: q.type,
          answer: q.type === 'multiple_choice' ? [] : '',
        });
      });
      setAnswers(initialAnswers);
    } catch (error) {
      console.error('获取作业详情失败:', error);
      alert('获取作业详情失败');
      router.push('/student/assignments');
    } finally {
      setIsLoading(false);
    }
  };

  // 更新答案
  const updateAnswer = (questionId: string, answer: string | string[]) => {
    setAnswers(prev => {
      const newAnswers = new Map(prev);
      const existing = newAnswers.get(questionId);
      if (existing) {
        newAnswers.set(questionId, { ...existing, answer });
      }
      return newAnswers;
    });
  };

  // 提交作业
  const handleSubmit = async () => {
    if (!assignment || !user) return;
    
    // 检查是否有未答题目
    const unansweredCount = assignment.questions.filter(q => {
      const ans = answers.get(q.id);
      if (!ans) return true;
      if (Array.isArray(ans.answer)) return ans.answer.length === 0;
      return !ans.answer;
    }).length;
    
    if (unansweredCount > 0) {
      if (!confirm(`还有 ${unansweredCount} 道题未作答，确定要提交吗？`)) {
        return;
      }
    }
    
    setIsSubmitting(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      const timeSpent = startTime ? Math.floor((new Date().getTime() - startTime.getTime()) / 1000) : 0;
      
      const res = await fetch(`/api/assignments/${assignmentId}/submissions`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          answers: Array.from(answers.values()),
          timeSpent,
        }),
      });
      
      const data = await res.json();
      if (data.error) {
        alert(data.error);
        return;
      }
      
      setSubmissionResult(data);
      setShowResult(true);
    } catch (error) {
      console.error('提交失败:', error);
      alert('提交失败，请稍后重试');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 获取题型图标
  const getQuestionTypeIcon = (type: QuestionType) => {
    const icons: Record<QuestionType, any> = {
      single_choice: CheckCircle,
      multiple_choice: CheckSquare,
      true_false: CheckCircle,
      fill_blank: Edit3,
      short_answer: FileText,
      essay: FileText,
      code: FileText,
    };
    return icons[type] || HelpCircle;
  };

  // 获取题型名称
  const getQuestionTypeName = (type: QuestionType) => {
    const names: Record<QuestionType, string> = {
      single_choice: '单选题',
      multiple_choice: '多选题',
      true_false: '判断题',
      fill_blank: '填空题',
      short_answer: '简答题',
      essay: '论述题',
      code: '编程题',
    };
    return names[type] || '未知题型';
  };

  if (userLoading || isLoading) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-morning-orange border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-warm-wood/60">加载中...</p>
        </div>
      </div>
    );
  }

  if (!user || !assignment) {
    return null;
  }

  const currentQuestion = assignment.questions[currentQuestionIndex];
  const currentAnswer = answers.get(currentQuestion?.id);
  const answeredCount = Array.from(answers.values()).filter(a => {
    if (Array.isArray(a.answer)) return a.answer.length > 0;
    return !!a.answer;
  }).length;
  const progress = assignment.questions.length > 0 
    ? Math.round((answeredCount / assignment.questions.length) * 100) 
    : 0;

  // 显示提交结果
  if (showResult && submissionResult) {
    return (
      <div className="min-h-screen bg-cream-white">
        <header className="sticky top-0 z-50 bg-cream-white/80 backdrop-blur-xl border-b border-warm-wood/10">
          <div className="max-w-7xl mx-auto px-6 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => router.push('/student/assignments')}
                  className="p-2 rounded-lg hover:bg-warm-wood/5 transition-colors"
                >
                  <ChevronRight className="w-5 h-5 text-warm-wood rotate-180" />
                </button>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-mint-green to-mint-green/80 flex items-center justify-center">
                    <Award className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h1 className="text-xl font-bold text-warm-wood">提交成功</h1>
                    <p className="text-xs text-warm-wood/50">{assignment.title}</p>
                  </div>
                </div>
              </div>
              <UserAvatarDropdown user={user} onLogout={() => performLogout()} />
            </div>
          </div>
        </header>

        <main className="max-w-3xl mx-auto px-6 py-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-2xl shadow-sm border border-warm-wood/10 p-8 text-center"
          >
            <div className="w-20 h-20 rounded-full bg-mint-green/10 flex items-center justify-center mx-auto mb-6">
              <CheckCircle className="w-10 h-10 text-mint-green" />
            </div>
            
            <h2 className="text-2xl font-bold text-warm-wood mb-2">作业已提交</h2>
            <p className="text-warm-wood/60 mb-8">您的答案已成功提交，请等待老师批改</p>
            
            {/* 得分展示 */}
            {submissionResult.score !== undefined && (
              <div className="mb-8 p-6 rounded-xl bg-cream-white">
                <div className="text-4xl font-bold text-morning-orange mb-2">
                  {submissionResult.score} / {assignment.totalPoints}
                </div>
                <div className="text-warm-wood/60 text-sm">
                  自动评分已生成，等待老师确认
                </div>
              </div>
            )}
            
            {/* 答题统计 */}
            <div className="grid grid-cols-3 gap-4 mb-8">
              <div className="p-4 rounded-xl bg-cream-white">
                <div className="text-2xl font-bold text-warm-wood">{assignment.questions.length}</div>
                <div className="text-sm text-warm-wood/60">总题数</div>
              </div>
              <div className="p-4 rounded-xl bg-cream-white">
                <div className="text-2xl font-bold text-mint-green">{answeredCount}</div>
                <div className="text-sm text-warm-wood/60">已作答</div>
              </div>
              <div className="p-4 rounded-xl bg-cream-white">
                <div className="text-2xl font-bold text-coral-red">{assignment.questions.length - answeredCount}</div>
                <div className="text-sm text-warm-wood/60">未作答</div>
              </div>
            </div>
            
            <button
              onClick={() => router.push('/student/assignments')}
              className="px-8 py-3 rounded-xl bg-warm-wood text-cream-white font-medium hover:bg-warm-wood/90 transition-colors"
            >
              返回作业列表
            </button>
          </motion.div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream-white">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-cream-white/80 backdrop-blur-xl border-b border-warm-wood/10">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={() => router.push('/student/assignments')}
                className="p-2 rounded-lg hover:bg-warm-wood/5 transition-colors"
              >
                <ChevronRight className="w-5 h-5 text-warm-wood rotate-180" />
              </button>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-blue to-sky-blue/80 flex items-center justify-center">
                  <FileText className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h1 className="text-lg font-bold text-warm-wood">{assignment.title}</h1>
                  <div className="flex items-center gap-3 text-xs text-warm-wood/50">
                    <span>共 {assignment.questions.length} 题</span>
                    <span>总分 {assignment.totalPoints} 分</span>
                    {assignment.duration && (
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {assignment.duration} 分钟
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
            <UserAvatarDropdown user={user} onLogout={() => performLogout()} />
          </div>
          
          {/* 进度条 */}
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-warm-wood/60 mb-2">
              <span>答题进度</span>
              <span>{answeredCount} / {assignment.questions.length}</span>
            </div>
            <div className="h-2 bg-warm-wood/10 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-morning-orange"
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        {/* 题目导航 */}
        <div className="mb-6 flex flex-wrap gap-2">
          {assignment.questions.map((q, index) => {
            const ans = answers.get(q.id);
            const isAnswered = ans && (Array.isArray(ans.answer) ? ans.answer.length > 0 : !!ans.answer);
            const isCurrent = index === currentQuestionIndex;
            
            return (
              <button
                key={q.id}
                onClick={() => setCurrentQuestionIndex(index)}
                className={cn(
                  'w-10 h-10 rounded-lg text-sm font-medium transition-all',
                  isCurrent && 'ring-2 ring-morning-orange ring-offset-2',
                  isAnswered
                    ? 'bg-mint-green text-white'
                    : 'bg-warm-wood/5 text-warm-wood/60 hover:bg-warm-wood/10'
                )}
              >
                {index + 1}
              </button>
            );
          })}
        </div>

        {/* 当前题目 */}
        <AnimatePresence mode="wait">
          {currentQuestion && (
            <motion.div
              key={currentQuestion.id}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="bg-white rounded-2xl shadow-sm border border-warm-wood/10 overflow-hidden"
            >
              {/* 题目头部 */}
              <div className="px-6 py-4 border-b border-warm-wood/5 bg-cream-white/50">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-bold text-warm-wood">
                      第 {currentQuestionIndex + 1} 题
                    </span>
                    <span className={cn(
                      'px-2 py-0.5 rounded text-xs',
                      'bg-sky-blue/10 text-sky-blue'
                    )}>
                      {getQuestionTypeName(currentQuestion.type)}
                    </span>
                  </div>
                  <span className="text-sm text-warm-wood/60 ml-auto">
                    {currentQuestion.points} 分
                  </span>
                </div>
              </div>

              {/* 题目内容 */}
              <div className="p-6">
                <div className="text-warm-wood text-lg mb-6 whitespace-pre-wrap">
                  {currentQuestion.content}
                </div>

                {/* 选项区域 */}
                {['single_choice', 'multiple_choice', 'true_false'].includes(currentQuestion.type) && (
                  <div className="space-y-3">
                    {currentQuestion.options?.map((option: QuestionOption) => {
                      const isSelected = currentQuestion.type === 'multiple_choice'
                        ? (currentAnswer?.answer as string[])?.includes(option.id)
                        : currentAnswer?.answer === option.id;
                      
                      return (
                        <button
                          key={option.id}
                          onClick={() => {
                            if (currentQuestion.type === 'multiple_choice') {
                              const current = (currentAnswer?.answer as string[]) || [];
                              const newAnswer = isSelected
                                ? current.filter(id => id !== option.id)
                                : [...current, option.id];
                              updateAnswer(currentQuestion.id, newAnswer);
                            } else {
                              updateAnswer(currentQuestion.id, option.id);
                            }
                          }}
                          className={cn(
                            'w-full p-4 rounded-xl border-2 text-left transition-all',
                            isSelected
                              ? 'border-morning-orange bg-morning-orange/5'
                              : 'border-warm-wood/10 hover:border-warm-wood/30'
                          )}
                        >
                          <div className="flex items-start gap-3">
                            <div className={cn(
                              'w-6 h-6 rounded-full border-2 flex items-center justify-center flex-shrink-0 mt-0.5',
                              isSelected
                                ? 'border-morning-orange bg-morning-orange'
                                : 'border-warm-wood/30'
                            )}>
                              {isSelected && (
                                <CheckCircle className="w-4 h-4 text-white" />
                              )}
                            </div>
                            <span className="text-warm-wood">{option.content}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 填空题 */}
                {currentQuestion.type === 'fill_blank' && (
                  <input
                    type="text"
                    value={(currentAnswer?.answer as string) || ''}
                    onChange={(e) => updateAnswer(currentQuestion.id, e.target.value)}
                    placeholder="请输入答案"
                    className="w-full p-4 rounded-xl border-2 border-warm-wood/10 focus:border-morning-orange focus:outline-none transition-colors"
                  />
                )}

                {/* 简答题 / 论述题 */}
                {['short_answer', 'essay'].includes(currentQuestion.type) && (
                  <textarea
                    value={(currentAnswer?.answer as string) || ''}
                    onChange={(e) => updateAnswer(currentQuestion.id, e.target.value)}
                    placeholder="请输入答案..."
                    rows={currentQuestion.type === 'essay' ? 10 : 5}
                    className="w-full p-4 rounded-xl border-2 border-warm-wood/10 focus:border-morning-orange focus:outline-none transition-colors resize-none"
                  />
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 底部操作栏 */}
        <div className="mt-6 flex items-center justify-between">
          <button
            onClick={() => setCurrentQuestionIndex(Math.max(0, currentQuestionIndex - 1))}
            disabled={currentQuestionIndex === 0}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-lg transition-colors',
              currentQuestionIndex === 0
                ? 'text-warm-wood/30 cursor-not-allowed'
                : 'text-warm-wood hover:bg-warm-wood/5'
            )}
          >
            <ChevronLeft className="w-5 h-5" />
            上一题
          </button>
          
          <div className="flex items-center gap-3">
            {currentQuestionIndex < assignment.questions.length - 1 ? (
              <button
                onClick={() => setCurrentQuestionIndex(currentQuestionIndex + 1)}
                className="flex items-center gap-2 px-6 py-2 rounded-lg bg-warm-wood text-cream-white hover:bg-warm-wood/90 transition-colors"
              >
                下一题
                <ChevronRight className="w-5 h-5" />
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className={cn(
                  'flex items-center gap-2 px-6 py-2 rounded-lg transition-colors',
                  isSubmitting
                    ? 'bg-warm-wood/50 text-cream-white/70 cursor-not-allowed'
                    : 'bg-morning-orange text-white hover:bg-morning-orange/90'
                )}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    提交中...
                  </>
                ) : (
                  <>
                    <Send className="w-5 h-5" />
                    提交作业
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
