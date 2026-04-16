/**
 * 专业负责人布局
 * 
 * 支持两种模式：
 * 1. 工作台模式（/major）：显示专业列表
 * 2. 专业详情模式（/major/[id]）：显示专业的子菜单（培养目标、课程体系等）
 */

'use client';

import { useState, ReactNode, createContext, useContext, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard,
  BookOpen,
  Network,
  BarChart3,
  Menu,
  X,
  ChevronRight,
  GraduationCap,
  Target,
  Users,
  Table,
  ArrowLeft,
} from 'lucide-react';
import { useAuth, AuthUser } from '@/lib/hooks/use-auth';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';

// 上下文
interface MajorAdminContextType {
  user: AuthUser | null;
  tenantId: string | null;
  organizationId: string | null;
  loading: boolean;
  logout: () => void;
  currentMajorId: string | null;
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

const MajorAdminContext = createContext<MajorAdminContextType>({
  user: null,
  tenantId: null,
  organizationId: null,
  loading: true,
  logout: () => {},
  currentMajorId: null,
  activeTab: 'goals',
  setActiveTab: () => {},
});

export const useMajorAdmin = () => useContext(MajorAdminContext);

// 专业详情子菜单项
interface SubMenuItem {
  icon: React.ElementType;
  label: string;
  tab: string;
}

const subMenuItems: SubMenuItem[] = [
  { icon: Target, label: '培养目标', tab: 'goals' },
  { icon: Network, label: '毕业要求映射', tab: 'mapping' },
  { icon: BookOpen, label: '课程体系', tab: 'courses' },
  { icon: Table, label: '支撑关系', tab: 'support-matrix' },
  { icon: Network, label: '知识图谱', tab: 'graph' },
  { icon: BarChart3, label: '达成度分析', tab: 'achievement' },
  { icon: Users, label: '协作者', tab: 'managers' },
];

export default function MajorAdminLayout({ children }: { children: ReactNode }) {
  const { user, loading, logout } = useAuth({
    allowedUserTypes: ['major_admin', 'college_admin', 'tenant_admin', 'platform_admin', 'teacher'],
  });
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('goals');
  const router = useRouter();
  const pathname = usePathname();

  // 从 URL 中提取专业 ID
  const extractMajorId = (path: string): string | null => {
    const match = path.match(/\/major\/([^\/]+)/);
    return match && match[1] !== 'page' ? match[1] : null;
  };

  const currentMajorId = extractMajorId(pathname);
  const isMajorDetail = !!currentMajorId;

  if (loading) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-morning-orange/20 border-t-morning-orange rounded-full" />
      </div>
    );
  }

  return (
    <MajorAdminContext.Provider value={{ 
      user, 
      tenantId: user?.tenantId || null, 
      organizationId: user?.organizationId || null,
      loading, 
      logout,
      currentMajorId,
      activeTab,
      setActiveTab,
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
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center">
                    <GraduationCap className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h1 className="font-bold text-warm-wood text-sm">专业建设门户</h1>
                    <p className="text-xs text-warm-wood/50">OBE专业管理系统</p>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="logo-mini"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center mx-auto"
                >
                  <GraduationCap className="w-6 h-6 text-white" />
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
            {/* 返回工作台 */}
            {isMajorDetail && (
              <button
                onClick={() => router.push('/major')}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all text-warm-wood/70 hover:bg-warm-wood/5 hover:text-warm-wood mb-2"
              >
                <ArrowLeft className="w-5 h-5 shrink-0" />
                {sidebarOpen && <span className="text-sm">返回工作台</span>}
              </button>
            )}

            {/* 主菜单（工作台） */}
            {!isMajorDetail && (
              <button
                onClick={() => router.push('/major')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${
                  pathname === '/major'
                    ? 'bg-morning-orange/10 text-morning-orange font-medium'
                    : 'text-warm-wood/70 hover:bg-warm-wood/5 hover:text-warm-wood'
                }`}
              >
                <LayoutDashboard className="w-5 h-5 shrink-0" />
                {sidebarOpen && <span className="text-sm">工作台</span>}
              </button>
            )}

            {/* 专业详情子菜单 */}
            {isMajorDetail && sidebarOpen && (
              <div className="pt-2 border-t border-warm-wood/10 mt-2">
                <p className="px-3 py-2 text-xs text-warm-wood/40 uppercase tracking-wider">专业建设</p>
                {subMenuItems.map((item) => {
                  // 判断是否在独立页面（support-matrix, achievement, graph）
                  const isOnStandalonePage = pathname.includes('/support-matrix') || 
                                              pathname.includes('/achievement') || 
                                              pathname.includes('/graph');
                  
                  const handleClick = () => {
                    // 如果在独立页面，先跳转回主页面
                    if (isOnStandalonePage) {
                      router.push(`/major/${currentMajorId}?tab=${item.tab}`);
                    } else {
                      setActiveTab(item.tab);
                    }
                  };
                  
                  // 判断当前是否激活（考虑URL参数和独立页面）
                  const isActive = isOnStandalonePage 
                    ? pathname.includes(item.tab === 'support-matrix' ? 'support-matrix' : item.tab)
                    : activeTab === item.tab;
                  
                  return (
                    <button
                      key={item.tab}
                      onClick={handleClick}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${
                        isActive
                          ? 'bg-morning-orange/10 text-morning-orange font-medium'
                          : 'text-warm-wood/70 hover:bg-warm-wood/5 hover:text-warm-wood'
                      }`}
                    >
                      <item.icon className="w-5 h-5 shrink-0" />
                      <span className="text-sm">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* 收起状态下的子菜单图标 */}
            {isMajorDetail && !sidebarOpen && (
              <div className="space-y-1">
                {subMenuItems.map((item) => {
                  const isOnStandalonePage = pathname.includes('/support-matrix') || 
                                              pathname.includes('/achievement') || 
                                              pathname.includes('/graph');
                  
                  const handleClick = () => {
                    if (isOnStandalonePage) {
                      router.push(`/major/${currentMajorId}?tab=${item.tab}`);
                    } else {
                      setActiveTab(item.tab);
                    }
                  };
                  
                  const isActive = isOnStandalonePage 
                    ? pathname.includes(item.tab === 'support-matrix' ? 'support-matrix' : item.tab)
                    : activeTab === item.tab;
                  
                  return (
                    <button
                      key={item.tab}
                      onClick={handleClick}
                      className={`w-full flex items-center justify-center py-2.5 rounded-xl transition-all ${
                        isActive
                          ? 'bg-morning-orange/10 text-morning-orange'
                          : 'text-warm-wood/70 hover:bg-warm-wood/5'
                      }`}
                      title={item.label}
                    >
                      <item.icon className="w-5 h-5" />
                    </button>
                  );
                })}
              </div>
            )}
          </nav>

          {/* 用户信息 */}
          <div className="p-4 border-t border-warm-wood/10">
            <UserAvatarDropdown
              user={user ? {
                id: user.id,
                nickname: user.nickname,
                avatar: user.avatar,
                real_name: user.real_name,
                email: user.email,
              } : null}
              onLogout={logout}
              showName={sidebarOpen}
              showOrg={sidebarOpen}
              className="w-full"
            />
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
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center">
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-warm-wood">专业建设门户</span>
          </div>
          <UserAvatarDropdown
            user={user ? {
              id: user.id,
              nickname: user.nickname,
              avatar: user.avatar,
              real_name: user.real_name,
              email: user.email,
            } : null}
            onLogout={logout}
            showName={false}
          />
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
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center">
                      <GraduationCap className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <h2 className="font-bold text-warm-wood text-sm">专业建设门户</h2>
                      <p className="text-xs text-warm-wood/50">OBE专业管理系统</p>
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
                  {/* 返回工作台 */}
                  {isMajorDetail && (
                    <button
                      onClick={() => {
                        router.push('/major');
                        setMobileMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-warm-wood/70 hover:bg-warm-wood/5"
                    >
                      <ArrowLeft className="w-5 h-5" />
                      <span className="text-sm">返回工作台</span>
                    </button>
                  )}

                  {/* 主菜单 */}
                  {!isMajorDetail && (
                    <button
                      onClick={() => {
                        router.push('/major');
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl ${
                        pathname === '/major'
                          ? 'bg-morning-orange/10 text-morning-orange font-medium'
                          : 'text-warm-wood/70 hover:bg-warm-wood/5'
                      }`}
                    >
                      <LayoutDashboard className="w-5 h-5" />
                      <span className="text-sm">工作台</span>
                    </button>
                  )}

                  {/* 专业详情子菜单 */}
                  {isMajorDetail && (
                    <div className="pt-2 border-t border-warm-wood/10 mt-2">
                      <p className="px-3 py-2 text-xs text-warm-wood/40 uppercase tracking-wider">专业建设</p>
                      {subMenuItems.map((item) => (
                        <button
                          key={item.tab}
                          onClick={() => {
                            setActiveTab(item.tab);
                            setMobileMenuOpen(false);
                          }}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl ${
                            activeTab === item.tab
                              ? 'bg-morning-orange/10 text-morning-orange font-medium'
                              : 'text-warm-wood/70 hover:bg-warm-wood/5'
                          }`}
                        >
                          <item.icon className="w-5 h-5" />
                          <span className="text-sm">{item.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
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
    </MajorAdminContext.Provider>
  );
}
