import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

// GET /api/chapters - 获取章节列表或单个章节
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const textbookId = searchParams.get('textbook_id');
    const chapterId = searchParams.get('id');
    const full = searchParams.get('full');

    const client = getSupabaseClient();

    // 获取单个章节
    if (chapterId) {
      const { data, error } = await client
        .from('chapters')
        .select('*')
        .eq('id', chapterId)
        .maybeSingle();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      if (!data) {
        return NextResponse.json({ error: '章节不存在' }, { status: 404 });
      }

      return NextResponse.json({ chapter: data });
    }

    // 获取教材的所有章节
    if (!textbookId) {
      return NextResponse.json({ error: '缺少教材ID' }, { status: 400 });
    }

    // 根据 full 参数决定返回字段
    const selectFields = full === 'true' 
      ? '*' 
      : 'id, title, type, order_index, parent_id, level, created_at';

    const { data, error } = await client
      .from('chapters')
      .select(selectFields)
      .eq('textbook_id', textbookId)
      .order('order_index', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ chapters: data || [] });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}

// POST /api/chapters - 创建新章节
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { textbook_id, title, type = 'content', parent_id, level, order_index, content, raw_text } = body;

    if (!textbook_id || !title) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 如果没有指定 order_index，自动计算
    let order = order_index;
    if (order === undefined) {
      const { data: existingChapters } = await client
        .from('chapters')
        .select('order_index')
        .eq('textbook_id', textbook_id)
        .order('order_index', { ascending: false })
        .limit(1);

      order = (existingChapters?.[0]?.order_index || 0) + 1;
    }

    // 计算层级（如果没有提供）
    let chapterLevel = level;
    if (chapterLevel === undefined && parent_id) {
      const { data: parent } = await client
        .from('chapters')
        .select('level')
        .eq('id', parent_id)
        .maybeSingle();
      chapterLevel = (parent?.level || 1) + 1;
    } else if (chapterLevel === undefined) {
      chapterLevel = 1;
    }

    const { data, error } = await client
      .from('chapters')
      .insert({
        textbook_id,
        title,
        type,
        parent_id,
        level: chapterLevel,
        order_index: order,
        content,
        raw_text,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ chapter: data });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}

// PUT /api/chapters - 更新章节
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, title, order_index, content, raw_text, lesson_content, knowledge_graph, problem_graph, ability_graph, classroom_id } = body;

    if (!id) {
      return NextResponse.json({ error: '缺少章节ID' }, { status: 400 });
    }

    const client = getSupabaseClient();
    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    
    if (title) updateData.title = title;
    if (order_index !== undefined) updateData.order_index = order_index;
    if (content !== undefined) updateData.content = content;
    if (raw_text !== undefined) updateData.raw_text = raw_text;
    if (lesson_content !== undefined) updateData.lesson_content = lesson_content;
    if (knowledge_graph !== undefined) updateData.knowledge_graph = knowledge_graph;
    if (problem_graph !== undefined) updateData.problem_graph = problem_graph;
    if (ability_graph !== undefined) updateData.ability_graph = ability_graph;
    if (classroom_id !== undefined) updateData.classroom_id = classroom_id;

    const { data, error } = await client
      .from('chapters')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ chapter: data });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}

// DELETE /api/chapters - 删除章节
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: '缺少章节ID' }, { status: 400 });
    }

    const client = getSupabaseClient();

    const { error } = await client
      .from('chapters')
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

// PATCH /api/chapters - 批量更新章节顺序
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { chapters } = body as { chapters: { id: string; order_index: number }[] };

    if (!chapters || !Array.isArray(chapters) || chapters.length === 0) {
      return NextResponse.json({ error: '缺少章节数据' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 批量更新
    for (const chapter of chapters) {
      await client
        .from('chapters')
        .update({ order_index: chapter.order_index, updated_at: new Date().toISOString() })
        .eq('id', chapter.id);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}
