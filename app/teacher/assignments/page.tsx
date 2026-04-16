'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/use-auth';
import { motion } from 'motion/react';
import {
  ClipboardList,
  Plus,
  Calendar,
  Users,
  Clock,
  ChevronRight,
  FileText,
  Edit,
  Trash2,
  Eye,
  MoreHorizontal,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { performLogout } from '@/lib/auth/logout';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';
import type { Assignment, AssignmentType, AssignmentStatus } from '@/lib/modules/assignment/types';

export default function TeacherAssignmentsPage() {
  const { user, loading: userLoading } = useAuth({
    allowedUserTypes: ['teacher', 'major_admin', 'platform_admin', 'tenant_admin', 'college_admin'],
  });
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'homework' | 'exam' | 'quiz'>('all');
  const router = useRouter();

  useEffect(() => {
    if (!userLoading && !user) {
      router.push('/auth');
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
        params.set('type', filter);
      }
      params.set('creatorId', user.id);
      
      const res = await fetch(`/api/assignments?${params.toString()}`, {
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

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除这个作业吗？')) return;
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      const res = await fetch(`/api/assignments/${id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers,
      });
      if (res.ok) {
        setAssignments(prev => prev.filter(a => a.id !== id));
      }
    } catch (error) {
      console.error('删除失败:', error);
    }
  };

  const getTypeLabel = (type: AssignmentType) => {
    const map: Record<AssignmentType, { label: string; color: string }> = {
      homework: { label: '作业', color: 'bg-sky-blue/15 text-sky-blue' },
      exam: { label: '考试', color: 'bg-coral-red/15 text-coral-red' },
      quiz: { label: '测验', color: 'bg-mint-green/15 text-mint-green' },
    };
    return map[type];
  };

  const getStatusLabel = (status: AssignmentStatus) => {
    const map: Record<AssignmentStatus, { label: string; color: string }> = {
      draft: { label: '草稿', color: 'bg-warm-wood/10 text-warm-wood/50' },
      published: { label: '已发布', color: 'bg-mint-green/15 text-mint-green' },
      closed: { label: '已截止', color: 'bg-warm-wood/10 text-warm-wood/70' },
      archived: { label: '已归档', color: 'bg-warm-wood/10 text-warm-wood/40' },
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
                onClick={() => router.push('/teacher')}
                className="p-2 rounded-lg hover:bg-warm-wood/5 transition-colors"
              >
                <ChevronRight className="w-5 h-5 text-warm-wood rotate-180" />
              </button>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center">
                  <ClipboardList className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-warm-wood">作业考试</h1>
                  <p className="text-xs text-warm-wood/50">创建和管理作业与考试</p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => router.push('/teacher/assignments/create')}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-morning-orange to-morning-orange/80 text-white text-sm font-bold rounded-full hover:shadow-lg hover:shadow-morning-orange/25 transition-all"
              >
                <Plus className="w-4 h-4" />
                新建作业
              </button>
              <UserAvatarDropdown user={user} onLogout={() => performLogout()} />
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* Filter Tabs */}
        <div className="flex items-center gap-2 mb-6">
          {(['all', 'homework', 'exam', 'quiz'] as const).map((type) => (
            <button
              key={type}
              onClick={() => setFilter(type)}
              className={cn(
                'px-4 py-2 rounded-full text-sm font-medium transition-all',
                filter === type
                  ? 'bg-warm-wood text-cream-white'
                  : 'bg-warm-wood/5 text-warm-wood/70 hover:bg-warm-wood/10'
              )}
            >
              {type === 'all' ? '全部' : type === 'homework' ? '作业' : type === 'exam' ? '考试' : '测验'}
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
            <p className="text-warm-wood/50 mb-6">还没有创建任何作业或考试</p>
            <button
              onClick={() => router.push('/teacher/assignments/create')}
              className="text-morning-orange text-sm font-medium hover:underline"
            >
              创建第一个作业
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {assignments.map((assignment, index) => {
              const typeInfo = getTypeLabel(assignment.type);
              const statusInfo = getStatusLabel(assignment.status);
              
              return (
                <motion.div
                  key={assignment.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  className="group bg-cream-white rounded-xl border border-warm-wood/10 p-5 hover:shadow-lg hover:border-warm-wood/20 transition-all"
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
                        <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full', statusInfo.color)}>
                          {statusInfo.label}
                        </span>
                      </div>
                      {assignment.description && (
                        <p className="text-sm text-warm-wood/50 line-clamp-2 mb-3">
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
                        {assignment.startTime && (
                          <div className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>{formatDate(assignment.startTime)}</span>
                          </div>
                        )}
                        {assignment.stats && (
                          <div className="flex items-center gap-1">
                            <Users className="w-3.5 h-3.5" />
                            <span>{assignment.stats.submittedCount}/{assignment.stats.totalStudents} 已提交</span>
                          </div>
                        )}
                      </div>
                    </div>
                    
                    {/* Actions */}
                    <div className="flex items-center gap-2 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => router.push(`/teacher/assignments/${assignment.id}`)}
                        className="p-2 rounded-lg hover:bg-warm-wood/5 transition-colors"
                        title="查看详情"
                      >
                        <Eye className="w-4 h-4 text-warm-wood/50" />
                      </button>
                      <button
                        onClick={() => router.push(`/teacher/assignments/${assignment.id}/edit`)}
                        className="p-2 rounded-lg hover:bg-warm-wood/5 transition-colors"
                        title="编辑"
                      >
                        <Edit className="w-4 h-4 text-warm-wood/50" />
                      </button>
                      <button
                        onClick={() => handleDelete(assignment.id)}
                        className="p-2 rounded-lg hover:bg-coral-red/10 transition-colors"
                        title="删除"
                      >
                        <Trash2 className="w-4 h-4 text-coral-red/50" />
                      </button>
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
