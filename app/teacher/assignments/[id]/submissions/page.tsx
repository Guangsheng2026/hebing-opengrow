'use client';

import { useState, useEffect, Suspense, use } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/use-auth';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronRight,
  Users,
  Clock,
  Award,
  CheckCircle,
  AlertCircle,
  FileText,
  Send,
  Loader2,
  Eye,
  Check,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { performLogout } from '@/lib/auth/logout';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';
import type { Assignment, Question, Submission } from '@/lib/modules/assignment/types';

// 提交记录扩展（含学生信息）
interface SubmissionWithStudent extends Submission {
  student?: {
    id: string;
    name: string;
    email?: string;
  };
}

export default function SubmissionsPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="text-warm-wood/50">加载中...</div>
      </div>
    }>
      <SubmissionsContent assignmentId={resolvedParams.id} />
    </Suspense>
  );
}

function SubmissionsContent({ assignmentId }: { assignmentId: string }) {
  const { user, loading: userLoading } = useAuth({
    allowedUserTypes: ['teacher', 'major_admin', 'platform_admin', 'tenant_admin', 'college_admin'],
  });
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionWithStudent[]>([]);
  const [selectedSubmission, setSelectedSubmission] = useState<SubmissionWithStudent | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGrading, setIsGrading] = useState(false);
  const [scores, setScores] = useState<Map<string, { score: number; feedback: string }>>(new Map());
  const [overallFeedback, setOverallFeedback] = useState('');
  const router = useRouter();

  useEffect(() => {
    if (!userLoading && !user) {
      router.push('/auth');
      return;
    }
    if (user && assignmentId) {
      fetchData();
    }
  }, [user, userLoading, assignmentId, router]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      // 获取作业详情
      const assignmentRes = await fetch(`/api/assignments/${assignmentId}`, {
        credentials: 'include',
        headers,
      });
      const assignmentData = await assignmentRes.json();
      if (assignmentData.error) {
        alert(assignmentData.error);
        router.push('/teacher/assignments');
        return;
      }
      setAssignment(assignmentData);
      
      // 获取提交列表
      const submissionsRes = await fetch(`/api/assignments/${assignmentId}/submissions`, {
        credentials: 'include',
        headers,
      });
      const submissionsData = await submissionsRes.json();
      setSubmissions(submissionsData.data || []);
    } catch (error) {
      console.error('获取数据失败:', error);
      alert('获取数据失败');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGrade = async () => {
    if (!selectedSubmission || !assignment) return;
    
    setIsGrading(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      const res = await fetch(`/api/submissions/${selectedSubmission.id}/grade`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          scores: Array.from(scores.entries()).map(([questionId, data]) => ({
            questionId,
            score: data.score,
            feedback: data.feedback,
          })),
          overallFeedback,
        }),
      });
      
      const data = await res.json();
      if (data.error) {
        alert(data.error);
        return;
      }
      
      // 更新提交列表
      setSubmissions(prev => prev.map(s => 
        s.id === selectedSubmission.id ? { ...s, ...data } : s
      ));
      
      setSelectedSubmission(null);
      setScores(new Map());
      setOverallFeedback('');
      alert('评分成功');
    } catch (error) {
      console.error('评分失败:', error);
      alert('评分失败，请稍后重试');
    } finally {
      setIsGrading(false);
    }
  };

  const getStatusLabel = (status: string) => {
    const map: Record<string, { label: string; color: string }> = {
      pending: { label: '待评分', color: 'text-morning-orange' },
      submitted: { label: '已提交', color: 'text-sky-blue' },
      grading: { label: '批改中', color: 'text-sky-blue' },
      graded: { label: '已批改', color: 'text-mint-green' },
      returned: { label: '已退回', color: 'text-coral-red' },
    };
    return map[status] || { label: status, color: 'text-warm-wood' };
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

  // 统计数据
  const totalSubmissions = submissions.length;
  const gradedCount = submissions.filter(s => s.status === 'graded').length;
  const pendingCount = totalSubmissions - gradedCount;

  return (
    <div className="min-h-screen bg-cream-white">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-cream-white/80 backdrop-blur-xl border-b border-warm-wood/10">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={() => router.push('/teacher/assignments')}
                className="p-2 rounded-lg hover:bg-warm-wood/5 transition-colors"
              >
                <ChevronRight className="w-5 h-5 text-warm-wood rotate-180" />
              </button>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center">
                  <FileText className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-warm-wood">{assignment.title}</h1>
                  <p className="text-xs text-warm-wood/50">学生提交列表</p>
                </div>
              </div>
            </div>
            <UserAvatarDropdown user={user} onLogout={() => performLogout()} />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* 统计卡片 */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          <div className="bg-white rounded-xl p-4 border border-warm-wood/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-sky-blue/10 flex items-center justify-center">
                <Users className="w-5 h-5 text-sky-blue" />
              </div>
              <div>
                <div className="text-2xl font-bold text-warm-wood">{totalSubmissions}</div>
                <div className="text-sm text-warm-wood/60">提交总数</div>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-warm-wood/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-mint-green/10 flex items-center justify-center">
                <CheckCircle className="w-5 h-5 text-mint-green" />
              </div>
              <div>
                <div className="text-2xl font-bold text-warm-wood">{gradedCount}</div>
                <div className="text-sm text-warm-wood/60">已批改</div>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-warm-wood/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-morning-orange/10 flex items-center justify-center">
                <Clock className="w-5 h-5 text-morning-orange" />
              </div>
              <div>
                <div className="text-2xl font-bold text-warm-wood">{pendingCount}</div>
                <div className="text-sm text-warm-wood/60">待批改</div>
              </div>
            </div>
          </div>
        </div>

        {/* 提交列表 */}
        <div className="bg-white rounded-2xl border border-warm-wood/10 overflow-hidden">
          <div className="px-6 py-4 border-b border-warm-wood/5 bg-cream-white/50">
            <h2 className="font-medium text-warm-wood">提交记录</h2>
          </div>
          
          {submissions.length === 0 ? (
            <div className="p-12 text-center text-warm-wood/50">
              <AlertCircle className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>暂无学生提交</p>
            </div>
          ) : (
            <div className="divide-y divide-warm-wood/5">
              {submissions.map((submission) => {
                const status = getStatusLabel(submission.status);
                return (
                  <button
                    key={submission.id}
                    onClick={() => {
                      setSelectedSubmission(submission);
                      // 初始化评分数据
                      const newScores = new Map<string, { score: number; feedback: string }>();
                      submission.grading?.questionResults?.forEach(result => {
                        newScores.set(result.questionId, {
                          score: result.score,
                          feedback: result.feedback || '',
                        });
                      });
                      setScores(newScores);
                      setOverallFeedback(submission.feedback || '');
                    }}
                    className="w-full px-6 py-4 flex items-center justify-between hover:bg-warm-wood/5 transition-colors text-left"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-full bg-warm-wood/10 flex items-center justify-center">
                        <span className="text-sm font-medium text-warm-wood">
                          {submission.student?.name?.charAt(0) || '学'}
                        </span>
                      </div>
                      <div>
                        <div className="font-medium text-warm-wood">
                          {submission.student?.name || `学生 ${submission.studentId.slice(0, 8)}`}
                        </div>
                        <div className="text-sm text-warm-wood/50">
                          提交于 {submission.submittedAt 
                            ? new Date(submission.submittedAt).toLocaleString('zh-CN')
                            : '未知时间'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      {submission.score !== undefined && (
                        <div className="text-right">
                          <div className="font-bold text-warm-wood">
                            {submission.score} / {submission.totalPoints}
                          </div>
                          <div className="text-sm text-warm-wood/50">
                            {submission.percentage?.toFixed(1)}%
                          </div>
                        </div>
                      )}
                      <span className={cn('text-sm font-medium', status.color)}>
                        {status.label}
                      </span>
                      <ChevronRight className="w-5 h-5 text-warm-wood/30" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* 批改弹窗 */}
      <AnimatePresence>
        {selectedSubmission && assignment && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
            onClick={() => setSelectedSubmission(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col"
              onClick={e => e.stopPropagation()}
            >
              {/* 弹窗头部 */}
              <div className="px-6 py-4 border-b border-warm-wood/10 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-warm-wood">批改作业</h3>
                  <p className="text-sm text-warm-wood/50">
                    {selectedSubmission.student?.name || `学生 ${selectedSubmission.studentId.slice(0, 8)}`}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedSubmission(null)}
                  className="p-2 rounded-lg hover:bg-warm-wood/5 transition-colors"
                >
                  <X className="w-5 h-5 text-warm-wood" />
                </button>
              </div>

              {/* 题目列表 */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {assignment.questions.map((question, index) => {
                  const answer = selectedSubmission.answers.find(a => a.questionId === question.id);
                  const result = selectedSubmission.grading?.questionResults?.find(
                    r => r.questionId === question.id
                  );
                  const currentScore = scores.get(question.id);
                  
                  return (
                    <div key={question.id} className="bg-cream-white rounded-xl p-4">
                      <div className="flex items-start justify-between mb-4">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-warm-wood">第 {index + 1} 题</span>
                          <span className="text-xs px-2 py-0.5 rounded bg-sky-blue/10 text-sky-blue">
                            {question.points} 分
                          </span>
                        </div>
                        {result?.isCorrect !== undefined && (
                          <span className={cn(
                            'text-xs font-medium',
                            result.isCorrect ? 'text-mint-green' : 'text-coral-red'
                          )}>
                            {result.isCorrect ? '正确' : '错误'}
                          </span>
                        )}
                      </div>
                      
                      <div className="text-warm-wood mb-4 whitespace-pre-wrap">
                        {question.content}
                      </div>

                      {/* 学生答案 */}
                      <div className="mb-4">
                        <div className="text-sm text-warm-wood/60 mb-1">学生答案：</div>
                        <div className="text-warm-wood">
                          {Array.isArray(answer?.answer) 
                            ? answer?.answer.join(', ')
                            : answer?.answer || '未作答'}
                        </div>
                      </div>

                      {/* 正确答案（客观题） */}
                      {['single_choice', 'multiple_choice', 'true_false'].includes(question.type) && (
                        <div className="mb-4">
                          <div className="text-sm text-warm-wood/60 mb-1">正确答案：</div>
                          <div className="text-mint-green">
                            {Array.isArray(question.correctAnswer)
                              ? question.correctAnswer.join(', ')
                              : question.correctAnswer}
                          </div>
                        </div>
                      )}

                      {/* 评分区域 */}
                      <div className="border-t border-warm-wood/10 pt-4 mt-4">
                        <div className="flex items-center gap-4">
                          <label className="text-sm text-warm-wood/60">评分：</label>
                          <input
                            type="number"
                            min={0}
                            max={question.points}
                            value={currentScore?.score ?? result?.score ?? 0}
                            onChange={(e) => {
                              const newScores = new Map(scores);
                              newScores.set(question.id, {
                                score: parseInt(e.target.value) || 0,
                                feedback: currentScore?.feedback || '',
                              });
                              setScores(newScores);
                            }}
                            className="w-20 px-3 py-1 rounded border border-warm-wood/20 focus:border-morning-orange focus:outline-none"
                          />
                          <span className="text-sm text-warm-wood/60">/ {question.points} 分</span>
                        </div>
                        
                        <div className="mt-3">
                          <label className="text-sm text-warm-wood/60 block mb-1">点评：</label>
                          <input
                            type="text"
                            placeholder="可选，填写本题点评"
                            value={currentScore?.feedback ?? result?.feedback ?? ''}
                            onChange={(e) => {
                              const newScores = new Map(scores);
                              newScores.set(question.id, {
                                score: currentScore?.score ?? result?.score ?? 0,
                                feedback: e.target.value,
                              });
                              setScores(newScores);
                            }}
                            className="w-full px-3 py-2 rounded border border-warm-wood/20 focus:border-morning-orange focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* 总体评语 */}
                <div className="bg-cream-white rounded-xl p-4">
                  <label className="text-sm font-medium text-warm-wood block mb-2">
                    总体评语（可选）
                  </label>
                  <textarea
                    value={overallFeedback}
                    onChange={(e) => setOverallFeedback(e.target.value)}
                    placeholder="填写总体评价..."
                    rows={3}
                    className="w-full px-3 py-2 rounded border border-warm-wood/20 focus:border-morning-orange focus:outline-none resize-none"
                  />
                </div>
              </div>

              {/* 弹窗底部 */}
              <div className="px-6 py-4 border-t border-warm-wood/10 flex justify-end gap-3">
                <button
                  onClick={() => setSelectedSubmission(null)}
                  className="px-4 py-2 rounded-lg text-warm-wood hover:bg-warm-wood/5 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleGrade}
                  disabled={isGrading}
                  className={cn(
                    'flex items-center gap-2 px-6 py-2 rounded-lg transition-colors',
                    isGrading
                      ? 'bg-warm-wood/50 text-cream-white/70 cursor-not-allowed'
                      : 'bg-morning-orange text-white hover:bg-morning-orange/90'
                  )}
                >
                  {isGrading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      提交中...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      提交评分
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
