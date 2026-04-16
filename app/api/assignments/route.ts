/**
 * 作业列表 API
 * 
 * GET: 获取作业列表
 * POST: 创建作业
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAssignmentService } from '@/lib/modules/assignment';
import { emitEvent } from '@/lib/infrastructure';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { generateUUID } from '@/lib/core';

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const query = {
      courseId: searchParams.get('courseId') || undefined,
      textbookId: searchParams.get('textbookId') || undefined,
      type: searchParams.get('type') as any || undefined,
      status: searchParams.get('status') as any || undefined,
      creatorId: searchParams.get('creatorId') || undefined,
      page: parseInt(searchParams.get('page') || '1'),
      pageSize: parseInt(searchParams.get('pageSize') || '20'),
    };

    const service = getAssignmentService();
    const result = await service.getAssignments(query);

    return NextResponse.json(result);
  } catch (error) {
    console.error('获取作业列表失败:', error);
    return NextResponse.json(
      { error: '获取作业列表失败' },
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

    // 检查权限（教师或管理员）
    const allowedRoles = ['teacher', 'platform_admin', 'tenant_admin', 'college_admin', 'major_admin'];
    if (!allowedRoles.includes(auth.userType || '')) {
      return NextResponse.json({ error: '无权限创建作业' }, { status: 403 });
    }

    const body = await request.json();
    const { title, description, type, courseId, textbookId, chapterId, questions, startTime, endTime, duration, settings } = body;

    if (!title || !type || !questions?.length) {
      return NextResponse.json(
        { error: '缺少必填字段：title, type, questions' },
        { status: 400 }
      );
    }

    const service = getAssignmentService();
    const assignment = await service.createAssignment(
      auth.userId,
      {
        title,
        description,
        type,
        courseId,
        textbookId,
        chapterId,
        questions,
        startTime,
        endTime,
        duration,
        settings,
      },
      auth.tenantId
    );

    // 发布作业创建事件
    emitEvent({
      type: 'assignment.created',
      payload: {
        assignmentId: assignment.id,
        title,
        type: type as 'homework' | 'exam' | 'quiz',
        creatorId: auth.userId,
        courseId,
        tenantId: auth.tenantId,
      },
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json(assignment, { status: 201 });
  } catch (error) {
    console.error('创建作业失败:', error);
    return NextResponse.json(
      { error: '创建作业失败' },
      { status: 500 }
    );
  }
}
