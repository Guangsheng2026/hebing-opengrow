/**
 * 错误报告列表 API
 * 
 * GET /api/errors - 获取错误报告列表（管理员）
 */

import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@/lib/logger';
import { getSupabaseClient } from '@/storage/database';
import { verifyToken } from '@/lib/auth/auth-utils';

const log = createLogger('ErrorReportsAPI');

/**
 * 获取错误报告列表
 */
export async function GET(request: NextRequest) {
  try {
    // 验证管理员权限
    const token = request.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const tokenResult = verifyToken(token);
    if (!tokenResult.valid || !tokenResult.payload) {
      return NextResponse.json({ error: '无效的 token' }, { status: 401 });
    }

    const userRoles = tokenResult.payload.roles || [];
    const userTenantId = tokenResult.payload.tenantId;
    
    // 只有平台管理员可以查看所有错误
    const isPlatformAdmin = userRoles.includes('platform_admin');

    const searchParams = request.nextUrl.searchParams;
    const category = searchParams.get('category');
    const severity = searchParams.get('severity');
    const status = searchParams.get('status');
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '20');

    const client = getSupabaseClient();

    // 构建查询
    let query = client
      .from('error_reports')
      .select('*', { count: 'exact' });

    // 平台管理员可以看到所有错误，其他用户只能看自己的
    if (!isPlatformAdmin && userTenantId) {
      query = query.eq('tenant_id', userTenantId);
    }

    // 筛选条件
    if (category) {
      query = query.eq('category', category);
    }
    if (severity) {
      query = query.eq('severity', severity);
    }
    if (status) {
      query = query.eq('status', status);
    }

    // 分页
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to).order('created_at', { ascending: false });

    const { data, error, count } = await query;

    if (error) {
      log.error('[ErrorReports] Failed to fetch reports:', error);
      return NextResponse.json({ error: '获取失败' }, { status: 500 });
    }

    // 统计各类型错误数量
    const { data: stats } = await client
      .from('error_reports')
      .select('category, severity, status')
      .limit(1000);

    const categoryStats = stats?.reduce((acc, item) => {
      acc[item.category] = (acc[item.category] || 0) + 1;
      return acc;
    }, {} as Record<string, number>) || {};

    const severityStats = stats?.reduce((acc, item) => {
      acc[item.severity] = (acc[item.severity] || 0) + 1;
      return acc;
    }, {} as Record<string, number>) || {};

    const statusStats = stats?.reduce((acc, item) => {
      acc[item.status] = (acc[item.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>) || {};

    return NextResponse.json({
      reports: data,
      pagination: {
        page,
        pageSize,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / pageSize),
      },
      stats: {
        byCategory: categoryStats,
        bySeverity: severityStats,
        byStatus: statusStats,
      },
    });

  } catch (error) {
    log.error('[ErrorReports] Error:', error);
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}
