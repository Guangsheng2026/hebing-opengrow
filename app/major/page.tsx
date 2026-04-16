/**
 * 专业负责人工作台首页
 * 
 * 显示管理的专业列表，支持创建新专业，引导用户进入OBE专业建设流程
 */

'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import { Card, Tag, Button } from '@/components/ui-library';
import { useMajorAdmin } from './layout';
import { authFetch, authPost } from '@/lib/utils/auth-fetch';
import {
  BookOpen,
  Network,
  BarChart3,
  FileText,
  GraduationCap,
  Target,
  CheckCircle,
  AlertTriangle,
  Users,
  TrendingUp,
  Plus,
  ArrowRight,
  Sparkles,
  Zap,
  FileSearch,
  Settings,
  X,
} from 'lucide-react';

// 专业类型
interface Major {
  id: string;
  name: string;
  code: string;
  level: string;
  status: string;
  totalCredit: number;
  totalHour: number;
  studentCount: number;
  teacherCount: number;
  courseCount: number;
  goalCount: number;
  grCount: number;
  achievementScore: number;
  lastUpdated: string;
  creator?: {
    userId: string;
    name: string;
  } | null;
  collaborators?: Array<{
    userId: string;
    name: string;
    role: string;
  }>;
  // 当前用户在该专业中的角色
  currentUserRole?: 'creator' | 'manager' | 'collaborator';
}

// 统计卡片数据
interface StatCard {
  title: string;
  value: string | number;
  change?: string;
  icon: React.ElementType;
  color: string;
}

