'use client';

import { useState, useEffect, createContext, useContext, ReactNode } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Image from 'next/image';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard,
  Building2,
  GraduationCap,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronRight,
} from 'lucide-react';
import { Button } from '@/components/ui-library';

// 用户类型
interface CollegeAdminUser {
  id: string;
  nickname: string;
  email: string;
  avatar?: string;
  userType: string;
  tenantId: string;
  tenantName?: string;
  organizationId?: string;
  organizationName?: string;
  roles: string[];
}

// 上下文
interface CollegeAdminContextType {
  user: CollegeAdminUser | null;
  tenantId: string | null;
  organizationId: string | null;
  loading: boolean;
  logout: () => void;
}

const CollegeAdminContext = createContext<CollegeAdminContextType>({
  user: null,
  tenantId: null,
  organizationId: null,
  loading: true,
  logout: () => {},
});

export const useCollegeAdmin = () => useContext(CollegeAdminContext);

// 菜单项
interface MenuItem {
  icon: React.ElementType;
  label: string;
  path: string;
}

const menuItems: MenuItem[] = [
  { icon: LayoutDashboard, label: '工作台', path: '/college' },
  { icon: GraduationCap, label: '专业管理', path: '/college/majors' },
  { icon: Users, label: '教师管理', path: '/college/teachers' },
  { icon: Users, label: '学生管理', path: '/college/students' },
  { icon: Settings, label: '学院设置', path: '/college/settings' },
];

export default function CollegeAdminLayout({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CollegeAdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  // 检查登录状态
  useEffect(() => {
    const checkAuth = async () => {
      const token = localStorage.getItem('accessToken');
      const userStr = localStorage.getItem('user');

      if (!token || !userStr) {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('user');
        router.push('/auth');
        return;
      }

      try {
        const userData = JSON.parse(userStr);
        
        // 验证权限 - 学院管理员或平台管理员可以访问
        if (!['college_admin', 'platform_admin'].includes(userData.userType)) {
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          localStorage.removeItem('user');
          router.push('/auth');
          return;
        }

        setUser(userData);
      } catch (err) {
        router.push('/auth');
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, [router]);

  // 登出
  const logout = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    localStorage.removeItem('textbook_user');
    router.push('/auth');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-sky-blue/20 border-t-sky-blue rounded-full" />
      </div>
    );
  }

  return (
    <CollegeAdminContext.Provider value={{ 
      user, 
      tenantId: user?.tenantId || null, 
      organizationId: user?.organizationId || null,
      loading, 
      logout 
    }}>
      <div className="min-h-screen bg-cream-white flex">
        {/* 桌面端侧边栏 */}
        <motion.aside
          initial={false}
          animate={{ width: sidebarOpen ? 280 : 80 }}
          className="hidden lg:flex flex-col bg-white border-r border-warm-wood/10 fixed left-0 top-0 bottom-0 z-30"
        >
          {/* Logo */}
          <div className="h-16 flex items-center justify-between px-4 border-b border-warm-wood/10">
            <AnimatePresence mode="wait">
              {sidebarOpen ? (
                <motion.div
                  key="logo-full"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center gap-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-blue to-sky-blue/80 flex items-center justify-center">
                    <Building2 className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h1 className="font-bold text-warm-wood text-sm">学院管理门户</h1>
                    <p className="text-xs text-warm-wood/50">学院事务管理系统</p>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="logo-mini"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-blue to-sky-blue/80 flex items-center justify-center mx-auto"
                >
                  <Building2 className="w-6 h-6 text-white" />
                </motion.div>
              )}
            </AnimatePresence>
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2 hover:bg-warm-wood/5 rounded-lg transition-colors text-warm-wood/50 hover:text-warm-wood"
            >
              <ChevronRight className={`w-5 h-5 transition-transform ${sidebarOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {/* 菜单 */}
          <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
            {menuItems.map((item) => {
              const isActive = pathname === item.path || 
                (item.path !== '/college' && pathname.startsWith(item.path));
              return (
                <button
                  key={item.path}
                  onClick={() => router.push(item.path)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${
                    isActive
                      ? 'bg-sky-blue/10 text-sky-blue font-medium'
                      : 'text-warm-wood/70 hover:bg-warm-wood/5 hover:text-warm-wood'
                  }`}
                >
                  <item.icon className="w-5 h-5 shrink-0" />
                  {sidebarOpen && <span className="text-sm">{item.label}</span>}
                </button>
              );
            })}
          </nav>

          {/* 用户信息 */}
          <div className="p-4 border-t border-warm-wood/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-sky-blue/10 rounded-full flex items-center justify-center shrink-0">
                <span className="text-sky-blue font-bold">
                  {user?.nickname?.charAt(0) || 'C'}
                </span>
              </div>
              {sidebarOpen && (
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-warm-wood truncate">{user?.nickname}</p>
                  <p className="text-xs text-warm-wood/50">学院管理员</p>
                </div>
              )}
            </div>
            {sidebarOpen && (
              <button
                onClick={logout}
                className="mt-3 w-full flex items-center gap-2 px-3 py-2 text-sm text-warm-wood/60 hover:text-coral-red hover:bg-coral-red/5 rounded-lg transition-colors"
              >
                <LogOut className="w-4 h-4" />
                退出登录
              </button>
            )}
          </div>
        </motion.aside>

        {/* 移动端头部 */}
        <div className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-white border-b border-warm-wood/10 flex items-center justify-between px-4 z-30">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 hover:bg-warm-wood/5 rounded-lg text-warm-wood"
          >
            <Menu className="w-6 h-6" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-blue to-sky-blue/80 flex items-center justify-center">
              <Building2 className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-warm-wood">学院管理门户</span>
          </div>
          <button
            onClick={logout}
            className="p-2 hover:bg-warm-wood/5 rounded-lg text-warm-wood/60"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>

        {/* 移动端菜单 */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="lg:hidden fixed inset-0 bg-black/50 z-40"
                onClick={() => setMobileMenuOpen(false)}
              />
              <motion.div
                initial={{ x: -280 }}
                animate={{ x: 0 }}
                exit={{ x: -280 }}
                className="lg:hidden fixed left-0 top-0 bottom-0 w-72 bg-white z-50 shadow-xl"
              >
                <div className="h-16 flex items-center justify-between px-4 border-b border-warm-wood/10">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-blue to-sky-blue/80 flex items-center justify-center">
                      <Building2 className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <h2 className="font-bold text-warm-wood text-sm">学院管理门户</h2>
                      <p className="text-xs text-warm-wood/50">学院事务管理系统</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-2 hover:bg-warm-wood/5 rounded-lg text-warm-wood/60"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <nav className="p-4 space-y-1">
                  {menuItems.map((item) => {
                    const isActive = pathname === item.path ||
                      (item.path !== '/college' && pathname.startsWith(item.path));
                    return (
                      <button
                        key={item.path}
                        onClick={() => {
                          router.push(item.path);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl ${
                          isActive
                            ? 'bg-sky-blue/10 text-sky-blue font-medium'
                            : 'text-warm-wood/70 hover:bg-warm-wood/5'
                        }`}
                      >
                        <item.icon className="w-5 h-5" />
                        <span className="text-sm">{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* 主内容区 */}
        <main className={`flex-1 overflow-auto transition-all duration-300 ${sidebarOpen ? 'lg:ml-[280px]' : 'lg:ml-[80px]'}`}>
          {children}
        </main>
      </div>
    </CollegeAdminContext.Provider>
  );
}
