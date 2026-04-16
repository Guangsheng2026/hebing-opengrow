import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

/**
 * GET /api/training/[id] - 获取实训详情
 * PUT /api/training/[id] - 更新实训
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const client = getSupabaseClient();

    const { data: scenario, error } = await client
      .from('training_scenarios')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !scenario) {
      return NextResponse.json({ error: '实训不存在' }, { status: 404 });
    }

    return NextResponse.json({ data: scenario });
  } catch (error) {
    console.error('获取实训失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const auth = await getAuthFromRequest(req);
    if (!auth.success) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }

    const body = await req.json();
    const client = getSupabaseClient();

    // 验证创建者
    const { data: existing } = await client
      .from('training_scenarios')
      .select('author_id')
      .eq('id', id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: '实训不存在' }, { status: 404 });
    }

    if (existing.author_id !== auth.userId) {
      return NextResponse.json({ error: '无权修改此实训' }, { status: 403 });
    }

    // 更新
    const updateData: any = {};
    if (body.title !== undefined) updateData.title = body.title;
    if (body.description !== undefined) updateData.description = body.description;
    if (body.difficulty !== undefined) updateData.difficulty = body.difficulty;
    updateData.updated_at = new Date().toISOString();

    const { error: updateError } = await client
      .from('training_scenarios')
      .update(updateData)
      .eq('id', id);

    if (updateError) {
      console.error('更新实训失败:', updateError);
      return NextResponse.json({ error: '更新失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('更新实训失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
