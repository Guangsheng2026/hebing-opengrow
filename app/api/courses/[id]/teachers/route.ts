/**
 * 课程授权 API
 * GET - 获取课程的授权老师列表
 * POST - 授权老师负责课程
 * DELETE - 取消授权
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

interface RouteParams {
  params: Promise<{ id: string }>;
}

// 获取课程的授权老师列表
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: courseId } = await params;
    const auth = await getAuthFromRequest(request);

    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const client = getSupabaseClient();
    console.log('[课程授权] 获取课程授权列表, courseId:', courseId);

    // 查询课程授权记录
    const { data: teachersData, error } = await client
      .from('course_teachers')
      .select('id, course_id, teacher_id, role, assigned_at')
      .eq('course_id', courseId)
      .order('role', { ascending: false })
      .order('assigned_at', { ascending: false });

    if (error) {
      console.error('[课程授权] 查询失败:', error);
      return NextResponse.json({ error: '查询失败' }, { status: 500 });
    }

    // 如果有授权记录，查询教师信息
    let data: any[] = [];
    if (teachersData && teachersData.length > 0) {
      const teacherIds = Array.from(new Set(teachersData.map(t => t.teacher_id)));
      const { data: teachersInfo } = await client
        .from('user_accounts')
        .select('id, real_name, email, phone')
        .in('id', teacherIds);

      const teacherMap = new Map((teachersInfo || []).map((t: any) => [t.id, t]));

      data = teachersData.map((t: any) => {
        const teacher = teacherMap.get(t.teacher_id);
        return {
          id: t.id,
          course_id: t.course_id,
          teacher_id: t.teacher_id,
          role: t.role,
          assigned_at: t.assigned_at,
          teacher_name: teacher?.real_name || teacher?.email || '未知',
          teacher_email: teacher?.email || '',
          teacher_phone: teacher?.phone || '',
        };
      });
    }

    console.log('[课程授权] 查询成功，数量:', data.length);

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (error) {
    console.error('[课程授权] 获取课程授权列表失败:', error);
    return NextResponse.json(
      { error: '获取授权列表失败' },
      { status: 500 }
    );
  }
}

// 授权老师负责课程
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: courseId } = await params;
    const auth = await getAuthFromRequest(request);

    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 只有专业负责人、学院管理员、学校管理员可以授权
    if (!['major_admin', 'college_admin', 'tenant_admin', 'platform_admin'].includes(auth.role || '')) {
      return NextResponse.json({ error: '无权授权课程' }, { status: 403 });
    }

    const body = await request.json();
    const { teacherId, role = 'teacher' } = body;

    if (!teacherId) {
      return NextResponse.json({ error: '缺少教师ID' }, { status: 400 });
    }

    const client = getSupabaseClient();
    console.log('[课程授权] 授权教师, courseId:', courseId, 'teacherId:', teacherId, 'role:', role);

    // 检查老师是否存在
    const { data: teacherData, error: teacherError } = await client
      .from('user_accounts')
      .select('id, real_name, email')
      .eq('id', teacherId)
      .single();

    if (teacherError) {
      console.error('[课程授权] 教师查询错误:', teacherError);
      return NextResponse.json({ error: '教师不存在' }, { status: 404 });
    }

    if (!teacherData) {
      console.error('[课程授权] 教师数据为空');
      return NextResponse.json({ error: '教师不存在' }, { status: 404 });
    }

    // 检查是否已授权
    const { data: existingData } = await client
      .from('course_teachers')
      .select('id')
      .eq('course_id', courseId)
      .eq('teacher_id', teacherId)
      .maybeSingle();

    if (existingData) {
      // 已授权，更新角色
      const { error: updateError } = await client
        .from('course_teachers')
        .update({ role, assigned_by: auth.userId, assigned_at: new Date().toISOString() })
        .eq('id', existingData.id);

      if (updateError) {
        console.error('[课程授权] 更新角色失败:', updateError);
        return NextResponse.json({ error: '更新角色失败' }, { status: 500 });
      }

      console.log('[课程授权] 更新角色成功');
      return NextResponse.json({
        success: true,
        data: { teacher_name: teacherData.real_name || teacherData.email, role },
        message: '角色更新成功',
      });
    }

    // 插入授权记录
    const { data: insertData, error: insertError } = await client
      .from('course_teachers')
      .insert({
        course_id: courseId,
        teacher_id: teacherId,
        role,
        assigned_by: auth.userId,
        tenant_id: auth.tenantId,
      })
      .select('id, course_id, teacher_id, role, assigned_at')
      .single();

    if (insertError) {
      console.error('[课程授权] 插入失败:', insertError);
      return NextResponse.json({ error: '授权失败' }, { status: 500 });
    }

    console.log('[课程授权] 授权成功:', insertData);

    return NextResponse.json({
      success: true,
      data: {
        ...insertData,
        teacher_name: teacherData.real_name || teacherData.email,
      },
      message: '授权成功',
    });
  } catch (error) {
    console.error('[课程授权] 授权课程失败:', error);
    return NextResponse.json(
      { error: '授权失败' },
      { status: 500 }
    );
  }
}

// 取消授权
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: courseId } = await params;
    const auth = await getAuthFromRequest(request);

    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 只有专业负责人及以上可以取消授权
    if (!['major_admin', 'college_admin', 'tenant_admin', 'platform_admin'].includes(auth.role || '')) {
      return NextResponse.json({ error: '无权取消授权' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const teacherId = searchParams.get('teacherId');

    if (!teacherId) {
      return NextResponse.json({ error: '缺少教师ID' }, { status: 400 });
    }

    const client = getSupabaseClient();
    console.log('[课程授权] 取消授权, courseId:', courseId, 'teacherId:', teacherId);

    const { error } = await client
      .from('course_teachers')
      .delete()
      .eq('course_id', courseId)
      .eq('teacher_id', teacherId);

    if (error) {
      console.error('[课程授权] 取消授权失败:', error);
      return NextResponse.json({ error: '取消授权失败' }, { status: 500 });
    }

    console.log('[课程授权] 取消授权成功');

    return NextResponse.json({
      success: true,
      message: '取消授权成功',
    });
  } catch (error) {
    console.error('[课程授权] 取消授权失败:', error);
    return NextResponse.json(
      { error: '取消授权失败' },
      { status: 500 }
    );
  }
}
