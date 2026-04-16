/**
 * 课程门户布局
 * 
 * 支持两种模式：
 * 1. 课程列表模式（/course）：显示课程列表
 * 2. 课程详情模式（/course/[id]）：显示课程的子菜单（OBE对齐、教学大纲等）
 */

'use client';

import { useState, ReactNode, createContext, useContext, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  GraduationCap,
  BookOpen,
  Target,
  FileText,
  FlaskConical,
  Menu,
  X,
  ChevronRight,
  ChevronLeft,
  Users,
  ArrowLeft,
} from 'lucide-react';
import { Button } from '@/components/ui-library';
import { useAuth } from '@/lib/hooks/use-auth';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';

// 上下文
interface CourseContextType {
  user: any;
  tenantId: string | null;
  loading: boolean;
  logout: () => void;
  currentCourseId: string | null;
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

const CourseContext = createContext<CourseContextType>({
  user: null,
  tenantId: null,
  loading: true,
  logout: () => {},
  currentCourseId: null,
  activeTab: 'obe',
  setActiveTab: () => {},
});

export const useCourse = () => useContext(CourseContext);

// 课程详情子菜单项
interface SubMenuItem {
  icon: React.ElementType;
  label: string;
  tab: string;
}

const subMenuItems: SubMenuItem[] = [
  { icon: Target, label: 'OBE对齐', tab: 'obe' },
  { icon: FileText, label: '教学大纲', tab: 'syllabus' },
  { icon: BookOpen, label: '教学资源建设', tab: 'textbook' },
  { icon: FlaskConical, label: '实训设计', tab: 'training' },
  { icon: Users, label: '教师团队', tab: 'teachers' },
];

export default function CourseLayout({ children }: { children: ReactNode }) {
  const { user, loading, logout } = useAuth({
    allowedUserTypes: ['teacher', 'major_admin', 'platform_admin'],
  });
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('obe');
  const router = useRouter();
  const pathname = usePathname();

  // 从 URL 中提取课程 ID
  const extractCourseId = (path: string): string | null => {
    const match = path.match(/\/course\/([^\/]+)/);
    return match && match[1] !== 'page' ? match[1] : null;
  };

  const currentCourseId = extractCourseId(pathname);
  const isCourseDetail = !!currentCourseId;

  if (loading) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-morning-orange/20 border-t-morning-orange rounded-full" />
      </div>
    );
  }

  return (
    <CourseContext.Provider value={{ 
      user, 
      tenantId: user?.tenantId || null,
      loading, 
      logout,
      currentCourseId,
      activeTab,
      setActiveTab,
    }}>
      <div className="min-h-screen bg-cream-white flex">
        {/* 桌面端侧边栏 */}
        <aside
          className={`hidden lg:flex flex-col bg-white border-r border-warm-wood/10 fixed left-0 top-0 bottom-0 z-30 transition-all duration-300 ${
            sidebarOpen ? 'w-64' : 'w-20'
          }`}
        >
          {/* Logo */}
          <div className="h-16 flex items-center justify-between px-4 border-b border-warm-wood/10">
            {sidebarOpen ? (
              <Link href="/course" className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center">
                  <GraduationCap className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="font-bold text-warm-wood text-sm">课程门户</h1>
                  <p className="text-xs text-warm-wood/50">OBE课程建设系统</p>
                </div>
              </Link>
            ) : (
              <Link href="/course" className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center mx-auto">
                <GraduationCap className="w-6 h-6 text-white" />
              </Link>
            )}
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2 hover:bg-warm-wood/5 rounded-lg transition-colors text-warm-wood/50 hover:text-warm-wood"
            >
              <ChevronRight className={`w-5 h-5 transition-transform ${sidebarOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {/* 菜单 */}
          <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
            {/* 返回课程列表 */}
            {isCourseDetail && (
              <button
                onClick={() => router.push('/course')}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all text-warm-wood/70 hover:bg-warm-wood/5 hover:text-warm-wood mb-2"
              >
                <ArrowLeft className="w-5 h-5 shrink-0" />
                {sidebarOpen && <span className="text-sm">返回课程列表</span>}
              </button>
            )}

            {/* 主菜单（课程列表） */}
            {!isCourseDetail && (
              <Link
                href="/course"
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${
                  pathname === '/course'
                    ? 'bg-morning-orange/10 text-morning-orange font-medium'
                    : 'text-warm-wood/70 hover:bg-warm-wood/5 hover:text-warm-wood'
                }`}
              >
                <BookOpen className="w-5 h-5 shrink-0" />
                {sidebarOpen && <span className="text-sm">我的课程</span>}
              </Link>
            )}

            {/* 课程详情子菜单 */}
            {isCourseDetail && sidebarOpen && (
              <div className="pt-2 border-t border-warm-wood/10 mt-2">
                <p className="px-3 py-2 text-xs text-warm-wood/40 uppercase tracking-wider">课程建设</p>
                {subMenuItems.map((item) => (
                  <button
                    key={item.tab}
                    onClick={() => setActiveTab(item.tab)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${
                      activeTab === item.tab
                        ? 'bg-morning-orange/10 text-morning-orange font-medium'
                        : 'text-warm-wood/70 hover:bg-warm-wood/5 hover:text-warm-wood'
                    }`}
                  >
                    <item.icon className="w-5 h-5 shrink-0" />
                    <span className="text-sm">{item.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* 收起状态下的子菜单图标 */}
            {isCourseDetail && !sidebarOpen && (
              <div className="space-y-1">
                {subMenuItems.map((item) => (
                  <button
                    key={item.tab}
                    onClick={() => setActiveTab(item.tab)}
                    className={`w-full flex items-center justify-center py-2.5 rounded-xl transition-all ${
                      activeTab === item.tab
                        ? 'bg-morning-orange/10 text-morning-orange'
                        : 'text-warm-wood/70 hover:bg-warm-wood/5'
                    }`}
                    title={item.label}
                  >
                    <item.icon className="w-5 h-5" />
                  </button>
                ))}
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
        </aside>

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
            <span className="font-bold text-warm-wood">课程门户</span>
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
        {mobileMenuOpen && (
          <>
            <div
              className="lg:hidden fixed inset-0 bg-black/50 z-40"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="lg:hidden fixed left-0 top-0 bottom-0 w-72 bg-white z-50 shadow-xl">
              <div className="h-16 flex items-center justify-between px-4 border-b border-warm-wood/10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center">
                    <GraduationCap className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h2 className="font-bold text-warm-wood text-sm">课程门户</h2>
                    <p className="text-xs text-warm-wood/50">OBE课程建设系统</p>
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
                {/* 返回课程列表 */}
                {isCourseDetail && (
                  <button
                    onClick={() => {
                      router.push('/course');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-warm-wood/70 hover:bg-warm-wood/5"
                  >
                    <ArrowLeft className="w-5 h-5" />
                    <span className="text-sm">返回课程列表</span>
                  </button>
                )}

                {/* 主菜单 */}
                {!isCourseDetail && (
                  <Link
                    href="/course"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl ${
                      pathname === '/course'
                        ? 'bg-morning-orange/10 text-morning-orange font-medium'
                        : 'text-warm-wood/70 hover:bg-warm-wood/5'
                    }`}
                  >
                    <BookOpen className="w-5 h-5" />
                    <span className="text-sm">我的课程</span>
                  </Link>
                )}

                {/* 课程详情子菜单 */}
                {isCourseDetail && (
                  <div className="pt-2 border-t border-warm-wood/10 mt-2">
                    <p className="px-3 py-2 text-xs text-warm-wood/40 uppercase tracking-wider">课程建设</p>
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
            </div>
          </>
        )}

        {/* 主内容区 */}
        <main className={`flex-1 overflow-auto transition-all duration-300 ${sidebarOpen ? 'lg:ml-64' : 'lg:ml-20'}`}>
          <div className="lg:pt-0 pt-16">
            {children}
          </div>
        </main>
      </div>
    </CourseContext.Provider>
  );
}
