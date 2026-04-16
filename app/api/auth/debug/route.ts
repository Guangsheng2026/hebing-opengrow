/**
 * 调试 API - 检查当前认证状态
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth/auth-utils';

export async function GET(request: NextRequest) {
  const debugInfo: any = {
    timestamp: new Date().toISOString(),
  };

  try {
    // 检查 cookies
    const accessToken = request.cookies.get('accessToken')?.value;
    const refreshToken = request.cookies.get('refreshToken')?.value;
    const userCookie = request.cookies.get('user')?.value;

    debugInfo.cookies = {
      accessToken: accessToken ? `存在(${accessToken.length}字符)` : '不存在',
      refreshToken: refreshToken ? `存在(${refreshToken.length}字符)` : '不存在',
      user: userCookie ? '存在' : '不存在',
    };

    // 检查 Authorization header
    const authHeader = request.headers.get('authorization');
    debugInfo.authHeader = authHeader ? `存在: ${authHeader.substring(0, 20)}...` : '不存在';

    // 验证 token
    if (accessToken) {
      const result = verifyToken(accessToken);
      debugInfo.tokenVerification = {
        valid: result.valid,
        error: result.error,
        payload: result.payload ? {
          userId: result.payload.userId,
          tenantId: result.payload.tenantId,
          userType: result.payload.userType,
          iat: result.payload.iat,
          exp: result.payload.exp,
        } : null,
      };
    }

    // 解析 user cookie
    if (userCookie) {
      try {
        debugInfo.userCookieParsed = JSON.parse(userCookie);
      } catch (e) {
        debugInfo.userCookieParsed = '解析失败';
      }
    }

    return NextResponse.json(debugInfo);
  } catch (error) {
    debugInfo.error = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json(debugInfo, { status: 500 });
  }
}
