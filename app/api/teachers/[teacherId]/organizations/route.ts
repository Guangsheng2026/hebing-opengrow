/**
 * 老师组织关系管理 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { generateUUID } from '@/lib/core';
import { getSupabaseClient } from '@/storage/database';

const supabase = getSupabaseClient();

/**
 * GET /api/teachers/:teacherId/organizations - 获取老师的组织关系列表
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ teacherId: string }> }
) {
  try {
    const { teacherId } = await params;
    const { searchParams } = new URL(request.url);
    const roleType = searchParams.get('roleType');

    let query = supabase
      .from('teacher_organization_relations')
      .select(`
        id,
        teacher_id,
        organization_id,
        role_type,
        is_primary,
        metadata,
        created_at,
        updated_at,
        organizations (
          name,
          type,
          code
        )
      `)
      .eq('teacher_id', teacherId);

    if (roleType) {
      query = query.eq('role_type', roleType);
    }

    query = query.order('is_primary', { ascending: false });

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    return NextResponse.json({
      success: true,
      data: data?.map((row: any) => ({
        id: row.id,
        teacherId: row.teacher_id,
        organizationId: row.organization_id,
        roleType: row.role_type,
        isPrimary: row.is_primary,
        metadata: row.metadata,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        organizationName: row.organizations?.name,
        organizationType: row.organizations?.type,
        organizationCode: row.organizations?.code,
      })) || [],
    });
  } catch (error) {
    console.error('获取老师组织关系列表失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取老师组织关系列表失败' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/teachers/:teacherId/organizations - 添加老师到组织
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ teacherId: string }> }
) {
  try {
    const { teacherId } = await params;
    const body = await request.json();

    const { organizationId, roleType, isPrimary = false } = body;

    if (!organizationId || !roleType) {
      return NextResponse.json(
        { error: '缺少必要参数：organizationId 和 roleType' },
        { status: 400 }
      );
    }

    // 验证角色类型
    const validRoles = ['major_admin', 'college_admin', 'department_head', 'dean'];
    if (!validRoles.includes(roleType)) {
      return NextResponse.json(
        { error: `无效的 roleType，必须是: ${validRoles.join(', ')}` },
        { status: 400 }
      );
    }

    // 检查组织是否存在
    const { data: orgData, error: orgError } = await supabase
      .from('organizations')
      .select('id, name, type')
      .eq('id', organizationId)
      .single();

    if (orgError || !orgData) {
      return NextResponse.json({ error: '组织不存在' }, { status: 404 });
    }

    // 检查是否已存在相同的关系
    const { data: existingData } = await supabase
      .from('teacher_organization_relations')
      .select('id')
      .eq('teacher_id', teacherId)
      .eq('organization_id', organizationId)
      .eq('role_type', roleType);

    if (existingData && existingData.length > 0) {
      return NextResponse.json(
        { error: '该老师已在组织中担任此角色' },
        { status: 400 }
      );
    }

    // 如果设置了 is_primary，将该老师的其他同类型角色设置为非主要
    if (isPrimary) {
      await supabase
        .from('teacher_organization_relations')
        .update({ is_primary: false })
        .eq('teacher_id', teacherId)
        .eq('role_type', roleType);
    }

    // 插入新记录
    const id = generateUUID();
    const { data: insertData, error: insertError } = await supabase
      .from('teacher_organization_relations')
      .insert({
        id,
        teacher_id: teacherId,
        organization_id: organizationId,
        role_type: roleType,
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
      message: '老师添加到组织成功',
      data: {
        ...insertData,
        organizationName: orgData.name,
        organizationType: orgData.type,
      },
    });
  } catch (error) {
    console.error('添加老师到组织失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '添加老师到组织失败' },
      { status: 500 }
    );
  }
}
