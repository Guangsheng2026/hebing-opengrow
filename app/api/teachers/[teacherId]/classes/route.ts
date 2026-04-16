/**
 * 老师班级关系管理 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { generateUUID } from '@/lib/core';
import { getSupabaseClient } from '@/storage/database';

const supabase = getSupabaseClient();

/**
 * GET /api/teachers/:teacherId/classes - 获取老师的班级列表
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ teacherId: string }> }
) {
  try {
    const { teacherId } = await params;
    const { searchParams } = new URL(request.url);
    const roleType = searchParams.get('roleType');
    const semester = searchParams.get('semester');

    let query = supabase
      .from('teacher_class_relations')
      .select(`
        id,
        teacher_id,
        class_id,
        role_type,
        course_id,
        semester,
        start_date,
        end_date,
        is_primary,
        metadata,
        created_at,
        updated_at,
        organizations!class_id (
          name,
          code,
          parent_id
        ),
        organizations!parent_id (
          name
        )
      `)
      .eq('teacher_id', teacherId);

    if (roleType) {
      query = query.eq('role_type', roleType);
    }

    if (semester) {
      query = query.eq('semester', semester);
    }

    query = query.order('semester', { ascending: false });

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    return NextResponse.json({
      success: true,
      data: data?.map((row: any) => ({
        id: row.id,
        teacherId: row.teacher_id,
        classId: row.class_id,
        roleType: row.role_type,
        courseId: row.course_id,
        semester: row.semester,
        startDate: row.start_date,
        endDate: row.end_date,
        isPrimary: row.is_primary,
        metadata: row.metadata,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        className: row.organizations?.name,
        classCode: row.organizations?.code,
        organizationName: row.organizations?.parent?.name,
      })) || [],
    });
  } catch (error) {
    console.error('获取老师班级列表失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取老师班级列表失败' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/teachers/:teacherId/classes - 添加老师到班级
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ teacherId: string }> }
) {
  try {
    const { teacherId } = await params;
    const body = await request.json();

    const { classId, roleType, courseId, semester, startDate, endDate, isPrimary = false } = body;

    if (!classId || !roleType) {
      return NextResponse.json(
        { error: '缺少必要参数：classId 和 roleType' },
        { status: 400 }
      );
    }

    // 验证角色类型
    const validRoles = ['head_teacher', 'subject_teacher', 'counselor', 'assistant'];
    if (!validRoles.includes(roleType)) {
      return NextResponse.json(
        { error: `无效的 roleType，必须是: ${validRoles.join(', ')}` },
        { status: 400 }
      );
    }

    // 检查班级是否存在
    const { data: classData, error: classError } = await supabase
      .from('organizations')
      .select('id, name')
      .eq('id', classId)
      .eq('type', 'class')
      .single();

    if (classError || !classData) {
      return NextResponse.json({ error: '班级不存在' }, { status: 404 });
    }

    // 如果设置了 is_primary，将该老师在该班级的其他角色设置为非主要
    if (isPrimary) {
      await supabase
        .from('teacher_class_relations')
        .update({ is_primary: false })
        .eq('teacher_id', teacherId)
        .eq('class_id', classId);
    }

    // 插入新记录
    const id = generateUUID();
    const { data: insertData, error: insertError } = await supabase
      .from('teacher_class_relations')
      .insert({
        id,
        teacher_id: teacherId,
        class_id: classId,
        role_type: roleType,
        course_id: courseId || null,
        semester: semester || null,
        start_date: startDate || null,
        end_date: endDate || null,
        is_primary: isPrimary,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (insertError) {
      throw insertError;
    }

    return NextResponse.json({
      success: true,
      message: '老师添加到班级成功',
      data: insertData,
    });
  } catch (error) {
    console.error('添加老师到班级失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '添加老师到班级失败' },
      { status: 500 }
    );
  }
}
