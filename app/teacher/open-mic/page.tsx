'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { Plus, Calendar, Users, FileText, BarChart2, MessageSquare, Sparkles, ChevronRight, Loader2 } from 'lucide-react';
import type { OpenMicSession } from '@/lib/modules/open-mic/types';
import { authFetch } from '@/lib/utils/auth-fetch';
import { isLoggedIn, getCurrentUser } from '@/lib/hooks/use-auth-check';

export default function OpenMicListPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<OpenMicSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // 检查登录状态
    if (!isLoggedIn()) {
      console.warn('[OpenMicListPage] User not logged in, redirecting to login...');
      router.replace('/auth?from=/teacher/open-mic');
      return;
    }
    loadSessions();
  }, [router]);

  const loadSessions = async () => {
    try {
      // Debug: check localStorage
      const token = localStorage.getItem('accessToken');
      const user = localStorage.getItem('user');
      console.log('[OpenMicListPage] localStorage token:', token ? `${token.substring(0, 20)}...` : 'null');
      console.log('[OpenMicListPage] localStorage user:', user);
      
      const response = await authFetch('/api/open-mic/sessions');
      const data = await response.json();
      console.log('[OpenMicListPage] API response:', response.status, data);
      if (data.success) {
        setSessions(data.sessions);
      } else if (response.status === 401) {
        // 显示详细错误信息
        const debugInfo = data.debug ? `AuthHeader: ${data.debug.hasAuthHeader}, Cookie: ${data.debug.hasCookieToken}` : '';
        console.error('未登录，请先登录', debugInfo);
        alert(`请先登录后再访问此功能\n\n调试信息: ${debugInfo}`);
        router.push('/auth');
      } else {
        console.error('加载会话失败:', data.error);
      }
    } catch (error) {
      console.error('Failed to load sessions:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      draft: 'bg-accent/10 text-accent-foreground',
      active: 'bg-mint-green/15 text-mint-green',
      completed: 'bg-primary/20 text-primary-foreground',
      archived: 'bg-muted text-muted-foreground',
    };

    const labels: Record<string, string> = {
      draft: '草稿',
      active: '进行中',
      completed: '已完成',
      archived: '已归档',
    };

    return (
      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${styles[status] || styles.draft}`}>
        {labels[status] || status}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-secondary/10 via-card to-accent/5 flex items-center justify-center">
        <div className="flex items-center gap-3 text-muted-foreground">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>加载中...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-secondary/10 via-card to-accent/5">
      {/* Header */}
      <header className="h-16 px-6 flex items-center justify-between bg-card/80 backdrop-blur-md border-b border-border/50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-primary/80 flex items-center justify-center shadow-lg shadow-primary/20">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-foreground font-serif">开放麦</h1>
            <p className="hidden md:inline text-muted-foreground/60 text-xs ml-1">AI多角色讨论</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/teacher"
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-secondary-foreground bg-secondary/50 rounded-full border border-secondary/60 hover:bg-secondary/70 transition-all"
          >
            返回首页
          </Link>
          <button
            onClick={() => router.push('/teacher/open-mic/create')}
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-primary-foreground bg-primary rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all"
          >
            <Plus className="w-4 h-4" />
            创建开放麦
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-6 py-8">
        {/* 头部标题 */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h2 className="text-2xl font-bold text-foreground mb-2 font-serif">我的开放麦</h2>
          <p className="text-muted-foreground/60">创建和管理你的多角色讨论会话</p>
        </motion.div>

        {/* 空状态 */}
        {sessions.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-card rounded-2xl border border-border/50 p-12 text-center shadow-sm"
          >
            <div className="w-20 h-20 mx-auto mb-6 rounded-3xl bg-primary/10 flex items-center justify-center">
              <MessageSquare className="w-10 h-10 text-primary/40" />
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-2">还没有开放麦会话</h3>
            <p className="text-muted-foreground/50 mb-6">创建你的第一个开放麦会话，开始多角色讨论</p>
            <button
              onClick={() => router.push('/teacher/open-mic/create')}
              className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground text-sm font-bold rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all"
            >
              <Plus className="w-5 h-5" />
              创建开放麦
            </button>
          </motion.div>
        ) : (
          /* 会话列表 */
          <div className="grid gap-5">
            {sessions.map((session, index) => (
              <motion.div
                key={session.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="bg-card rounded-2xl border border-border/50 p-6 hover:shadow-xl hover:border-primary/30 transition-all cursor-pointer"
                onClick={() => router.push(`/teacher/open-mic/${session.id}`)}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-3">
                      <h3 className="text-lg font-semibold text-foreground">{session.title}</h3>
                      {getStatusBadge(session.status)}
                    </div>
                    <p className="text-muted-foreground/60 mb-4 line-clamp-2">{session.description || session.topic}</p>
                    <div className="flex items-center gap-6 text-sm text-muted-foreground/40">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-4 h-4" />
                        {new Date(session.created_at).toLocaleDateString('zh-CN')}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Users className="w-4 h-4" />
                        {session.settings.participantCount} 位参与者
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground/40">
                      {session.status === 'draft' && <span>继续编辑</span>}
                      {session.status === 'completed' && <span>查看结果</span>}
                      {session.status === 'active' && <span>进入讨论</span>}
                      <ChevronRight className="w-5 h-5" />
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
