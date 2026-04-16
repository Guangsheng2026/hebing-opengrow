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
  LogOut,
  Menu,
  X,
  ChevronRight,
  Bell,
} from 'lucide-react';

// 用户类型
interface TenantUser {
  id: string;
  nickname: string;
  email: string;
  avatar?: string;
  userType: string;
  tenantId: string;
  tenantName?: string;
  roles: string[];
}

// 上下文
interface TenantContextType {
  user: TenantUser | null;
  tenantId: string | null;
  loading: boolean;
  logout: () => void;
}

const TenantContext = createContext<TenantContextType>({
  user: null,
  tenantId: null,
  loading: true,
  logout: () => {},
});

export const useTenantAdmin = () => useContext(TenantContext);

// 菜单项
interface MenuItem {
  icon: React.ElementType;
  label: string;
  path: string;
}

const menuItems: MenuItem[] = [
  { icon: LayoutDashboard, label: '仪表盘', path: '/tenant/dashboard' },
  { icon: Building2, label: '组织架构', path: '/tenant/organizations' },
  { icon: Users, label: '用户审核', path: '/tenant/users' },
  { icon: Settings, label: '学校设置', path: '/tenant/settings' },
];

export default function TenantLayout({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<TenantUser | null>(null);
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
        router.push('/auth');
        return;
      }

      try {
        const userData = JSON.parse(userStr);
        
        // 验证权限
        if (!['tenant_admin', 'platform_admin'].includes(userData.userType)) {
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
    <TenantContext.Provider value={{ user, tenantId: user?.tenantId || null, loading, logout }}>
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
                    <h1 className="font-bold text-warm-wood text-sm">{user?.tenantName || '学校管理后台'}</h1>
                    <p className="text-xs text-warm-wood/50">管理后台</p>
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
            <div className={`flex items-center gap-3 ${!sidebarOpen && 'justify-center'}`}>
              <div className="w-10 h-10 rounded-full bg-morning-orange/20 flex items-center justify-center text-morning-orange font-bold">
                {user?.nickname?.charAt(0) || 'A'}
              </div>
              <AnimatePresence mode="wait">
                {sidebarOpen && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex-1 min-w-0"
                  >
                    <p className="font-medium text-warm-wood text-sm truncate">{user?.nickname}</p>
                    <p className="text-xs text-warm-wood/50 truncate">{user?.email}</p>
                  </motion.div>
                )}
              </AnimatePresence>
              <button
                onClick={logout}
                className="p-2 text-warm-wood/40 hover:text-coral-red hover:bg-coral-red/10 rounded-lg transition-all"
                title="退出登录"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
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
                    <span className="font-bold text-warm-wood">学校后台</span>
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
                {/* 移动端退出登录 */}
                <div className="p-4 border-t border-warm-wood/10">
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-coral-red hover:bg-coral-red/10"
                  >
                    <LogOut className="w-5 h-5" />
                    <span className="font-medium text-sm">退出登录</span>
                  </button>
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
              </button>
            </div>
          </header>

          {/* 页面内容 */}
          <main className="flex-1 p-4 lg:p-6">
            {children}
          </main>
        </div>
      </div>
    </TenantContext.Provider>
  );
}
