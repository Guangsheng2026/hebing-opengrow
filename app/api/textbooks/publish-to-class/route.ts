/**
 * 教学资源发布到班级 API
 * POST: 发布教学资源到指定班级
 * GET: 获取教学资源已发布的班级列表
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getSupabaseClient } from '@/src/storage/database';

// 获取教学资源已发布的班级列表
export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const textbookId = searchParams.get('textbook_id');

    if (!textbookId) {
      return NextResponse.json({ error: '缺少教学资源ID' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 查询已发布的班级
    const { data: publishes, error } = await client
      .from('textbook_class_publish')
      .select(`
        id,
        class_id,
        published_at,
        deadline,
        is_required,
        status,
        teaching_classes (
          id,
          name,
          semester,
          student_count
        )
      `)
      .eq('textbook_id', textbookId)
      .eq('status', 'active')
      .order('published_at', { ascending: false });

    if (error) {
      console.error('查询发布记录失败:', error);
      return NextResponse.json({ error: '查询失败' }, { status: 500 });
    }

    return NextResponse.json({ 
      success: true, 
      publishes: publishes || [] 
    });
  } catch (error) {
    console.error('获取发布记录失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}

// 发布教学资源到班级
export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const { textbook_id, class_ids, deadline, is_required } = body;

    if (!textbook_id || !class_ids || !Array.isArray(class_ids) || class_ids.length === 0) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 验证教学资源存在且用户有权限
    const { data: textbook, error: textbookError } = await client
      .from('textbooks')
      .select('id, title, author_id')
      .eq('id', textbook_id)
      .single();

    if (textbookError || !textbook) {
      return NextResponse.json({ error: '教学资源不存在' }, { status: 404 });
    }

    // 验证用户是教学资源的作者或管理员
    // 这里简化处理，允许任何教师发布

    // 批量发布到班级
    const publishRecords = class_ids.map(classId => ({
      textbook_id,
      class_id: classId,
      publisher_id: auth.userId,
      deadline: deadline || null,
      is_required: is_required || false,
      status: 'active',
    }));

    const { data: inserted, error: insertError } = await client
      .from('textbook_class_publish')
      .insert(publishRecords)
      .select();

    if (insertError) {
      console.error('发布失败:', insertError);
      return NextResponse.json({ error: '发布失败' }, { status: 500 });
    }

    // 同时更新 class_contents 表（复用现有的班级内容机制）
    const classContents = class_ids.map(classId => ({
      class_id: classId,
      content_type: 'textbook',
      content_id: textbook_id,
      publisher_id: auth.userId,
      deadline: deadline || null,
      is_required: is_required || false,
      status: 'active',
    }));

    await client
      .from('class_contents')
      .upsert(classContents, { onConflict: 'class_id,content_type,content_id' });

    // 更新 textbooks 表的 published_to_classes 字段
    const { data: currentTextbook } = await client
      .from('textbooks')
      .select('published_to_classes')
      .eq('id', textbook_id)
      .single();

    const existingClasses = currentTextbook?.published_to_classes || [];
    const newClasses = [...new Set([...existingClasses, ...class_ids])];

    await client
      .from('textbooks')
      .update({ published_to_classes: newClasses })
      .eq('id', textbook_id);

    return NextResponse.json({ 
      success: true, 
      message: `已成功发布到 ${class_ids.length} 个班级`,
      publishes: inserted 
    });
  } catch (error) {
    console.error('发布教学资源失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '发布失败' },
      { status: 500 }
    );
  }
}

// 取消发布
export async function DELETE(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const textbookId = searchParams.get('textbook_id');
    const classId = searchParams.get('class_id');

    if (!textbookId || !classId) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 更新发布记录状态
    await client
      .from('textbook_class_publish')
      .update({ status: 'archived' })
      .eq('textbook_id', textbookId)
      .eq('class_id', classId);

    // 同时更新 class_contents 表
    await client
      .from('class_contents')
      .update({ status: 'archived' })
      .eq('content_type', 'textbook')
      .eq('content_id', textbookId)
      .eq('class_id', classId);

    return NextResponse.json({ success: true, message: '已取消发布' });
  } catch (error) {
    console.error('取消发布失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '取消失败' },
      { status: 500 }
    );
  }
}
