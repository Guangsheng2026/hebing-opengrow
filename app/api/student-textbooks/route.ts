import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

/**
 * GET /api/student-textbooks - 获取学生的教材列表
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('user_id');

    if (!userId) {
      return NextResponse.json({ error: '缺少用户ID' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 获取学生的教材关联记录
    const { data: associations, error: assocError } = await client
      .from('student_textbooks')
      .select('id, progress, created_at, textbook_id')
      .eq('student_id', userId)
      .order('created_at', { ascending: false });

    if (assocError) {
      return NextResponse.json({ error: assocError.message }, { status: 500 });
    }

    if (!associations || associations.length === 0) {
      return NextResponse.json({ textbooks: [] });
    }

    // 获取教材详情
    const textbookIds = associations.map(a => a.textbook_id);
    const { data: textbooks, error: textbookError } = await client
      .from('textbooks')
      .select('id, title, description, cover_url, access_code, author_id')
      .in('id', textbookIds);

    if (textbookError) {
      return NextResponse.json({ error: textbookError.message }, { status: 500 });
    }

    // 获取作者信息
    const authorIds = [...new Set(textbooks?.map(t => t.author_id).filter(Boolean) || [])];
    let authors: Record<string, string> = {};
    if (authorIds.length > 0) {
      const { data: authorData } = await client
        .from('users')
        .select('id, nickname')
        .in('id', authorIds);
      
      authorData?.forEach(a => {
        authors[a.id] = a.nickname;
      });
    }

    // 组合数据
    const result = associations.map(assoc => {
      const textbook = textbooks?.find(t => t.id === assoc.textbook_id);
      if (!textbook) return null;
      
      return {
        id: assoc.id,
        progress: assoc.progress,
        joined_at: assoc.created_at,
        textbooks: {
          ...textbook,
          users: {
            nickname: authors[textbook.author_id] || '未知作者',
          },
        },
      };
    }).filter(Boolean);

    return NextResponse.json({ textbooks: result });
  } catch (error) {
    console.error('获取学生教材失败:', error);
    return NextResponse.json({ error: '获取教材列表失败' }, { status: 500 });
  }
}

/**
 * POST /api/student-textbooks - 学生加入教材
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { student_id, textbook_id, access_code } = body;

    const client = getSupabaseClient();

    // 如果提供了 access_code，先查找教材
    let targetTextbookId = textbook_id;
    if (!targetTextbookId && access_code) {
      const { data: textbook } = await client
        .from('textbooks')
        .select('id, status')
        .eq('access_code', access_code)
        .eq('status', 'published')
        .maybeSingle();
      
      if (!textbook) {
        return NextResponse.json({ error: '教材码无效或教材未发布' }, { status: 400 });
      }
      targetTextbookId = textbook.id;
    }

    if (!targetTextbookId) {
      return NextResponse.json({ error: '缺少教材ID或访问码' }, { status: 400 });
    }

    // 检查是否已加入
    const { data: existing } = await client
      .from('student_textbooks')
      .select('id')
      .eq('student_id', student_id)
      .eq('textbook_id', targetTextbookId)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ error: '您已经加入了这本教材' }, { status: 400 });
    }

    // 创建关联
    const { data, error } = await client
      .from('student_textbooks')
      .insert({
        student_id,
        textbook_id: targetTextbookId,
        progress: { completed_chapters: [], current_chapter_id: null },
      })
      .select('id, textbook_id')
      .single();

    if (error) {
      console.error('加入教材失败:', error);
      return NextResponse.json({ error: '加入教材失败' }, { status: 500 });
    }

    // 获取教材信息
    const { data: textbook } = await client
      .from('textbooks')
      .select('id, title, cover_url')
      .eq('id', targetTextbookId)
      .single();

    return NextResponse.json({ 
      success: true, 
      textbook: { ...data, ...textbook } 
    });
  } catch (error) {
    console.error('加入教材失败:', error);
    return NextResponse.json({ error: '加入教材失败' }, { status: 500 });
  }
}
