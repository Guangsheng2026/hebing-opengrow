import { NextRequest, NextResponse } from 'next/server';

/**
 * POST /api/auth/logout - 登出
 * 清除 HttpOnly cookies
 */
export async function POST(request: NextRequest) {
  try {
    const response = NextResponse.json({ success: true, message: '登出成功' });

    // 获取域名
    const host = request.headers.get('host') || '';
    const cookieDomain = host.replace(/:\d+$/, '');
    const setCookieDomain = cookieDomain.includes('.coze.') 
      ? '.coze.site' 
      : cookieDomain;

    // 清除所有认证相关的 cookies（设置空值并立即过期）
    const clearOptions = {
      httpOnly: true,
      secure: process.env.COZE_PROJECT_ENV === 'PROD',
      sameSite: 'lax' as const,
      path: '/',
      domain: setCookieDomain,
      maxAge: 0,
    };

    response.cookies.set('accessToken', '', clearOptions);
    response.cookies.set('refreshToken', '', clearOptions);
    response.cookies.set('user', '', { ...clearOptions, httpOnly: false });

    return response;
  } catch (error) {
    console.error('登出错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '登出失败' },
      { status: 500 }
    );
  }
}
