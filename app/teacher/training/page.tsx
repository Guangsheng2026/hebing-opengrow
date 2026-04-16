'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { motion } from 'motion/react';
import {
  Plus,
  Play,
  Users,
  Clock,
  Target,
  ChevronRight,
  GraduationCap,
  FileText,
  Trash2,
  Send,
  Copy,
  Check,
  Eye,
  EyeOff,
  Star,
  Award,
  Flame,
  Sparkles,
  Globe,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/lib/hooks/use-auth';
import { PublishToPlazaModal } from '@/components/publish-to-plaza-modal';

/**
 * 教师端 - 实训场景管理页面
 *
 * 功能：
 * - 查看已创建的实训场景列表
 * - 创建新的实训场景
 * - 发布/取消发布场景
 * - 生成教材码供学生加入
 * - 查看学生参与情况
 * - 生成中国电影海报风格封面
 */

interface TrainingScenario {
  id: string;
  title: string;
  description: string | null;
  difficulty: string | null;
  status: string;
  accessCode?: string | null;
  access_code?: string | null;
  createdAt: string;
  created_at?: string;
  studentCount?: number;
  poster_url?: string;
  avg_rating?: number;
  rating_count?: number;
  view_count?: number;
  tagline?: string;
  author_name?: string;
}

export default function TeacherTrainingListPage() {
  const router = useRouter();
  const { user, loading: userLoading } = useAuth({
    allowedUserTypes: ['teacher', 'major_admin', 'platform_admin', 'tenant_admin', 'college_admin', 'student'],
  });

  const [scenarios, setScenarios] = useState<TrainingScenario[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  
  // 发布到广场弹窗状态
  const [publishToPlazaScenario, setPublishToPlazaScenario] = useState<TrainingScenario | null>(null);

  // 是否是学生用户（学生不能发布到班级）
  const isStudentUser = user?.userType === 'student' || user?.roles?.includes('student');

  // 加载场景列表
  useEffect(() => {
    if (user) {
      loadScenarios();
    }
  }, [user]);

  const loadScenarios = async () => {
    if (!user) return;
    
    setIsLoading(true);
    try {
      // 学生和教师使用不同的 API
      const role = isStudentUser ? 'student' : 'teacher';
      const response = await fetch(`/api/training/list?role=${role}&userId=${user.id}`);
      const data = await response.json();

      if (data.success) {
        // 标准化字段名
        const normalizedScenarios = (data.scenarios || []).map((s: any) => ({
          id: s.id,
          title: s.title,
          description: s.description,
          difficulty: s.difficulty,
          status: s.status,
          accessCode: s.accessCode || s.access_code,
          createdAt: s.createdAt || s.created_at,
          poster_url: s.poster_url || s.cover_image || s.cover_url || s.image_url, // 优先使用 poster_url，兼容 cover_image/cover_url/image_url
          studentCount: s.studentCount || 0,
        }));
        setScenarios(normalizedScenarios);
      }
    } catch (error) {
      console.error('加载场景列表失败:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (scenarioId: string) => {
    if (!confirm('确定要删除这个实训场景吗？此操作不可撤销。')) return;

    setDeletingId(scenarioId);

    try {
      const response = await fetch(`/api/training/scenario/${scenarioId}`, {
        method: 'DELETE'
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || '删除失败');
      }

      setScenarios(prev => prev.filter(s => s.id !== scenarioId));
    } catch (error) {
      console.error('删除失败:', error);
      alert(`删除失败: ${error instanceof Error ? error.message : '未知错误'}`);
    } finally {
      setDeletingId(null);
    }
  };

  const handlePublish = async (scenarioId: string, currentStatus: string) => {
    setPublishingId(scenarioId);

    try {
      const newStatus = currentStatus === 'published' ? 'draft' : 'published';
      const response = await fetch(`/api/training/scenario/${scenarioId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || '操作失败');
      }

      setScenarios(prev => prev.map(s =>
        s.id === scenarioId
          ? { ...s, status: newStatus, accessCode: data.accessCode }
          : s
      ));
    } catch (error) {
      console.error('发布操作失败:', error);
      alert(`操作失败: ${error instanceof Error ? error.message : '未知错误'}`);
    } finally {
      setPublishingId(null);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch (error) {
      console.error('复制失败:', error);
      alert('复制失败，请手动复制');
    }
  };

  const getDifficultyLabel = (difficulty: string | null | undefined) => {
    const labels: Record<string, { text: string; color: string }> = {
      easy: { text: '简单', color: 'bg-accent/20 text-accent-foreground border-accent/30' },
      medium: { text: '中等', color: 'bg-primary/20 text-primary-foreground border-primary/30' },
      hard: { text: '困难', color: 'bg-destructive/20 text-destructive border-destructive/30' },
    };
    const config = labels[difficulty || 'medium'] || labels.medium;
    return (
      <span className={cn('px-2.5 py-1 rounded-lg text-[10px] font-bold border', config.color)}>
        {config.text}
      </span>
    );
  };

  // 用户加载中
  if (userLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-secondary/20">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-muted-foreground">加载中...</p>
        </div>
      </div>
    );
  }

  // 未登录
  if (!user) {
    router.push('/auth');
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-secondary/20">
      {/* Header */}
      <header className="h-20 px-8 flex items-center justify-between bg-background/80 backdrop-blur-md border-b border-border/50">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.push('/teacher')}
            className="p-2.5 rounded-xl text-muted-foreground/60 hover:bg-muted/50 hover:text-foreground transition-all"
          >
            <ChevronRight className="w-5 h-5 rotate-180" />
          </button>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-accent to-accent/80 flex items-center justify-center shadow-lg shadow-accent/20">
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground font-serif">PBL实训</h1>
              <p className="text-xs text-muted-foreground/60 font-medium">
                项目式学习实训场景
              </p>
            </div>
          </div>
        </div>
        <button
          onClick={() => router.push('/teacher/training/create')}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-accent to-accent/90 text-white text-sm font-bold rounded-xl hover:shadow-2xl hover:shadow-accent/30 hover:scale-105 transition-all"
        >
          <Plus className="w-4 h-4" />
          创建实训
        </button>
      </header>

      <main className="max-w-7xl mx-auto px-8 py-8">
        {/* 广场入口 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <div
            onClick={() => router.push('/training/square')}
            className="group bg-gradient-to-r from-primary/20 via-accent/10 to-primary/20 border border-primary/30 rounded-3xl p-6 cursor-pointer hover:shadow-2xl hover:shadow-primary/10 transition-all"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary to-primary/90 flex items-center justify-center shadow-lg shadow-primary/20">
                  <Award className="w-7 h-7 text-white" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-foreground font-serif">实训广场</h3>
                  <p className="text-sm text-muted-foreground/70 mt-0.5">发现全网优质实训，探索无限可能</p>
                </div>
              </div>
              <ChevronRight className="w-6 h-6 text-muted-foreground/40 group-hover:text-primary group-hover:translate-x-1 transition-all" />
            </div>
          </div>
        </motion.div>

        {/* 场景列表 */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="bg-card/60 rounded-2xl border border-border/50 overflow-hidden"
              >
                <div className="aspect-video bg-muted/30 animate-pulse" />
                <div className="p-4 space-y-3">
                  <div className="h-4 bg-muted/30 rounded animate-pulse" />
                  <div className="h-3 bg-muted/20 rounded w-3/4 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : scenarios.length === 0 ? (
          <div className="text-center py-24">
            <div className="w-24 h-24 mx-auto mb-8 rounded-3xl bg-muted/30 flex items-center justify-center">
              <FileText className="w-12 h-12 text-muted-foreground/50" />
            </div>
            <h3 className="text-lg font-semibold text-foreground/70 mb-3">
              还没有创建任何实训场景
            </h3>
            <p className="text-muted-foreground/50 mb-6 text-sm">
              创建您的第一个PBL实训，让学生在真实场景中学习
            </p>
            <button
              onClick={() => router.push('/teacher/training/create')}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-bold text-accent-foreground bg-accent/50 rounded-xl hover:bg-accent/70 transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              创建第一个实训
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {scenarios.map((scenario, index) => (
              <motion.div
                key={scenario.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="group bg-card/80 rounded-2xl border border-border/50 overflow-hidden hover:shadow-2xl hover:shadow-accent/10 hover:border-accent/30 transition-all"
              >
                {/* 封面区域（16:9） */}
                <div className="relative aspect-video bg-gradient-to-br from-muted/30 via-muted/20 to-accent/5 overflow-hidden">
                  {scenario.poster_url ? (
                    <Image
                      src={scenario.poster_url}
                      alt={scenario.title}
                      fill
                      className="object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <GraduationCap className="w-16 h-16 text-muted-foreground/30" />
                    </div>
                  )}

                  {/* 封面遮罩 */}
                  <div className="absolute inset-0 bg-gradient-to-t from-background/80 via-transparent to-transparent" />

                  {/* 评分 */}
                  {scenario.avg_rating && (
                    <div className="absolute bottom-3 right-3 flex items-center gap-1.5 px-3 py-1.5 bg-background/90 backdrop-blur-sm rounded-xl">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      <span className="text-xs font-bold text-foreground">
                        {scenario.avg_rating.toFixed(1)}
                      </span>
                      <span className="text-[10px] text-muted-foreground/60">
                        ({scenario.rating_count})
                      </span>
                    </div>
                  )}

                  {/* 悬停操作层 */}
                  <div className="absolute inset-0 bg-foreground/0 group-hover:bg-foreground/60 transition-all flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100">
                    <button
                      onClick={() => router.push(`/student/training/${scenario.id}`)}
                      className="p-2.5 bg-background/90 rounded-xl hover:bg-background transition-all hover:scale-110 shadow-lg"
                      title="预览"
                    >
                      <Play className="w-5 h-5 text-foreground" />
                    </button>
                    <button
                      onClick={() => setPublishToPlazaScenario(scenario)}
                      className="p-2.5 bg-accent/90 text-white rounded-xl hover:bg-accent transition-all hover:scale-110 shadow-lg"
                      title="发布到广场"
                    >
                      <Globe className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() => handleDelete(scenario.id)}
                      disabled={deletingId === scenario.id}
                      className={cn(
                        'p-2.5 bg-background/90 rounded-xl transition-all hover:scale-110 shadow-lg',
                        deletingId === scenario.id
                          ? 'text-muted-foreground cursor-not-allowed'
                          : 'text-destructive hover:bg-destructive/10'
                      )}
                      title="删除"
                    >
                      {deletingId === scenario.id ? (
                        <div className="w-5 h-5 border-2 border-muted-foreground border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <Trash2 className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* 信息区域 */}
                <div className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <h3 className="font-semibold text-foreground mb-2 line-clamp-2 font-serif text-lg leading-tight">
                        {scenario.title}
                      </h3>
                      {scenario.tagline && (
                        <p className="text-xs text-muted-foreground/70 mb-2 line-clamp-1 italic">
                          {scenario.tagline}
                        </p>
                      )}
                    </div>
                    {getDifficultyLabel(scenario.difficulty)}
                  </div>

                  <p className="text-sm text-muted-foreground/60 mb-4 line-clamp-2 leading-relaxed">
                    {scenario.description}
                  </p>

                  {/* 作者和统计 */}
                  <div className="flex items-center justify-between text-xs text-muted-foreground/50 mb-3">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{new Date(scenario.createdAt).toLocaleDateString()}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      {scenario.studentCount !== undefined && (
                        <div className="flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" />
                          <span>{scenario.studentCount}</span>
                        </div>
                      )}
                      {scenario.view_count && (
                        <div className="flex items-center gap-1">
                          <Flame className="w-3.5 h-3.5" />
                          <span>{scenario.view_count}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 教材码 */}
                  {scenario.status === 'published' && scenario.accessCode && (
                    <div className="flex items-center gap-1.5 px-3 py-1.5 bg-accent/10 rounded-xl">
                      <Target className="w-3.5 h-3.5 text-accent-foreground" />
                      <span className="text-[10px] text-muted-foreground/60">码</span>
                      <code className="flex-1 text-[10px] font-mono font-bold text-foreground truncate">
                        {scenario.accessCode}
                      </code>
                      <button
                        onClick={() => handleCopyCode(scenario.accessCode!)}
                        className="p-1 text-muted-foreground/40 hover:text-foreground transition-colors"
                      >
                        {copiedCode === scenario.accessCode ? (
                          <Check className="w-3.5 h-3.5 text-accent-foreground" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </main>

      {/* 发布到广场弹窗 */}
      {publishToPlazaScenario && (
        <PublishToPlazaModal
          isOpen={!!publishToPlazaScenario}
          onClose={() => setPublishToPlazaScenario(null)}
          trainingId={publishToPlazaScenario.id}
          trainingTitle={publishToPlazaScenario.title}
          excludeClassPlaza={isStudentUser}
          onPublishSuccess={() => {
            // 刷新列表
            loadScenarios();
          }}
        />
      )}
    </div>
  );
}
