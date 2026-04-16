'use client';

import { useState, useEffect, createContext, useContext, ReactNode } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Image from 'next/image';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard,
  Building2,
  Users,
  Settings,
  Menu,
  X,
  ChevronRight,
  Bell,
  Shield,
  AlertTriangle,
  Cpu,
  Coins,
} from 'lucide-react';
import { Button, Tag } from '@/components/ui-library';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';

// 用户类型
interface AdminUser {
  id: string;
  nickname: string;
  email: string;
  avatar?: string;
  userType: string;
  roles: string[];
}

// 上下文
interface AdminContextType {
  user: AdminUser | null;
  loading: boolean;
  logout: () => void;
}

const AdminContext = createContext<AdminContextType>({
  user: null,
  loading: true,
  logout: () => {},
});

export const useAdmin = () => useContext(AdminContext);

// 菜单项
interface MenuItem {
  icon: React.ElementType;
  label: string;
  path: string;
  badge?: string | number;
}

const platformMenuItems: MenuItem[] = [
  { icon: LayoutDashboard, label: '仪表盘', path: '/platform/dashboard' },
  { icon: Building2, label: '租户管理', path: '/platform/tenants' },
  { icon: Users, label: '用户管理', path: '/platform/users' },
  { icon: Shield, label: '权限管理', path: '/platform/permissions' },
  { icon: Settings, label: '系统设置', path: '/platform/settings' },
];

const tenantMenuItems: MenuItem[] = [
  { icon: LayoutDashboard, label: '仪表盘', path: '/tenant/dashboard' },
  { icon: Building2, label: '组织架构', path: '/tenant/organizations' },
  { icon: Users, label: '用户审核', path: '/tenant/users' },
  { icon: Settings, label: '学校设置', path: '/tenant/settings' },
];

// 布局属性
interface AdminLayoutProps {
  children: ReactNode;
}

// 平台管理员菜单
const menuItems: MenuItem[] = [
  { icon: Shield, label: '平台入口', path: '/platform/portal' },
  { icon: LayoutDashboard, label: '仪表盘', path: '/platform/dashboard' },
  { icon: Building2, label: '租户管理', path: '/platform/tenants' },
  { icon: Users, label: '用户管理', path: '/platform/users' },
  { icon: Cpu, label: '模型配置', path: '/platform/models' },
  { icon: Coins, label: 'Token 管理', path: '/platform/token-management' },
  { icon: AlertTriangle, label: '错误监控', path: '/platform/errors' },
  { icon: Shield, label: '权限管理', path: '/platform/permissions' },
  { icon: Settings, label: '系统设置', path: '/platform/settings' },
];

