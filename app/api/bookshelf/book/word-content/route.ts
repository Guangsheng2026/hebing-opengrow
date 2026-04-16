import { NextRequest, NextResponse } from 'next/server';
import { S3Storage } from 'coze-coding-dev-sdk';
import mammoth from 'mammoth';
import { getSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

/**
 * 获取 Word 文档的 HTML 内容
 * 用于在线阅读 .doc 和 .docx 文件
 * 
 * 优化：解析结果缓存到数据库，避免重复解析
 */
export async function GET(request: NextRequest) {
  try {
    // 验证认证
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const bookId = searchParams.get('bookId');
    const userId = searchParams.get('userId');
    const forceRefresh = searchParams.get('refresh') === 'true';

    if (!bookId || !userId) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    // 验证用户权限
    if (userId !== auth.userId) {
      return NextResponse.json({ error: '无权访问此书籍' }, { status: 403 });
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

    // 检查是否是 Word 文档
    const wordFormats = ['doc', 'docx'];
    if (!wordFormats.includes(book.book_format)) {
      return NextResponse.json({
        error: '该书籍不是 Word 文档格式',
        format: book.book_format
      }, { status: 400 });
    }

    // 检查是否有缓存的解析内容（除非强制刷新）
    if (!forceRefresh && book.parsed_content && book.parsed_pages) {
      console.log(`[Word Content] 使用缓存内容: ${bookId}`);
      return NextResponse.json({
        success: true,
        html: book.parsed_content,
        title: book.book_title,
        author: book.book_author || '未知',
        format: book.book_format,
        totalPages: book.parsed_pages,
        cached: true,
      });
    }

    console.log(`[Word Content] 开始解析文档: ${bookId}`);

    // 从对象存储获取文件
    const storage = new S3Storage({
      endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
      accessKey: '',
      secretKey: '',
      bucketName: process.env.COZE_BUCKET_NAME,
      region: 'cn-beijing',
    });

    // 生成预签名 URL
    const presignedUrl = await storage.generatePresignedUrl({
      key: book.file_key,
      expireTime: 3600 // 1小时
    });

    console.log(`[Word Content] 获取文件: ${book.file_key}`);

    // 获取文件二进制内容
    const response = await fetch(presignedUrl);
    if (!response.ok) {
      throw new Error(`获取文件失败: ${response.statusText}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const fileBuffer = Buffer.from(arrayBuffer);

    console.log(`[Word Content] 文件大小: ${fileBuffer.length} bytes`);

    // 使用 mammoth 转换为 HTML
    const result = await mammoth.convertToHtml({ buffer: fileBuffer });
    const html = result.value;
    const messages = result.messages;

    // 记录转换警告（如果有）
    if (messages && messages.length > 0) {
      console.log('[Word Content] 转换警告:', messages.map(m => m.message).join('; '));
    }

    // 估算页数（基于字符数，每页约 1000 字）
    const textLength = html.replace(/<[^>]*>/g, '').length;
    const estimatedPages = Math.max(1, Math.ceil(textLength / 1000));

    console.log(`[Word Content] 解析完成，文本长度: ${textLength}，估算页数: ${estimatedPages}`);

    // 缓存解析结果到数据库
    const { error: updateError } = await client_db
      .from('user_bookshelf')
      .update({
        parsed_content: html,
        parsed_at: new Date().toISOString(),
        parsed_pages: estimatedPages,
      })
      .eq('id', bookId);

    if (updateError) {
      console.error('[Word Content] 缓存更新失败:', updateError);
      // 不影响返回结果
    }

    return NextResponse.json({
      success: true,
      html,
      title: book.book_title,
      author: book.book_author || '未知',
      format: book.book_format,
      totalPages: estimatedPages,
      cached: false,
    });

  } catch (error) {
    console.error('[Word Content] 获取 Word 内容错误:', error);
    return NextResponse.json({
      error: '获取文档内容失败',
      details: error instanceof Error ? error.message : '未知错误'
    }, { status: 500 });
  }
}
