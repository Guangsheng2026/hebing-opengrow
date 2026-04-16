import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

/**
 * DELETE /api/classroom/[id]/delete
 * 
 * 删除互动课堂（仅创建者可删除）
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const userId = req.headers.get('x-user-id');
    
    if (!userId) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }

    const client = getSupabaseClient();

    // 查询课堂，确认创建者
    const { data: classroom, error: queryError } = await client
      .from('classrooms')
      .select('created_by')
      .eq('id', id)
      .single();

    if (queryError || !classroom) {
      return NextResponse.json({ error: '课堂不存在' }, { status: 404 });
    }

    // 验证权限：只有创建者可删除
    if (classroom.created_by !== userId) {
      return NextResponse.json({ error: '无权删除此课堂' }, { status: 403 });
    }

    // 删除课堂
    const { error: deleteError } = await client
      .from('classrooms')
      .delete()
      .eq('id', id);

    if (deleteError) {
      console.error('删除课堂失败:', deleteError);
      return NextResponse.json({ error: '删除失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: '删除成功' });
  } catch (error) {
    console.error('删除课堂失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
