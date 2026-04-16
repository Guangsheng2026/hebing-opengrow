/**
 * 学生班级 API
 * 
 * GET: 获取学生已加入的班级列表
 * POST: 通过班级码加入班级
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getSupabaseClient } from '@/storage/database';

// 生成唯一 ID
function generateId(prefix: string = ''): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `${prefix}${timestamp}${random}`;
}

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 检查是否是学生角色
    if (auth.userType !== 'student') {
      return NextResponse.json({ error: '只有学生可以访问班级列表' }, { status: 403 });
    }

    // 使用不带 token 的客户端（RLS 策略已设置为 permissive）
    const client = getSupabaseClient();
    const userId = auth.userId;

    // 1. 先获取学生的班级关联记录
    const { data: classStudents, error } = await client
      .from('class_students')
      .select('id, class_id, enrolled_at, status')
      .eq('student_id', userId)
      .eq('status', 'enrolled')
      .order('enrolled_at', { ascending: false });

    if (error) {
      console.error('[Student Classes API] 查询失败:', error);
      return NextResponse.json(
        { error: error.message || '查询失败' },
        { status: 500 }
      );
    }

    if (!classStudents || classStudents.length === 0) {
      return NextResponse.json({
        success: true,
        classes: [],
      });
    }

    // 2. 获取班级详情
    const classIds = classStudents.map((cs: any) => cs.class_id);
    const { data: teachingClasses } = await client
      .from('teaching_classes')
      .select('id, name, semester, academic_year, classroom, join_code, status, student_count')
      .in('id', classIds);

    // 3. 合并数据
    const classMap = new Map((teachingClasses || []).map((tc: any) => [tc.id, tc]));
    const classes = classStudents.map((cs: any) => {
      const tc = classMap.get(cs.class_id);
      return {
        id: tc?.id,
        name: tc?.name,
        semester: tc?.semester,
        academic_year: tc?.academic_year,
        classroom: tc?.classroom,
        join_code: tc?.join_code,
        status: tc?.status,
        enrolled_at: cs.enrolled_at,
        member_status: cs.status,
        student_count: tc?.student_count || 0,
      };
    }).filter((c: any) => c.id);

    return NextResponse.json({
      success: true,
      classes,
    });
  } catch (error) {
    console.error('[Student Classes API] 获取班级列表失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取班级列表失败' },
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

    // 检查是否是学生角色
    if (auth.userType !== 'student') {
      return NextResponse.json({ error: '只有学生可以加入班级' }, { status: 403 });
    }

    const body = await request.json();
    const { join_code } = body;

    if (!join_code) {
      return NextResponse.json({ error: '请输入班级码' }, { status: 400 });
    }

    // 使用不带 token 的客户端
    const client = getSupabaseClient();
    const userId = auth.userId;
    const code = join_code.toUpperCase();

    // 查找班级
    const { data: classData, error: classError } = await client
      .from('teaching_classes')
      .select('id, name, max_students, status, student_count')
      .eq('join_code', code)
      .single();

    if (classError || !classData) {
      return NextResponse.json({ error: '班级码无效' }, { status: 404 });
    }

    if (classData.status !== 'active') {
      return NextResponse.json({ error: '该班级已停用' }, { status: 400 });
    }

    // 检查是否已加入
    const { data: existingMember } = await client
      .from('class_students')
      .select('id, status')
      .eq('class_id', classData.id)
      .eq('student_id', userId)
      .single();

    if (existingMember) {
      if (existingMember.status === 'enrolled') {
        return NextResponse.json({ error: '您已加入该班级' }, { status: 400 });
      } else {
        // 重新激活
        await client
          .from('class_students')
          .update({ status: 'enrolled', enrolled_at: new Date().toISOString() })
          .eq('id', existingMember.id);
      }
    } else {
      // 检查人数限制
      if (classData.max_students && classData.student_count >= classData.max_students) {
        return NextResponse.json({ error: '班级人数已满' }, { status: 400 });
      }

      // 加入班级
      await client
        .from('class_students')
        .insert({
          id: generateId('cs_'),
          class_id: classData.id,
          student_id: userId,
          status: 'enrolled',
          enrolled_at: new Date().toISOString(),
        });
    }

    // 更新班级学生数
    const { count } = await client
      .from('class_students')
      .select('*', { count: 'exact', head: true })
      .eq('class_id', classData.id)
      .eq('status', 'enrolled');

    await client
      .from('teaching_classes')
      .update({ student_count: count || 0 })
      .eq('id', classData.id);

    return NextResponse.json({
      success: true,
      class: {
        id: classData.id,
        name: classData.name,
      },
      message: `成功加入班级「${classData.name}」`,
    });
  } catch (error) {
    console.error('[Student Classes API] 加入班级失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '加入班级失败' },
      { status: 500 }
    );
  }
}
