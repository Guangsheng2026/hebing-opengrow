'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, SystemRole } from '@/lib/textbook/UserContext';
import { motion, AnimatePresence } from 'motion/react';
import {
  BookOpen,
  Users,
  Brain,
  Sparkles,
  ArrowRight,
  ChevronRight,
  Leaf,
  Sunrise,
  Mountain,
  GraduationCap,
  MessageSquare,
  Network,
  Play,
  FileText,
  Shield,
  Heart,
  Lightbulb,
  Palette,
  Brush,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui-library';

export default function HomePage() {
  const { user, getHomePath } = useUser();
  const router = useRouter();
  const [isInitialized, setIsInitialized] = useState<boolean | null>(null);
  const [checkingInit, setCheckingInit] = useState(true);

  // 检查系统是否已初始化
  useEffect(() => {
    const checkInit = async () => {
      try {
        const res = await fetch('/api/admin/init-platform-admin');
        const data = await res.json();
        setIsInitialized(data.initialized);
      } catch (error) {
        console.error('检查初始化状态失败:', error);
        setIsInitialized(true);
      } finally {
        setCheckingInit(false);
      }
    };
    checkInit();
  }, []);

  // 已登录用户跳转到对应首页
  useEffect(() => {
    // 只有在用户已加载且角色信息已设置时才跳转
    if (user && user.roles && user.roles.length > 0 && isInitialized !== false) {
      console.log('[首页] 用户已登录，准备跳转:', {
        roles: user.roles,
        realRole: user.realRole,
      });
      const homePath = getHomePath();
      console.log('[首页] 跳转到:', homePath);
      
      // 保留 URL 查询参数（外部平台身份参数）
      const currentSearch = window.location.search;
      if (currentSearch) {
        router.push(`${homePath}${currentSearch}`);
      } else {
        router.push(homePath);
      }
    }
  }, [user, router, isInitialized, getHomePath]);

  const features = [
    {
      icon: BookOpen,
      title: '格物致知',
      subtitle: '教学资源创作',
      desc: '像写诗一样创作教学资源，AI 助手陪伴每一段文字，让知识流动起来',
      color: 'from-emerald-500 to-teal-600',
      bgLight: 'bg-emerald-50',
    },
    {
      icon: Brain,
      title: '知行合一',
      subtitle: '知识图谱',
      desc: '知识点如繁星相连，图谱清晰可见，学习之路不再迷茫',
      color: 'from-violet-500 to-purple-600',
      bgLight: 'bg-violet-50',
    },
    {
      icon: Users,
      title: '教学相长',
      subtitle: '互动课堂',
      desc: 'AI 角色扮演，沉浸式场景，让每个学生都被看见',
      color: 'from-amber-500 to-orange-600',
      bgLight: 'bg-amber-50',
    },
    {
      icon: MessageSquare,
      title: '有问必答',
      subtitle: '智能助教',
      desc: '24 小时在线答疑，如同挚友般耐心，陪你度过每一个困惑',
      color: 'from-rose-500 to-pink-600',
      bgLight: 'bg-rose-50',
    },
  ];

  const highlights = [
    {
      icon: Leaf,
      title: '自然生长',
      desc: '学习如草木生长，需要阳光、雨露，更需要时间',
      quote: '"知之者不如好之者，好之者不如乐之者"',
    },
    {
      icon: Sunrise,
      title: '晨曦启明',
      desc: '每个学生都是独特的种子，等待合适的土壤和温度',
      quote: '"因材施教，让每个生命都绽放光彩"',
    },
    {
      icon: Mountain,
      title: '登高望远',
      desc: '登高山而知天下，格万物而明真理',
      quote: '"会当凌绝顶，一览众山小"',
    },
  ];

  // 系统未初始化时显示初始化引导
  if (!checkingInit && isInitialized === false) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-stone-50 via-white to-amber-50/30 flex items-center justify-center px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="max-w-md w-full"
        >
          <div className="text-center mb-8">
            <motion.div
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="inline-flex items-center justify-center w-24 h-24 rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 shadow-2xl shadow-emerald-500/30 mb-6"
            >
              <BookOpen className="w-12 h-12 text-white" />
            </motion.div>
            <h1 className="text-3xl font-bold text-stone-800 mb-3">格物 · OpenGrow</h1>
            <p className="text-stone-600">让教育回归本质，让学习自然发生</p>
          </div>

          <div className="bg-white/80 backdrop-blur-sm rounded-3xl p-8 shadow-xl border border-stone-100">
            <h2 className="text-xl font-semibold text-stone-800 mb-4">初次相遇</h2>
            <p className="text-stone-600 mb-6">
              欢迎来到格物。这是第一次启动，需要创建一个管理员账号来开启这段旅程。
            </p>
            <button
              onClick={() => router.push('/admin/init')}
              className="w-full py-4 bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-xl font-semibold hover:shadow-lg hover:shadow-emerald-500/30 transition-all"
            >
              创建管理员账号
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // 加载中
  if (checkingInit || isInitialized === null) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-stone-50 via-white to-amber-50/30 flex items-center justify-center">
        <div className="text-stone-500">正在准备...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-stone-50 via-white to-amber-50/30">
      {/* 导航栏 */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-white/70 backdrop-blur-md border-b border-stone-100">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/30">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-xl font-bold text-stone-800">格物</span>
              <span className="text-sm text-stone-500 ml-2">OpenGrow</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push('/auth')}
              className="px-5 py-2 text-stone-600 hover:text-stone-800 transition-colors font-medium"
            >
              登录
            </button>
            <button
              onClick={() => router.push('/auth?mode=register')}
              className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-xl font-medium hover:shadow-lg hover:shadow-emerald-500/30 transition-all"
            >
              开始探索
            </button>
          </div>
        </div>
      </nav>

      {/* Hero 区域 */}
      <section className="pt-32 pb-20 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            {/* 左侧文案 */}
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
            >
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-50 rounded-full mb-6">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                <span className="text-sm text-emerald-700 font-medium">教育科技新探索</span>
              </div>

              <h1 className="text-5xl lg:text-6xl font-bold text-stone-800 leading-tight mb-6">
                格物致知
                <span className="block mt-2 bg-gradient-to-r from-emerald-600 to-teal-600 bg-clip-text text-transparent">
                  让学习自然发生
                </span>
              </h1>

              <p className="text-xl text-stone-600 leading-relaxed mb-8">
                格物，取自「格物致知」——探究事物原理，从而获得知识。我们相信，<br />
                真正的学习应该如春雨润物，无声无息却充满力量；<br />
                每一个知识点都值得被温柔以待，每一份好奇心都值得被认真回应。
              </p>

              <div className="flex flex-wrap gap-4 mb-12">
                <button
                  onClick={() => router.push('/auth?mode=register')}
                  className="group px-8 py-4 bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-xl font-semibold hover:shadow-2xl hover:shadow-emerald-500/40 transition-all flex items-center gap-2"
                >
                  开启学习之旅
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </button>
                <button
                  onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })}
                  className="px-8 py-4 bg-white text-stone-700 rounded-xl font-semibold border border-stone-200 hover:border-stone-300 hover:shadow-lg transition-all"
                >
                  了解更多
                </button>
              </div>

              <div className="flex items-center gap-8 text-sm text-stone-500">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-emerald-600" />
                  <span>服务教育行业</span>
                </div>
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-teal-600" />
                  <span>覆盖 100+ 院校</span>
                </div>
                <div className="flex items-center gap-2">
                  <Heart className="w-5 h-5 text-rose-500" />
                  <span>用心做教育</span>
                </div>
              </div>
            </motion.div>

            {/* 右侧插画 */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.8, delay: 0.2 }}
              className="relative"
            >
              <div className="relative aspect-square">
                {/* 背景光晕 */}
                <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/20 via-teal-500/10 to-amber-500/20 rounded-full blur-3xl"></div>
                
                {/* 中心图案 */}
                <div className="absolute inset-8 bg-white/90 backdrop-blur-sm rounded-3xl shadow-2xl border border-stone-100 p-8 flex items-center justify-center">
                  <div className="text-center space-y-6">
                    <div className="flex justify-center gap-4">
                      {[BookOpen, Brain, Users, MessageSquare].map((Icon, i) => (
                        <motion.div
                          key={i}
                          initial={{ y: 20, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          transition={{ delay: 0.4 + i * 0.1 }}
                          className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg"
                        >
                          <Icon className="w-8 h-8 text-white" />
                        </motion.div>
                      ))}
                    </div>
                    
                    <div className="space-y-2">
                      <p className="text-2xl font-bold text-stone-800">教育的温度</p>
                      <p className="text-stone-600">在于用心对待每一个成长的时刻</p>
                    </div>

                    {/* 装饰性元素 */}
                    <div className="flex justify-center gap-2 text-2xl opacity-60">
                      <span>🌱</span>
                      <span>📚</span>
                      <span>💡</span>
                      <span>🌟</span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 理念展示 */}
      <section className="py-20 px-6 bg-white/50">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="text-3xl font-bold text-stone-800 mb-4">教育，如春风化雨</h2>
            <p className="text-lg text-stone-600 max-w-2xl mx-auto">
              我们不追求华丽的辞藻，只做真实有效的东西。因为教育不是表演，而是陪伴成长
            </p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-8">
            {highlights.map((item, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="group"
              >
                <div className="bg-white rounded-2xl p-8 shadow-sm border border-stone-100 hover:shadow-xl hover:border-emerald-200 transition-all duration-300">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                    <item.icon className="w-7 h-7 text-white" />
                  </div>
                  
                  <h3 className="text-xl font-bold text-stone-800 mb-3">{item.title}</h3>
                  <p className="text-stone-600 mb-6 leading-relaxed">{item.desc}</p>
                  
                  <div className="p-4 bg-stone-50 rounded-xl border-l-4 border-emerald-500">
                    <p className="text-sm text-stone-700 italic font-medium">"{item.quote}"</p>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 功能特性 */}
      <section id="features" className="py-20 px-6">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="text-3xl font-bold text-stone-800 mb-4">用心做产品</h2>
            <p className="text-lg text-stone-600 max-w-2xl mx-auto">
              每一个功能都经过深思熟虑，只为给教育工作者和学生带来真正的帮助
            </p>
          </motion.div>

          <div className="grid md:grid-cols-2 gap-6">
            {features.map((feature, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
              >
                <div className={cn(
                  "group bg-white rounded-2xl p-8 shadow-sm border border-stone-100",
                  "hover:shadow-xl transition-all duration-300"
                )}>
                  <div className="flex items-start gap-6">
                    <div className={cn(
                      "w-16 h-16 rounded-2xl bg-gradient-to-br flex items-center justify-center",
                      "flex-shrink-0 group-hover:scale-110 transition-transform",
                      feature.color,
                      "shadow-lg"
                    )}>
                      <feature.icon className="w-8 h-8 text-white" />
                    </div>
                    
                    <div className="flex-1">
                      <h3 className="text-xl font-bold text-stone-800 mb-1">{feature.title}</h3>
                      <p className="text-sm text-emerald-600 font-medium mb-3">{feature.subtitle}</p>
                      <p className="text-stone-600 leading-relaxed">{feature.desc}</p>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 使用场景 */}
      <section className="py-20 px-6 bg-gradient-to-br from-emerald-50 to-teal-50">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="text-3xl font-bold text-stone-800 mb-4">每一个教育场景，我们都用心对待</h2>
            <p className="text-lg text-stone-600 max-w-2xl mx-auto">
              无论您是教师、学生，还是教育管理者，格物都能为您提供贴心的支持
            </p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                role: '教师',
                icon: BookOpen,
                color: 'from-emerald-500 to-teal-600',
                bg: 'bg-emerald-50',
                title: '让教学更轻松',
                desc: 'AI 助手帮您生成教学资源、设计课程，节省时间，专注于教学本身',
                features: ['智能教学资源创作', '自动生成大纲', '知识图谱可视化', '课堂互动工具'],
              },
              {
                role: '学生',
                icon: GraduationCap,
                color: 'from-violet-500 to-purple-600',
                bg: 'bg-violet-50',
                title: '让学习更高效',
                desc: '个性化学习路径，AI 助教随时答疑，掌握知识更轻松',
                features: ['个性化推荐', '智能助教答疑', '互动式学习', '学习数据分析'],
              },
              {
                role: '管理者',
                icon: Shield,
                color: 'from-amber-500 to-orange-600',
                bg: 'bg-amber-50',
                title: '让管理更智能',
                desc: '实时数据看板，全面掌握教学进度，科学决策有依据',
                features: ['数据看板', '学习分析', '资源管理', '权限控制'],
              },
            ].map((scenario, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
              >
                <div className="bg-white rounded-2xl p-8 shadow-sm border border-stone-100 hover:shadow-xl transition-all duration-300 h-full">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br flex items-center justify-center mb-6 shadow-lg">
                    <scenario.icon className="w-7 h-7 text-white" />
                  </div>
                  
                  <h3 className="text-xl font-bold text-stone-800 mb-2">{scenario.title}</h3>
                  <p className="text-stone-600 mb-6 leading-relaxed">{scenario.desc}</p>
                  
                  <div className="space-y-3">
                    {scenario.features.map((feature, fi) => (
                      <div key={fi} className="flex items-center gap-2 text-sm text-stone-600">
                        <ChevronRight className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                        {feature}
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA 区域 */}
      <section className="py-20 px-6">
        <div className="max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="bg-gradient-to-br from-emerald-500 to-teal-600 rounded-3xl p-12 text-center shadow-2xl shadow-emerald-500/30"
          >
            <h2 className="text-3xl font-bold text-white mb-4">准备好开始了吗？</h2>
            <p className="text-emerald-100 text-lg mb-8 max-w-2xl mx-auto">
              加入格物，与全国教育工作者一起，探索教育的无限可能
            </p>
            <button
              onClick={() => router.push('/auth?mode=register')}
              className="px-10 py-4 bg-white text-emerald-700 rounded-xl font-bold hover:shadow-xl transition-all inline-flex items-center gap-2"
            >
              免费开始使用
              <ChevronRight className="w-5 h-5" />
            </button>
          </motion.div>
        </div>
      </section>

      {/* 页脚 */}
      <footer className="py-12 px-6 bg-stone-50 border-t border-stone-200">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center">
                <BookOpen className="w-5 h-5 text-white" />
              </div>
              <div>
                <span className="text-lg font-bold text-stone-800">格物</span>
                <span className="text-sm text-stone-500 ml-2">OpenGrow</span>
              </div>
            </div>

            <p className="text-stone-500 text-sm">
              格物致知 · 让学习自然发生
            </p>

            <p className="text-stone-400 text-sm">
              © 2025 OpenGrow. 用心做教育
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
