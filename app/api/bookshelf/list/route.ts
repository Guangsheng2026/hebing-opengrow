import { NextRequest, NextResponse } from 'next/server';
import { S3Storage } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';

/**
 * 获取用户书架列表
 * 
 * GET /api/bookshelf/list?userId=xxx&includeTypes=document,obe_config,course_config
 * 
 * 参数：
 * - userId: 用户ID（必填）
 * - includeTypes: 包含的书籍类型（可选，逗号分隔）
 *   - document: 上传的文档
 *   - obe_config: OBE专业配置
 *   - course_config: 课程大纲配置
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    // 支持从查询参数或请求头获取用户ID
    let userId = searchParams.get('userId');
    if (!userId) {
      userId = request.headers.get('x-user-id');
    }

    if (!userId) {
      return NextResponse.json({ error: '缺少用户ID' }, { status: 400 });
    }

    // 解析类型筛选参数
    const includeTypesParam = searchParams.get('includeTypes');
    const includeTypes = includeTypesParam 
      ? includeTypesParam.split(',').map(t => t.trim()).filter(Boolean)
      : null; // null 表示不过滤

    const client_db = getSupabaseClient();
    
    // 构建查询
    let query = client_db
      .from('user_bookshelf')
      .select(`
        id,
        book_title,
        book_author,
        book_format,
        book_type,
        source_id,
        source_type,
        cover_url,
        file_size,
        total_pages,
        description,
        status,
        created_at,
        updated_at
      `)
      .eq('user_id', userId);

    // 类型筛选
    if (includeTypes && includeTypes.length > 0) {
      query = query.in('book_type', includeTypes);
    }

    // 只返回处理完成的书籍
    query = query.in('status', ['ready', 'processing']);

    // 执行查询
    const { data: books, error } = await query.order('created_at', { ascending: false });

    if (error) {
      console.error('[Bookshelf] 查询错误:', error);
      return NextResponse.json({ error: '查询失败' }, { status: 500 });
    }

    // 获取阅读进度
    const { data: progress } = await client_db
      .from('reading_progress')
      .select('book_id, current_page, last_read_at, total_time')
      .eq('user_id', userId);

    const progressMap = new Map(progress?.map(p => [p.book_id, p]) || []);

    // 组合数据，添加类型标签
    const bookList = books?.map(book => {
      // 根据 book_type 添加显示标签
      let typeLabel = '文档';
      let typeIcon = '📚';
      
      if (book.book_type === 'obe_config') {
        typeLabel = '专业配置';
        typeIcon = '🎓';
      } else if (book.book_type === 'course_config') {
        typeLabel = '课程大纲';
        typeIcon = '📖';
      }

      return {
        ...book,
        typeLabel,
        typeIcon,
        progress: progressMap.get(book.id) || null,
      };
    }) || [];

    // 按类型分组返回
    const groupedBooks = {
      documents: bookList.filter(b => b.book_type === 'document' || !b.book_type),
      obeConfigs: bookList.filter(b => b.book_type === 'obe_config'),
      courseConfigs: bookList.filter(b => b.book_type === 'course_config'),
    };

    return NextResponse.json({ 
      success: true, 
      books: bookList,
      groupedBooks,
      total: bookList.length
    });

  } catch (error) {
    console.error('[Bookshelf] 获取列表错误:', error);
    return NextResponse.json({ error: '获取书架失败' }, { status: 500 });
  }
}