export default function MajorAdminPage() {
  const { user, tenantId } = useMajorAdmin();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [majors, setMajors] = useState<Major[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<StatCard[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [noTenantWarning, setNoTenantWarning] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    code: '',
    level: '本科',
    description: '',
  });

  useEffect(() => {
    if (tenantId) {
      fetchMajors();
    } else if (user) {
      // 用户已登录但没有租户
      setLoading(false);
      setNoTenantWarning(true);
    }
  }, [tenantId, user]);

  // 检查URL参数，是否需要自动打开创建弹窗
  useEffect(() => {
    if (searchParams.get('action') === 'create') {
      setShowCreateModal(true);
    }
  }, [searchParams]);

  const fetchMajors = async () => {
    try {
      setLoading(true);
      
      // 检查 localStorage 中是否有 token
      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
      console.log('[Major Page] Fetching majors...', { hasToken: !!token });
      
      // 使用 authFetch 发送 Authorization header
      const res = await authFetch('/api/majors');
      
      console.log('[Major Page] API response status:', res.status);
      
      if (!res.ok) {
        let errorData: any = {};
        try {
          const text = await res.text();
          errorData = text ? JSON.parse(text) : {};
        } catch (e) {
          console.error('[Major Page] Failed to parse error response:', e);
        }
        console.error('[Major Page] API error:', errorData, 'status:', res.status);
        
        // 如果是 401 错误，跳转到登录页面
        if (res.status === 401) {
          console.log('[Major Page] Unauthorized, redirecting to login...');
          // 清除本地存储的无效 token
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          localStorage.removeItem('user');
          // 跳转到登录页面
          router.push('/auth?redirect=/major');
          return;
        }
        
        setError(errorData.error || '获取专业列表失败');
        setMajors([]);
        return;
      }
      
      const data = await res.json();
      
      if (data.majors) {
        console.log('[Major Page] Fetched majors:', data.majors.length);
        setMajors(data.majors);
        
        // 计算统计数据
        const totalStudents = data.majors.reduce((sum: number, m: Major) => sum + (m.studentCount || 0), 0);
        const totalTeachers = data.majors.reduce((sum: number, m: Major) => sum + (m.teacherCount || 0), 0);
        const totalCourses = data.majors.reduce((sum: number, m: Major) => sum + (m.courseCount || 0), 0);
        const avgAchievement = data.majors.length > 0
          ? (data.majors.reduce((sum: number, m: Major) => sum + (m.achievementScore || 0), 0) / data.majors.length).toFixed(1)
          : 0;
        
        setStats([
          {
            title: '管理专业',
            value: data.majors.length,
            icon: GraduationCap,
            color: 'morning-orange',
          },
          {
            title: '在校学生',
            value: totalStudents,
            icon: Users,
            color: 'sky-blue',
          },
          {
            title: '课程总数',
            value: totalCourses,
            icon: BookOpen,
            color: 'mint-green',
          },
          {
            title: '平均达成度',
            value: `${avgAchievement}%`,
            icon: TrendingUp,
            color: 'warm-wood',
          },
        ]);
      }
    } catch (error) {
      console.error('获取专业列表失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateMajor = async () => {
    console.log('[Create Major] Starting creation...', createForm);

    if (!createForm.name || !createForm.code) {
      console.log('[Create Major] Missing required fields');
      return;
    }

    setCreating(true);
    try {
      console.log('[Create Major] Sending request to /api/majors');
      const res = await authPost('/api/majors', createForm);

      console.log('[Create Major] Response status:', res.status);

      if (res.ok) {
        const data = await res.json();
        console.log('[Create Major] Success:', data);
        setShowCreateModal(false);
        setCreateForm({ name: '', code: '', level: '本科', description: '' });
        // 直接跳转到专业详情页开始建设
        router.push(`/major/${data.major.id}`);
      } else {
        const error = await res.json();
        console.log('[Create Major] Failed:', error);
        // 显示更友好的错误提示
        if (error.error?.includes('还没有被分配到学校') || error.error?.includes('未关联学校') || error.error?.includes('用户未关联学校')) {
          alert('您还没有被分配到学校，无法创建专业。\n\n请联系学校管理员或平台管理员为您分配学校。');
        } else if (error.error?.includes('权限不足')) {
          alert('权限不足：' + error.error);
        } else if (error.error?.includes('需要指定学校ID')) {
          alert(error.error);
        } else {
          alert(error.error || error.details || '创建失败，请重试');
        }
      }
    } catch (error) {
      console.error('[Create Major] Error:', error);
      alert('创建失败，请重试');
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin w-8 h-8 border-4 border-morning-orange/20 border-t-morning-orange rounded-full" />
      </div>
    );
  }

  // 无专业时的引导页
  if (majors.length === 0) {
    return (
      <div className="space-y-6 p-6">
        {/* 错误提示 */}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-coral-red/10 border border-coral-red/20 rounded-xl p-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-coral-red shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="font-bold text-coral-red mb-1">加载失败</h3>
                <p className="text-sm text-warm-wood/70">{error}</p>
              </div>
              <button onClick={() => setError(null)} className="text-coral-red/50 hover:text-coral-red">
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
        
        {/* 无租户警告 */}
        {noTenantWarning && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-coral-red/10 border border-coral-red/20 rounded-xl p-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-coral-red shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="font-bold text-coral-red mb-1">您还没有被分配到学校</h3>
                <p className="text-sm text-warm-wood/70">
                  专业负责人需要关联到学校才能创建专业。请联系学校管理员或平台管理员为您分配学校。
                </p>
              </div>
            </div>
          </motion.div>
        )}

        {/* 欢迎横幅 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-r from-morning-orange to-morning-orange/80 rounded-2xl p-8 text-white"
        >
          <div className="flex items-center gap-6">
            <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center shrink-0">
              <GraduationCap className="w-8 h-8" />
            </div>
            <div className="flex-1">
              <h1 className="text-2xl font-bold mb-2">欢迎使用OBE专业建设系统</h1>
              <p className="text-white/80">
                基于工程教育认证标准，AI智能解析、自动映射、课程体系生成、知识图谱可视化
              </p>
            </div>
            {!noTenantWarning && (
              <Button
                className="bg-white text-morning-orange hover:bg-white/90 shrink-0"
                onClick={() => setShowCreateModal(true)}
              >
                <Plus className="w-4 h-4 mr-2" />
                创建专业
              </Button>
            )}
          </div>
        </motion.div>

        {/* 功能介绍 */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: Sparkles,
              title: 'AI智能解析',
              desc: '自然语言输入，AI自动拆分培养目标',
              color: 'morning-orange',
            },
            {
              icon: Network,
              title: '自动映射',
              desc: '培养目标→毕业要求，智能生成H/M/L矩阵',
              color: 'sky-blue',
            },
            {
              icon: BookOpen,
              title: '课程体系生成',
              desc: '基于指标点自动生成5大类课程',
              color: 'mint-green',
            },
            {
              icon: BarChart3,
              title: '达成度分析',
              desc: '自动计算，预警提示，持续改进',
              color: 'warm-wood',
            },
          ].map((item, index) => (
            <motion.div
              key={item.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
            >
              <Card variant="elevated" padding="lg" className="h-full text-center">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center mx-auto mb-4 bg-${item.color}/10`}>
                  <item.icon className={`w-6 h-6 text-${item.color}`} />
                </div>
                <h3 className="font-bold text-warm-wood mb-2">{item.title}</h3>
                <p className="text-sm text-warm-wood/60">{item.desc}</p>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* 快速开始卡片 */}
        <Card padding="lg" className={noTenantWarning ? 'border-2 border-coral-red/20 opacity-60' : 'border-2 border-morning-orange/20'}>
          <div className="flex items-center gap-6">
            <div className={`w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 ${noTenantWarning ? 'bg-warm-wood/10' : 'bg-morning-orange/10'}`}>
              <Zap className={`w-8 h-8 ${noTenantWarning ? 'text-warm-wood/40' : 'text-morning-orange'}`} />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-bold text-warm-wood mb-1">
                {noTenantWarning ? '需要先分配学校' : '快速开始OBE建设'}
              </h3>
              <p className="text-warm-wood/60">
                {noTenantWarning 
                  ? '请联系学校管理员或平台管理员为您分配学校，然后才能创建专业'
                  : '创建一个专业，然后输入培养目标描述，AI将自动完成后续所有步骤'
                }
              </p>
            </div>
            {!noTenantWarning && (
              <Button onClick={() => setShowCreateModal(true)}>
                <Plus className="w-4 h-4 mr-2" />
                创建第一个专业
              </Button>
            )}
          </div>
        </Card>

        {/* 使用流程 */}
        <div>
          <h2 className="text-lg font-bold text-warm-wood mb-4">OBE建设流程</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[
              { step: 1, title: '创建专业', desc: '填写专业基本信息' },
              { step: 2, title: '输入培养目标', desc: '自然语言描述，AI自动解析' },
              { step: 3, title: '自动生成', desc: '映射矩阵、课程体系、大纲' },
              { step: 4, title: '导出方案', desc: '生成符合认证标准的文档' },
            ].map((item, index) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.5 + index * 0.1 }}
                className="relative"
              >
                <Card padding="md" className="h-full">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-8 h-8 rounded-full bg-morning-orange text-white flex items-center justify-center text-sm font-bold">
                      {item.step}
                    </div>
                    <h4 className="font-bold text-warm-wood">{item.title}</h4>
                  </div>
                  <p className="text-sm text-warm-wood/60 ml-11">{item.desc}</p>
                </Card>
                {index < 3 && (
                  <ArrowRight className="hidden md:block absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-warm-wood/30" />
                )}
              </motion.div>
            ))}
          </div>
        </div>

        {/* 创建专业弹窗 */}
        <AnimatePresence>
          {showCreateModal && !noTenantWarning && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4"
              onClick={() => setShowCreateModal(false)}
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="bg-white rounded-2xl shadow-xl w-full max-w-lg"
                onClick={e => e.stopPropagation()}
              >
                {/* 弹窗标题 */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-warm-wood/10">
                  <h3 className="text-lg font-bold text-warm-wood">创建专业</h3>
                  <button
                    onClick={() => setShowCreateModal(false)}
                    className="p-2 text-warm-wood/40 hover:text-warm-wood hover:bg-warm-wood/5 rounded-lg transition-all"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* 表单 */}
                <div className="p-6 space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-2">
                      专业名称 <span className="text-coral-red">*</span>
                    </label>
                    <input
                      type="text"
                      value={createForm.name}
                      onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                      placeholder="例如：计算机科学与技术"
                      className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-2">
                      专业代码 <span className="text-coral-red">*</span>
                    </label>
                    <input
                      type="text"
                      value={createForm.code}
                      onChange={(e) => setCreateForm({ ...createForm, code: e.target.value })}
                      placeholder="例如：080901"
                      className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-2">教育层次</label>
                    <select
                      value={createForm.level}
                      onChange={(e) => setCreateForm({ ...createForm, level: e.target.value })}
                      className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                    >
                      <option value="本科">本科</option>
                      <option value="高职">高职</option>
                      <option value="专科">专科</option>
                      <option value="研究生">研究生</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-2">专业描述</label>
                    <textarea
                      value={createForm.description}
                      onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                      placeholder="简要描述专业培养方向（可选）"
                      rows={3}
                      className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all resize-none"
                    />
                  </div>
                </div>

                {/* 操作按钮 */}
                <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-warm-wood/10">
                  <Button variant="ghost" onClick={() => setShowCreateModal(false)}>
                    取消
                  </Button>
                  <Button 
                    onClick={handleCreateMajor} 
                    disabled={creating || !createForm.name || !createForm.code}
                  >
                    {creating ? '创建中...' : '创建并开始建设'}
                  </Button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // 有专业时显示工作台
  return (
    <div className="space-y-6 p-6">
      {/* 欢迎横幅 */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-r from-morning-orange to-morning-orange/80 rounded-2xl p-6 text-white"
      >
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold mb-2">欢迎回来，{user?.nickname}！</h1>
            <p className="text-white/80">今天是 {new Date().toLocaleDateString('zh-CN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
          </div>
          <div className="hidden lg:flex items-center gap-3">
            <Button
              variant="outline"
              className="border-white/30 text-white hover:bg-white/10"
              onClick={() => setShowCreateModal(true)}
            >
              <Plus className="w-4 h-4 mr-2" />
              新建专业
            </Button>
            <Button
              className="bg-white text-morning-orange hover:bg-white/90"
              onClick={() => router.push(`/major/${majors[0].id}`)}
            >
              <Sparkles className="w-4 h-4 mr-2" />
              开始OBE建设
            </Button>
          </div>
        </div>
      </motion.div>

      {/* 统计卡片 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, index) => (
          <motion.div
            key={stat.title}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
          >
            <Card variant="elevated" padding="lg" className="h-full">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-warm-wood/60 font-medium mb-1">{stat.title}</p>
                  <p className="text-3xl font-bold text-warm-wood">{stat.value}</p>
                </div>
                <div className={`p-3 rounded-xl bg-${stat.color}/10`}>
                  <stat.icon className={`w-6 h-6 text-${stat.color}`} />
                </div>
              </div>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* 快捷功能入口 */}
      <div>
        <h2 className="text-lg font-bold text-warm-wood mb-4">OBE建设流程</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: Target,
              title: '1. 培养目标',
              desc: 'AI解析自然语言，自动拆分目标',
              path: `/major/${majors[0]?.id}`,
              color: 'morning-orange',
              highlight: 'AI智能解析',
            },
            {
              icon: Network,
              title: '2. 毕业要求映射',
              desc: '自动生成H/M/L矩阵，100%覆盖',
              path: `/major/${majors[0]?.id}?tab=mapping`,
              color: 'sky-blue',
              highlight: '自动映射',
            },
            {
              icon: BookOpen,
              title: '3. 课程体系',
              desc: '自动生成5大类课程体系',
              path: `/major/${majors[0]?.id}?tab=courses`,
              color: 'mint-green',
              highlight: '自动生成',
            },
            {
              icon: BarChart3,
              title: '4. 达成度分析',
              desc: '计算达成度，生成改进建议',
              path: `/major/${majors[0]?.id}/achievement`,
              color: 'warm-wood',
              highlight: '智能分析',
            },
          ].map((item, index) => (
            <motion.div
              key={item.path}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 + index * 0.1 }}
            >
              <Card
                variant="interactive"
                padding="lg"
                className="cursor-pointer h-full"
                onClick={() => router.push(item.path)}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center bg-${item.color}/10`}>
                    <item.icon className={`w-6 h-6 text-${item.color}`} />
                  </div>
                  <Tag variant="info" size="sm">{item.highlight}</Tag>
                </div>
                <h3 className="font-bold text-warm-wood mb-1">{item.title}</h3>
                <p className="text-sm text-warm-wood/60">{item.desc}</p>
              </Card>
            </motion.div>
          ))}
        </div>
      </div>

      {/* ==================== 专业数据分析版块 ==================== */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-blue to-sky-blue/80 flex items-center justify-center shadow-lg shadow-sky-blue/20">
              <BarChart3 className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-warm-wood">专业数据分析</h2>
              <p className="text-xs text-warm-wood/60">洞察专业建设情况，优化培养方案</p>
            </div>
          </div>
          {majors.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="text-sky-blue"
              onClick={() => router.push(`/major/${majors[0]?.id}/achievement`)}
            >
              查看全部
              <ArrowRight className="w-4 h-4 ml-1" />
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* 达成度分析 */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
          >
            <Card
              variant="interactive"
              padding="lg"
              className="cursor-pointer h-full"
              onClick={() => majors.length > 0 && router.push(`/major/${majors[0].id}/achievement`)}
            >
              <div className="flex items-start justify-between mb-3">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-morning-orange/10">
                  <Target className="w-6 h-6 text-morning-orange" />
                </div>
                <Tag variant="info" size="sm">OBE</Tag>
              </div>
              <h3 className="font-bold text-warm-wood mb-1">达成度分析</h3>
              <p className="text-sm text-warm-wood/60 mb-3">计算目标达成度，生成改进建议</p>
              <div className="flex items-center gap-2 text-xs text-warm-wood/50">
                <TrendingUp className="w-4 h-4" />
                <span>查看达成情况</span>
              </div>
            </Card>
          </motion.div>

          {/* 学生数据分析 */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.55 }}
          >
            <Card
              variant="interactive"
              padding="lg"
              className="cursor-pointer h-full"
              onClick={() => majors.length > 0 && router.push(`/major/${majors[0].id}?tab=students`)}
            >
              <div className="flex items-start justify-between mb-3">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-mint-green/10">
                  <GraduationCap className="w-6 h-6 text-mint-green" />
                </div>
                <Tag variant="success" size="sm">在学</Tag>
              </div>
              <h3 className="font-bold text-warm-wood mb-1">学生分析</h3>
              <p className="text-sm text-warm-wood/60 mb-3">学生学习情况跟踪与预警</p>
              <div className="flex items-center gap-2 text-xs text-warm-wood/50">
                <TrendingUp className="w-4 h-4" />
                <span>查看学生数据</span>
              </div>
            </Card>
          </motion.div>

          {/* 课程分析 */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
          >
            <Card
              variant="interactive"
              padding="lg"
              className="cursor-pointer h-full"
              onClick={() => majors.length > 0 && router.push(`/major/${majors[0].id}?tab=courses`)}
            >
              <div className="flex items-start justify-between mb-3">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-sky-blue/10">
                  <BookOpen className="w-6 h-6 text-sky-blue" />
                </div>
                <Tag variant="info" size="sm">课程</Tag>
              </div>
              <h3 className="font-bold text-warm-wood mb-1">课程分析</h3>
              <p className="text-sm text-warm-wood/60 mb-3">课程体系合理性评估</p>
              <div className="flex items-center gap-2 text-xs text-warm-wood/50">
                <TrendingUp className="w-4 h-4" />
                <span>查看课程数据</span>
              </div>
            </Card>
          </motion.div>

          {/* 教师分析 */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.65 }}
          >
            <Card
              variant="interactive"
              padding="lg"
              className="cursor-pointer h-full"
              onClick={() => majors.length > 0 && router.push(`/major/${majors[0].id}?tab=teachers`)}
            >
              <div className="flex items-start justify-between mb-3">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-warm-wood/10">
                  <Users className="w-6 h-6 text-warm-wood" />
                </div>
                <Tag variant="default" size="sm">教师</Tag>
              </div>
              <h3 className="font-bold text-warm-wood mb-1">教师分析</h3>
              <p className="text-sm text-warm-wood/60 mb-3">教师教学数据与评估</p>
              <div className="flex items-center gap-2 text-xs text-warm-wood/50">
                <TrendingUp className="w-4 h-4" />
                <span>查看教师数据</span>
              </div>
            </Card>
          </motion.div>
        </div>
      </div>

      {/* 专业列表 */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-warm-wood">管理的专业</h2>
          <Button
            variant="ghost"
            size="sm"
            className="text-morning-orange"
            onClick={() => router.push('/major/training-programs')}
          >
            查看全部
            <ArrowRight className="w-4 h-4 ml-1" />
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {majors.map((major, index) => (
            <motion.div
              key={major.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
            >
              <Card
                variant="interactive"
                padding="lg"
                className="cursor-pointer"
                onClick={() => {
                  console.log('[Major Card] 点击专业卡片:', {
                    id: major.id,
                    name: major.name,
                    code: major.code,
                  });
                  router.push(`/major/${major.id}`);
                }}
              >
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="text-lg font-bold text-warm-wood">{major.name}</h3>
                      {/* 当前用户角色标签 */}
                      {major.currentUserRole === 'creator' && (
                        <Tag variant="warning" size="sm">我的创建</Tag>
                      )}
                      {major.currentUserRole === 'manager' && (
                        <Tag variant="info" size="sm">协作管理</Tag>
                      )}
                      {major.currentUserRole === 'collaborator' && (
                        <Tag variant="default" size="sm">合作者</Tag>
                      )}
                      <Tag variant={major.status === 'approved' ? 'success' : 'warning'}>
                        {major.status === 'approved' ? '已通过' : major.status === 'reviewing' ? '审核中' : '草稿'}
                      </Tag>
                    </div>
                    <p className="text-sm text-warm-wood/60">专业代码：{major.code}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-bold text-morning-orange">
                      {major.achievementScore || 0}%
                    </p>
                    <p className="text-xs text-warm-wood/60">达成度</p>
                  </div>
                </div>

                {/* 建设进度 */}
                <div className="grid grid-cols-4 gap-4 mb-4">
                  <div className="text-center">
                    <p className="text-lg font-bold text-warm-wood">{major.goalCount || 0}</p>
                    <p className="text-xs text-warm-wood/60">培养目标</p>
                  </div>
                  <div className="text-center">
                    <p className="text-lg font-bold text-warm-wood">{major.grCount || 0}/12</p>
                    <p className="text-xs text-warm-wood/60">毕业要求</p>
                  </div>
                  <div className="text-center">
                    <p className="text-lg font-bold text-warm-wood">{major.courseCount || 0}</p>
                    <p className="text-xs text-warm-wood/60">课程</p>
                  </div>
                  <div className="text-center">
                    <p className="text-lg font-bold text-warm-wood">{major.totalCredit || 0}</p>
                    <p className="text-xs text-warm-wood/60">学分</p>
                  </div>
                </div>

                {/* 建设状态 */}
                <div className="mb-4">
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-warm-wood/60">建设进度</span>
                    <span className="font-medium text-warm-wood">
                      {(() => {
                        let p = 0;
                        if (major.goalCount > 0) p += 25;
                        if (major.grCount >= 12) p += 25;
                        if (major.courseCount > 0) p += 25;
                        if (major.achievementScore > 0) p += 25;
                        return Math.min(p, 100);
                      })()}%
                    </span>
                  </div>
                  <div className="h-2 bg-warm-wood/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-morning-orange to-mint-green rounded-full transition-all duration-500"
                      style={{ 
                        width: `${(() => {
                          let p = 0;
                          if (major.goalCount > 0) p += 25;
                          if (major.grCount >= 12) p += 25;
                          if (major.courseCount > 0) p += 25;
                          if (major.achievementScore > 0) p += 25;
                          return Math.min(p, 100);
                        })()}%` 
                      }}
                    />
                  </div>
                </div>

                {/* 创作者与合作者 */}
                {(major.creator || (major.collaborators && major.collaborators.length > 0)) && (
                  <div className="mb-4 flex items-center gap-2 flex-wrap">
                    {major.creator && (
                      <div className="flex items-center gap-1.5 px-2 py-1 bg-morning-orange/10 rounded-lg">
                        <div className="w-5 h-5 rounded-full bg-morning-orange/20 flex items-center justify-center">
                          <span className="text-xs text-morning-orange font-bold">
                            {major.creator.name?.charAt(0) || 'C'}
                          </span>
                        </div>
                        <span className="text-xs text-warm-wood">
                          {major.creator.name}
                        </span>
                        <span className="text-xs text-morning-orange font-medium">创建者</span>
                      </div>
                    )}
                    {major.collaborators && major.collaborators.length > 0 && (
                      <div className="flex items-center gap-1">
                        <span className="text-xs text-warm-wood/40">合作者:</span>
                        {major.collaborators.slice(0, 3).map((c, i) => (
                          <div key={i} className="flex items-center gap-1 px-2 py-1 bg-sky-blue/10 rounded-lg">
                            <span className="text-xs text-warm-wood">{c.name}</span>
                          </div>
                        ))}
                        {major.collaborators.length > 3 && (
                          <span className="text-xs text-warm-wood/40">
                            +{major.collaborators.length - 3}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 操作按钮 */}
                <div className="flex items-center gap-2">
                  <Button
                    className="flex-1"
                    onClick={(e) => {
                      e.stopPropagation();
                      router.push(`/major/${major.id}`);
                    }}
                  >
                    <Sparkles className="w-4 h-4 mr-1" />
                    进入建设
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      router.push(`/major/${major.id}/graph`);
                    }}
                  >
                    <Network className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      router.push(`/major/${major.id}/achievement`);
                    }}
                  >
                    <BarChart3 className="w-4 h-4" />
                  </Button>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      </div>

      {/* 创建专业弹窗 */}
      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4"
            onClick={() => setShowCreateModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-lg"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-warm-wood/10">
                <h3 className="text-lg font-bold text-warm-wood">创建专业</h3>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="p-2 text-warm-wood/40 hover:text-warm-wood hover:bg-warm-wood/5 rounded-lg transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">
                    专业名称 <span className="text-coral-red">*</span>
                  </label>
                  <input
                    type="text"
                    value={createForm.name}
                    onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                    placeholder="例如：计算机科学与技术"
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">
                    专业代码 <span className="text-coral-red">*</span>
                  </label>
                  <input
                    type="text"
                    value={createForm.code}
                    onChange={(e) => setCreateForm({ ...createForm, code: e.target.value })}
                    placeholder="例如：080901"
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">教育层次</label>
                  <select
                    value={createForm.level}
                    onChange={(e) => setCreateForm({ ...createForm, level: e.target.value })}
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  >
                    <option value="本科">本科</option>
                    <option value="高职">高职</option>
                    <option value="专科">专科</option>
                    <option value="研究生">研究生</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">专业描述</label>
                  <textarea
                    value={createForm.description}
                    onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                    placeholder="简要描述专业培养方向（可选）"
                    rows={3}
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all resize-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-warm-wood/10">
                <Button variant="ghost" onClick={() => setShowCreateModal(false)}>
                  取消
                </Button>
                <Button 
                  onClick={handleCreateMajor} 
                  disabled={creating || !createForm.name || !createForm.code}
                >
                  {creating ? '创建中...' : '创建并开始建设'}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
