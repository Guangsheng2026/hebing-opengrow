/**
 * 作业提交 API
 * 
 * GET: 获取提交列表
 * POST: 提交作业
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAssignmentService } from '@/lib/modules/assignment';
import { emitEvent } from '@/lib/infrastructure';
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

    const { id } = await params;
    const { searchParams } = new URL(request.url);
    
    const query = {
      assignmentId: id,
      studentId: searchParams.get('studentId') || undefined,
      status: searchParams.get('status') as any || undefined,
      page: parseInt(searchParams.get('page') || '1'),
      pageSize: parseInt(searchParams.get('pageSize') || '20'),
    };

    const service = getAssignmentService();
    const result = await service.getSubmissions(query);

    return NextResponse.json(result);
  } catch (error) {
    console.error('获取提交列表失败:', error);
    return NextResponse.json(
      { error: '获取提交列表失败' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id } = await params;
    const body = await request.json();
    const { answers, timeSpent } = body;

    if (!answers?.length) {
      return NextResponse.json(
        { error: '缺少答案' },
        { status: 400 }
      );
    }

    const service = getAssignmentService();
    const submission = await service.submitAssignment(
      {
        assignmentId: id,
        studentId: auth.userId,
        answers,
        timeSpent,
      },
      auth.tenantId
    );

    // 发布提交事件
    emitEvent({
      type: 'assignment.submitted',
      payload: {
        submissionId: submission.id,
        assignmentId: id,
        studentId: auth.userId,
        score: submission.score,
        submittedAt: submission.submittedAt || new Date().toISOString(),
      },
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json(submission, { status: 201 });
  } catch (error) {
    console.error('提交作业失败:', error);
    return NextResponse.json(
      { error: '提交作业失败' },
      { status: 500 }
    );
  }
}
