/**
 * 通过加入码加入班级 API
 * 
 * POST: 教师/学生通过加入码加入班级
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getClassService } from '@/lib/modules/class';

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const { join_code, role } = body;

    if (!join_code) {
      return NextResponse.json({ error: '请输入班级加入码' }, { status: 400 });
    }

    const classService = getClassService();

    // 根据用户类型决定加入方式
    if (auth.userType === 'student') {
      // 学生加入
      const result = await classService.studentJoinByCode(join_code, auth.userId);
      
      return NextResponse.json({
        success: true,
        message: '成功加入班级',
        class_id: result.class_id,
      });
    } else {
      // 教师加入
      const result = await classService.joinByJoinCode(
        join_code, 
        auth.userId, 
        role || 'assistant_teacher'
      );

      return NextResponse.json({
        success: true,
        message: '成功加入班级',
        class_id: result.class_id,
        role: result.role,
      });
    }
  } catch (error) {
    console.error('[Join Class API] 加入班级失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '加入班级失败' },
      { status: 500 }
    );
  }
}
