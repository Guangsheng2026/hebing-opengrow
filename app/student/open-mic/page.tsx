'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { Plus, Calendar, Users, FileText, BarChart2, MessageSquare, Sparkles, ChevronRight, Loader2 } from 'lucide-react';
import type { OpenMicSession } from '@/lib/modules/open-mic/types';
import { authFetch } from '@/lib/utils/auth-fetch';

export default function OpenMicListPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<OpenMicSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSessions();
  }, []);

  const loadSessions = async () => {
    try {
      const response = await authFetch('/api/open-mic/sessions');
      const data = await response.json();
      if (data.success) {
        setSessions(data.sessions);
      } else if (response.status === 401) {
        router.push('/auth?from=/student/open-mic');
      }
    } catch (error) {
      console.error('Failed to load sessions:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      draft: 'bg-warm-wood/10 text-warm-wood/70',
      active: 'bg-mint-green/15 text-mint-green',
      completed: 'bg-accent/20 text-accent-foreground',
      archived: 'bg-warm-wood/10 text-warm-wood/50',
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
      <div className="min-h-screen bg-gradient-to-br from-cream-white via-white to-warm-wood/5 flex items-center justify-center">
        <div className="flex items-center gap-3 text-warm-wood/50">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>加载中...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-cream-white via-white to-warm-wood/5">
      {/* Header */}
      <header className="h-16 px-6 flex items-center justify-between bg-cream-white/80 backdrop-blur-md border-b border-warm-wood/10">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-primary/80 flex items-center justify-center shadow-md shadow-primary/20">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-warm-wood">开放麦</h1>
            <p className="hidden md:inline text-warm-wood/40 text-xs ml-1">AI多角色讨论</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/student"
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-warm-wood bg-warm-wood/10 rounded-full border border-warm-wood/20 hover:bg-warm-wood/15 transition-all"
          >
            返回学习中心
          </Link>
          <button
            onClick={() => router.push('/student/open-mic/create')}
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
          <h2 className="text-2xl font-bold text-warm-wood mb-2">我的开放麦</h2>
          <p className="text-warm-wood/50">创建和管理你的多角色讨论会话</p>
        </motion.div>

        {/* 空状态 */}
        {sessions.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-cream-white rounded-2xl border border-warm-wood/10 p-12 text-center"
          >
            <div className="w-20 h-20 mx-auto mb-6 rounded-3xl bg-primary/10 flex items-center justify-center">
              <MessageSquare className="w-10 h-10 text-primary/40" />
            </div>
            <h3 className="text-lg font-semibold text-warm-wood mb-2">还没有开放麦会话</h3>
            <p className="text-warm-wood/50 mb-6">创建你的第一个开放麦会话，开始多角色讨论</p>
            <button
              onClick={() => router.push('/student/open-mic/create')}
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
                className="bg-cream-white rounded-2xl border border-warm-wood/10 p-6 hover:shadow-xl hover:border-warm-wood/20 transition-all cursor-pointer"
                onClick={() => router.push(`/student/open-mic/${session.id}`)}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-3">
                      <h3 className="text-lg font-semibold text-warm-wood">{session.title}</h3>
                      {getStatusBadge(session.status)}
                    </div>
                    <p className="text-warm-wood/60 mb-4 line-clamp-2">{session.description || session.topic}</p>
                    <div className="flex items-center gap-6 text-sm text-warm-wood/40">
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
                    <div className="flex items-center gap-2 text-sm text-warm-wood/40">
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
