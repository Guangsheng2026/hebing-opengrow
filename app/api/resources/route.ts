import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

// 获取资源列表
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const textbookId = searchParams.get('textbook_id');
    const type = searchParams.get('type');
    const category = searchParams.get('category');

    if (!textbookId) {
      return NextResponse.json({ error: '缺少教材ID' }, { status: 400 });
    }

    const client = getSupabaseClient();
    let query = client
      .from('resources')
      .select('*')
      .eq('textbook_id', textbookId)
      .order('created_at', { ascending: false });

    if (type) {
      query = query.eq('type', type);
    }
    if (category) {
      query = query.eq('category', category);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ resources: data || [] });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}

// 创建资源
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      textbook_id,
      chapter_id,
      title,
      description,
      type,
      category,
      tags,
      file_url,
      file_size,
      mime_type,
      is_ai_generated,
      ai_prompt,
    } = body;

    if (!textbook_id || !title || !type || !file_url) {
      return NextResponse.json({ error: '缺少必要参数', required: ['textbook_id', 'title', 'type', 'file_url'] }, { status: 400 });
    }

    const client = getSupabaseClient();

    const { data, error } = await client
      .from('resources')
      .insert({
        textbook_id,
        chapter_id,
        title,
        description,
        type,
        category,
        tags,
        file_url,
        file_size,
        mime_type,
        is_ai_generated: is_ai_generated || false,
        ai_prompt,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ resource: data });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}

// 删除资源
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: '缺少资源ID' }, { status: 400 });
    }

    const client = getSupabaseClient();

    const { error } = await client
      .from('resources')
      .delete()
      .eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}
