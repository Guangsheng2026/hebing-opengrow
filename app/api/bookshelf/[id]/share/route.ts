/**
 * 书籍共享 API
 * PUT /api/bookshelf/[id]/share - 设置书籍共享状态
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * 设置书籍共享状态
 * 只有教师角色可以共享书籍
 */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: bookId } = await params;
    const auth = await getAuthFromRequest(request);

    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 只有教师角色可以共享书籍
    const isTeacher = ['teacher', 'major_admin', 'college_admin', 'tenant_admin', 'platform_admin'].includes(auth.role || '');
    if (!isTeacher) {
      return NextResponse.json({ error: '只有教师可以共享书籍' }, { status: 403 });
    }

    const body = await request.json();
    const { isShared } = body;

    if (typeof isShared !== 'boolean') {
      return NextResponse.json({ error: '缺少共享状态参数' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 检查书籍是否属于当前用户
    const { data: book, error: bookError } = await client
      .from('user_bookshelf')
      .select('id, user_id, tenant_id')
      .eq('id', bookId)
      .single();

    if (bookError || !book) {
      return NextResponse.json({ error: '书籍不存在' }, { status: 404 });
    }

    if (book.user_id !== auth.userId) {
      return NextResponse.json({ error: '只能共享自己的书籍' }, { status: 403 });
    }

    // 更新共享状态
    const { error: updateError } = await client
      .from('user_bookshelf')
      .update({
        is_shared: isShared,
        shared_at: isShared ? new Date().toISOString() : null,
        tenant_id: auth.tenantId,  // 确保租户ID正确
      })
      .eq('id', bookId);

    if (updateError) {
      console.error('[书籍共享] 更新失败:', updateError);
      return NextResponse.json({ error: '更新失败' }, { status: 500 });
    }

    console.log(`[书籍共享] 书籍 ${bookId} ${isShared ? '已共享' : '已取消共享'}`);

    return NextResponse.json({
      success: true,
      message: isShared ? '书籍已共享给同校教师' : '已取消共享',
    });
  } catch (error) {
    console.error('[书籍共享] 操作失败:', error);
    return NextResponse.json({ error: '操作失败' }, { status: 500 });
  }
}
