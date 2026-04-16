/**
 * 错误上报接收 API
 * 
 * POST /api/errors/report - 接收错误上报
 */

import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@/lib/logger';
import { getSupabaseClient } from '@/storage/database';

const log = createLogger('ErrorReportAPI');

// 错误类型
interface ErrorReport {
  timestamp: string;
  message: string;
  name: string;
  stack?: string;
  category: string;
  severity: string;
  userId?: string;
  userRole?: string;
  tenantId?: string;
  pageUrl: string;
  userAgent: string;
  metadata?: Record<string, unknown>;
  status?: string;
}

/**
 * 接收错误上报
 */
export async function POST(request: NextRequest) {
  try {
    const report: ErrorReport = await request.json();

    // 基本验证
    if (!report.message || !report.category) {
      return NextResponse.json({ error: '缺少必要字段' }, { status: 400 });
    }

    log.info('[ErrorReport] Received error report:', {
      category: report.category,
      severity: report.severity,
      message: report.message.substring(0, 100),
      userId: report.userId,
      pageUrl: report.pageUrl,
    });

    // 存储到数据库
    const client = getSupabaseClient();
    
    const { data, error } = await client
      .from('error_reports')
      .insert({
        message: report.message.substring(0, 1000),
        name: report.name,
        stack: report.stack?.substring(0, 5000),
        category: report.category,
        severity: report.severity,
        user_id: report.userId,
        user_role: report.userRole,
        tenant_id: report.tenantId,
        page_url: report.pageUrl,
        user_agent: report.userAgent,
        metadata: report.metadata,
        status: 'new',
      })
      .select('id')
      .single();

    if (error) {
      log.error('[ErrorReport] Failed to store error:', error);
      // 即使存储失败，也返回成功（不影响用户体验）
      return NextResponse.json({ success: true, warning: '存储失败' });
    }

    log.info('[ErrorReport] Error stored:', data.id);

    return NextResponse.json({ 
      success: true, 
      reportId: data.id,
    });

  } catch (error) {
    log.error('[ErrorReport] Error processing report:', error);
    return NextResponse.json(
      { error: '处理错误报告失败' },
      { status: 500 }
    );
  }
}
