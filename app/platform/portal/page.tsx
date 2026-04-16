'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  Shield,
  Building2,
  Users,
  GraduationCap,
  BookOpen,
  FileText,
  Settings,
  ArrowRight,
  LayoutDashboard,
  School,
  UserCog,
  BarChart3,
  FolderOpen,
  Play,
} from 'lucide-react';
import { useUser } from '@/lib/textbook/UserContext';
import { Card, Button, Tag } from '@/components/ui-library';

// 功能入口配置
const MODULE_ENTRIES = [
  {
    category: '平台管理',
    icon: Shield,
    color: 'coral-red',
    roles: ['platform_admin'],
    items: [
      { name: '平台仪表盘', path: '/platform/dashboard', icon: LayoutDashboard },
      { name: '租户管理', path: '/platform/tenants', icon: Building2 },
      { name: '用户管理', path: '/platform/users', icon: Users },
      { name: '权限管理', path: '/platform/permissions', icon: UserCog },
      { name: '系统设置', path: '/platform/settings', icon: Settings },
    ],
  },
  {
    category: '学校管理',
    icon: School,
    color: 'warm-wood',
    roles: ['platform_admin', 'tenant_admin'],
    items: [
      { name: '学校仪表盘', path: '/tenant/dashboard', icon: LayoutDashboard },
      { name: '用户管理', path: '/tenant/users', icon: Users },
      { name: '专业列表', path: '/major', icon: GraduationCap },
    ],
  },
  {
    category: '专业建设（OBE）',
    icon: GraduationCap,
    color: 'morning-orange',
    roles: ['platform_admin', 'tenant_admin', 'college_admin', 'major_admin', 'teacher'],
    items: [
      { name: '专业列表', path: '/major', icon: GraduationCap },
      { name: '课程管理', path: '/course', icon: BookOpen },
    ],
  },
  {
    category: '教师端',
    icon: FileText,
    color: 'mint-green',
    roles: ['platform_admin', 'tenant_admin', 'college_admin', 'major_admin', 'teacher'],
    items: [
      { name: '教学资源管理', path: '/teacher', icon: BookOpen },
      { name: '实训管理', path: '/teacher/training', icon: Play },
      { name: '书架', path: '/teacher/bookshelf', icon: FolderOpen },
    ],
  },
  {
    category: '学生端',
    icon: Users,
    color: 'sky-blue',
    roles: ['platform_admin', 'tenant_admin', 'college_admin', 'major_admin', 'teacher', 'student'],
    items: [
      { name: '学习中心', path: '/student', icon: BookOpen },
      { name: '实训学习', path: '/student/training', icon: Play },
      { name: '学习仪表盘', path: '/student/dashboard', icon: BarChart3 },
    ],
  },
];