export default function PlatformLayout({ children }: AdminLayoutProps) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  // 检查登录状态
  useEffect(() => {
    const checkAuth = async () => {
      const token = localStorage.getItem('accessToken');

      if (!token) {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('user');
        router.push('/auth');
        return;
      }

      try {
        // 调用 API 验证 token 并获取用户信息
        const res = await fetch('/api/auth/me', {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        if (!res.ok) {
          // Token 无效或已过期，清除数据并跳转到登录页
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          localStorage.removeItem('user');
          router.push('/auth');
          return;
        }

        const data = await res.json();
        
        // 验证权限 - 平台管理员
        if (data.user?.userType !== 'platform_admin' && !data.roles?.includes('platform_admin')) {
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          localStorage.removeItem('user');
          router.push('/auth');
          return;
        }

        // 设置用户信息
        setUser({
          id: data.user.id,
          nickname: data.user.nickname,
          email: data.user.email,
          avatar: data.user.avatar,
          userType: data.user.userType,
          roles: data.roles || [],
        });
        
        // 同步更新 localStorage
        localStorage.setItem('user', JSON.stringify({
          id: data.user.id,
          email: data.user.email,
          nickname: data.user.nickname,
          userType: data.user.userType,
          avatar: data.user.avatar,
          roles: data.roles || [],
        }));
      } catch (err) {
        console.error('认证失败:', err);
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('user');
        router.push('/auth');
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, [router]);

  const logout = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    router.push('/auth');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-morning-orange/20 border-t-morning-orange rounded-full" />
      </div>
    );
  }

  return (
    <AdminContext.Provider value={{ user, loading, logout }}>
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
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center overflow-hidden">
                    <Image src="/logo-sunshine.png" alt="Logo" width={40} height={40} />
                  </div>
                  <div>
                    <h1 className="font-bold text-warm-wood text-sm">AI智能教学平台</h1>
                    <p className="text-xs text-warm-wood/50">
                      平台管理后台
                    </p>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="logo-mini"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center overflow-hidden mx-auto"
                >
                  <Image src="/logo-sunshine.png" alt="Logo" width={40} height={40} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 菜单 */}
          <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
            {menuItems.map((item) => {
              const isActive = pathname === item.path;
              return (
                <button
                  key={item.path}
                  onClick={() => router.push(item.path)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${
                    isActive
                      ? 'bg-morning-orange/10 text-morning-orange'
                      : 'text-warm-wood/60 hover:bg-warm-wood/5 hover:text-warm-wood'
                  } ${!sidebarOpen && 'justify-center'}`}
                >
                  <item.icon className="w-5 h-5 flex-shrink-0" />
                  <AnimatePresence mode="wait">
                    {sidebarOpen && (
                      <motion.span
                        initial={{ opacity: 0, width: 0 }}
                        animate={{ opacity: 1, width: 'auto' }}
                        exit={{ opacity: 0, width: 0 }}
                        className="font-medium text-sm whitespace-nowrap overflow-hidden"
                      >
                        {item.label}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </button>
              );
            })}
          </nav>

          {/* 用户信息 */}
          <div className="p-4 border-t border-warm-wood/10">
            <UserAvatarDropdown
              user={user ? {
                id: user.id,
                nickname: user.nickname,
                avatar: user.avatar,
                email: user.email,
              } : null}
              onLogout={logout}
              showName={sidebarOpen}
              className={`${!sidebarOpen ? 'justify-center' : ''}`}
            />
          </div>

          {/* 折叠按钮 */}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="absolute -right-3 top-20 w-6 h-6 bg-white border border-warm-wood/10 rounded-full flex items-center justify-center text-warm-wood/40 hover:text-warm-wood shadow-sm"
          >
            <ChevronRight className={`w-4 h-4 transition-transform ${sidebarOpen && 'rotate-180'}`} />
          </button>
        </motion.aside>

        {/* 移动端菜单 */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/20 z-40 lg:hidden"
                onClick={() => setMobileMenuOpen(false)}
              />
              <motion.aside
                initial={{ x: -280 }}
                animate={{ x: 0 }}
                exit={{ x: -280 }}
                className="fixed left-0 top-0 bottom-0 w-72 bg-white z-50 lg:hidden"
              >
                <div className="h-16 flex items-center justify-between px-4 border-b border-warm-wood/10">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 overflow-hidden">
                      <Image src="/logo-sunshine.png" alt="Logo" width={40} height={40} />
                    </div>
                    <span className="font-bold text-warm-wood">管理后台</span>
                  </div>
                  <button
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-2 text-warm-wood/60 hover:text-warm-wood"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
                  {menuItems.map((item) => (
                    <button
                      key={item.path}
                      onClick={() => {
                        router.push(item.path);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl ${
                        pathname === item.path
                          ? 'bg-morning-orange/10 text-morning-orange'
                          : 'text-warm-wood/60 hover:bg-warm-wood/5'
                      }`}
                    >
                      <item.icon className="w-5 h-5" />
                      <span className="font-medium text-sm">{item.label}</span>
                    </button>
                  ))}
                </nav>
                {/* 移动端用户菜单 */}
                <div className="p-4 border-t border-warm-wood/10">
                  <UserAvatarDropdown
                    user={user ? {
                      id: user.id,
                      nickname: user.nickname,
                      avatar: user.avatar,
                      email: user.email,
                    } : null}
                    onLogout={() => {
                      setMobileMenuOpen(false);
                      logout();
                    }}
                    showName={true}
                  />
                </div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* 主内容区 */}
        <div className="flex-1 flex flex-col min-h-screen" style={{ marginLeft: sidebarOpen ? 280 : 80 }}>
          {/* 顶部栏 */}
          <header className="h-16 bg-white border-b border-warm-wood/10 flex items-center justify-between px-4 lg:px-6 sticky top-0 z-20">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 text-warm-wood/60 hover:text-warm-wood"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h2 className="font-bold text-warm-wood text-lg">
                {menuItems.find(m => m.path === pathname)?.label || '管理后台'}
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <button className="p-2 text-warm-wood/40 hover:text-warm-wood relative">
                <Bell className="w-5 h-5" />
                <span className="absolute top-1 right-1 w-2 h-2 bg-coral-red rounded-full" />
              </button>
              {/* 用户头像下拉菜单 */}
              <UserAvatarDropdown
                user={user ? {
                  id: user.id,
                  nickname: user.nickname,
                  avatar: user.avatar,
                  email: user.email,
                } : null}
                onLogout={logout}
                showName={false}
              />
            </div>
          </header>

          {/* 页面内容 */}
          <main className="flex-1 p-4 lg:p-6">
            {children}
          </main>
        </div>
      </div>
    </AdminContext.Provider>
  );
}
