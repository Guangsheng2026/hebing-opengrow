/**
 * 获取教师班级列表 API
 * 用于教学资源/实训发布时选择目标班级
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getClassService } from '@/lib/modules/class';

export async function GET(request: NextRequest) {
  try {
    console.log('[my-classes] 开始处理请求');
    
    const auth = await getAuthFromRequest(request);
    console.log('[my-classes] 认证结果:', { 
      success: auth.success, 
      userId: auth.success ? auth.userId : null,
      error: auth.success ? null : (auth as any).error 
    });
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const service = getClassService();
    
    // 获取教师名下的班级列表
    const classes = await service.getTeacherClasses(auth.userId);
    console.log('[my-classes] 查询到班级数量:', classes.length);

    return NextResponse.json({ 
      success: true, 
      classes: classes.map(c => ({
        id: c.id,
        name: c.name,
        semester: c.semester,
        academic_year: c.academic_year,
        student_count: c.student_count,
        my_role: c.my_role,
        status: c.status,
      }))
    });
  } catch (error) {
    console.error('[my-classes] 获取教师班级列表失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}
