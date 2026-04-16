/**
 * SSE 实时推送 API
 * 
 * GET /api/notifications/stream
 * 
 * 用于接收实时通知推送
 */

import { getSSEManager } from '@/lib/modules/notification/sse-service';
import { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get('userId');

  if (!userId) {
    return new Response(JSON.stringify({ error: '缺少 userId 参数' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const sseManager = getSSEManager();
  const { clientId, stream } = sseManager.addClient(userId);

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no', // 禁用 Nginx 缓冲
    },
  });
}
