import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

/**
 * DELETE /api/training/[id]/delete
 * 
 * 删除实训（仅创建者可删除）
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    
    // 获取认证
    const auth = await getAuthFromRequest(req);
    if (!auth.success) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }
    const userId = auth.userId;

    const client = getSupabaseClient();

    // 查询实训，确认创建者
    const { data: scenario, error: queryError } = await client
      .from('training_scenarios')
      .select('author_id')
      .eq('id', id)
      .single();

    if (queryError || !scenario) {
      return NextResponse.json({ error: '实训不存在' }, { status: 404 });
    }

    // 验证权限：只有创建者可删除
    if (scenario.author_id !== userId) {
      return NextResponse.json({ error: '无权删除此实训' }, { status: 403 });
    }

    // 删除实训
    const { error: deleteError } = await client
      .from('training_scenarios')
      .delete()
      .eq('id', id);

    if (deleteError) {
      console.error('删除实训失败:', deleteError);
      return NextResponse.json({ error: '删除失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: '删除成功' });
  } catch (error) {
    console.error('删除实训失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
