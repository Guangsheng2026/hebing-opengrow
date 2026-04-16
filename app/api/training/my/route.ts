import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

/**
 * GET /api/training/my
 * 
 * 获取当前用户创建的实训列表
 */
export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '20');
    const status = searchParams.get('status'); // published, draft, all

    // 获取认证
    const auth = await getAuthFromRequest(req);
    if (!auth.success) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }

    const userId = auth.userId;
    const client = getSupabaseClient();

    let query = client
      .from('training_scenarios')
      .select(`
        id,
        title,
        description,
        difficulty,
        status,
        created_at,
        updated_at,
        author_id,
        config
      `, { count: 'exact' })
      .eq('author_id', userId)
      .order('created_at', { ascending: false });

    // 状态筛选
    if (status && status !== 'all') {
      query = query.eq('status', status);
    }

    // 分页
    const offset = (page - 1) * pageSize;
    query = query.range(offset, offset + pageSize - 1);

    const { data: scenarios, error, count } = await query;

    if (error) {
      console.error('查询我的实训失败:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      data: scenarios || [],
      pagination: {
        page,
        pageSize,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / pageSize),
      },
    });
  } catch (error) {
    console.error('获取我的实训失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
