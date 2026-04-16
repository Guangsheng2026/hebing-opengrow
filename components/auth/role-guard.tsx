'use client';

import { useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, SystemRole, TEACHER_ACCESS_ROLES } from '@/lib/textbook/UserContext';

interface RoleGuardProps {
  children: ReactNode;
  /** 允许访问的角色列表 */
  allowedRoles?: SystemRole[];
  /** 未授权时的重定向路径 */
  redirectTo?: string;
  /** 加载中显示的内容 */
  fallback?: ReactNode;
  /** 是否允许教师访问角色访问（默认 true） */
  allowTeacherAccess?: boolean;
}

/**
 * 角色权限守卫组件
 * 
 * 用于保护页面，只有特定角色的用户才能访问
 * 
 * @example
 * // 只允许平台管理员访问
 * <RoleGuard allowedRoles={['platform_admin']}>
 *   <AdminPage />
 * </RoleGuard>
 * 
 * @example
 * // 允许多个角色访问
 * <RoleGuard allowedRoles={['platform_admin', 'tenant_admin']}>
 *   <ManagePage />
 * </RoleGuard>
 * 
 * @example
 * // 教师端页面（教师和管理员都可访问）
 * <RoleGuard allowedRoles={['teacher']} allowTeacherAccess={true}>
 *   <TeacherPage />
 * </RoleGuard>
 */
export function RoleGuard({
  children,
  allowedRoles,
  redirectTo,
  fallback,
  allowTeacherAccess = true,
}: RoleGuardProps) {
  const { user, isLoading, hasAnyRole, getHomePath } = useUser();
  const router = useRouter();

  useEffect(() => {
    if (isLoading || !user) return;

    // 计算实际允许的角色
    const effectiveAllowedRoles = allowTeacherAccess
      ? [...(allowedRoles || []), ...TEACHER_ACCESS_ROLES]
      : allowedRoles || [];

    // 检查是否有权限
    const hasPermission = effectiveAllowedRoles.length > 0
      ? hasAnyRole(effectiveAllowedRoles)
      : true; // 如果没有指定角色限制，则允许所有登录用户访问

    if (!hasPermission) {
      // 无权限时重定向
      const redirectPath = redirectTo || getHomePath();
      router.replace(redirectPath);
    }
  }, [user, isLoading, allowedRoles, allowTeacherAccess, hasAnyRole, getHomePath, redirectTo, router]);

  // 加载中
  if (isLoading) {
    return (
      fallback || (
        <div className="min-h-screen bg-cream-white flex items-center justify-center">
          <div className="animate-spin w-8 h-8 border-4 border-morning-orange/20 border-t-morning-orange rounded-full" />
        </div>
      )
    );
  }

  // 未登录
  if (!user) {
    if (redirectTo) {
      router.replace(redirectTo);
    } else {
      router.replace('/login');
    }
    return fallback || null;
  }

  // 计算实际允许的角色
  const effectiveAllowedRoles = allowTeacherAccess
    ? [...(allowedRoles || []), ...TEACHER_ACCESS_ROLES]
    : allowedRoles || [];

  // 检查权限
  const hasPermission = effectiveAllowedRoles.length > 0
    ? hasAnyRole(effectiveAllowedRoles)
    : true;

  if (!hasPermission) {
    return fallback || null;
  }

  return <>{children}</>;
}

/**
 * 预设的角色守卫
 */

// 平台管理员守卫
export function PlatformAdminGuard({ children, ...props }: Omit<RoleGuardProps, 'allowedRoles'>) {
  return (
    <RoleGuard allowedRoles={['platform_admin']} {...props}>
      {children}
    </RoleGuard>
  );
}

// 学校管理员守卫
export function TenantAdminGuard({ children, ...props }: Omit<RoleGuardProps, 'allowedRoles'>) {
  return (
    <RoleGuard allowedRoles={['platform_admin', 'tenant_admin']} {...props}>
      {children}
    </RoleGuard>
  );
}

// 教师守卫（包括所有管理员角色）
export function TeacherGuard({ children, ...props }: Omit<RoleGuardProps, 'allowedRoles' | 'allowTeacherAccess'>) {
  return (
    <RoleGuard allowedRoles={['teacher']} allowTeacherAccess={true} {...props}>
      {children}
    </RoleGuard>
  );
}

// 学生守卫
export function StudentGuard({ children, ...props }: Omit<RoleGuardProps, 'allowedRoles'>) {
  return (
    <RoleGuard allowedRoles={['student']} allowTeacherAccess={false} {...props}>
      {children}
    </RoleGuard>
  );
}

export default RoleGuard;
