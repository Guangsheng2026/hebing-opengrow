import { NextRequest, NextResponse } from 'next/server';
import { S3Storage, FetchClient, Config, KnowledgeClient, HeaderUtils, DataSourceType, KnowledgeDocument, ChunkConfig } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

// 支持的电子书格式
const SUPPORTED_FORMATS: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/epub+zip': 'epub',
  'application/x-mobipocket-ebook': 'mobi',
  'application/vnd.amazon.ebook': 'azw',
  'text/plain': 'txt',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};

// 最大文件大小 50MB
const MAX_FILE_SIZE = 50 * 1024 * 1024;

// 懒加载对象存储实例
let storageInstance: S3Storage | null = null;
function getStorage(): S3Storage {
  if (!storageInstance) {
    storageInstance = new S3Storage({
      endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
      accessKey: '',
      secretKey: '',
      bucketName: process.env.COZE_BUCKET_NAME,
      region: 'cn-beijing',
    });
  }
  return storageInstance;
}

/**
 * 生成用户专属的知识库数据集名称
 * 格式: bookshelf_{userId}（取前36位确保符合命名规范）
 */
function getUserDatasetName(userId: string): string {
  // 知识库数据集名称只支持小写字母、数字和下划线
  const safeUserId = userId.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
  return `bookshelf_${safeUserId.slice(0, 30)}`;
}

