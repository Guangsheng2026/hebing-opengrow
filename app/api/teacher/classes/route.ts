/**
 * 教师班级管理 API
 * 
 * GET: 获取教师可访问的班级列表
 * POST: 创建新班级
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getClassService } from '@/lib/modules/class';

export async function GET(request: NextRequest) {
  try {
    console.log('[Teacher Classes API] 开始获取班级列表');
    
    // 调试：检查 cookie 和 header
    const accessToken = request.cookies.get('accessToken')?.value;
    const authHeader = request.headers.get('authorization');
    console.log('[Teacher Classes API] Cookie accessToken:', accessToken ? '存在' : '不存在');
    console.log('[Teacher Classes API] Auth header:', authHeader ? '存在' : '不存在');
    
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      console.log('[Teacher Classes API] 认证失败:', auth.error);
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    console.log('[Teacher Classes API] 认证结果:', { 
      success: auth.success, 
      userId: auth.userId, 
      userType: auth.userType,
      tenantId: auth.tenantId 
    });

    // 检查是否是教师角色
    const allowedTypes = ['teacher', 'platform_admin', 'tenant_admin', 'college_admin', 'major_admin'];
    if (!allowedTypes.includes(auth.userType)) {
      console.log('[Teacher Classes API] 角色不允许:', auth.userType);
      return NextResponse.json({ error: '只有教师可以访问班级列表' }, { status: 403 });
    }

    console.log('[Teacher Classes API] 调用 getTeacherClasses, userId:', auth.userId);
    const classService = getClassService();
    const classes = await classService.getTeacherClasses(auth.userId);
    console.log('[Teacher Classes API] 查询结果:', classes?.length || 0, '个班级');
    console.log('[Teacher Classes API] 班级详情:', JSON.stringify(classes, null, 2));

    return NextResponse.json({
      success: true,
      classes,
    });
  } catch (error) {
    console.error('[Teacher Classes API] 获取班级列表失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取班级列表失败' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    console.log('[Teacher Classes API] 开始创建班级');
    
    const auth = await getAuthFromRequest(request);
    console.log('[Teacher Classes API] 认证结果:', auth);
    
    if (!auth.success) {
      console.log('[Teacher Classes API] 认证失败:', auth.error);
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 检查是否是教师角色
    const allowedTypes = ['teacher', 'platform_admin', 'tenant_admin', 'college_admin', 'major_admin'];
    if (!allowedTypes.includes(auth.userType)) {
      console.log('[Teacher Classes API] 角色不允许:', auth.userType);
      return NextResponse.json({ error: '只有教师可以创建班级' }, { status: 403 });
    }

    const body = await request.json();
    const { name, semester, academic_year, course_id, max_students, schedule, classroom } = body;

    console.log('[Teacher Classes API] 请求参数:', { name, semester, tenantId: auth.tenantId, userId: auth.userId });

    if (!name || !semester) {
      return NextResponse.json({ error: '班级名称和学期不能为空' }, { status: 400 });
    }

    const classService = getClassService();
    const newClass = await classService.createClass(auth.tenantId, auth.userId, {
      name,
      semester,
      academic_year,
      course_id,
      max_students,
      schedule,
      classroom,
    });

    console.log('[Teacher Classes API] 创建成功:', newClass);

    // 返回完整的 ClassCard 格式数据
    const classCard = {
      id: newClass.id,
      name: newClass.name,
      semester: newClass.semester,
      academic_year: newClass.academic_year,
      student_count: newClass.student_count || 0,
      teacher_count: 1, // 创建者是第一个教师
      my_role: 'head_teacher' as const,
      join_code: newClass.join_code,
      status: newClass.status,
      created_at: newClass.created_at,
    };

    return NextResponse.json({
      success: true,
      class: classCard,
      message: '班级创建成功',
    });
  } catch (error) {
    console.error('[Teacher Classes API] 创建班级失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '创建班级失败' },
      { status: 500 }
    );
  }
}
