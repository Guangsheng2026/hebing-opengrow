'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { motion } from 'motion/react';
import {
  Plus,
  BookOpen,
  FileText,
  Edit3,
  Trash2,
  Send,
  Copy,
  Check,
  Eye,
  EyeOff,
  ChevronRight,
  ArrowLeft,
  Loader2,
  Search,
  Filter,
  QrCode,
  Users,
  Clock,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/lib/hooks/use-auth';
import { CreateTextbookDialog, type TextbookFormData } from '@/components/create-textbook-dialog';

interface Textbook {
  id: string;
  title: string;
  description?: string;
  cover_url?: string;
  status: 'draft' | 'published';
  access_code?: string;
  created_at: string;
  published_at?: string;
  student_count?: number;
  chapter_count?: number;
}

/**
 * 教师端 - 教材管理页面
 * 
 * 功能：
 * - 查看已创建的教材列表
 * - 创建新教材
 * - 发布/取消发布教材
 * - 生成教材码供学生加入
 * - 查看学生参与情况
 */
export default function TeacherTextbooksPage() {
  const router = useRouter();
  const { user, loading: userLoading } = useAuth({
    allowedUserTypes: ['teacher', 'major_admin', 'platform_admin', 'tenant_admin', 'college_admin'],
  });

  const [textbooks, setTextbooks] = useState<Textbook[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [creatingMessage, setCreatingMessage] = useState('创建中...');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'published' | 'draft'>('all');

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
      const response = await fetch(`/api/textbooks?user_id=${user.id}&role=teacher`);
      const data = await response.json();

      if (data.textbooks) {
        setTextbooks(data.textbooks);
      }
    } catch (error) {
      console.error('获取教材列表失败:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateTextbook = async (formData: TextbookFormData) => {
    if (!user) return;

    setIsCreating(true);
    setCreatingMessage('正在创建教材...');

    try {
      // 根据表单数据生成标题和描述
      const title = `${formData.subject}${formData.grade} ${formData.target_audience}教材`;
      const teachingStyleText = formData.teaching_style === 'project_based' ? '项目式' 
        : formData.teaching_style === 'inquiry_based' ? '探究式' 
        : formData.teaching_style === 'flipped' ? '翻转课堂' : '传统式';
      const description = `${formData.chapter_count}章${teachingStyleText}教材`;
      
      const response = await fetch('/api/textbooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title,
          description: description,
          topic: formData.subject,
          creator_id: user.id,
          creator_role: user.roles?.[0] || 'teacher',
        }),
      });

      const data = await response.json();

      if (!data.textbook) {
        throw new Error(data.error || '创建失败');
      }

      const textbookId = data.textbook.id;

      // 生成封面
      setCreatingMessage('正在生成封面...');
      await fetch('/api/textbooks/generate-cover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          textbook_id: textbookId,
          title: title,
          topic: formData.subject,
        }),
      });

      // 生成大纲
      setCreatingMessage('正在生成大纲...');
      const outlineResponse = await fetch('/api/textbooks/generate-outline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          textbook_id: textbookId,
          title: title,
          topic: formData.subject,
          chapter_count: formData.chapter_count,
        }),
      });

      // 跳转到编辑器
      setShowCreateModal(false);
      router.push(`/teacher/editor/${textbookId}`);
    } catch (error) {
      console.error('创建教材失败:', error);
      alert(`创建失败: ${error instanceof Error ? error.message : '未知错误'}`);
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteTextbook = async (id: string) => {
    if (!confirm('确定要删除这本教材吗？此操作不可撤销。')) return;

    try {
      const response = await fetch(`/api/textbooks?id=${id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('删除失败');
      }

      setTextbooks(textbooks.filter((t) => t.id !== id));
    } catch (error) {
      console.error('删除教材失败:', error);
      alert('删除失败');
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch (error) {
      console.error('复制失败:', error);
    }
  };

  const handlePublish = async (textbook: Textbook) => {
    try {
      const newStatus = textbook.status === 'published' ? 'draft' : 'published';
      const response = await fetch(`/api/textbooks?id=${textbook.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });

      if (!response.ok) {
        throw new Error('发布状态更新失败');
      }

      setTextbooks(textbooks.map(t => 
        t.id === textbook.id 
          ? { ...t, status: newStatus as 'draft' | 'published' }
          : t
      ));
    } catch (error) {
      console.error('发布教材失败:', error);
      alert('发布失败');
    }
  };

  // 过滤教材
  const filteredTextbooks = textbooks.filter(t => {
    const matchesSearch = t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (t.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = filterStatus === 'all' || t.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const publishedCount = textbooks.filter(t => t.status === 'published').length;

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
            onClick={() => router.push('/teacher')}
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
              <p className="text-xs text-muted-foreground/60">{textbooks.length} 本教材 · {publishedCount} 本已发布</p>
            </div>
          </div>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-primary to-primary/90 text-white rounded-xl font-medium shadow-lg shadow-primary/20 hover:shadow-xl hover:shadow-primary/30 transition-all"
        >
          <Plus className="w-4 h-4" />
          创建教材
        </button>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-6 py-6">
        {/* Search and Filter */}
        <div className="flex items-center gap-4 mb-6">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/50" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索教材..."
              className="w-full pl-10 pr-4 py-2.5 bg-card border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/50 transition-all"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setFilterStatus('all')}
              className={cn(
                'px-3 py-2 rounded-lg text-sm font-medium transition-all',
                filterStatus === 'all'
                  ? 'bg-primary text-white shadow-md'
                  : 'bg-card border border-border text-muted-foreground hover:bg-muted/50'
              )}
            >
              全部
            </button>
            <button
              onClick={() => setFilterStatus('published')}
              className={cn(
                'px-3 py-2 rounded-lg text-sm font-medium transition-all',
                filterStatus === 'published'
                  ? 'bg-mint-green text-white shadow-md'
                  : 'bg-card border border-border text-muted-foreground hover:bg-muted/50'
              )}
            >
              已发布
            </button>
            <button
              onClick={() => setFilterStatus('draft')}
              className={cn(
                'px-3 py-2 rounded-lg text-sm font-medium transition-all',
                filterStatus === 'draft'
                  ? 'bg-warm-wood text-white shadow-md'
                  : 'bg-card border border-border text-muted-foreground hover:bg-muted/50'
              )}
            >
              草稿
            </button>
          </div>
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
              {searchQuery || filterStatus !== 'all' ? '没有找到匹配的教材' : '还没有教材'}
            </h3>
            <p className="text-sm text-muted-foreground/60 mb-4 max-w-sm">
              {searchQuery || filterStatus !== 'all' 
                ? '试试调整搜索条件或筛选器'
                : '点击上方「创建教材」按钮，创建你的第一本数字教材'}
            </p>
            {!searchQuery && filterStatus === 'all' && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl font-medium shadow-lg hover:shadow-xl transition-all"
              >
                <Plus className="w-4 h-4" />
                创建教材
              </button>
            )}
          </motion.div>
        ) : (
          /* Textbook Grid */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTextbooks.map((textbook, index) => (
              <motion.div
                key={textbook.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="group bg-card rounded-2xl border border-border overflow-hidden hover:shadow-xl hover:shadow-primary/10 hover:border-primary/30 transition-all"
              >
                {/* Cover */}
                <div className="relative h-36 bg-gradient-to-br from-primary/20 to-primary/5 overflow-hidden">
                  {textbook.cover_url ? (
                    <Image
                      src={textbook.cover_url}
                      alt={textbook.title}
                      fill
                      className="object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <BookOpen className="w-12 h-12 text-primary/30" />
                    </div>
                  )}
                  
                  {/* Status Badge */}
                  <div className="absolute top-3 right-3">
                    <span className={cn(
                      'px-2 py-1 rounded-full text-xs font-medium',
                      textbook.status === 'published'
                        ? 'bg-mint-green/90 text-white'
                        : 'bg-warm-wood/90 text-white'
                    )}>
                      {textbook.status === 'published' ? '已发布' : '草稿'}
                    </span>
                  </div>

                  {/* Access Code */}
                  {textbook.status === 'published' && textbook.access_code && (
                    <div className="absolute bottom-3 left-3 right-3">
                      <div className="flex items-center gap-2 px-3 py-2 bg-white/90 backdrop-blur-sm rounded-lg">
                        <QrCode className="w-4 h-4 text-primary shrink-0" />
                        <span className="text-sm font-mono font-semibold text-foreground flex-1">
                          {textbook.access_code}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopyCode(textbook.access_code!);
                          }}
                          className="p-1 hover:bg-muted/50 rounded transition-colors"
                        >
                          {copiedCode === textbook.access_code ? (
                            <Check className="w-4 h-4 text-mint-green" />
                          ) : (
                            <Copy className="w-4 h-4 text-muted-foreground" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Content */}
                <div className="p-4">
                  <h3 className="font-semibold text-foreground font-serif mb-1 truncate">
                    {textbook.title}
                  </h3>
                  {textbook.description && (
                    <p className="text-xs text-muted-foreground/60 mb-3 line-clamp-2">
                      {textbook.description}
                    </p>
                  )}
                  
                  {/* Meta Info */}
                  <div className="flex items-center gap-4 text-xs text-muted-foreground/50 mb-3">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(textbook.created_at).toLocaleDateString()}
                    </span>
                    {textbook.chapter_count && (
                      <span className="flex items-center gap-1">
                        <FileText className="w-3 h-3" />
                        {textbook.chapter_count} 章节
                      </span>
                    )}
                    {textbook.student_count !== undefined && (
                      <span className="flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        {textbook.student_count} 学生
                      </span>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 pt-3 border-t border-border/50">
                    <button
                      onClick={() => router.push(`/teacher/editor/${textbook.id}`)}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-primary/10 text-primary rounded-lg text-sm font-medium hover:bg-primary/20 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      编辑
                    </button>
                    <button
                      onClick={() => handlePublish(textbook)}
                      className={cn(
                        'flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                        textbook.status === 'published'
                          ? 'bg-muted text-muted-foreground hover:bg-muted/80'
                          : 'bg-mint-green/10 text-mint-green hover:bg-mint-green/20'
                      )}
                    >
                      {textbook.status === 'published' ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          下架
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          发布
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => handleDeleteTextbook(textbook.id)}
                      className="p-2 text-muted-foreground hover:text-coral-red hover:bg-coral-red/10 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </main>

      {/* Create Dialog */}
      <CreateTextbookDialog
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSubmit={handleCreateTextbook}
        isCreating={isCreating}
        creatingMessage={creatingMessage}
      />
    </div>
  );
}
