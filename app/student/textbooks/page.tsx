'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  Key,
  Search,
  Plus,
  ChevronRight,
  Loader2,
  Clock,
  Users,
  CheckCircle2,
  Circle,
  TrendingUp,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/lib/hooks/use-auth';

interface TextbookProgress {
  id: string;
  completed_chapters?: string[];
  total_chapters?: number;
  last_read_at?: string;
}

interface StudentTextbook {
  id: string;
  textbooks: {
    id: string;
    title: string;
    description?: string;
    cover_url?: string;
    topic?: string;
    author_name?: string;
    created_at: string;
    users?: {
      id: string;
      nickname: string;
      avatar?: string;
    };
  };
  progress?: TextbookProgress;
  joined_at: string;
}

/**
 * 学生端 - 我的教材列表页面
 * 
 * 功能：
 * - 查看已加入的教材列表
 * - 显示学习进度
 * - 加入新教材
 * - 继续学习
 */
export default function StudentTextbooksPage() {
  const router = useRouter();
  const { user, loading: userLoading } = useAuth({
    allowedUserTypes: ['student', 'user', 'platform_admin', 'tenant_admin', 'teacher'],
  });

  const [textbooks, setTextbooks] = useState<StudentTextbook[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // 加载教材列表
  useEffect(() => {
    if (user) {
      loadTextbooks();
    }
  }, [user]);

  const loadTextbooks = async () => {
    if (!user) return;
    
    setIsLoading(true);
    try {
      const response = await fetch(`/api/textbooks?user_id=${user.id}&role=student`);
      const data = await response.json();

      if (response.ok && data.textbooks) {
        // 转换数据格式：API 返回的是 student_textbooks 格式
        const formattedTextbooks = data.textbooks.map((item: any) => ({
          id: item.id,
          textbooks: item.textbook || item.textbooks || item,
          progress: item.progress,
          joined_at: item.created_at || item.joined_at,
        }));
        setTextbooks(formattedTextbooks);
      }
    } catch (error) {
      console.error('获取教材列表失败:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleJoinByCode = async () => {
    if (!user || !joinCode.trim()) return;

    setIsJoining(true);
    try {
      const response = await fetch('/api/student-textbooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_code: joinCode.trim(),
          user_id: user.id,
        }),
      });

      const data = await response.json();

      if (data.textbook) {
        setShowJoinModal(false);
        setJoinCode('');
        loadTextbooks();
      } else {
        alert(data.error || '加入失败');
      }
    } catch (error) {
      console.error('加入教材失败:', error);
      alert('加入失败');
    } finally {
      setIsJoining(false);
    }
  };

  // 过滤教材
  const filteredTextbooks = textbooks.filter(t => 
    t.textbooks.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (t.textbooks.description || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  // 计算统计数据
  const totalTextbooks = textbooks.length;
  const completedTextbooks = textbooks.filter(t => {
    const progress = t.progress;
    return progress?.completed_chapters && 
           progress?.total_chapters &&
           progress.completed_chapters.length >= progress.total_chapters;
  }).length;
  const totalChapters = textbooks.reduce((sum, t) => sum + (t.progress?.completed_chapters?.length || 0), 0);

  if (userLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-cream-white via-background to-secondary/20">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-cream-white via-background to-secondary/20">
      {/* Header */}
      <header className="h-16 px-6 flex items-center justify-between bg-cream-white/70 backdrop-blur-md border-b border-border/50 shadow-sm/50 sticky top-0 z-50">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.push('/student')}
            className="p-2 rounded-lg hover:bg-muted/50 transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-muted-foreground" />
          </button>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-primary/80 flex items-center justify-center shadow-lg shadow-primary/20">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground font-serif">我的教材</h1>
              <p className="text-xs text-muted-foreground/60">{totalTextbooks} 本教材</p>
            </div>
          </div>
        </div>
        <button
          onClick={() => setShowJoinModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-primary to-primary/90 text-white rounded-xl font-medium shadow-lg shadow-primary/20 hover:shadow-xl hover:shadow-primary/30 transition-all"
        >
          <Key className="w-4 h-4" />
          加入教材
        </button>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-6 py-6">
        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="bg-card rounded-xl border border-border p-4">
            <div className="flex items-center gap-2 mb-1">
              <BookOpen className="w-4 h-4 text-primary/60" />
              <span className="text-xs text-muted-foreground/60">已加入</span>
            </div>
            <div className="text-2xl font-bold text-foreground">{totalTextbooks}</div>
          </div>
          <div className="bg-card rounded-xl border border-border p-4">
            <div className="flex items-center gap-2 mb-1">
              <CheckCircle2 className="w-4 h-4 text-mint-green/60" />
              <span className="text-xs text-muted-foreground/60">已完成</span>
            </div>
            <div className="text-2xl font-bold text-foreground">{completedTextbooks}</div>
          </div>
          <div className="bg-card rounded-xl border border-border p-4">
            <div className="flex items-center gap-2 mb-1">
              <TrendingUp className="w-4 h-4 text-morning-orange/60" />
              <span className="text-xs text-muted-foreground/60">已学章节</span>
            </div>
            <div className="text-2xl font-bold text-foreground">{totalChapters}</div>
          </div>
        </div>

        {/* Search */}
        <div className="relative mb-6">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/50" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索教材..."
            className="w-full pl-10 pr-4 py-2.5 bg-card border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/50 transition-all"
          />
        </div>

        {/* Loading State */}
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
          </div>
        ) : filteredTextbooks.length === 0 ? (
          /* Empty State */
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center justify-center py-20 text-center"
          >
            <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mb-4">
              <BookOpen className="w-10 h-10 text-primary/50" />
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-2">
              {searchQuery ? '没有找到匹配的教材' : '还没有加入任何教材'}
            </h3>
            <p className="text-sm text-muted-foreground/60 mb-4 max-w-sm">
              {searchQuery 
                ? '试试调整搜索条件'
                : '输入教材访问码，加入老师的教学资源'}
            </p>
            {!searchQuery && (
              <button
                onClick={() => setShowJoinModal(true)}
                className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl font-medium shadow-lg hover:shadow-xl transition-all"
              >
                <Key className="w-4 h-4" />
                加入教材
              </button>
            )}
          </motion.div>
        ) : (
          /* Textbook List */
          <div className="space-y-3">
            {filteredTextbooks.map((item, index) => {
              const progress = item.progress;
              const completedCount = progress?.completed_chapters?.length || 0;
              const totalCount = progress?.total_chapters || 0;
              const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
              const isCompleted = completedCount >= totalCount && totalCount > 0;

              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  onClick={() => router.push(`/student/read/${item.textbooks.id}`)}
                  className="group bg-card rounded-2xl border border-border p-4 hover:shadow-xl hover:shadow-primary/10 hover:border-primary/30 transition-all cursor-pointer"
                >
                  <div className="flex items-start gap-4">
                    {/* Cover */}
                    <div className="w-16 h-20 rounded-lg bg-gradient-to-br from-primary/20 to-primary/5 overflow-hidden flex-shrink-0 relative">
                      {item.textbooks.cover_url ? (
                        <Image
                          src={item.textbooks.cover_url}
                          alt={item.textbooks.title}
                          fill
                          className="object-cover"
                        />
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <BookOpen className="w-6 h-6 text-primary/30" />
                        </div>
                      )}
                      {isCompleted && (
                        <div className="absolute top-1 right-1 w-5 h-5 rounded-full bg-mint-green flex items-center justify-center">
                          <CheckCircle2 className="w-3 h-3 text-white" />
                        </div>
                      )}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-foreground font-serif mb-1 truncate">
                        {item.textbooks.title}
                      </h3>
                      {item.textbooks.description && (
                        <p className="text-xs text-muted-foreground/60 mb-2 line-clamp-2">
                          {item.textbooks.description}
                        </p>
                      )}
                      
                      <div className="flex items-center gap-3 text-xs text-muted-foreground/50 mb-2">
                        {(item.textbooks.author_name || item.textbooks.users?.nickname) && (
                          <span className="flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            {item.textbooks.author_name || item.textbooks.users?.nickname}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(item.joined_at).toLocaleDateString()}
                        </span>
                      </div>

                      {/* Progress */}
                      {totalCount > 0 && (
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                            <div 
                              className={cn(
                                'h-full rounded-full transition-all',
                                isCompleted ? 'bg-mint-green' : 'bg-primary'
                              )}
                              style={{ width: `${progressPercent}%` }}
                            />
                          </div>
                          <span className={cn(
                            'text-xs font-medium',
                            isCompleted ? 'text-mint-green' : 'text-muted-foreground/60'
                          )}>
                            {completedCount}/{totalCount} 章节
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Arrow */}
                    <div className="flex items-center justify-center w-8 h-8">
                      <ChevronRight className="w-5 h-5 text-muted-foreground/40 group-hover:text-primary transition-colors" />
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>

      {/* Join Modal */}
      {showJoinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div 
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setShowJoinModal(false)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative bg-card rounded-2xl border border-border p-6 w-full max-w-md shadow-2xl"
          >
            <h3 className="text-lg font-semibold text-foreground font-serif mb-4">加入教学资源</h3>
            
            <div className="mb-4">
              <label className="block text-sm text-muted-foreground/60 mb-2">访问码</label>
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="请输入教材访问码"
                className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl text-sm font-mono tracking-wider text-center focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/50 transition-all"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !isJoining) {
                    handleJoinByCode();
                  }
                }}
              />
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowJoinModal(false)}
                className="flex-1 px-4 py-2.5 bg-muted text-muted-foreground rounded-xl font-medium hover:bg-muted/80 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleJoinByCode}
                disabled={!joinCode.trim() || isJoining}
                className="flex-1 px-4 py-2.5 bg-gradient-to-r from-primary to-primary/90 text-white rounded-xl font-medium shadow-lg hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isJoining ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    加入中...
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    加入
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