export default function PlatformAdminPortal() {
  const { user, hasAnyRole, isLoading, redirectToAuth } = useUser();
  const router = useRouter();

  // 权限检查
  useEffect(() => {
    // 调试日志
    console.log('[Platform Portal] 权限检查:', {
      isLoading,
      hasUser: !!user,
      userRoles: user?.roles,
      userRealRole: user?.realRole,
      userRole: user?.role,
      hasPlatformAdmin: user?.roles?.includes('platform_admin'),
    });
    
    if (!isLoading && !user) {
      redirectToAuth();
    } else if (!isLoading && user && !hasAnyRole(['platform_admin'])) {
      console.log('[Platform Portal] 非平台管理员，跳转中...');
      // 非平台管理员跳转到对应首页
      const role = user.realRole || user.role;
      if (role === 'tenant_admin') {
        router.push('/tenant/dashboard');
      } else if (['college_admin', 'major_admin', 'teacher'].includes(role || '')) {
        router.push('/teacher');
      } else {
        router.push('/student');
      }
    }
  }, [user, isLoading, hasAnyRole, router]);

  if (isLoading || !user) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-morning-orange/20 border-t-morning-orange rounded-full" />
      </div>
    );
  }

  // 过滤出当前用户可访问的模块
  const accessibleModules = MODULE_ENTRIES.filter(module => 
    hasAnyRole(module.roles as any[])
  );

  return (
    <div className="min-h-screen bg-cream-white">
      {/* 顶部导航 */}
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-warm-wood/10">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-coral-red to-morning-orange flex items-center justify-center">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-warm-wood">平台管理员入口</h1>
              <p className="text-xs text-warm-wood/60">全量功能访问</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-warm-wood/80">
              欢迎，<strong>{user.nickname}</strong>
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                localStorage.removeItem('accessToken');
                document.cookie = 'accessToken=; path=/; max-age=0';
                router.push('/auth');
              }}
            >
              退出登录
            </Button>
          </div>
        </div>
      </header>

      {/* 主内容区 */}
      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* 欢迎横幅 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 p-6 rounded-2xl bg-gradient-to-r from-coral-red/10 via-morning-orange/10 to-mint-green/10 border border-warm-wood/10"
        >
          <h2 className="text-2xl font-bold text-warm-wood mb-2">
            AI 智能教学平台
          </h2>
          <p className="text-warm-wood/70">
            作为平台管理员，您可以访问系统的所有功能和页面。选择下方的入口快速跳转到对应模块。
          </p>
        </motion.div>

        {/* 模块入口网格 */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {accessibleModules.map((module, moduleIndex) => (
            <motion.div
              key={module.category}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: moduleIndex * 0.1 }}
            >
              <Card variant="elevated" padding="none" className="overflow-hidden h-full">
                {/* 模块标题 */}
                <div className={`p-4 bg-${module.color}/10 border-b border-warm-wood/10`}>
                  <div className="flex items-center gap-3">
                    <module.icon className={`w-5 h-5 text-${module.color}`} />
                    <h3 className="font-bold text-warm-wood">{module.category}</h3>
                  </div>
                </div>

                {/* 功能列表 */}
                <div className="p-4 space-y-2">
                  {module.items.map((item) => (
                    <button
                      key={item.path}
                      onClick={() => router.push(item.path)}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-warm-wood/5 transition-colors text-left group"
                    >
                      <item.icon className="w-4 h-4 text-warm-wood/60" />
                      <span className="flex-1 text-sm text-warm-wood/80 group-hover:text-warm-wood">
                        {item.name}
                      </span>
                      <ArrowRight className="w-4 h-4 text-warm-wood/30 group-hover:text-warm-wood/60 transition-colors" />
                    </button>
                  ))}
                </div>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* 快捷操作 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="mt-8 p-6 rounded-2xl bg-white border border-warm-wood/10"
        >
          <h3 className="font-bold text-warm-wood mb-4">快捷操作</h3>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="primary"
              onClick={() => router.push('/platform/tenants')}
            >
              <Building2 className="w-4 h-4 mr-2" />
              创建学校
            </Button>
            <Button
              variant="secondary"
              onClick={() => router.push('/platform/users')}
            >
              <Users className="w-4 h-4 mr-2" />
              用户管理
            </Button>
            <Button
              variant="outline"
              onClick={() => router.push('/major')}
            >
              <GraduationCap className="w-4 h-4 mr-2" />
              专业建设
            </Button>
            <Button
              variant="ghost"
              onClick={() => router.push('/teacher')}
            >
              <BookOpen className="w-4 h-4 mr-2" />
              教师端
            </Button>
            <Button
              variant="ghost"
              onClick={() => router.push('/student')}
            >
              <Users className="w-4 h-4 mr-2" />
              学生端
            </Button>
          </div>
        </motion.div>

        {/* 角色提示 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          className="mt-6 p-4 rounded-xl bg-sky-blue/10 border border-sky-blue/20"
        >
          <div className="flex items-start gap-3">
            <Shield className="w-5 h-5 text-sky-blue shrink-0 mt-0.5" />
            <div className="text-sm text-warm-wood/80">
              <p className="font-medium mb-1">平台管理员权限</p>
              <p className="text-warm-wood/60">
                您拥有系统的最高权限，可以访问所有学校的数据、管理所有用户、配置系统设置。
                请谨慎操作，所有操作都会被记录。
              </p>
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
