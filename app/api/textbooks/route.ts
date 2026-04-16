import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

// GET /api/textbooks - 获取教材列表或单个教材
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('user_id');
    const role = searchParams.get('role');
    const accessCode = searchParams.get('code');
    const textbookId = searchParams.get('id');

    const client = getSupabaseClient();

    // 通过 ID 获取单个教材
    if (textbookId && !userId && !accessCode) {
      const { data, error } = await client
        .from('textbooks')
        .select('id, title, description, cover_url, author_id, status, access_code, created_at, updated_at')
        .eq('id', textbookId)
        .maybeSingle();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      if (!data) {
        return NextResponse.json({ error: '教材不存在' }, { status: 404 });
      }

      return NextResponse.json({ textbook: data });
    }

    // 通过教材码查找
    if (accessCode) {
      const { data, error } = await client
        .from('textbooks')
        .select('id, title, description, cover_url, author_id, status, access_code, created_at')
        .eq('access_code', accessCode)
        .eq('status', 'published')
        .maybeSingle();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      if (!data) {
        return NextResponse.json({ error: '教材码无效或教材未发布' }, { status: 404 });
      }

      // 获取作者信息
      let authorName = '未知作者';
      if (data.author_id) {
        const { data: authorData } = await client
          .from('users')
          .select('nickname')
          .eq('id', data.author_id)
          .maybeSingle();
        authorName = authorData?.nickname || '未知作者';
      }

      return NextResponse.json({ textbook: { ...data, author_name: authorName } });
    }

    // 获取老师的教材列表
    if (userId && role === 'teacher') {
      const { data, error } = await client
        .from('textbooks')
        .select('id, title, description, cover_url, status, access_code, created_at, published_at')
        .eq('author_id', userId)
        .order('updated_at', { ascending: false });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ textbooks: data || [] });
    }

    // 获取学生的教材列表
    if (userId && role === 'student') {
      // 先获取学生的教材关联记录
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
        .in('id', textbookIds)
        .eq('status', 'published');

      if (textbookError) {
        return NextResponse.json({ error: textbookError.message }, { status: 500 });
      }

      // 获取作者信息
      const authorIds = [...new Set(textbooks?.map(t => t.author_id).filter(Boolean) || [])];
      let authorMap: Record<string, string> = {};
      if (authorIds.length > 0) {
        const { data: authors } = await client
          .from('users')
          .select('id, nickname')
          .in('id', authorIds);
        authorMap = Object.fromEntries((authors || []).map(a => [a.id, a.nickname]));
      }

      // 合并数据
      const result = associations.map(assoc => {
        const textbook = textbooks?.find(t => t.id === assoc.textbook_id);
        if (!textbook) return null;
        return {
          id: assoc.id,
          progress: assoc.progress,
          created_at: assoc.created_at,
          textbooks: {  // ⚠️ 注意：用 textbooks（复数）匹配前端 StudentTextbook 类型
            ...textbook,
            users: {
              nickname: authorMap[textbook.author_id] || '未知作者'
            }
          }
        };
      }).filter(Boolean);

      return NextResponse.json({ textbooks: result });
    }

    return NextResponse.json({ error: '缺少参数' }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}

// POST /api/textbooks - 创建新教材
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { title, description, author_id, language = 'zh-CN', metadata, course_id } = body;

    if (!title || !author_id) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const client = getSupabaseClient();

    const { data, error } = await client
      .from('textbooks')
      .insert({
        title,
        description,
        author_id,
        language,
        status: 'draft',
        metadata: metadata || {},
        course_id: course_id || null,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // 创建封面页
    await client.from('chapters').insert({
      textbook_id: data.id,
      title: '封面',
      type: 'cover',
      order_index: 0,
      content: {
        elements: [
          {
            type: 'text',
            content: title,
            style: {
              fontSize: 48,
              fontWeight: 'bold',
              textAlign: 'center',
            },
            position: { x: 100, y: 300 },
          },
        ],
        width: 800,
        height: 600,
      },
    });

    // 创建目录页
    await client.from('chapters').insert({
      textbook_id: data.id,
      title: '目录',
      type: 'toc',
      order_index: 1,
      content: {
        elements: [
          {
            type: 'text',
            content: '目录',
            style: {
              fontSize: 36,
              fontWeight: 'bold',
              textAlign: 'center',
            },
            position: { x: 350, y: 50 },
          },
        ],
        width: 800,
        height: 600,
      },
    });

    return NextResponse.json({ textbook: data });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}

// PUT /api/textbooks - 更新教材
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, title, description, cover_url, metadata } = body;

    if (!id) {
      return NextResponse.json({ error: '缺少教材ID' }, { status: 400 });
    }

    const client = getSupabaseClient();
    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    
    if (title) updateData.title = title;
    if (description !== undefined) updateData.description = description;
    if (cover_url !== undefined) updateData.cover_url = cover_url;
    if (metadata) updateData.metadata = metadata;

    const { data, error } = await client
      .from('textbooks')
      .update(updateData)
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

// DELETE /api/textbooks - 删除教材
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: '缺少教材ID' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 由于配置了级联删除，删除教材会自动删除相关章节
    const { error } = await client
      .from('textbooks')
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
