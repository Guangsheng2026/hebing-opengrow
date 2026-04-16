/**
 * 指标点 API
 * GET /api/majors/[id]/indicators - 获取专业的所有指标点
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { indicatorService } from '@/lib/major/services';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: majorId } = await params;
    const auth = await getAuthFromRequest(request);

    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const indicators = await indicatorService.listByMajor(majorId);

    return NextResponse.json({
      success: true,
      indicators: indicators.map((i: any) => ({
        id: i.id,
        code: i.code,
        name: i.name,
        description: i.description,
        grId: i.gr_id || i.grId,
        grCode: i.gr_code,
        grName: i.gr_name,
        orderIndex: i.order_index || i.orderIndex,
      })),
    });
  } catch (error) {
    console.error('获取指标点失败:', error);
    return NextResponse.json(
      { success: false, error: '获取指标点失败' },
      { status: 500 }
    );
  }
}
