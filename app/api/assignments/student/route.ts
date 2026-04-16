/**
 * 学生端作业列表 API
 * 
 * GET: 获取学生可见的作业列表（含提交状态）
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getAssignmentService } from '@/lib/modules/assignment';
import type { Submission } from '@/lib/modules/assignment/types';

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status'); // pending, submitted, graded
    const studentId = auth.userId;

    // 获取作业服务
    const service = getAssignmentService();
    
    // 获取学生可见的作业列表
    // 这里简化处理，实际应该根据学生的班级、课程来筛选
    const result = await service.getAssignments({
      status: 'published',
      page: 1,
      pageSize: 100,
    });

    // 获取学生的提交状态
    const assignments = result.data || [];
    
    // 为每个作业获取学生的提交记录
    const assignmentsWithSubmission = await Promise.all(
      assignments.map(async (assignment) => {
        const submission = await service.getSubmission(assignment.id, studentId);
        return {
          ...assignment,
          submission: submission ? {
            id: submission.id,
            status: submission.status,
            score: submission.score,
            totalPoints: submission.totalPoints,
            submittedAt: submission.submittedAt,
          } : undefined,
        };
      })
    );
    
    // 过滤作业状态
    let filteredAssignments = assignmentsWithSubmission;
    if (status === 'pending') {
      filteredAssignments = assignmentsWithSubmission.filter((a: any) => !a.submission || a.submission.status === 'pending');
    } else if (status === 'submitted') {
      filteredAssignments = assignmentsWithSubmission.filter((a: any) => 
        a.submission && ['submitted', 'grading'].includes(a.submission.status)
      );
    } else if (status === 'graded') {
      filteredAssignments = assignmentsWithSubmission.filter((a: any) => 
        a.submission && ['graded', 'returned'].includes(a.submission.status)
      );
    }

    return NextResponse.json({
      success: true,
      data: filteredAssignments,
      total: filteredAssignments.length,
    });
  } catch (error) {
    console.error('获取学生作业列表失败:', error);
    return NextResponse.json(
      { error: '获取作业列表失败' },
      { status: 500 }
    );
  }
}
