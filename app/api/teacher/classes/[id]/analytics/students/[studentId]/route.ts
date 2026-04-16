/**
 * 学生学习概览 API
 * GET: 获取学生在班级中的学习数据
 */

import { NextRequest, NextResponse } from 'next/server';
import { getClassService } from '@/lib/modules/class';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

interface RouteParams {
  params: Promise<{ id: string; studentId: string }>;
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

    const { id: classId, studentId } = await params;

    const service = getClassService();
    const overview = await service.getStudentLearningOverview(classId, studentId, auth.userId);

    if (!overview) {
      return NextResponse.json({ error: '学生不存在' }, { status: 404 });
    }

    return NextResponse.json(overview);
  } catch (error) {
    console.error('获取学生数据失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}
