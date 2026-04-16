import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

/**
 * DELETE /api/textbooks/[id]/delete
 * 
 * 删除教材（仅创建者可删除）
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

    // 查询教材，确认创建者
    const { data: textbook, error: queryError } = await client
      .from('textbooks')
      .select('author_id')
      .eq('id', id)
      .single();

    if (queryError || !textbook) {
      return NextResponse.json({ error: '教材不存在' }, { status: 404 });
    }

    // 验证权限：只有创建者可删除
    if (textbook.author_id !== userId) {
      return NextResponse.json({ error: '无权删除此教材' }, { status: 403 });
    }

    // 删除教材（级联删除相关数据由数据库外键处理）
    const { error: deleteError } = await client
      .from('textbooks')
      .delete()
      .eq('id', id);

    if (deleteError) {
      console.error('删除教材失败:', deleteError);
      return NextResponse.json({ error: '删除失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: '删除成功' });
  } catch (error) {
    console.error('删除教材失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
