/**
 * 平台管理 - 租户 Token 配额 API
 * 
 * GET: 获取所有租户配额统计
 * POST: 创建或更新租户配额
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getTenantQuotaService } from '@/lib/ai-management/model-management-service';

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 检查权限
    if (auth.userType !== 'platform_admin') {
      return NextResponse.json({ error: '无权限访问' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const year = parseInt(searchParams.get('year') || '') || undefined;

    const service = getTenantQuotaService();
    const stats = await service.getAllTenantStats(year);

    return NextResponse.json({
      success: true,
      data: stats,
      total: stats.length,
    });
  } catch (error) {
    console.error('获取租户配额统计失败:', error);
    return NextResponse.json(
      { error: '获取租户配额统计失败' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    if (auth.userType !== 'platform_admin') {
      return NextResponse.json({ error: '无权限访问' }, { status: 403 });
    }

    const body = await request.json();
    const { tenantId, year, totalQuota, monthlyQuota, alertThreshold, alertEmails, isEnabled, overageAllowed } = body;

    if (!tenantId || !year || !totalQuota) {
      return NextResponse.json(
        { error: '缺少必填字段：tenantId, year, totalQuota' },
        { status: 400 }
      );
    }

    const service = getTenantQuotaService();
    const quota = await service.upsertTenantQuota({
      tenantId,
      year,
      totalQuota,
      monthlyQuota,
      alertThreshold,
      alertEmails,
      isEnabled,
      overageAllowed,
    });

    return NextResponse.json({
      success: true,
      data: quota,
    }, { status: 201 });
  } catch (error) {
    console.error('创建/更新租户配额失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '创建/更新租户配额失败' },
      { status: 500 }
    );
  }
}
