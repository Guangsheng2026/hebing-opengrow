/**
 * 班级数据分析 API
 * GET: 获取班级学习统计
 */

import { NextRequest, NextResponse } from 'next/server';
import { getClassService } from '@/lib/modules/class';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id: classId } = await params;

    const service = getClassService();
    const statistics = await service.getClassLearningStatistics(classId, auth.userId);

    return NextResponse.json(statistics);
  } catch (error) {
    console.error('获取班级统计失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}
