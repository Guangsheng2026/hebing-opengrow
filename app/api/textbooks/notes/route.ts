import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';

// 获取笔记
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get('student_id');
    const textbookId = searchParams.get('textbook_id');
    const chapterId = searchParams.get('chapter_id');

    if (!studentId) {
      return NextResponse.json({ error: '缺少学生ID' }, { status: 400 });
    }

    const client = getSupabaseClient();
    let query = client
      .from('student_notes')
      .select(`
        id,
        content,
        note_type,
        position_start,
        position_end,
        selected_text,
        highlight_color,
        created_at,
        updated_at,
        chapter_id,
        chapters ( id, title )
      `)
      .eq('student_id', studentId)
      .order('created_at', { ascending: false });

    if (textbookId) {
      query = query.eq('textbook_id', textbookId);
    }
    if (chapterId) {
      query = query.eq('chapter_id', chapterId);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ notes: data || [] });

  } catch (error) {
    console.error('获取笔记失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}

// 创建笔记/高亮
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      student_id,
      textbook_id,
      chapter_id,
      content,
      note_type, // 'highlight', 'note', 'question'
      selected_text,
      position_start,
      position_end,
      highlight_color
    } = body;

    if (!student_id || !textbook_id || !chapter_id) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const client = getSupabaseClient();

    const { data, error } = await client
      .from('student_notes')
      .insert({
        student_id,
        textbook_id,
        chapter_id,
        content,
        note_type: note_type || 'note',
        selected_text,
        position_start,
        position_end,
        highlight_color: highlight_color || '#FEF08A'
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ note: data });

  } catch (error) {
    console.error('创建笔记失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '创建失败' },
      { status: 500 }
    );
  }
}

// 更新笔记
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, content, highlight_color } = body;

    if (!id) {
      return NextResponse.json({ error: '缺少笔记ID' }, { status: 400 });
    }

    const client = getSupabaseClient();

    const { data, error } = await client
      .from('student_notes')
      .update({
        content,
        highlight_color,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ note: data });

  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '更新失败' },
      { status: 500 }
    );
  }
}

// 删除笔记
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: '缺少笔记ID' }, { status: 400 });
    }

    const client = getSupabaseClient();

    const { error } = await client
      .from('student_notes')
      .delete()
      .eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });

  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '删除失败' },
      { status: 500 }
    );
  }
}