export async function POST(request: NextRequest) {
  try {
    // 获取认证信息
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;
    const bookTitle = formData.get('title') as string || file?.name?.replace(/\.[^/.]+$/, '');
    const bookAuthor = formData.get('author') as string || '未知';

    // 使用认证中的用户ID
    const userId = auth.userId!;

    if (!file || !userId) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    // 检查文件格式
    const fileFormat = SUPPORTED_FORMATS[file.type];
    if (!fileFormat) {
      return NextResponse.json({ 
        error: `不支持的文件格式: ${file.type}`,
        supported: Object.keys(SUPPORTED_FORMATS)
      }, { status: 400 });
    }

    // 检查文件大小
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: '文件大小超过限制（最大50MB）' }, { status: 400 });
    }

    // 读取文件内容
    const fileBuffer = Buffer.from(await file.arrayBuffer());
    
    // 上传到对象存储
    const storage = getStorage();

    const safeFileName = `bookshelf/${userId}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const fileKey = await storage.uploadFile({
      fileContent: fileBuffer,
      fileName: safeFileName,
      contentType: file.type,
    });

    console.log(`[Bookshelf] 文件上传成功: ${fileKey}`);

    // 创建书籍记录（处理中状态）
    const client_db = getSupabaseClient();
    
    // 生成用户专属的知识库数据集名称
    const knowledgeDataset = getUserDatasetName(userId);
    
    const { data: book, error: dbError } = await client_db
      .from('user_bookshelf')
      .insert({
        user_id: userId,
        tenant_id: auth.tenantId,  // 添加租户ID，用于知识库共享
        book_title: bookTitle,
        book_author: bookAuthor,
        book_format: fileFormat,
        file_key: fileKey,
        file_size: file.size,
        status: 'processing',
        knowledge_dataset: knowledgeDataset, // 存储用户专属数据集名称
      })
      .select()
      .single();

    if (dbError) {
      console.error('[Bookshelf] 数据库错误:', dbError);
      // 清理已上传的文件
      await storage.deleteFile({ fileKey });
      return NextResponse.json({ error: '创建书籍记录失败' }, { status: 500 });
    }

    // 异步处理：解析文件 + 导入知识库
    processBookAsync(book.id, fileKey, fileFormat, bookTitle, knowledgeDataset, userId, request.headers);

    return NextResponse.json({
      success: true,
      book: {
        id: book.id,
        title: bookTitle,
        author: bookAuthor,
        format: fileFormat,
        status: 'processing',
      },
      message: '书籍上传成功，正在处理中...'
    });

  } catch (error) {
    console.error('[Bookshelf] 上传错误:', error);
    return NextResponse.json({ 
      error: '上传失败', 
      details: error instanceof Error ? error.message : '未知错误'
    }, { status: 500 });
  }
}

// 异步处理：解析文件 + 导入知识库
async function processBookAsync(
  bookId: string, 
  fileKey: string, 
  format: string, 
  title: string,
  datasetName: string, // 用户专属数据集名称
  userId: string, // 用户 ID
  headers: Headers
) {
  const client_db = getSupabaseClient();
  
  try {
    // 生成临时访问URL
    const storage = getStorage();

    const presignedUrl = await storage.generatePresignedUrl({ 
      key: fileKey, 
      expireTime: 3600 // 1小时
    });

    // 使用 FetchClient 解析文件
    const customHeaders = HeaderUtils.extractForwardHeaders(headers);
    const config = new Config();
    const fetchClient = new FetchClient(config, customHeaders);

    console.log(`[Bookshelf] 开始解析文件: ${fileKey}`);
    const fetchResponse = await fetchClient.fetch(presignedUrl);

    if (fetchResponse.status_code !== 0) {
      throw new Error(`文件解析失败: ${fetchResponse.status_message}`);
    }

    // 提取文本内容
    const textContent = fetchResponse.content
      .filter(item => item.type === 'text')
      .map(item => item.text)
      .join('\n\n');

    console.log(`[Bookshelf] 解析成功，文本长度: ${textContent.length}`);

    // 导入知识库（使用用户专属数据集）
    const knowledgeClient = new KnowledgeClient(config, customHeaders);
    const documents: KnowledgeDocument[] = [
      {
        source: DataSourceType.TEXT,
        raw_data: textContent,
      }
    ];

    const chunkConfig: ChunkConfig = {
      separator: '\n\n',
      max_tokens: 2000,
      remove_extra_spaces: true,
      remove_urls_emails: false,
    };

    console.log(`[Bookshelf] 导入用户专属知识库: ${datasetName}`);
    const knowledgeResponse = await knowledgeClient.addDocuments(
      documents,
      datasetName, // 使用用户专属数据集名称
      chunkConfig
    );

    const knowledgeDocIds = knowledgeResponse.doc_ids || [];
    console.log(`[Bookshelf] 知识库导入成功，文档数: ${knowledgeDocIds.length}`);

    // 更新书籍状态
    const updateData: Record<string, any> = {
      status: 'ready',
      total_pages: estimatePages(textContent),
      description: fetchResponse.title || title,
      knowledge_doc_ids: knowledgeDocIds,
      updated_at: new Date().toISOString(),
    };

    // 对于 Word 文档，预先解析 HTML 内容用于在线阅读
    if (format === 'doc' || format === 'docx') {
      try {
        console.log(`[Bookshelf] 预解析 Word 文档为 HTML...`);
        
        // 获取文件二进制内容
        const fileResponse = await fetch(presignedUrl);
        if (fileResponse.ok) {
          const arrayBuffer = await fileResponse.arrayBuffer();
          const fileBuffer = Buffer.from(arrayBuffer);
          
          // 使用 mammoth 转换为 HTML
          const mammoth = await import('mammoth');
          const result = await mammoth.convertToHtml({ buffer: fileBuffer });
          
          if (result.value) {
            updateData.parsed_content = result.value;
            updateData.parsed_at = new Date().toISOString();
            updateData.parsed_pages = Math.max(1, Math.ceil(result.value.replace(/<[^>]*>/g, '').length / 1000));
            console.log(`[Bookshelf] Word HTML 预解析完成，估算 ${updateData.parsed_pages} 页`);
          }
        }
      } catch (parseError) {
        console.warn('[Bookshelf] Word HTML 预解析失败（不影响书籍状态）:', parseError);
      }
    }

    const { error: updateError } = await client_db
      .from('user_bookshelf')
      .update(updateData)
      .eq('id', bookId);

    if (updateError) {
      console.error('[Bookshelf] 更新书籍状态失败:', updateError);
    }

    // ========================================
    // 新增：自动生成知识图谱
    // ========================================
    try {
      console.log(`[Bookshelf] 开始生成知识图谱...`);
      
      const { createKnowledgeGraphGenerator } = await import('@/lib/knowledge/knowledge-graph-generator');
      const graphGenerator = createKnowledgeGraphGenerator(customHeaders);
      
      const graphResult = await graphGenerator.generate({
        bookId,
        userId,
        textContent,
        bookTitle: title,
        customHeaders,
      });
      
      if (graphResult.success) {
        console.log(`[Bookshelf] 知识图谱生成成功: ${graphResult.entitiesCount} 个实体, ${graphResult.relationsCount} 个关系`);
      } else {
        console.warn(`[Bookshelf] 知识图谱生成失败: ${graphResult.error}`);
      }
    } catch (graphError) {
      // 知识图谱生成失败不影响书籍状态
      console.warn('[Bookshelf] 知识图谱生成异常:', graphError);
    }

  } catch (error) {
    console.error('[Bookshelf] 处理书籍失败:', error);
    
    // 更新为错误状态
    await client_db
      .from('user_bookshelf')
      .update({
        status: 'error',
        updated_at: new Date().toISOString(),
      })
      .eq('id', bookId);
  }
}

// 估算页数（按每页约1000字）
function estimatePages(text: string): number {
  return Math.ceil(text.length / 1000);
}
