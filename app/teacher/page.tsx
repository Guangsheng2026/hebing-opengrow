'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useAuth } from '@/lib/hooks/use-auth';
import { motion, AnimatePresence } from 'motion/react';
import {
  BookOpen,
  Plus,
  Edit3,
  Trash2,
  Send,
  Copy,
  Check,
  ArrowLeft,
  FileText,
  Loader2,
  Library,
  Sparkles,
  Dumbbell,
  Users,
  Presentation,
  ChevronRight,
  Video,
  ClipboardList,
  GraduationCap,
  Bell,
  BarChart3,
  TrendingUp,
  TrendingDown,
  Award,
  Calendar,
  BookMarked,
  Target,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { CreateTextbookDialog, type TextbookFormData } from '@/components/create-textbook-dialog';
import { QQIcon, FeishuIcon, DingTalkIcon } from '@/components/brand-icons';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';
import TrainingCarousel from '@/components/training-carousel';
import { PublishToClassModal } from '@/components/publish-to-class-modal';

interface Textbook {
  id: string;
  title: string;
  description?: string;
  cover_url?: string;
  status: 'draft' | 'published';
  access_code?: string;
  created_at: string;
  published_at?: string;
}

// 实训场景数据
interface TrainingScenario {
  id?: string;
  scenario_id?: string;
  title: string;
  description?: string;
  difficulty?: string;
  status: string;
  access_code?: string;
  created_at?: string;
  createdAt?: string;
  studentCount?: number;
  learner_count?: number;
  poster_url?: string;
  avg_rating?: number;
  rating_count?: number;
  view_count?: number;
  tagline?: string;
  is_featured?: boolean;
}

// 互动课堂数据
interface Classroom {
  id: string;
  title: string;
  description?: string;
  status: string;
  access_code?: string;
  created_at: string;
  student_count?: number;
}

// 书虫推算的运势数据
interface FortuneData {
  message: string;
  solarDate?: string;   // 公历日期
  lunarDate?: string;
  ganzhi?: string;
  zodiac?: string;
  constellation?: string;
  yiRaw?: string[];
  jiRaw?: string[];
}

export default function TeacherPage() {
  const { user, loading: userLoading, logout } = useAuth({
    allowedUserTypes: ['teacher', 'major_admin', 'platform_admin', 'tenant_admin', 'college_admin'],
  });
  const [textbooks, setTextbooks] = useState<Textbook[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [creatingMessage, setCreatingMessage] = useState('创建中...');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [fortune, setFortune] = useState<FortuneData | null>(null);
  const [fortuneLoading, setFortuneLoading] = useState(true);
  
  // 新增：实训和课堂状态
  const [trainingScenarios, setTrainingScenarios] = useState<TrainingScenario[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  
  // 被授权的课程
  const [authorizedCourses, setAuthorizedCourses] = useState<any[]>([]);
  
  // 发布到班级弹窗状态
  const [publishToClassTextbook, setPublishToClassTextbook] = useState<Textbook | null>(null);
  
  // 课程关联参数
  const [pendingCourseId, setPendingCourseId] = useState<string | null>(null);
  const [pendingCourseName, setPendingCourseName] = useState<string | null>(null);
  const [pendingMajorId, setPendingMajorId] = useState<string | null>(null);
  const [pendingMajorName, setPendingMajorName] = useState<string | null>(null);
  const [pendingSemester, setPendingSemester] = useState<number | null>(null);
  const [pendingChapterCount, setPendingChapterCount] = useState<number | null>(null);
  
  const router = useRouter();

  // 安全跳转到认证页面（防止循环）
  const redirectToAuth = () => {
    // 如果已经在 auth 页面，不重定向
    if (typeof window !== 'undefined' && (window.location.pathname === '/auth' || window.location.pathname.startsWith('/auth'))) {
      console.log('[TeacherPage] 已在登录页，跳过重定向');
      return;
    }
    router.push('/auth');
  };

  // 处理URL参数（从课程页面跳转）
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const createTextbook = params.get('createTextbook');
    const courseId = params.get('courseId');
    const courseName = params.get('courseName');
    const majorId = params.get('majorId');
    const majorName = params.get('majorName');
    const semester = params.get('semester');
    const chapterCount = params.get('chapterCount');
    
    if (createTextbook === '1' && courseId) {
      setPendingCourseId(courseId);
      setPendingCourseName(courseName || '');
      setPendingMajorId(majorId || '');
      setPendingMajorName(majorName || '');
      setPendingSemester(semester ? parseInt(semester) : null);
      setPendingChapterCount(chapterCount ? parseInt(chapterCount) : null);
      setShowCreateModal(true);
      // 清理URL参数
      window.history.replaceState({}, '', '/teacher');
    }
  }, []);

  // 加载用户数据的函数
  const loadUserData = () => {
    if (user) {
      fetchTextbooks();
      fetchFortune();
      fetchFeaturedTrainings(); // 获取精选实训用于轮播
      fetchClassrooms();
      fetchAuthorizedCourses(); // 获取被授权的课程
    }
  };

  useEffect(() => {
    if (!userLoading && !user) {
      redirectToAuth();
      return;
    }

    // useAuth 已经通过 allowedUserTypes 处理了权限检查
    // major_admin, platform_admin, tenant_admin, college_admin 都可以访问教师功能

    loadUserData();
  }, [user, userLoading]);

  // 获取实训场景列表
  const fetchTrainingScenarios = async () => {
    if (!user) return;
    try {
      const res = await fetch(`/api/training/list?role=teacher&userId=${user.id}`);
      const data = await res.json();
      if (data.success) {
        setTrainingScenarios(data.scenarios || []);
      }
    } catch (error) {
      console.error('获取实训列表失败:', error);
    }
  };

  // 获取教师自己创建的实训
  const fetchFeaturedTrainings = async () => {
    if (!user) return;
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/training/my?pageSize=20', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json();
      if (data.data) {
        setTrainingScenarios(data.data || []);
      }
    } catch (error) {
      console.error('获取我的实训失败:', error);
    }
  };

  // 获取互动课堂列表
  const fetchClassrooms = async () => {
    if (!user) return;
    try {
      const res = await fetch(`/api/classroom?role=teacher&userId=${user.id}`);
      const data = await res.json();
      if (data.success) {
        setClassrooms(data.classrooms || []);
      }
    } catch (error) {
      console.error('获取课堂列表失败:', error);
    }
  };

  // 获取被授权的课程列表
  const fetchAuthorizedCourses = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      if (!token) return;
      
      const res = await fetch('/api/teacher/authorized-courses', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setAuthorizedCourses(data.data || []);
      }
    } catch (error) {
      console.error('获取授权课程失败:', error);
    }
  };

  // 获取书虫运势
  const fetchFortune = async () => {
    if (!user) return;
    setFortuneLoading(true);
    try {
      const res = await fetch(`/api/fortune?userId=${user.id}`);
      const data = await res.json();
      if (data.success && data.fortune) {
        setFortune(data.fortune);
      }
    } catch (error) {
      console.error('获取运势失败:', error);
    } finally {
      setFortuneLoading(false);
    }
  };

  const fetchTextbooks = async () => {
    if (!user) return;
    
    setIsLoading(true);
    try {
      const response = await fetch(`/api/textbooks?user_id=${user.id}&role=teacher`);
      const data = await response.json();
      if (response.ok) {
        setTextbooks(data.textbooks || []);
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
    setCreatingMessage('正在创建教学资源...');
    try {
      // 1. 创建教学资源（包含所有元数据）
      const response = await fetch('/api/textbooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: formData.title.trim(),
          author_id: user.id,
          course_id: pendingCourseId, // 关联课程
          metadata: {
            subject: formData.subject,
            grade: formData.grade,
            target_audience: formData.target_audience,
            chapter_count: formData.chapter_count,
            teaching_style: formData.teaching_style,
            language_style: formData.language_style,
            writing_requirements: formData.writing_requirements,
            course_name: pendingCourseName, // 保存课程名称
          },
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        alert(data.error || '创建失败');
        return;
      }

      const textbookId = data.textbook.id;

      // 2. 异步生成封面（不阻塞）
      fetch('/api/textbooks/generate-cover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          textbook_id: textbookId,
          title: formData.title.trim(),
        }),
      }).catch(err => console.error('封面生成失败:', err));

      // 3. 等待大纲生成完成后再跳转
      setCreatingMessage('正在生成课程大纲...');
      try {
        const outlineResponse = await fetch('/api/textbooks/generate-outline', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            textbook_id: textbookId,
            topic: formData.title.trim(),
            target_audience: formData.target_audience,
            chapter_count: formData.chapter_count,
            teaching_style: formData.teaching_style,
            language_style: formData.language_style,
            writing_requirements: formData.writing_requirements,
            // 知识库相关参数
            use_knowledge: formData.use_knowledge_base,
            user_id: user.id,
            book_ids: formData.selected_books.length > 0 ? formData.selected_books : undefined,
            // 课程关联参数（用于参考课程大纲）
            course_id: pendingCourseId,
          }),
        });

        const outlineData = await outlineResponse.json();
        if (outlineResponse.ok && outlineData.chapters) {
          console.log('大纲生成成功:', outlineData.chapters.length, '章');
        }
      } catch (err) {
        console.error('大纲生成失败:', err);
        // 即使大纲生成失败，也跳转到编辑器页面
      }

      // 4. 关闭弹窗并跳转到编辑器（大纲已生成完成）
      setShowCreateModal(false);
      setPendingCourseId(null);
      setPendingCourseName(null);
      setPendingMajorId(null);
      setPendingMajorName(null);
      setPendingSemester(null);
      setPendingChapterCount(null);
      router.push(`/teacher/editor/${textbookId}`);
    } catch (error) {
      alert('创建失败，请重试');
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteTextbook = async (id: string) => {
    if (!confirm('确定要删除这个教学资源吗？此操作不可恢复。')) return;

    try {
      const response = await fetch(`/api/textbooks?id=${id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        setTextbooks(textbooks.filter((t) => t.id !== id));
      } else {
        const data = await response.json();
        alert(data.error || '删除失败');
      }
    } catch (error) {
      alert('删除失败，请重试');
    }
  };

  const copyAccessCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  if (userLoading || isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-cream-white via-background to-secondary/30 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-morning-orange/20 to-morning-orange/5 flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-morning-orange" />
          </div>
          <span className="text-warm-wood/60 font-medium">加载中...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-cream-white via-background to-secondary/20">
      {/* Header */}
      <header className="h-20 px-8 flex items-center justify-between bg-cream-white/70 backdrop-blur-md border-b border-border/50 shadow-sm/50">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.push('/')}
            className="p-2.5 rounded-xl text-muted-foreground/60 hover:bg-muted/50 hover:text-foreground transition-all"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/90 flex items-center justify-center shadow-lg shadow-morning-orange/20">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground font-serif">格物</h1>
              <p className="hidden md:inline text-muted-foreground/60 text-xs font-medium">
                格物致知 · 让学习自然发生
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push(`/teacher/bookshelf/${user?.id}`)}
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-secondary-foreground bg-secondary/50 rounded-xl border border-secondary/60 hover:bg-secondary/70 hover:shadow-lg hover:shadow-secondary/10 transition-all"
          >
            <Library className="w-4 h-4" />
            我的书架
          </button>
          <button
            onClick={() => router.push('/teacher/training')}
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-accent-foreground bg-accent/50 rounded-xl border border-accent/60 hover:bg-accent/70 hover:shadow-lg hover:shadow-accent/10 transition-all"
          >
            <Dumbbell className="w-4 h-4" />
            实训管理
          </button>
          <button
            onClick={() => router.push('/teacher/open-mic')}
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-primary-foreground bg-primary/50 rounded-xl border border-primary/60 hover:bg-primary/70 hover:shadow-lg hover:shadow-primary/10 transition-all"
          >
            <Sparkles className="w-4 h-4" />
            开放麦
          </button>
          {/* 用户头像下拉菜单 */}
          <UserAvatarDropdown
            user={user ? {
              id: user.id,
              nickname: user.nickname,
              avatar: user.avatar,
              real_name: user.real_name,
              email: user.email,
            } : null}
            onLogout={logout}
            settingsPath={`/teacher/settings/${user?.id}`}
          />
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-8 py-8">
        {/* 今日运势横幅 */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <div className="flex items-center gap-4 px-5 py-3 bg-gradient-to-r from-secondary/30 via-primary/10 to-secondary/30 rounded-2xl border border-border/50 shadow-sm/50">
            {/* 左侧：书虫头像 + 日期 */}
            <div className="flex items-center gap-3 shrink-0">
              <div className="relative w-10 h-10 shrink-0">
                <Image
                  src="/bookworm/default.jpeg"
                  alt="书虫"
                  fill
                  className="object-contain rounded-full"
                />
              </div>
              <div className="flex flex-col gap-1 px-3 py-1.5 bg-card/80 rounded-lg border border-border/30">
                <span className="text-sm font-bold text-foreground font-serif">
                  {fortune?.solarDate || '—'}
                </span>
                <span className="text-xs text-muted-foreground/60">
                  {fortune?.lunarDate || '—'}
                </span>
              </div>
              
              <div className="flex flex-col gap-1.5">
                <span className="px-2.5 py-1 bg-accent/20 text-accent-foreground rounded-lg text-xs font-semibold">
                  宜 {fortune?.yiRaw?.slice(0, 2).join('、') || '—'}
                </span>
                <span className="px-2.5 py-1 bg-destructive/10 text-destructive rounded-lg text-xs font-semibold">
                  忌 {fortune?.jiRaw?.[0] || '无'}
                </span>
              </div>
            </div>
            
            {/* 分隔线 */}
            <div className="w-px h-10 bg-border/30 shrink-0" />
            
            {/* 中间：书虫的话 - 鼠标悬停显示全文 */}
            <div className="flex-1 min-w-0 relative group">
              {fortuneLoading ? (
                <p className="text-sm text-muted-foreground/50 font-medium">书虫正在思考...</p>
              ) : (
                <>
                  <p className="text-sm text-foreground/80 font-medium truncate font-serif">
                    {fortune?.message || '—'}
                  </p>
                  
                  <div className="absolute left-0 right-0 top-full mt-2 p-4 bg-card rounded-xl shadow-xl border border-border/50 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-20">
                    <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap font-serif">
                      🐛 {fortune?.message || '—'}
                    </p>
                  </div>
                </>
              )}
            </div>
            
            {/* 右侧：社交入口 */}
            <button
              onClick={() => router.push(`/teacher/settings/${user?.id}`)}
              className="flex items-center gap-2.5 px-4 py-2 bg-card/80 rounded-xl hover:bg-card transition-all shrink-0 group/btn border border-border/30 hover:border-border/50 hover:shadow-lg hover:shadow-primary/10"
            >
              <div className="flex -space-x-1.5">
                <div className="w-5 h-5 rounded-full bg-[#12B7F5] flex items-center justify-center border-2 border-card shadow-sm">
                  <QQIcon size={12} />
                </div>
                <div className="w-5 h-5 rounded-full bg-[#3370FF] flex items-center justify-center border-2 border-card shadow-sm">
                  <FeishuIcon size={12} />
                </div>
                <div className="w-5 h-5 rounded-full bg-[#0089FF] flex items-center justify-center border-2 border-card shadow-sm">
                  <DingTalkIcon size={12} />
                </div>
              </div>
              <span className="text-xs text-muted-foreground/60 group-hover/btn:text-foreground font-medium">加好友</span>
            </button>
          </div>
        </motion.div>

        {/* ==================== 快捷入口卡片区（4列网格） ==================== */}
        <section className="mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 班级管理 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              onClick={() => router.push('/teacher/classes')}
              className="group bg-card rounded-2xl border border-border p-5 hover:shadow-xl hover:shadow-accent/10 hover:border-accent/30 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-accent to-accent/80 flex items-center justify-center shadow-lg shadow-accent/20">
                  <Users className="w-5.5 h-5.5 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground font-serif">班级管理</h3>
                  <p className="text-xs text-muted-foreground/60">师生协作</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                <span>管理学生和教师</span>
                <ChevronRight className="w-4 h-4 group-hover:text-accent transition-colors" />
              </div>
            </motion.div>

            {/* 班级邀请 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              onClick={() => router.push('/teacher/invitations')}
              className="group bg-card rounded-2xl border border-border p-5 hover:shadow-xl hover:shadow-mint-green/10 hover:border-mint-green/30 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-mint-green to-mint-green/80 flex items-center justify-center shadow-lg shadow-mint-green/20">
                  <Bell className="w-5.5 h-5.5 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground font-serif">班级邀请</h3>
                  <p className="text-xs text-muted-foreground/60">邀请师生</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                <span>查看待处理邀请</span>
                <ChevronRight className="w-4 h-4 group-hover:text-mint-green transition-colors" />
              </div>
            </motion.div>

            {/* 互动课堂 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              onClick={() => router.push('/openmaic')}
              className="group bg-card rounded-2xl border border-border p-5 hover:shadow-xl hover:shadow-sky-blue/10 hover:border-sky-blue/30 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-blue to-sky-blue/80 flex items-center justify-center shadow-lg shadow-sky-blue/20">
                  <Video className="w-5.5 h-5.5 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground font-serif">互动课堂</h3>
                  <p className="text-xs text-muted-foreground/60">实时教学</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                <span>{classrooms.length} 个课堂</span>
                <ChevronRight className="w-4 h-4 group-hover:text-sky-blue transition-colors" />
              </div>
            </motion.div>

            {/* 实训场景 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 }}
              onClick={() => router.push('/teacher/training')}
              className="group bg-card rounded-2xl border border-border p-5 hover:shadow-xl hover:shadow-morning-orange/10 hover:border-morning-orange/30 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center shadow-lg shadow-morning-orange/20">
                  <Dumbbell className="w-5.5 h-5.5 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground font-serif">实训场景</h3>
                  <p className="text-xs text-muted-foreground/60">沉浸体验</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                <span>{trainingScenarios.length} 个实训</span>
                <ChevronRight className="w-4 h-4 group-hover:text-morning-orange transition-colors" />
              </div>
            </motion.div>
          </div>
        </section>

        {/* ==================== 我的课程 + 我的教学资源（2列大卡片） ==================== */}
        <section className="mb-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 我的课程 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="bg-gradient-to-br from-green-500/10 via-green-500/5 to-green-500/10 rounded-2xl border border-green-500/20 overflow-hidden"
            >
              <div className="p-5">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center shadow-lg shadow-green-500/20">
                      <GraduationCap className="w-5.5 h-5.5 text-white" />
                    </div>
                    <div>
                      <h3 className="font-bold text-foreground font-serif text-lg">我的课程</h3>
                      <p className="text-xs text-muted-foreground/60">{authorizedCourses.length} 门被授权课程</p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-muted-foreground/30" />
                </div>
                
                {authorizedCourses.length > 0 ? (
                  <div className="space-y-2">
                    {authorizedCourses.slice(0, 3).map((course: any) => (
                      <button
                        key={course.id}
                        onClick={() => router.push(`/course/${course.id}`)}
                        className="w-full flex items-center gap-3 p-3 bg-white/60 rounded-xl hover:bg-white/80 transition-colors text-left group"
                      >
                        <div className="w-9 h-9 rounded-lg bg-green-500/10 flex items-center justify-center flex-shrink-0">
                          <BookOpen className="w-4.5 h-4.5 text-green-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-foreground text-sm truncate">{course.name}</div>
                          <div className="text-xs text-muted-foreground/60 truncate">
                            {course.code || '暂无代码'} · {course.major_name || '未知专业'}
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-green-600 transition-colors flex-shrink-0" />
                      </button>
                    ))}
                    {authorizedCourses.length > 3 && (
                      <button
                        onClick={() => router.push('/teacher/courses')}
                        className="w-full py-2 text-xs text-green-600 font-medium hover:underline"
                      >
                        查看全部 {authorizedCourses.length} 门课程
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="py-4 text-center text-sm text-muted-foreground/60">
                    暂未被授权管理课程
                  </div>
                )}
              </div>
            </motion.div>

            {/* 我的教学资源 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 }}
              onClick={() => router.push('/teacher/textbooks')}
              className="bg-gradient-to-br from-primary/10 via-primary/5 to-primary/10 rounded-2xl border border-primary/20 overflow-hidden cursor-pointer hover:shadow-xl hover:shadow-primary/10 hover:border-primary/30 transition-all"
            >
              <div className="p-5">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary to-primary/80 flex items-center justify-center shadow-lg shadow-primary/20">
                      <BookOpen className="w-5.5 h-5.5 text-white" />
                    </div>
                    <div>
                      <h3 className="font-bold text-foreground font-serif text-lg">我的教学资源</h3>
                      <p className="text-xs text-muted-foreground/60">{textbooks.length} 个教学资源</p>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowCreateModal(true);
                    }}
                    className="p-2 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                  >
                    <Plus className="w-4.5 h-4.5" />
                  </button>
                </div>
                
                {textbooks.length > 0 ? (
                  <div className="space-y-2">
                    {textbooks.slice(0, 2).map((textbook) => (
                      <div
                        key={textbook.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          router.push(`/teacher/editor/${textbook.id}`);
                        }}
                        className="flex items-center gap-3 p-3 bg-white/60 rounded-xl hover:bg-white/80 transition-colors group"
                      >
                        <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 overflow-hidden">
                          {textbook.cover_url ? (
                            <Image src={textbook.cover_url} alt="" width={36} height={36} className="w-full h-full object-cover" />
                          ) : (
                            <FileText className="w-4.5 h-4.5 text-primary" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-foreground text-sm truncate">{textbook.title}</div>
                          <div className="flex items-center gap-2 text-xs">
                            <span className={cn(
                              'px-1.5 py-0.5 rounded-full',
                              textbook.status === 'published' 
                                ? 'bg-mint-green/15 text-mint-green' 
                                : 'bg-warm-wood/15 text-warm-wood/70'
                            )}>
                              {textbook.status === 'published' ? '已发布' : '草稿'}
                            </span>
                            {textbook.status === 'published' && textbook.access_code && (
                              <span className="font-mono text-warm-wood/70">
                                码: {textbook.access_code}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              router.push(`/teacher/editor/${textbook.id}`);
                            }}
                            className="p-1.5 rounded-lg hover:bg-primary/10 text-muted-foreground/50 hover:text-primary transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteTextbook(textbook.id);
                            }}
                            className="p-1.5 rounded-lg hover:bg-coral-red/10 text-muted-foreground/50 hover:text-coral-red transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {textbooks.length > 2 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          router.push('/teacher/textbooks');
                        }}
                        className="w-full py-2 text-xs text-primary font-medium hover:underline"
                      >
                        查看全部 {textbooks.length} 个教学资源
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="py-4 text-center">
                    <p className="text-sm text-muted-foreground/60 mb-3">还没有创建任何教学资源</p>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowCreateModal(true);
                      }}
                      className="px-4 py-2 text-sm font-medium text-white bg-primary rounded-xl hover:bg-primary/90 transition-colors"
                    >
                      创建第一个教学资源
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        </section>

        {/* 互动课堂和实训场景已整合到上方快捷入口卡片区 */}

        {/* ==================== 学习数据分析版块 ==================== */}
        <section className="mt-8 mb-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-blue to-sky-blue/80 flex items-center justify-center shadow-lg shadow-sky-blue/20">
                <BarChart3 className="w-5.5 h-5.5 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-foreground font-serif">学习数据分析</h2>
                <p className="text-sm text-muted-foreground/60">洞察学生学习情况，优化教学策略</p>
              </div>
            </div>
            <button
              onClick={() => router.push('/teacher/analytics')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground/60 hover:text-foreground transition-colors"
            >
              查看全部
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* 统计卡片 + 功能入口 */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* 学生学习总览 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              onClick={() => router.push('/teacher/analytics')}
              className="group bg-card rounded-2xl border border-border p-5 hover:shadow-xl hover:shadow-sky-blue/10 hover:border-sky-blue/30 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-blue to-sky-blue/80 flex items-center justify-center shadow-lg shadow-sky-blue/20">
                  <GraduationCap className="w-5.5 h-5.5 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground font-serif">学生学习</h3>
                  <p className="text-xs text-muted-foreground/60">总览分析</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                <span>查看学习数据</span>
                <ChevronRight className="w-4 h-4 group-hover:text-sky-blue transition-colors" />
              </div>
            </motion.div>

            {/* 教材学习分析 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              onClick={() => router.push('/teacher/analytics?tab=textbooks')}
              className="group bg-card rounded-2xl border border-border p-5 hover:shadow-xl hover:shadow-morning-orange/10 hover:border-morning-orange/30 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center shadow-lg shadow-morning-orange/20">
                  <BookMarked className="w-5.5 h-5.5 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground font-serif">教材分析</h3>
                  <p className="text-xs text-muted-foreground/60">学习进度追踪</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                <span>查看教材数据</span>
                <ChevronRight className="w-4 h-4 group-hover:text-morning-orange transition-colors" />
              </div>
            </motion.div>

            {/* 班级学习数据 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              onClick={() => router.push('/teacher/analytics?tab=classes')}
              className="group bg-card rounded-2xl border border-border p-5 hover:shadow-xl hover:shadow-mint-green/10 hover:border-mint-green/30 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-mint-green to-mint-green/80 flex items-center justify-center shadow-lg shadow-mint-green/20">
                  <Users className="w-5.5 h-5.5 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground font-serif">班级分析</h3>
                  <p className="text-xs text-muted-foreground/60">班级学情报告</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                <span>查看班级数据</span>
                <ChevronRight className="w-4 h-4 group-hover:text-mint-green transition-colors" />
              </div>
            </motion.div>

            {/* 达成度分析 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 }}
              onClick={() => router.push('/teacher/analytics?tab=achievement')}
              className="group bg-card rounded-2xl border border-border p-5 hover:shadow-xl hover:shadow-primary/10 hover:border-primary/30 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary to-primary/80 flex items-center justify-center shadow-lg shadow-primary/20">
                  <Target className="w-5.5 h-5.5 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground font-serif">达成度分析</h3>
                  <p className="text-xs text-muted-foreground/60">OBE目标达成</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                <span>查看达成度</span>
                <ChevronRight className="w-4 h-4 group-hover:text-primary transition-colors" />
              </div>
            </motion.div>
          </div>
        </section>

        {/* ==================== 作业考试版块 ==================== */}
        <section className="mt-8 mb-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary to-primary/80 flex items-center justify-center shadow-lg shadow-primary/20">
                <ClipboardList className="w-5.5 h-5.5 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-foreground font-serif">作业考试</h2>
                <p className="text-sm text-muted-foreground/60">创建和管理作业、考试、测验</p>
              </div>
            </div>
            <button
              onClick={() => router.push('/teacher/assignments')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground/60 hover:text-foreground transition-colors"
            >
              查看全部
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* 快捷入口卡片 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="group bg-card rounded-2xl border border-border overflow-hidden hover:shadow-2xl hover:shadow-primary/10 transition-all"
            >
              <div 
                onClick={() => router.push('/teacher/assignments?type=homework')}
                className="p-6 cursor-pointer hover:border-primary/30"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center">
                    <FileText className="w-5.5 h-5.5 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground font-serif text-lg">作业</h3>
                    <p className="text-xs text-muted-foreground/60 mt-0.5">日常作业布置与批改</p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                  <span>支持自动评分、人工批改</span>
                  <ChevronRight className="w-4 h-4 group-hover:text-primary transition-colors" />
                </div>
              </div>
              <div className="px-6 pb-5 pt-0">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    router.push('/teacher/assignments/create?type=homework');
                  }}
                  className="w-full py-2.5 text-sm font-bold text-primary bg-primary/10 rounded-xl hover:bg-primary/15 transition-colors flex items-center justify-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  创建作业
                </button>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 }}
              className="group bg-card rounded-2xl border border-border overflow-hidden hover:shadow-2xl hover:shadow-destructive/10 transition-all"
            >
              <div 
                onClick={() => router.push('/teacher/assignments?type=exam')}
                className="p-6 cursor-pointer hover:border-destructive/30"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-11 h-11 rounded-xl bg-destructive/10 flex items-center justify-center">
                    <ClipboardList className="w-5.5 h-5.5 text-destructive" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground font-serif text-lg">考试</h3>
                    <p className="text-xs text-muted-foreground/60 mt-0.5">正式考试、限时答题</p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                  <span>支持防作弊、时间限制</span>
                  <ChevronRight className="w-4 h-4 group-hover:text-destructive transition-colors" />
                </div>
              </div>
              <div className="px-6 pb-5 pt-0">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    router.push('/teacher/assignments/create?type=exam');
                  }}
                  className="w-full py-2.5 text-sm font-bold text-destructive bg-destructive/10 rounded-xl hover:bg-destructive/15 transition-colors flex items-center justify-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  创建考试
                </button>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="group bg-card rounded-2xl border border-border overflow-hidden hover:shadow-2xl hover:shadow-accent/10 transition-all"
            >
              <div 
                onClick={() => router.push('/teacher/assignments?type=quiz')}
                className="p-6 cursor-pointer hover:border-accent/30"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-11 h-11 rounded-xl bg-accent/10 flex items-center justify-center">
                    <Presentation className="w-5.5 h-5.5 text-accent" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground font-serif text-lg">测验</h3>
                    <p className="text-xs text-muted-foreground/60 mt-0.5">随堂测验、快速评估</p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                  <span>即时反馈、快速评分</span>
                  <ChevronRight className="w-4 h-4 group-hover:text-accent transition-colors" />
                </div>
              </div>
              <div className="px-6 pb-5 pt-0">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    router.push('/teacher/assignments/create?type=quiz');
                  }}
                  className="w-full py-2.5 text-sm font-bold text-accent-foreground bg-accent/50 rounded-xl hover:bg-accent/70 transition-colors flex items-center justify-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  创建测验
                </button>
              </div>
            </motion.div>
          </div>
        </section>
      </main>

      {/* Create Modal - 新版弹窗 */}
      <CreateTextbookDialog
        open={showCreateModal}
        onClose={() => {
          setShowCreateModal(false);
          setPendingCourseId(null);
          setPendingCourseName(null);
          setPendingMajorId(null);
          setPendingMajorName(null);
          setPendingSemester(null);
          setPendingChapterCount(null);
        }}
        onSubmit={handleCreateTextbook}
        isCreating={isCreating}
        creatingMessage={creatingMessage}
        userId={user?.id}
        defaultTitle={pendingCourseName || undefined}
        defaultSubject={pendingMajorName || undefined}
        defaultGrade={pendingSemester ? `第${pendingSemester}学期` : undefined}
        defaultChapterCount={pendingChapterCount || undefined}
        courseId={pendingCourseId || undefined}
      />

      {/* 发布到班级弹窗 */}
      {publishToClassTextbook && (
        <PublishToClassModal
          isOpen={!!publishToClassTextbook}
          onClose={() => setPublishToClassTextbook(null)}
          textbookId={publishToClassTextbook.id}
          textbookTitle={publishToClassTextbook.title}
          onPublishSuccess={() => {
            // 刷新教学资源列表
            fetchTextbooks();
          }}
        />
      )}

    </div>
  );
}
