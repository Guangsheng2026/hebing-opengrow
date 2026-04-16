'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import Image from 'next/image';
import { Shield, CheckCircle, AlertCircle, Loader2, Eye, EyeOff, ArrowRight } from 'lucide-react';

export default function InitPage() {
  const router = useRouter();
  const [isInitialized, setIsInitialized] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  // 表单字段
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // 检查系统是否已初始化
  useEffect(() => {
    const checkInit = async () => {
      try {
        const res = await fetch('/api/admin/init-platform-admin');
        const data = await res.json();
        setIsInitialized(data.initialized);
      } catch {
        setError('检查系统状态失败');
      } finally {
        setIsLoading(false);
      }
    };
    checkInit();
  }, []);

  // 如果已初始化，跳转到登录页
  useEffect(() => {
    if (isInitialized === true) {
      router.push('/auth');
    }
  }, [isInitialized, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // 表单验证
    if (!email || !password || !confirmPassword || !nickname) {
      setError('请填写所有字段');
      return;
    }

    if (password !== confirmPassword) {
      setError('两次输入的密码不一致');
      return;
    }

    if (password.length < 8) {
      setError('密码至少8位');
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch('/api/admin/init-platform-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, nickname }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || '初始化失败');
      } else {
        setSuccess(true);
        // 存储登录信息
        if (data.accessToken) {
          localStorage.setItem('accessToken', data.accessToken);
          localStorage.setItem('refreshToken', data.refreshToken);
          localStorage.setItem('user', JSON.stringify(data.user));
        }
        // 2秒后跳转到管理后台
        setTimeout(() => {
          router.push('/platform/dashboard');
        }, 2000);
      }
    } catch {
      setError('网络错误，请重试');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 加载中
  if (isLoading) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 text-morning-orange animate-spin mx-auto mb-4" />
          <p className="text-warm-wood/60">检查系统状态...</p>
        </div>
      </div>
    );
  }

  // 已初始化
  if (isInitialized === true) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <p className="text-warm-wood/60">系统已初始化，正在跳转到登录页面...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream-white flex items-center justify-center px-4 relative overflow-hidden">
      {/* 背景装饰 */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute top-0 right-0 w-96 h-96 bg-morning-orange/5 rounded-full blur-3xl transform translate-x-1/3 -translate-y-1/3" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-mint-green/5 rounded-full blur-3xl transform -translate-x-1/3 translate-y-1/3" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md relative z-10"
      >
        {/* Header */}
        <div className="text-center mb-8">
          <motion.div
            initial={{ scale: 0.8 }}
            animate={{ scale: 1 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-morning-orange to-morning-orange/80 mb-6"
          >
            <Shield className="w-10 h-10 text-white" />
          </motion.div>
          <h1 className="font-display text-3xl font-bold text-warm-wood mb-2">系统初始化</h1>
          <p className="text-warm-wood/60">
            创建平台超级管理员账号
          </p>
        </div>

        {/* 成功提示 */}
        {success ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-mint-green/10 border border-mint-green/20 rounded-2xl p-8 text-center"
          >
            <CheckCircle className="w-16 h-16 text-mint-green mx-auto mb-4" />
            <h2 className="text-xl font-bold text-warm-wood mb-2">初始化成功！</h2>
            <p className="text-warm-wood/60">正在跳转到管理后台...</p>
          </motion.div>
        ) : (
          /* Init Form */
          <div className="bg-white/80 backdrop-blur-sm rounded-2xl border border-warm-wood/10 p-8 shadow-lg">
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Email */}
              <div>
                <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">
                  管理员邮箱
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                  className="w-full px-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  required
                />
              </div>

              {/* Nickname */}
              <div>
                <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">
                  昵称
                </label>
                <input
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="超级管理员"
                  className="w-full px-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  required
                />
              </div>

              {/* Password */}
              <div>
                <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">
                  密码
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="至少8位"
                    className="w-full px-4 py-3 pr-11 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                    required
                    minLength={8}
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

              {/* Confirm Password */}
              <div>
                <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">
                  确认密码
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="再次输入密码"
                  className="w-full px-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  required
                />
              </div>

              {/* Error Message */}
              {error && (
                <div className="flex items-center gap-2 px-4 py-3 bg-coral-red/10 border border-coral-red/20 rounded-xl text-coral-red text-sm">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  {error}
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-4 rounded-xl font-bold text-base transition-all bg-gradient-to-r from-morning-orange to-morning-orange/80 text-white hover:shadow-lg hover:shadow-morning-orange/25 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    初始化中...
                  </>
                ) : (
                  <>
                    创建管理员账号
                    <ArrowRight className="w-5 h-5" />
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {/* Warning */}
        <p className="text-center text-xs text-warm-wood/40 mt-6">
          此页面仅在系统首次部署时可用，创建管理员后将自动跳转
        </p>
      </motion.div>
    </div>
  );
}
