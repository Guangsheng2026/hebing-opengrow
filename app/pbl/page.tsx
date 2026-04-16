'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/hooks/use-auth';
import { Loader2 } from 'lucide-react';

export default function PBLPage() {
  const { user, loading } = useAuth();
  const [iframeLoaded, setIframeLoaded] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      setIframeLoaded(false);
    }
  }, [user, loading]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[var(--cream-white)]">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-[var(--morning-orange)]" />
          <p className="text-[var(--warm-wood)]">正在加载 PBL 系统...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[var(--cream-white)]">
        <div className="text-center">
          <p className="text-[var(--warm-wood)] mb-4">请先登录</p>
          <a href="/login" className="text-[var(--morning-orange)] hover:underline">
            前往登录
          </a>
        </div>
      </div>
    );
  }

  // 映射角色：主项目使用 userType 和 roles，PBL 使用 role
  const mapRole = (): string => {
    // 检查 roles 数组
    if (user.roles?.includes('platform_admin')) return 'admin';
    if (user.roles?.includes('tenant_admin')) return 'school_admin';
    if (user.roles?.includes('teacher')) return 'teacher';
    
    // 根据 userType 映射
    const userType = user.userType?.toLowerCase() || '';
    if (userType === 'platform_admin' || userType === 'admin') return 'admin';
    if (userType === 'tenant_admin' || userType === 'school_admin') return 'school_admin';
    if (userType === 'teacher') return 'teacher';
    
    return 'student';
  };

  const pblRole = mapRole();

  // 构建 PBL URL，HashRouter 模式下参数放在 #/ 后面
  // 格式：/pbl-app/index.html#/?user_id=xxx&role=xxx
  const params = new URLSearchParams({
    user_id: user.id || '',
    role: pblRole,
    username: user.nickname || user.email || '',
    email: user.email || '',
    avatar: user.avatar || '',
    school_id: user.tenantId || '',
  });

  const pblUrl = `/pbl-app/index.html#/?${params.toString()}`;

  console.log('[PBL] 用户角色映射:', {
    userType: user.userType,
    roles: user.roles,
    pblRole,
  });

  return (
    <div className="w-full h-screen">
      {!iframeLoaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-[var(--cream-white)] z-10">
          <div className="text-center">
            <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-[var(--morning-orange)]" />
            <p className="text-[var(--warm-wood)]">正在加载 PBL 系统...</p>
          </div>
        </div>
      )}
      <iframe
        src={pblUrl}
        className="w-full h-full border-0"
        onLoad={() => setIframeLoaded(true)}
        title="PBL 项目式学习系统"
      />
    </div>
  );
}
