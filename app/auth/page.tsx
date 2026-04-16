'use client';

import { useState, useEffect, Suspense, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import Image from 'next/image';
import { 
  GraduationCap, 
  Mail, 
  Lock, 
  User, 
  School, 
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle,
  Search,
  X,
  ChevronDown,
  Check,
  LogOut,
  LogIn
} from 'lucide-react';
import { Button, Card, Tag } from '@/components/ui-library';
import { useUser } from '@/lib/textbook/UserContext';

// 租户类型
interface Tenant {
  id: string;
  name: string;
  code: string;
  status: string;
}

// 已登录用户类型
interface LoggedInUser {
  id: string;
  nickname: string;
  email?: string;
  userType: string;
  roles?: string[];
}

// 登录表单组件
function AuthForm() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [tenantId, setTenantId] = useState('');
  const [tenantSearch, setTenantSearch] = useState('');
  const [showTenantDropdown, setShowTenantDropdown] = useState(false);
  const [identityType, setIdentityType] = useState<'teacher' | 'student'>('student');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loadingTenants, setLoadingTenants] = useState(false);
  const tenantDropdownRef = useRef<HTMLDivElement>(null);
  
  // 已登录用户状态
  const [loggedInUser, setLoggedInUser] = useState<LoggedInUser | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setUserData } = useUser();

  // 获取选中的学校名称
  const selectedTenant = tenants.find(t => t.id === tenantId);
  
  // 过滤学校列表
  const filteredTenants = tenants.filter(t => 
    t.name.toLowerCase().includes(tenantSearch.toLowerCase())
  );

  // 点击外部关闭下拉列表
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (tenantDropdownRef.current && !tenantDropdownRef.current.contains(event.target as Node)) {
        setShowTenantDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 加载租户列表
  useEffect(() => {
    const fetchTenants = async () => {
      setLoadingTenants(true);
      try {
        const res = await fetch('/api/tenants/public');
        if (res.ok) {
          const data = await res.json();
          setTenants(data.tenants || []);
        }
      } catch (err) {
        console.error('加载学校列表失败:', err);
      } finally {
        setLoadingTenants(false);
      }
    };
    fetchTenants();
  }, []);

  // 处理 URL 参数
  useEffect(() => {
    const modeParam = searchParams.get('mode');
    if (modeParam === 'register') {
      setMode('register');
    }
  }, [searchParams]);

  // 检查是否已登录（不自动跳转，只显示状态）
  useEffect(() => {
    const checkAuth = async () => {
      try {
        console.log('[Auth Page] Checking auth status...');
        
        const token = localStorage.getItem('accessToken');
        const headers: Record<string, string> = {};
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }
        
        const res = await fetch('/api/auth/me', {
          credentials: 'include',
          headers,
        });
        
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            setLoggedInUser({
              id: data.user.id,
              nickname: data.user.nickname,
              email: data.user.email,
              userType: data.user.userType,
              roles: data.user.roles || data.roles || [], // 兼容两种格式
            });
            console.log('[Auth Page] User already logged in:', data.user.nickname, 'roles:', data.user.roles);
          }
        }
      } catch (err) {
        console.log('[Auth Page] Not logged in, showing login form');
      } finally {
        setAuthChecked(true);
      }
    };
    
    checkAuth();
  }, []);

  // 退出登录
  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('user');
      
      setLoggedInUser(null);
      setSuccess('已退出登录');
      
      setTimeout(() => {
        setSuccess('');
      }, 2000);
    } catch (err) {
      console.error('退出登录失败:', err);
      setError('退出登录失败，请重试');
    } finally {
      setIsLoggingOut(false);
    }
  };

  // 进入系统（根据角色跳转）- 自动跳转
  const handleEnterSystem = () => {
    if (!loggedInUser) return;
    
    // 根据用户类型跳转到对应页面
    const userType = loggedInUser.userType;
    const hasTeacherRole = loggedInUser.roles?.includes('teacher');
    
    // 记录日志，方便调试
    console.log('[Auth] Entering system:', { userType, roles: loggedInUser.roles, hasTeacherRole });
    
    if (userType === 'platform_admin') {
      router.push('/platform/portal');
    } else if (userType === 'tenant_admin') {
      router.push('/tenant/dashboard');
    } else if (userType === 'college_admin') {
      router.push('/college');
    } else if (userType === 'major_admin') {
      router.push('/major');
    } else if (hasTeacherRole) {
      router.push('/teacher');
    } else {
      router.push('/student');
    }
  };

  // 已登录用户 - 自动跳转（防止重复跳转）
  const hasNavigatedRef = useRef(false);
  
  useEffect(() => {
    if (loggedInUser && authChecked && !hasNavigatedRef.current) {
      hasNavigatedRef.current = true;
      const timer = setTimeout(() => {
        handleEnterSystem();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [loggedInUser, authChecked]);

  // 获取用户角色显示名称
  const getRoleDisplayName = (userType: string) => {
    const roleNames: Record<string, string> = {
      platform_admin: '平台管理员',
      tenant_admin: '学校管理员',
      college_admin: '学院管理员',
      major_admin: '专业负责人',
      teacher: '教师',
      student: '学生',
    };
    return roleNames[userType] || userType;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setIsLoading(true);

    try {
      const body: Record<string, string> = { email, password };
      
      if (tenantId) {
        body.tenantId = tenantId;
      }

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        credentials: 'include',
      });

      const data = await res.json();

      if (data.success) {
        if (data.accessToken) {
          localStorage.setItem('accessToken', data.accessToken);
          localStorage.setItem('refreshToken', data.refreshToken);
          localStorage.setItem('user', JSON.stringify(data.user));
        }
        
        setSuccess('登录成功！正在跳转...');
        
        setTimeout(() => {
          if (data.user.userType === 'platform_admin') {
            router.replace('/platform/portal');
          } else if (data.user.userType === 'tenant_admin') {
            router.replace('/tenant/dashboard');
          } else if (data.user.userType === 'college_admin') {
            router.replace('/college');
          } else if (data.user.userType === 'major_admin') {
            router.replace('/major');
          } else if (data.user.roles?.includes('teacher')) {
            router.replace('/teacher');
          } else {
            router.replace('/student');
          }
        }, 100);
      } else {
        setError(data.error || '登录失败');
      }
    } catch (err) {
      setError('网络错误，请重试');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!tenantId) {
      setError('请选择学校');
      return;
    }
    if (password !== confirmPassword) {
      setError('两次密码不一致');
      return;
    }
    if (password.length < 8) {
      setError('密码至少8位');
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          nickname,
          tenantId,
          identityType,
        }),
      });

      const data = await res.json();

      if (data.success) {
        setSuccess(data.message || '注册成功！');
        if (data.needAudit) {
          setSuccess('注册成功！请等待管理员审核后登录。');
        }
        setTimeout(() => {
          setMode('login');
          setSuccess('');
        }, 3000);
      } else {
        setError(data.error || '注册失败');
      }
    } catch (err) {
      setError('网络错误，请重试');
    } finally {
      setIsLoading(false);
    }
  };

  // 加载中状态
  if (!authChecked) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-morning-orange/20 border-t-morning-orange rounded-full" />
      </div>
    );
  }

  // 已登录用户显示
  if (loggedInUser) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center px-4 py-12">
        <div className="fixed inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-0 right-0 w-96 h-96 bg-morning-orange/5 rounded-full blur-3xl transform translate-x-1/3 -translate-y-1/3" />
          <div className="absolute bottom-0 left-0 w-96 h-96 bg-mint-green/5 rounded-full blur-3xl transform -translate-x-1/3 translate-y-1/3" />
        </div>

        <button
          onClick={() => router.push('/')}
          className="fixed top-6 left-6 flex items-center gap-2 text-warm-wood/60 hover:text-warm-wood transition-colors z-10"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="text-sm font-medium">返回首页</span>
        </button>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-md relative z-0"
        >
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-morning-orange to-morning-orange/80 mb-4 shadow-lg shadow-morning-orange/25 overflow-hidden">
              <Image 
                src="/logo-sunshine.png" 
                alt="AI智能教学平台" 
                width={80} 
                height={80}
                className="object-cover"
              />
            </div>
            <h1 className="text-3xl font-bold text-warm-wood">AI智能教学平台</h1>
            <p className="text-warm-wood/60 mt-2">AI赋能教学，智慧创造未来</p>
          </div>

          <Card variant="elevated" padding="lg" className="bg-white">
            <div className="text-center space-y-6">
              <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center shadow-lg">
                <span className="text-3xl text-white font-bold">
                  {loggedInUser.nickname.charAt(0).toUpperCase()}
                </span>
              </div>

              <div>
                <h2 className="text-xl font-bold text-warm-wood">{loggedInUser.nickname}</h2>
                <p className="text-warm-wood/60 text-sm mt-1">{loggedInUser.email}</p>
                <div className="mt-3">
                  <Tag variant="success">{getRoleDisplayName(loggedInUser.userType)}</Tag>
                </div>
              </div>

              <div className="bg-mint-green/10 rounded-xl p-4 text-center">
                <CheckCircle className="w-6 h-6 text-mint-green mx-auto mb-2" />
                <p className="text-mint-green font-medium">您已登录</p>
                <p className="text-warm-wood/60 text-sm mt-1">
                  如需注册新账号，请先退出当前账号
                </p>
              </div>

              {success && (
                <div className="text-sm text-mint-green bg-mint-green/10 rounded-lg px-4 py-2">
                  {success}
                </div>
              )}

              {error && (
                <div className="text-sm text-coral-red bg-coral-red/10 rounded-lg px-4 py-2">
                  {error}
                </div>
              )}

              <div className="space-y-3">
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full"
                  onClick={handleEnterSystem}
                >
                  <LogIn className="w-4 h-4" />
                  进入系统
                </Button>
                
                <Button
                  variant="outline"
                  size="lg"
                  className="w-full"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                >
                  {isLoggingOut ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      退出中...
                    </>
                  ) : (
                    <>
                      <LogOut className="w-4 h-4" />
                      退出登录
                    </>
                  )}
                </Button>
              </div>
            </div>
          </Card>

          <p className="text-center text-xs text-warm-wood/40 mt-6">
            登录即表示您同意我们的服务条款和隐私政策
          </p>
        </motion.div>
      </div>
    );
  }

  // 未登录显示登录/注册表单
  return (
    <div className="min-h-screen bg-cream-white flex items-center justify-center px-4 py-12">
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 right-0 w-96 h-96 bg-morning-orange/5 rounded-full blur-3xl transform translate-x-1/3 -translate-y-1/3" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-mint-green/5 rounded-full blur-3xl transform -translate-x-1/3 translate-y-1/3" />
      </div>

      <button
        onClick={() => router.push('/')}
        className="fixed top-6 left-6 flex items-center gap-2 text-warm-wood/60 hover:text-warm-wood transition-colors z-10"
      >
        <ArrowLeft className="w-4 h-4" />
        <span className="text-sm font-medium">返回首页</span>
      </button>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md relative z-0"
      >
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-morning-orange to-morning-orange/80 mb-4 shadow-lg shadow-morning-orange/25 overflow-hidden">
            <Image 
              src="/logo-sunshine.png" 
              alt="AI智能教学平台" 
              width={80} 
              height={80}
              className="object-cover"
            />
          </div>
          <h1 className="text-3xl font-bold text-warm-wood">AI智能教学平台</h1>
          <p className="text-warm-wood/60 mt-2">AI赋能教学，智慧创造未来</p>
        </div>

        <div className="flex bg-warm-wood/5 rounded-full p-1 mb-6">
          <button
            onClick={() => { setMode('login'); setError(''); setSuccess(''); }}
            className={`flex-1 py-2.5 text-sm font-bold rounded-full transition-all ${
              mode === 'login' 
                ? 'bg-white text-warm-wood shadow-sm' 
                : 'text-warm-wood/60 hover:text-warm-wood'
            }`}
          >
            登录
          </button>
          <button
            onClick={() => { setMode('register'); setError(''); setSuccess(''); }}
            className={`flex-1 py-2.5 text-sm font-bold rounded-full transition-all ${
              mode === 'register' 
                ? 'bg-white text-warm-wood shadow-sm' 
                : 'text-warm-wood/60 hover:text-warm-wood'
            }`}
          >
            注册
          </button>
        </div>

        <Card variant="elevated" padding="lg" className="bg-white">
          <AnimatePresence mode="wait">
            {mode === 'login' ? (
              <motion.form
                key="login"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                onSubmit={handleLogin}
                className="space-y-5"
              >
                {/* 学校选择 */}
                <div>
                  <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">
                    学校（可选）
                  </label>
                  <div className="relative" ref={tenantDropdownRef}>
                    <School className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-warm-wood/40 pointer-events-none" />
                    
                    {selectedTenant ? (
                      <div className="flex items-center gap-2 pl-11 pr-2 py-2.5 bg-cream-white border border-morning-orange/30 rounded-xl">
                        <span className="flex-1 text-warm-wood font-medium">{selectedTenant.name}</span>
                        <button
                          type="button"
                          onClick={() => { setTenantId(''); setTenantSearch(''); }}
                          className="p-1.5 hover:bg-coral-red/10 rounded-lg transition-colors group"
                        >
                          <X className="w-4 h-4 text-warm-wood/40 group-hover:text-coral-red" />
                        </button>
                      </div>
                    ) : (
                      <div className="relative">
                        <input
                          type="text"
                          value={tenantSearch}
                          onChange={(e) => { setTenantSearch(e.target.value); setShowTenantDropdown(true); }}
                          onFocus={() => setShowTenantDropdown(true)}
                          placeholder="搜索学校或留空作为平台管理员"
                          className="w-full pl-11 pr-10 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                        />
                        <button
                          type="button"
                          onClick={() => setShowTenantDropdown(!showTenantDropdown)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 hover:bg-warm-wood/5 rounded transition-colors"
                        >
                          <ChevronDown className={`w-4 h-4 text-warm-wood/40 transition-transform ${showTenantDropdown ? 'rotate-180' : ''}`} />
                        </button>
                      </div>
                    )}
                    
                    <AnimatePresence>
                      {showTenantDropdown && !selectedTenant && (
                        <motion.div
                          initial={{ opacity: 0, y: -10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          className="absolute z-50 w-full mt-2 bg-white border border-warm-wood/10 rounded-xl shadow-lg overflow-hidden"
                        >
                          {loadingTenants ? (
                            <div className="flex items-center justify-center py-8 text-warm-wood/40">
                              <Loader2 className="w-5 h-5 animate-spin" />
                              <span className="ml-2">加载中...</span>
                            </div>
                          ) : filteredTenants.length > 0 ? (
                            <div className="max-h-60 overflow-y-auto">
                              {filteredTenants.map((t) => (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => { setTenantId(t.id); setTenantSearch(''); setShowTenantDropdown(false); }}
                                  className="w-full px-4 py-3 text-left hover:bg-morning-orange/5 transition-colors flex items-center justify-between group"
                                >
                                  <span className="text-warm-wood">{t.name}</span>
                                  <Check className="w-4 h-4 text-morning-orange opacity-0 group-hover:opacity-100 transition-opacity" />
                                </button>
                              ))}
                            </div>
                          ) : tenantSearch ? (
                            <div className="py-6 text-center text-warm-wood/40">
                              <Search className="w-6 h-6 mx-auto mb-2 opacity-50" />
                              <p>未找到匹配的学校</p>
                            </div>
                          ) : (
                            <div className="py-6 text-center text-warm-wood/40">
                              <School className="w-6 h-6 mx-auto mb-2 opacity-50" />
                              <p>输入关键词搜索学校</p>
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                  <p className="text-xs text-warm-wood/40 mt-1">
                    {selectedTenant ? '已选择学校，登录后进入该校' : '不选择学校则为平台管理员登录'}
                  </p>
                </div>

                {/* 邮箱 */}
                <div>
                  <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">邮箱</label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-warm-wood/40" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="请输入邮箱"
                      className="w-full pl-11 pr-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                      required
                    />
                  </div>
                </div>

                {/* 密码 */}
                <div>
                  <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">密码</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-warm-wood/40" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="请输入密码"
                      className="w-full pl-11 pr-11 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-warm-wood/40 hover:text-warm-wood/60"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && <div className="text-sm text-coral-red bg-coral-red/10 rounded-lg px-4 py-2">{error}</div>}
                {success && <div className="text-sm text-mint-green bg-mint-green/10 rounded-lg px-4 py-2 flex items-center gap-2"><CheckCircle className="w-4 h-4" />{success}</div>}

                <Button type="submit" variant="primary" size="lg" className="w-full" disabled={isLoading}>
                  {isLoading ? <><Loader2 className="w-4 h-4 animate-spin" />登录中...</> : '登录'}
                </Button>

                <p className="text-xs text-center text-warm-wood/40">
                  还没有账号？
                  <button type="button" onClick={() => { setMode('register'); setError(''); setSuccess(''); }} className="text-morning-orange hover:underline ml-1">立即注册</button>
                </p>
              </motion.form>
            ) : (
              <motion.form
                key="register"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                onSubmit={handleRegister}
                className="space-y-5"
              >
                {/* 学校选择 */}
                <div>
                  <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">
                    学校 <span className="text-coral-red">*</span>
                  </label>
                  <div className="relative" ref={tenantDropdownRef}>
                    <School className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-warm-wood/40 pointer-events-none" />
                    
                    {selectedTenant ? (
                      <div className="flex items-center gap-2 pl-11 pr-2 py-2.5 bg-cream-white border border-morning-orange/30 rounded-xl">
                        <span className="flex-1 text-warm-wood font-medium">{selectedTenant.name}</span>
                        <button type="button" onClick={() => { setTenantId(''); setTenantSearch(''); }} className="p-1.5 hover:bg-coral-red/10 rounded-lg transition-colors group">
                          <X className="w-4 h-4 text-warm-wood/40 group-hover:text-coral-red" />
                        </button>
                      </div>
                    ) : (
                      <div className="relative">
                        <input
                          type="text"
                          value={tenantSearch}
                          onChange={(e) => { setTenantSearch(e.target.value); setShowTenantDropdown(true); }}
                          onFocus={() => setShowTenantDropdown(true)}
                          placeholder="搜索并选择学校"
                          className="w-full pl-11 pr-10 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                        />
                        <button type="button" onClick={() => setShowTenantDropdown(!showTenantDropdown)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 hover:bg-warm-wood/5 rounded transition-colors">
                          <ChevronDown className={`w-4 h-4 text-warm-wood/40 transition-transform ${showTenantDropdown ? 'rotate-180' : ''}`} />
                        </button>
                      </div>
                    )}
                    
                    <AnimatePresence>
                      {showTenantDropdown && !selectedTenant && (
                        <motion.div
                          initial={{ opacity: 0, y: -10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          className="absolute z-50 w-full mt-2 bg-white border border-warm-wood/10 rounded-xl shadow-lg overflow-hidden"
                        >
                          {loadingTenants ? (
                            <div className="flex items-center justify-center py-8 text-warm-wood/40">
                              <Loader2 className="w-5 h-5 animate-spin" />
                              <span className="ml-2">加载中...</span>
                            </div>
                          ) : filteredTenants.length > 0 ? (
                            <div className="max-h-60 overflow-y-auto">
                              {filteredTenants.map((t) => (
                                <button key={t.id} type="button" onClick={() => { setTenantId(t.id); setTenantSearch(''); setShowTenantDropdown(false); }} className="w-full px-4 py-3 text-left hover:bg-morning-orange/5 transition-colors flex items-center justify-between group">
                                  <span className="text-warm-wood">{t.name}</span>
                                  <Check className="w-4 h-4 text-morning-orange opacity-0 group-hover:opacity-100 transition-opacity" />
                                </button>
                              ))}
                            </div>
                          ) : tenantSearch ? (
                            <div className="py-6 text-center text-warm-wood/40">
                              <Search className="w-6 h-6 mx-auto mb-2 opacity-50" />
                              <p>未找到匹配的学校</p>
                            </div>
                          ) : (
                            <div className="py-6 text-center text-warm-wood/40">
                              <School className="w-6 h-6 mx-auto mb-2 opacity-50" />
                              <p>输入关键词搜索学校</p>
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                {/* 身份类型 */}
                <div>
                  <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">身份类型</label>
                  <div className="flex gap-3">
                    <button type="button" onClick={() => setIdentityType('student')} className={`flex-1 py-3 rounded-xl font-medium transition-all ${identityType === 'student' ? 'bg-morning-orange text-white' : 'bg-warm-wood/5 text-warm-wood/60 hover:bg-warm-wood/10'}`}>学生</button>
                    <button type="button" onClick={() => setIdentityType('teacher')} className={`flex-1 py-3 rounded-xl font-medium transition-all ${identityType === 'teacher' ? 'bg-morning-orange text-white' : 'bg-warm-wood/5 text-warm-wood/60 hover:bg-warm-wood/10'}`}>教师</button>
                  </div>
                </div>

                {/* 昵称 */}
                <div>
                  <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">昵称</label>
                  <div className="relative">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-warm-wood/40" />
                    <input type="text" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="请输入昵称" className="w-full pl-11 pr-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all" required minLength={2} maxLength={20} />
                  </div>
                </div>

                {/* 邮箱 */}
                <div>
                  <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">邮箱</label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-warm-wood/40" />
                    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="请输入邮箱" className="w-full pl-11 pr-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all" required />
                  </div>
                </div>

                {/* 密码 */}
                <div>
                  <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">密码</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-warm-wood/40" />
                    <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="至少8位密码" className="w-full pl-11 pr-11 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all" required minLength={8} />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-warm-wood/40 hover:text-warm-wood/60">
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* 确认密码 */}
                <div>
                  <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">确认密码</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-warm-wood/40" />
                    <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="再次输入密码" className="w-full pl-11 pr-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all" required />
                  </div>
                </div>

                {error && <div className="text-sm text-coral-red bg-coral-red/10 rounded-lg px-4 py-2">{error}</div>}
                {success && <div className="text-sm text-mint-green bg-mint-green/10 rounded-lg px-4 py-2 flex items-center gap-2"><CheckCircle className="w-4 h-4" />{success}</div>}

                <Button type="submit" variant="primary" size="lg" className="w-full" disabled={isLoading}>
                  {isLoading ? <><Loader2 className="w-4 h-4 animate-spin" />注册中...</> : '注册'}
                </Button>

                <p className="text-xs text-center text-warm-wood/40">
                  已有账号？
                  <button type="button" onClick={() => { setMode('login'); setError(''); setSuccess(''); }} className="text-morning-orange hover:underline ml-1">立即登录</button>
                </p>
              </motion.form>
            )}
          </AnimatePresence>
        </Card>

        <p className="text-center text-xs text-warm-wood/40 mt-6">
          登录即表示您同意我们的服务条款和隐私政策
        </p>
      </motion.div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-morning-orange/20 border-t-morning-orange rounded-full" />
      </div>
    }>
      <AuthForm />
    </Suspense>
  );
}
