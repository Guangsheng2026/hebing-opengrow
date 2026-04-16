'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useUser } from '@/lib/textbook/UserContext';
import { motion, AnimatePresence } from 'motion/react';
import {
  BookOpen,
  X,
  Key,
  Loader2,
  BookMarked,
  User,
  Library,
  BarChart3,
  Sparkles,
  GraduationCap,
  Users,
  Presentation,
  ChevronRight,
  Video,
  Dumbbell,
  ClipboardList,
  FileText,
  Award,
  Clock,
  ArrowLeft,
  TrendingUp,
  Target,
  Calendar,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { QQIcon, FeishuIcon, DingTalkIcon } from '@/components/brand-icons';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';

interface StudentTextbook {
  id: string;
  progress?: {
    current_chapter_id?: string;
    completed_chapters?: string[];
    last_read_at?: string;
  };
  created_at: string;
  textbooks: {
    id: string;
    title: string;
    description?: string;
    cover_url?: string;
    access_code?: string;
    users?: {
      nickname: string;
    };
  };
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
  completed?: boolean;
  score?: number;
  learner_count?: number;
  studentCount?: number;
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
  message: string;         // 书虫想说的话
  solarDate?: string;      // 公历日期
  lunarDate?: string;      // 农历日期
  ganzhi?: string;         // 干支
  zodiac?: string;         // 生肖
  constellation?: string;  // 星座
  yiRaw?: string[];        // 宜（原始黄历）
  jiRaw?: string[];        // 忌（原始黄历）
}

export default function StudentPage() {
  const { user, logout, isLoading: userLoading, redirectToAuth } = useUser();
  const [textbooks, setTextbooks] = useState<StudentTextbook[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [accessCode, setAccessCode] = useState('');
  const [joinError, setJoinError] = useState('');
  const [fortune, setFortune] = useState<FortuneData | null>(null);
  const [fortuneLoading, setFortuneLoading] = useState(true);
  
  // 新增：实训和课堂状态
  const [trainingScenarios, setTrainingScenarios] = useState<TrainingScenario[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  
  const router = useRouter();

  // 跳转到教师页面的函数
  const redirectToTeacher = () => {
    router.push('/teacher');
  };

  // 加载用户数据的函数
  const loadUserData = () => {
    if (user && user.role === 'student') {
      fetchTextbooks();
      fetchFortune();
      fetchTrainingScenarios();
      fetchClassrooms();
    }
  };

  useEffect(() => {
    // 只有当加载完成且用户为空时才跳转
    if (!userLoading && !user) {
      redirectToAuth();
      return;
    }

    // 如果加载完成且用户存在，但角色不对，跳转到对应页面
    if (!userLoading && user && user.role !== 'student') {
      redirectToTeacher();
      return;
    }

    // 用户已登录且角色正确，加载数据
    loadUserData();
  }, [user, userLoading]);

  // 获取实训场景列表
  const fetchTrainingScenarios = async () => {
    try {
      // 获取精选实训
      const res = await fetch('/api/training/square?level=platform&sortBy=featured&page=1&pageSize=5');
      const data = await res.json();
      if (data.success) {
        setTrainingScenarios(data.data || []);
      }
    } catch (error) {
      console.error('获取实训列表失败:', error);
    }
  };

  // 获取互动课堂列表
  const fetchClassrooms = async () => {
    if (!user) return;
    try {
      const res = await fetch(`/api/classroom?role=student`);
      const data = await res.json();
      if (data.success) {
        setClassrooms(data.classrooms || []);
      }
    } catch (error) {
      console.error('获取课堂列表失败:', error);
    }
  };

  // 获取书虫运势
  const fetchFortune = async () => {
    if (!user) return;
    setFortuneLoading(true);
    try {
      // 和书虫聊天组件保持一致，都用 user.id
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
    
    // 使用 legacyUserId 查询教材（兼容旧版数据）
    const queryId = user.legacyUserId || user.id;
    
    setIsLoading(true);
    try {
      const response = await fetch(`/api/textbooks?user_id=${queryId}&role=student`);
      const data = await response.json();
      if (response.ok) {
        // 过滤掉 textbooks 关联为空的数据（外键关联失败时可能返回 null）
        const validTextbooks = (data.textbooks || []).filter(
          (t: StudentTextbook) => t.textbooks && t.textbooks.id
        );
        setTextbooks(validTextbooks);
      }
    } catch (error) {
      console.error('获取教材列表失败:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleJoinTextbook = async () => {
    if (!user || !accessCode.trim()) return;

    setJoinError('');
    try {
      const checkResponse = await fetch(`/api/textbooks?code=${accessCode.trim()}`);
      const checkData = await checkResponse.json();

      if (!checkResponse.ok) {
        setJoinError(checkData.error || '教材码无效');
        return;
      }

      const alreadyJoined = textbooks.some(
        (t) => t.textbooks?.access_code === accessCode.trim()
      );
      if (alreadyJoined) {
        setJoinError('您已经加入了这本教材');
        return;
      }

      const joinResponse = await fetch('/api/student-textbooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: user.id,
          textbook_id: checkData.textbook.id,
        }),
      });

      if (joinResponse.ok) {
        setShowJoinModal(false);
        setAccessCode('');
        fetchTextbooks();
      } else {
        const joinData = await joinResponse.json();
        setJoinError(joinData.error || '加入失败');
      }
    } catch (error) {
      setJoinError('网络错误，请重试');
    }
  };

  if (userLoading || isLoading) {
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
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-mint-green to-mint-green/80 flex items-center justify-center shadow-md shadow-mint-green/20">
            <BookMarked className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-lg font-bold text-warm-wood">AI智能教学平台</span>
            <span className="hidden md:inline text-warm-wood/40 text-sm ml-3">
              {user?.nickname}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {/* 仪表盘按钮 - 只有加入了教材才显示 */}
          {textbooks.length > 0 && (
            <button
              onClick={() => {
                // 跳转到最近学习的教材仪表盘，或第一本教材
                const recentTextbook = textbooks.find(t => t.progress?.last_read_at) || textbooks[0];
                router.push(`/student/dashboard/${recentTextbook.textbooks?.id || ''}`);
              }}
              className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-warm-wood bg-warm-wood/10 rounded-full border border-warm-wood/20 hover:bg-warm-wood/15 transition-all"
            >
              <BarChart3 className="w-4 h-4" />
              学习仪表盘
            </button>
          )}
          <button
            onClick={() => router.push(`/student/bookshelf/${user?.id}`)}
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-warm-wood bg-warm-wood/10 rounded-full border border-warm-wood/20 hover:bg-warm-wood/15 transition-all"
          >
            <Library className="w-4 h-4" />
            我的书架
          </button>
          <button
            onClick={() => router.push('/training/square')}
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-mint-green bg-mint-green/10 rounded-full border border-mint-green/20 hover:bg-mint-green/15 transition-all"
          >
            <GraduationCap className="w-4 h-4" />
            实训中心
          </button>
          <button
            onClick={() => router.push('/student/training/my')}
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-morning-orange bg-morning-orange/10 rounded-full border border-morning-orange/20 hover:bg-morning-orange/15 transition-all"
          >
            <Dumbbell className="w-4 h-4" />
            我的创作
          </button>
          <button
            onClick={() => router.push('/student/open-mic')}
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-sky-blue bg-sky-blue/10 rounded-full border border-sky-blue/20 hover:bg-sky-blue/15 transition-all"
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
            settingsPath={`/student/settings/${user?.id}`}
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
          <div className="flex items-center gap-3 px-4 py-2 bg-gradient-to-r from-warm-wood/5 via-morning-orange/10 to-warm-wood/5 rounded-xl border border-warm-wood/10">
            {/* 左侧：书虫头像 + 日期 */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative w-8 h-8 shrink-0">
                <Image
                  src="/bookworm/default.jpeg"
                  alt="书虫"
                  fill
                  className="object-contain"
                />
              </div>
              <div className="flex items-center gap-2 px-2 py-1 bg-cream-white/60 rounded-lg">
                <span className="text-sm font-medium text-warm-wood">
                  {fortune?.solarDate || '—'}
                </span>
                <span className="text-xs text-warm-wood/50">
                  ({fortune?.lunarDate || '—'})
                </span>
              </div>
              
              <div className="flex items-center gap-2 text-sm">
                <span className="px-2 py-0.5 bg-mint-green/15 text-mint-green rounded-md font-medium">
                  宜 {fortune?.yiRaw?.slice(0, 2).join('、') || '—'}
                </span>
                <span className="px-2 py-0.5 bg-coral-red/10 text-coral-red rounded-md">
                  忌 {fortune?.jiRaw?.[0] || '无'}
                </span>
              </div>
            </div>
            
            {/* 分隔线 */}
            <div className="w-px h-8 bg-warm-wood/10 shrink-0" />
            
            {/* 中间：书虫的话 - 鼠标悬停显示全文 */}
            <div className="flex-1 min-w-0 relative group">
              {fortuneLoading ? (
                <p className="text-sm text-warm-wood/40">书虫正在思考...</p>
              ) : (
                <>
                  {/* 默认显示：截断 + 省略号 */}
                  <p className="text-sm text-warm-wood font-medium truncate">
                    {fortune?.message || '—'}
                  </p>
                  
                  {/* 悬停显示：完整内容 */}
                  <div className="absolute left-0 right-0 top-full mt-2 p-3 bg-cream-white rounded-lg shadow-xl border border-warm-wood/10 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-20">
                    <p className="text-sm text-warm-wood leading-relaxed whitespace-pre-wrap">
                      🐛 {fortune?.message || '—'}
                    </p>
                  </div>
                </>
              )}
            </div>
            
            {/* 右侧：社交入口 */}
            <button
              onClick={() => router.push(`/student/settings/${user?.id}`)}
              className="flex items-center gap-2 px-3 py-1.5 bg-cream-white/60 rounded-full hover:bg-cream-white transition-all shrink-0 group/btn"
            >
              <div className="flex -space-x-1">
                <div className="w-5 h-5 rounded-full bg-[#12B7F5] flex items-center justify-center border-2 border-cream-white">
                  <QQIcon size={12} />
                </div>
                <div className="w-5 h-5 rounded-full bg-[#3370FF] flex items-center justify-center border-2 border-cream-white">
                  <FeishuIcon size={12} />
                </div>
                <div className="w-5 h-5 rounded-full bg-[#0089FF] flex items-center justify-center border-2 border-cream-white">
                  <DingTalkIcon size={12} />
                </div>
              </div>
              <span className="text-xs text-warm-wood/50 group-hover/btn:text-warm-wood">加好友</span>
            </button>
          </div>
        </motion.div>

        {/* ==================== 快捷入口卡片区（4列网格） ==================== */}
        <section className="mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 我的班级 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              onClick={() => router.push('/student/classes')}
              className="group bg-card rounded-2xl border border-border p-5 hover:shadow-xl hover:shadow-mint-green/10 hover:border-mint-green/30 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-mint-green to-mint-green/80 flex items-center justify-center shadow-lg shadow-mint-green/20">
                  <Users className="w-5.5 h-5.5 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground font-serif">我的班级</h3>
                  <p className="text-xs text-muted-foreground/60">班级管理</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                <span>同学互动</span>
                <ChevronRight className="w-4 h-4 group-hover:text-mint-green transition-colors" />
              </div>
            </motion.div>

            {/* 互动课堂 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              onClick={() => router.push('/openmaic')}
              className="group bg-card rounded-2xl border border-border p-5 hover:shadow-xl hover:shadow-sky-blue/10 hover:border-sky-blue/30 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-blue to-sky-blue/80 flex items-center justify-center shadow-lg shadow-sky-blue/20">
                  <Video className="w-5.5 h-5.5 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground font-serif">互动课堂</h3>
                  <p className="text-xs text-muted-foreground/60">实时学习</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                <span>{classrooms.length} 个课堂</span>
                <ChevronRight className="w-4 h-4 group-hover:text-sky-blue transition-colors" />
              </div>
            </motion.div>

            {/* 实训中心 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              onClick={() => router.push('/training/square')}
              className="group bg-card rounded-2xl border border-border p-5 hover:shadow-xl hover:shadow-accent/10 hover:border-accent/30 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-accent to-accent/80 flex items-center justify-center shadow-lg shadow-accent/20">
                  <Dumbbell className="w-5.5 h-5.5 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground font-serif">实训中心</h3>
                  <p className="text-xs text-muted-foreground/60">沉浸体验</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                <span>{trainingScenarios.length} 个实训</span>
                <ChevronRight className="w-4 h-4 group-hover:text-accent transition-colors" />
              </div>
            </motion.div>
          </div>
        </section>

        {/* ==================== 学习仪表盘版块 ==================== */}
        <section className="mb-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-blue to-sky-blue/80 flex items-center justify-center shadow-lg shadow-sky-blue/20">
                <BarChart3 className="w-5.5 h-5.5 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-foreground font-serif">学习仪表盘</h2>
                <p className="text-sm text-muted-foreground/60">掌握学习进度，提升学习效果</p>
              </div>
            </div>
            <button
              onClick={() => router.push('/student/dashboard')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground/60 hover:text-foreground transition-colors"
            >
              查看全部
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* 统计卡片 + 功能入口 */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* 学习总览 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              onClick={() => router.push('/student/dashboard')}
              className="group bg-card rounded-2xl border border-border p-5 hover:shadow-xl hover:shadow-sky-blue/10 hover:border-sky-blue/30 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-blue to-sky-blue/80 flex items-center justify-center shadow-lg shadow-sky-blue/20">
                  <TrendingUp className="w-5.5 h-5.5 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground font-serif">学习总览</h3>
                  <p className="text-xs text-muted-foreground/60">总体学习情况</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                <span>查看学习报告</span>
                <ChevronRight className="w-4 h-4 group-hover:text-sky-blue transition-colors" />
              </div>
            </motion.div>

            {/* 学习进度 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              onClick={() => router.push('/student/dashboard?tab=progress')}
              className="group bg-card rounded-2xl border border-border p-5 hover:shadow-xl hover:shadow-morning-orange/10 hover:border-morning-orange/30 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center shadow-lg shadow-morning-orange/20">
                  <Target className="w-5.5 h-5.5 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground font-serif">学习进度</h3>
                  <p className="text-xs text-muted-foreground/60">各科学习进度</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                <span>查看详细进度</span>
                <ChevronRight className="w-4 h-4 group-hover:text-morning-orange transition-colors" />
              </div>
            </motion.div>

            {/* 错题本 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              onClick={() => router.push('/student/wrong-answers')}
              className="group bg-card rounded-2xl border border-border p-5 hover:shadow-xl hover:shadow-coral-red/10 hover:border-coral-red/30 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-coral-red to-coral-red/80 flex items-center justify-center shadow-lg shadow-coral-red/20">
                  <FileText className="w-5.5 h-5.5 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground font-serif">错题本</h3>
                  <p className="text-xs text-muted-foreground/60">温故知新</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                <span>复习错题</span>
                <ChevronRight className="w-4 h-4 group-hover:text-coral-red transition-colors" />
              </div>
            </motion.div>

            {/* 能力画像 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 }}
              onClick={() => router.push(`/student/capabilities/${user?.id}`)}
              className="group bg-card rounded-2xl border border-border p-5 hover:shadow-xl hover:shadow-mint-green/10 hover:border-mint-green/30 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-mint-green to-mint-green/80 flex items-center justify-center shadow-lg shadow-mint-green/20">
                  <Award className="w-5.5 h-5.5 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground font-serif">能力画像</h3>
                  <p className="text-xs text-muted-foreground/60">能力评估报告</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                <span>查看能力分析</span>
                <ChevronRight className="w-4 h-4 group-hover:text-mint-green transition-colors" />
              </div>
            </motion.div>
          </div>
        </section>

        {/* ==================== 已加入的教学资源（2列大卡片） ==================== */}
        <section className="mb-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 我的教学资源 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              onClick={() => router.push('/student/textbooks')}
              className="bg-gradient-to-br from-morning-orange/10 via-morning-orange/5 to-morning-orange/10 rounded-2xl border border-morning-orange/20 overflow-hidden cursor-pointer hover:shadow-xl hover:shadow-morning-orange/10 hover:border-morning-orange/30 transition-all"
            >
              <div className="p-5">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center shadow-lg shadow-morning-orange/20">
                      <BookOpen className="w-5.5 h-5.5 text-white" />
                    </div>
                    <div>
                      <h3 className="font-bold text-foreground font-serif text-lg">我的教学资源</h3>
                      <p className="text-xs text-muted-foreground/60">{textbooks.length} 个已加入</p>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowJoinModal(true);
                    }}
                    className="p-2 rounded-lg bg-morning-orange/10 text-morning-orange hover:bg-morning-orange/20 transition-colors"
                  >
                    <Key className="w-4.5 h-4.5" />
                  </button>
                </div>
                
                {textbooks.length > 0 ? (
                  <div className="space-y-2">
                    {textbooks.slice(0, 2).map((item) => (
                      <div
                        key={item.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          router.push(`/student/read/${item.textbooks?.id || item.id}`);
                        }}
                        className="flex items-center gap-3 p-3 bg-white/60 rounded-xl hover:bg-white/80 transition-colors cursor-pointer group"
                      >
                        <div className="w-9 h-9 rounded-lg bg-morning-orange/10 flex items-center justify-center flex-shrink-0 overflow-hidden">
                          {item.textbooks?.cover_url ? (
                            <img src={item.textbooks.cover_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <BookOpen className="w-4.5 h-4.5 text-morning-orange" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-foreground text-sm truncate">{item.textbooks?.title || '未命名教材'}</div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground/60">
                            <span className="truncate">{item.textbooks?.users?.nickname || '未知'}</span>
                            {item.progress?.completed_chapters && item.progress.completed_chapters.length > 0 && (
                              <span className="text-mint-green font-medium">已学 {item.progress.completed_chapters.length} 章</span>
                            )}
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-morning-orange transition-colors flex-shrink-0" />
                      </div>
                    ))}
                    {textbooks.length > 2 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          router.push('/student/textbooks');
                        }}
                        className="w-full py-2 text-xs text-morning-orange font-medium hover:underline"
                      >
                        查看全部 {textbooks.length} 个教学资源
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="py-4 text-center">
                    <p className="text-sm text-muted-foreground/60 mb-3">还没有加入任何教学资源</p>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowJoinModal(true);
                      }}
                      className="px-4 py-2 text-sm font-medium text-white bg-morning-orange rounded-xl hover:bg-morning-orange/90 transition-colors"
                    >
                      输入访问码加入
                    </button>
                  </div>
                )}
              </div>
            </motion.div>

            {/* 作业考试详情 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 }}
              className="bg-gradient-to-br from-sky-blue/10 via-sky-blue/5 to-sky-blue/10 rounded-2xl border border-sky-blue/20 overflow-hidden"
            >
              <div className="p-5">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-blue to-sky-blue/80 flex items-center justify-center shadow-lg shadow-sky-blue/20">
                      <ClipboardList className="w-5.5 h-5.5 text-white" />
                    </div>
                    <div>
                      <h3 className="font-bold text-foreground font-serif text-lg">作业考试</h3>
                      <p className="text-xs text-muted-foreground/60">测验练习</p>
                    </div>
                  </div>
                  <button
                    onClick={() => router.push('/student/assignments')}
                    className="p-2 rounded-lg bg-sky-blue/10 text-sky-blue hover:bg-sky-blue/20 transition-colors"
                  >
                    <ChevronRight className="w-4.5 h-4.5" />
                  </button>
                </div>
                
                <div className="space-y-2">
                  <button
                    onClick={() => router.push('/student/assignments?filter=pending')}
                    className="w-full flex items-center gap-3 p-3 bg-white/60 rounded-xl hover:bg-white/80 transition-colors text-left group"
                  >
                    <div className="w-9 h-9 rounded-lg bg-morning-orange/10 flex items-center justify-center flex-shrink-0">
                      <Clock className="w-4.5 h-4.5 text-morning-orange" />
                    </div>
                    <div className="flex-1">
                      <div className="font-medium text-foreground text-sm">待完成</div>
                      <div className="text-xs text-muted-foreground/60">查看待完成的作业</div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-morning-orange transition-colors" />
                  </button>
                  
                  <button
                    onClick={() => router.push('/student/assignments?filter=graded')}
                    className="w-full flex items-center gap-3 p-3 bg-white/60 rounded-xl hover:bg-white/80 transition-colors text-left group"
                  >
                    <div className="w-9 h-9 rounded-lg bg-mint-green/10 flex items-center justify-center flex-shrink-0">
                      <Award className="w-4.5 h-4.5 text-mint-green" />
                    </div>
                    <div className="flex-1">
                      <div className="font-medium text-foreground text-sm">已批改</div>
                      <div className="text-xs text-muted-foreground/60">查看成绩和反馈</div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-mint-green transition-colors" />
                  </button>
                  
                  <button
                    onClick={() => router.push('/student/assignments')}
                    className="w-full flex items-center gap-3 p-3 bg-white/60 rounded-xl hover:bg-white/80 transition-colors text-left group"
                  >
                    <div className="w-9 h-9 rounded-lg bg-sky-blue/10 flex items-center justify-center flex-shrink-0">
                      <FileText className="w-4.5 h-4.5 text-sky-blue" />
                    </div>
                    <div className="flex-1">
                      <div className="font-medium text-foreground text-sm">全部作业</div>
                      <div className="text-xs text-muted-foreground/60">作业、考试、测验</div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-sky-blue transition-colors" />
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        </section>
      </main>

      {/* Join Modal */}
      <AnimatePresence>
        {showJoinModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-warm-wood/30 flex items-center justify-center z-50 p-4"
            onClick={() => setShowJoinModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-cream-white rounded-2xl p-6 w-full max-w-md border border-warm-wood/10 shadow-xl"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-bold text-warm-wood">加入教学资源</h3>
                <button
                  onClick={() => setShowJoinModal(false)}
                  className="p-1 text-warm-wood/40 hover:text-warm-wood"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex items-center gap-3 mb-4 px-4 py-3 bg-mint-green/10 rounded-xl">
                <Key className="w-5 h-5 text-mint-green" />
                <span className="text-sm text-mint-green">
                  请输入老师提供的访问码
                </span>
              </div>
              <input
                type="text"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === 'Enter' && handleJoinTextbook()}
                placeholder="请输入访问码"
                className="w-full px-4 py-3 bg-cream-white border-2 border-warm-wood/20 rounded-xl text-warm-wood placeholder:text-warm-wood/40 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none mb-4 font-mono text-center text-lg tracking-widest"
                autoFocus
              />
              {joinError && (
                <div className="px-4 py-2 bg-coral-red/10 border border-coral-red/20 rounded-lg text-coral-red text-sm mb-4 text-center">
                  {joinError}
                </div>
              )}
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setShowJoinModal(false);
                    setAccessCode('');
                    setJoinError('');
                  }}
                  className="flex-1 py-2.5 text-sm font-bold text-warm-wood/60 bg-warm-wood/10 rounded-xl hover:bg-warm-wood/15 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleJoinTextbook}
                  disabled={!accessCode.trim()}
                  className="flex-1 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-morning-orange to-morning-orange/80 rounded-xl hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  加入
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
