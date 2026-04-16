import { NextRequest, NextResponse } from 'next/server';
import { S3Storage, FetchClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';

// 获取书籍详情和阅读URL
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const bookId = searchParams.get('bookId');
    const userId = searchParams.get('userId');

    if (!bookId || !userId) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const client_db = getSupabaseClient();
    
    // 获取书籍信息
    const { data: book, error } = await client_db
      .from('user_bookshelf')
      .select('*')
      .eq('id', bookId)
      .eq('user_id', userId)
      .single();

    if (error || !book) {
      return NextResponse.json({ error: '书籍不存在' }, { status: 404 });
    }

    // 生成阅读URL
    const storage = new S3Storage({
      endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
      accessKey: '',
      secretKey: '',
      bucketName: process.env.COZE_BUCKET_NAME,
      region: 'cn-beijing',
    });

    const readUrl = await storage.generatePresignedUrl({ 
      key: book.file_key, 
      expireTime: 86400 // 24小时
    });

    // 获取阅读进度
    const { data: progress } = await client_db
      .from('reading_progress')
      .select('*')
      .eq('book_id', bookId)
      .eq('user_id', userId)
      .single();

    // 更新最后阅读时间
    await client_db
      .from('reading_progress')
      .upsert({
        user_id: userId,
        book_id: bookId,
        last_read_at: new Date().toISOString(),
        current_page: progress?.current_page || 0,
      }, { onConflict: 'user_id,book_id' });

    return NextResponse.json({
      success: true,
      book: {
        ...book,
        readUrl,
        progress: progress || null,
      }
    });

  } catch (error) {
    console.error('[Bookshelf] 获取书籍详情错误:', error);
    return NextResponse.json({ error: '获取书籍失败' }, { status: 500 });
  }
}

// 更新阅读进度
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { bookId, userId, currentPage, note, highlight } = body;

    if (!bookId || !userId) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const client_db = getSupabaseClient();
    
    const updateData: Record<string, any> = {
      user_id: userId,
      book_id: bookId,
      last_read_at: new Date().toISOString(),
    };

    if (typeof currentPage === 'number') {
      updateData.current_page = currentPage;
    }

    // 更新进度
    const { data, error } = await client_db
      .from('reading_progress')
      .upsert(updateData, { onConflict: 'user_id,book_id' })
      .select()
      .single();

    if (error) {
      console.error('[Bookshelf] 更新进度错误:', error);
      return NextResponse.json({ error: '更新失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, progress: data });

  } catch (error) {
    console.error('[Bookshelf] 更新进度错误:', error);
    return NextResponse.json({ error: '更新失败' }, { status: 500 });
  }
}
