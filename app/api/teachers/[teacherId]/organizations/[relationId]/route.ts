/**
 * 老师组织关系详情 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

const supabase = getSupabaseClient();

/**
 * PUT /api/teachers/:teacherId/organizations/:relationId - 更新老师组织关系
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ teacherId: string; relationId: string }> }
) {
  try {
    const { teacherId, relationId } = await params;
    const body = await request.json();

    const { roleType, isPrimary } = body;

    // 验证角色类型
    if (roleType) {
      const validRoles = ['major_admin', 'college_admin', 'department_head', 'dean'];
      if (!validRoles.includes(roleType)) {
        return NextResponse.json(
          { error: `无效的 roleType，必须是: ${validRoles.join(', ')}` },
          { status: 400 }
        );
      }
    }

    // 如果设置了 is_primary，将该老师的其他同类型角色设置为非主要
    if (isPrimary) {
      // 首先获取该关系的角色类型
      const { data: relationData } = await supabase
        .from('teacher_organization_relations')
        .select('role_type')
        .eq('id', relationId)
        .eq('teacher_id', teacherId)
        .single();

      if (relationData) {
        await supabase
          .from('teacher_organization_relations')
          .update({ is_primary: false })
          .eq('teacher_id', teacherId)
          .eq('role_type', relationData.role_type)
          .neq('id', relationId);
      }
    }

    // 构建更新数据
    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };
    
    if (roleType !== undefined) {
      updates.role_type = roleType;
    }
    
    if (isPrimary !== undefined) {
      updates.is_primary = isPrimary;
    }

    // 更新记录
    const { data: updateData, error: updateError } = await supabase
      .from('teacher_organization_relations')
      .update(updates)
      .eq('id', relationId)
      .eq('teacher_id', teacherId)
      .select()
      .single();

    if (updateError) {
      throw updateError;
    }

    if (!updateData) {
      return NextResponse.json({ error: '老师组织关系不存在' }, { status: 404 });
    }

    // 获取组织信息
    const { data: orgData } = await supabase
      .from('organizations')
      .select('name, type')
      .eq('id', updateData.organization_id)
      .single();

    return NextResponse.json({
      success: true,
      message: '老师组织关系更新成功',
      data: {
        ...updateData,
        organizationName: orgData?.name,
        organizationType: orgData?.type,
      },
    });
  } catch (error) {
    console.error('更新老师组织关系失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '更新老师组织关系失败' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/teachers/:teacherId/organizations/:relationId - 删除老师组织关系
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ teacherId: string; relationId: string }> }
) {
  try {
    const { teacherId, relationId } = await params;

    // 删除记录
    const { data: deleteData, error: deleteError } = await supabase
      .from('teacher_organization_relations')
      .delete()
      .eq('id', relationId)
      .eq('teacher_id', teacherId)
      .select()
      .single();

    if (deleteError) {
      throw deleteError;
    }

    if (!deleteData) {
      return NextResponse.json({ error: '老师组织关系不存在' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: '老师组织关系已删除',
      data: deleteData,
    });
  } catch (error) {
    console.error('删除老师组织关系失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '删除老师组织关系失败' },
      { status: 500 }
    );
  }
}
