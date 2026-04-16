/**
 * 作业评分 API
 * 
 * POST: 人工评分
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAssignmentService } from '@/lib/modules/assignment';
import { emitEvent } from '@/lib/infrastructure';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

interface RouteParams {
  params: Promise<{ id: string }>;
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

    // 检查权限（教师或管理员）
    const allowedRoles = ['teacher', 'platform_admin', 'tenant_admin', 'college_admin', 'major_admin'];
    if (!allowedRoles.includes(auth.userType || '')) {
      return NextResponse.json({ error: '无权限评分' }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json();
    const { scores, overallFeedback } = body;

    if (!scores?.length) {
      return NextResponse.json(
        { error: '缺少评分数据' },
        { status: 400 }
      );
    }

    const service = getAssignmentService();
    const submission = await service.gradeSubmission({
      submissionId: id,
      graderId: auth.userId,
      scores,
      overallFeedback,
    });

    if (!submission) {
      return NextResponse.json(
        { error: '提交记录不存在' },
        { status: 404 }
      );
    }

    // 发布评分事件
    emitEvent({
      type: 'assignment.graded',
      payload: {
        submissionId: id,
        assignmentId: submission.assignmentId,
        studentId: submission.studentId,
        score: submission.score ?? 0,
        gradedAt: submission.gradedAt ?? new Date().toISOString(),
        graderId: auth.userId,
      },
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json(submission);
  } catch (error) {
    console.error('评分失败:', error);
    return NextResponse.json(
      { error: '评分失败' },
      { status: 500 }
    );
  }
}
