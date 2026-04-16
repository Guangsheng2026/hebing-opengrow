import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

// POST /api/textbooks/access-code - 更新教材码
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, access_code } = body;

    if (!id || !access_code) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 更新教材状态和教材码
    const { data, error } = await client
      .from('textbooks')
      .update({
        status: 'published',
        access_code: access_code,
        published_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ textbook: data });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}
