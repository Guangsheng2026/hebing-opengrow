import { NextRequest, NextResponse } from 'next/server';
import { userService } from '@/lib/services/user-service';
import { getSupabaseClient } from '@/storage/database';
import { ACCESS_TOKEN_EXPIRY, REFRESH_TOKEN_EXPIRY } from '@/lib/auth/auth-utils';

/**
 * POST /api/auth/login - 用户登录
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, phone, password, tenantId } = body;

    // 参数验证
    if (!email && !phone) {
      return NextResponse.json({ error: '请输入邮箱或手机号' }, { status: 400 });
    }

    if (!password) {
      return NextResponse.json({ error: '请输入密码' }, { status: 400 });
    }

    // 获取设备信息
    const userAgent = request.headers.get('user-agent') || '';
    const ip = request.headers.get('x-forwarded-for') || 
                request.headers.get('x-real-ip') || 
                'unknown';

    // 登录
    const result = await userService.login({
      email: email?.trim(),
      phone: phone?.trim(),
      password,
      tenantId,
      deviceInfo: {
        userAgent,
        ip,
      },
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 401 });
    }

    // 从 token 中解析 roles（因为 login 方法已经把 roles 放进 token 了）
    // 或者直接从 result 获取
    const roles = (result as any).roles || [];

    // 获取 legacy_user_id（旧版用户 ID，用于查询教材等数据）
    const userWithLegacy = result.user as any;
    let legacyUserId = userWithLegacy?.legacy_user_id;
    
    // 如果没有 legacy_user_id，尝试通过 nickname 查找
    if (!legacyUserId && result.user?.nickname) {
      const client = getSupabaseClient();
      const { data: legacyUser } = await client
        .from('users')
        .select('id')
        .eq('nickname', result.user.nickname)
        .maybeSingle();
      legacyUserId = legacyUser?.id;
    }

    // 创建响应对象
    // 注意：不再返回 accessToken 和 refreshToken 给前端存储
    // 所有认证信息通过 HttpOnly cookies 自动发送
    const response = NextResponse.json({
      success: true,
      message: '登录成功',
      user: {
        id: result.user?.id,
        nickname: result.user?.nickname,
        email: result.user?.email,
        phone: result.user?.phone,
        avatar: result.user?.avatar,
        realName: result.user?.real_name,
        tenantId: result.user?.tenant_id,
        userType: result.user?.user_type,
        status: result.user?.status,
        roles, // 添加角色信息
        legacyUserId, // 添加旧版用户 ID
      },
      // 同时返回 token，前端可以存储到 localStorage
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });

    // 设置 HttpOnly cookies
    // 根据环境自动判断是否需要 Secure 标志
    const isProduction = process.env.COZE_PROJECT_ENV === 'PROD';
    const useSecure = isProduction; // 生产环境需要 Secure
    
    // 获取域名，设置 Cookie 域名以支持跨子域名访问
    const host = request.headers.get('host') || '';
    const cookieDomain = host.replace(/:\d+$/, ''); // 移除端口号
    // 对于 .coze.site 域名，设置为顶级域名以支持子域名
    const setCookieDomain = cookieDomain.includes('.coze.') 
      ? '.coze.site' 
      : cookieDomain;
    
    console.log('[Login API] Setting cookies', { 
      isProduction, 
      useSecure, 
      cookieDomain,
      setCookieDomain 
    });
    
    // 设置 access token cookie
    response.cookies.set('accessToken', result.accessToken!, {
      httpOnly: true,
      secure: useSecure,
      sameSite: 'lax',
      maxAge: ACCESS_TOKEN_EXPIRY / 1000,
      path: '/',
      domain: setCookieDomain,
    });

    // 设置 refresh token cookie
    response.cookies.set('refreshToken', result.refreshToken!, {
      httpOnly: true,
      secure: useSecure,
      sameSite: 'lax',
      maxAge: REFRESH_TOKEN_EXPIRY / 1000,
      path: '/',
      domain: setCookieDomain,
    });

    // 设置用户信息 cookie
    const userInfo = {
      id: result.user?.id,
      nickname: result.user?.nickname,
      email: result.user?.email,
      tenantId: result.user?.tenant_id,
      userType: result.user?.user_type,
      roles,
    };
    response.cookies.set('user', JSON.stringify(userInfo), {
      httpOnly: false,
      secure: useSecure,
      sameSite: 'lax',
      maxAge: ACCESS_TOKEN_EXPIRY / 1000,
      path: '/',
      domain: setCookieDomain,
    });

    console.log('[Login API] Cookies set successfully');
    return response;
  } catch (error) {
    console.error('登录错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '登录失败' },
      { status: 500 }
    );
  }
}
