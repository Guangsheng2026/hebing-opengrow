/**
 * 单个培养目标 API
 * PUT /api/majors/[id]/goals/[goalId] - 更新培养目标
 * DELETE /api/majors/[id]/goals/[goalId] - 删除培养目标
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

interface RouteParams {
  params: Promise<{ id: string; goalId: string }>;
}

// PUT /api/majors/[id]/goals/[goalId] - 更新培养目标
export async function PUT(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { id: majorId, goalId } = await params;
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const client = getSupabaseClient();

    // 验证专业归属
    const { data: major, error: majorError } = await client
      .from('majors')
      .select('id, tenant_id')
      .eq('id', majorId)
      .single();

    if (majorError || !major) {
      return NextResponse.json({ error: '专业不存在' }, { status: 404 });
    }
    
    if (auth.userType !== 'platform_admin' && major.tenant_id !== auth.tenantId) {
      return NextResponse.json({ error: '无权访问' }, { status: 403 });
    }

    const body = await request.json();
    const { content } = body;

    if (!content || !content.trim()) {
      return NextResponse.json({ error: '内容不能为空' }, { status: 400 });
    }

    // 更新培养目标
    const { data: updated, error: updateError } = await client
      .from('training_goals')
      .update({ content: content.trim() })
      .eq('id', goalId)
      .eq('major_id', majorId)
      .select()
      .single();

    if (updateError) {
      console.error('更新培养目标失败:', updateError);
      return NextResponse.json({ error: '更新失败' }, { status: 500 });
    }

    if (!updated) {
      return NextResponse.json({ error: '培养目标不存在' }, { status: 404 });
    }

    return NextResponse.json({ goal: updated });
  } catch (error) {
    console.error('更新培养目标失败:', error);
    return NextResponse.json({ error: '更新失败' }, { status: 500 });
  }
}

// DELETE /api/majors/[id]/goals/[goalId] - 删除培养目标
export async function DELETE(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { id: majorId, goalId } = await params;
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const client = getSupabaseClient();

    // 验证专业归属
    const { data: major, error: majorError } = await client
      .from('majors')
      .select('id, tenant_id')
      .eq('id', majorId)
      .single();

    if (majorError || !major) {
      return NextResponse.json({ error: '专业不存在' }, { status: 404 });
    }
    
    if (auth.userType !== 'platform_admin' && major.tenant_id !== auth.tenantId) {
      return NextResponse.json({ error: '无权访问' }, { status: 403 });
    }

    // 先删除相关的映射
    await client
      .from('goal_gr_mappings')
      .delete()
      .eq('goal_id', goalId);

    // 删除培养目标
    const { error: deleteError } = await client
      .from('training_goals')
      .delete()
      .eq('id', goalId)
      .eq('major_id', majorId);

    if (deleteError) {
      console.error('删除培养目标失败:', deleteError);
      return NextResponse.json({ error: '删除失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: '删除成功' });
  } catch (error) {
    console.error('删除培养目标失败:', error);
    return NextResponse.json({ error: '删除失败' }, { status: 500 });
  }
}
