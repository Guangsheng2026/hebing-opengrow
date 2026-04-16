import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserIdFromRequest } from '@/lib/auth/auth-utils';
import { getOpenMicService } from '@/lib/modules/open-mic';
import { createLogger } from '@/lib/logger';
import type { CreateOpenMicRequest } from '@/lib/modules/open-mic/types';

const log = createLogger('OpenMicSessionsAPI');

/**
 * GET /api/open-mic/sessions
 * 获取开放麦会话列表
 */
export async function GET(request: NextRequest) {
  console.log('[GET /api/open-mic/sessions] Starting...');
  
  try {
    // Debug: 打印请求头
    const authHeader = request.headers.get('Authorization');
    console.log('[GET /api/open-mic/sessions] Auth header:', authHeader ? `${authHeader.substring(0, 30)}...` : 'null');
    
    const userId = await getCurrentUserIdFromRequest(request);
    console.log('[GET /api/open-mic/sessions] User ID:', userId);
    
    if (!userId) {
      return NextResponse.json(
        { 
          success: false, 
          error: '未登录',
          debug: {
            hasAuthHeader: !!authHeader,
            authHeaderPrefix: authHeader?.substring(0, 20),
          }
        },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') as any;

    const service = getOpenMicService();
    const sessions = await service.listSessions(userId, status);

    return NextResponse.json({
      success: true,
      sessions,
    });
  } catch (error) {
    log.error('Get open mic sessions failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : '获取会话列表失败',
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/open-mic/sessions
 * 创建开放麦会话
 */
export async function POST(request: NextRequest) {
  try {
    const userId = await getCurrentUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json(
        { success: false, error: '未登录' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { title, description, topic, settings }: CreateOpenMicRequest = body;

    if (!title || !topic) {
      return NextResponse.json(
        { success: false, error: '缺少必要参数：title, topic' },
        { status: 400 }
      );
    }

    const service = getOpenMicService();
    const session = await service.createSession(
      { title, description, topic, settings },
      userId,
      'student' // 默认为学生角色
    );

    return NextResponse.json({
      success: true,
      session,
    });
  } catch (error) {
    log.error('Create open mic session failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : '创建会话失败',
      },
      { status: 500 }
    );
  }
}
