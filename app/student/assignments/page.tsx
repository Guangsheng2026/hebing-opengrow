'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/lib/textbook/UserContext';
import { motion } from 'motion/react';
import {
  ClipboardList,
  Calendar,
  Clock,
  ChevronRight,
  FileText,
  CheckCircle,
  AlertCircle,
  PlayCircle,
  Award,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { performLogout } from '@/lib/auth/logout';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';
import type { Assignment, AssignmentType, SubmissionStatus } from '@/lib/modules/assignment/types';

interface AssignmentWithSubmission extends Assignment {
  submission?: {
    id: string;
    status: SubmissionStatus;
    score?: number;
    totalPoints: number;
    submittedAt?: string;
  };
}

export default function StudentAssignmentsPage() {
  const { user, isLoading: userLoading, redirectToAuth } = useUser();
  const [assignments, setAssignments] = useState<AssignmentWithSubmission[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'pending' | 'submitted' | 'graded'>('all');
  const router = useRouter();

  useEffect(() => {
    if (!userLoading && !user) {
      redirectToAuth();
      return;
    }
    if (user) {
      fetchAssignments();
    }
  }, [user, userLoading, router]);

  const fetchAssignments = async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      const params = new URLSearchParams();
      if (filter !== 'all') {
        params.set('status', filter);
      }
      
      const res = await fetch(`/api/assignments/student?${params.toString()}`, {
        credentials: 'include',
        headers,
      });
      const data = await res.json();
      if (data.data) {
        setAssignments(data.data);
      }
    } catch (error) {
      console.error('获取作业列表失败:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchAssignments();
    }
  }, [filter, user]);

  const getTypeLabel = (type: AssignmentType) => {
    const map: Record<AssignmentType, { label: string; color: string }> = {
      homework: { label: '作业', color: 'bg-sky-blue/15 text-sky-blue' },
      exam: { label: '考试', color: 'bg-coral-red/15 text-coral-red' },
      quiz: { label: '测验', color: 'bg-mint-green/15 text-mint-green' },
    };
    return map[type];
  };

  const getSubmissionStatus = (assignment: AssignmentWithSubmission) => {
    if (!assignment.submission) {
      // 检查是否过期
      if (assignment.endTime && new Date(assignment.endTime) < new Date()) {
        return { label: '已过期', color: 'text-warm-wood/40', icon: AlertCircle };
      }
      return { label: '待完成', color: 'text-morning-orange', icon: PlayCircle };
    }
    
    const status = assignment.submission.status;
    const map: Record<SubmissionStatus, { label: string; color: string; icon: any }> = {
      pending: { label: '进行中', color: 'text-morning-orange', icon: PlayCircle },
      submitted: { label: '已提交', color: 'text-sky-blue', icon: CheckCircle },
      grading: { label: '批改中', color: 'text-sky-blue', icon: Clock },
      graded: { label: '已批改', color: 'text-mint-green', icon: Award },
      returned: { label: '已退回', color: 'text-coral-red', icon: AlertCircle },
    };
    return map[status];
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const isOverdue = (assignment: AssignmentWithSubmission) => {
    if (!assignment.endTime) return false;
    return new Date(assignment.endTime) < new Date() && !assignment.submission;
  };

  const canSubmit = (assignment: AssignmentWithSubmission) => {
    if (assignment.submission?.status === 'submitted') return false;
    if (assignment.submission?.status === 'grading') return false;
    if (assignment.submission?.status === 'graded') return false;
    if (isOverdue(assignment)) return false;
    if (assignment.status !== 'published') return false;
    return true;
  };

  if (userLoading || !user) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="text-warm-wood/50">加载中...</div>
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
                onClick={() => router.push('/student')}
                className="p-2 rounded-lg hover:bg-warm-wood/5 transition-colors"
              >
                <ChevronRight className="w-5 h-5 text-warm-wood rotate-180" />
              </button>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-blue to-sky-blue/80 flex items-center justify-center">
                  <ClipboardList className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-warm-wood">作业考试</h1>
                  <p className="text-xs text-warm-wood/50">查看和提交作业与考试</p>
                </div>
              </div>
            </div>
            <UserAvatarDropdown user={user} onLogout={() => performLogout()} />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* Filter Tabs */}
        <div className="flex items-center gap-2 mb-6">
          {([
            { key: 'all', label: '全部' },
            { key: 'pending', label: '待完成' },
            { key: 'submitted', label: '已提交' },
            { key: 'graded', label: '已批改' },
          ] as const).map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={cn(
                'px-4 py-2 rounded-full text-sm font-medium transition-all',
                filter === key
                  ? 'bg-warm-wood text-cream-white'
                  : 'bg-warm-wood/5 text-warm-wood/70 hover:bg-warm-wood/10'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Assignment List */}
        {isLoading ? (
          <div className="text-center py-20">
            <div className="text-warm-wood/50">加载中...</div>
          </div>
        ) : assignments.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-warm-wood/10 flex items-center justify-center">
              <ClipboardList className="w-10 h-10 text-warm-wood/40" />
            </div>
            <p className="text-warm-wood/50">暂无作业或考试</p>
          </div>
        ) : (
          <div className="space-y-3">
            {assignments.map((assignment, index) => {
              const typeInfo = getTypeLabel(assignment.type);
              const statusInfo = getSubmissionStatus(assignment);
              const StatusIcon = statusInfo.icon;
              const overdue = isOverdue(assignment);
              
              return (
                <motion.div
                  key={assignment.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  onClick={() => router.push(`/student/assignments/${assignment.id}`)}
                  className={cn(
                    'group bg-cream-white rounded-xl border p-5 transition-all cursor-pointer',
                    overdue ? 'border-coral-red/20' : 'border-warm-wood/10',
                    overdue ? 'hover:border-coral-red/40' : 'hover:shadow-lg hover:border-warm-wood/20'
                  )}
                >
                  <div className="flex items-start gap-4">
                    {/* Icon */}
                    <div className={cn(
                      'w-12 h-12 rounded-xl flex items-center justify-center shrink-0',
                      assignment.type === 'exam' ? 'bg-coral-red/10' : 'bg-sky-blue/10'
                    )}>
                      <FileText className={cn(
                        'w-6 h-6',
                        assignment.type === 'exam' ? 'text-coral-red' : 'text-sky-blue'
                      )} />
                    </div>
                    
                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold text-warm-wood truncate">
                          {assignment.title}
                        </h3>
                        <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full', typeInfo.color)}>
                          {typeInfo.label}
                        </span>
                      </div>
                      {assignment.description && (
                        <p className="text-sm text-warm-wood/50 line-clamp-1 mb-2">
                          {assignment.description}
                        </p>
                      )}
                      <div className="flex items-center gap-4 text-xs text-warm-wood/40">
                        <div className="flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5" />
                          <span>{assignment.questions?.length || 0} 题</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{assignment.totalPoints || 0} 分</span>
                        </div>
                        {assignment.endTime && (
                          <div className={cn(
                            'flex items-center gap-1',
                            overdue && 'text-coral-red'
                          )}>
                            <Calendar className="w-3.5 h-3.5" />
                            <span>截止 {formatDate(assignment.endTime)}</span>
                          </div>
                        )}
                      </div>
                    </div>
                    
                    {/* Status */}
                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <div className={cn('flex items-center gap-1.5', statusInfo.color)}>
                        <StatusIcon className="w-4 h-4" />
                        <span className="text-sm font-medium">{statusInfo.label}</span>
                      </div>
                      {assignment.submission?.status === 'graded' && assignment.submission.score !== undefined && (
                        <div className="text-2xl font-bold text-warm-wood">
                          {assignment.submission.score}
                          <span className="text-sm font-normal text-warm-wood/50">/{assignment.submission.totalPoints}</span>
                        </div>
                      )}
                      {canSubmit(assignment) && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            router.push(`/student/assignments/${assignment.id}/take`);
                          }}
                          className="px-4 py-1.5 bg-morning-orange text-white text-sm font-bold rounded-full hover:shadow-lg transition-all"
                        >
                          开始答题
                        </button>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
