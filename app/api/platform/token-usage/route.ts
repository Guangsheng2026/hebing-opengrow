/**
 * 平台管理 - Token 使用统计 API
 * 
 * GET: 获取 Token 使用统计和日志
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getTokenUsageService } from '@/lib/ai-management/model-management-service';

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 平台管理员和租户管理员都可以查看
    const allowedTypes = ['platform_admin', 'tenant_admin'];
    if (!allowedTypes.includes(auth.userType || '')) {
      return NextResponse.json({ error: '无权限访问' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    
    // 如果是租户管理员，只能查看自己租户的数据
    const tenantId = auth.userType === 'tenant_admin' 
      ? auth.tenantId 
      : searchParams.get('tenantId') || undefined;

    const query = {
      tenantId,
      userId: searchParams.get('userId') || undefined,
      modelId: searchParams.get('modelId') || undefined,
      callType: searchParams.get('callType') || undefined,
      startDate: searchParams.get('startDate') || undefined,
      endDate: searchParams.get('endDate') || undefined,
      page: parseInt(searchParams.get('page') || '1'),
      pageSize: parseInt(searchParams.get('pageSize') || '20'),
    };

    const service = getTokenUsageService();

    // 判断是获取日志列表还是统计汇总
    const mode = searchParams.get('mode') || 'logs';
    
    if (mode === 'summary') {
      const summary = await service.getUsageSummary(query);
      return NextResponse.json({
        success: true,
        data: summary,
      });
    } else {
      const result = await service.queryUsageLogs(query);
      return NextResponse.json({
        success: true,
        data: result.data,
        total: result.total,
        page: query.page,
        pageSize: query.pageSize,
        hasMore: result.total > query.page * query.pageSize,
      });
    }
  } catch (error) {
    console.error('获取 Token 使用统计失败:', error);
    return NextResponse.json(
      { error: '获取 Token 使用统计失败' },
      { status: 500 }
    );
  }
}
