/**
 * OBE 配置导出到知识库 API
 * 
 * POST /api/majors/[id]/export-to-knowledge
 * 将专业建设信息导出为 Markdown 文档，导入到用户的书架知识库
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { exportOBEToMarkdown } from '@/lib/major/obe-export-service';
import { S3Storage, Config, KnowledgeClient, HeaderUtils, DataSourceType, KnowledgeDocument, ChunkConfig } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';
import { getUserDatasetName } from '@/lib/knowledge/user-knowledge-service';

interface RouteParams {
  params: Promise<{ id: string }>;
}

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
 * POST /api/majors/[id]/export-to-knowledge
 * 
 * 请求体：
 * {
 *   "userId": "user_xxx",        // 导入到哪个用户的知识库（必填）
 *   "includeSections": {         // 可选：包含哪些部分
 *     "goals": true,
 *     "requirements": true,
 *     "courses": true,
 *     "supports": true,
 *     "syllabus": true
 *   }
 * }
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: majorId } = await params;
    const auth = await getAuthFromRequest(request);

    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const { userId, includeSections } = body;

    if (!userId) {
      return NextResponse.json({ error: '缺少用户ID' }, { status: 400 });
    }

    console.log(`[OBE Export] 开始导出专业 ${majorId} 到用户 ${userId} 的知识库`);

    // 1. 导出为 Markdown
    const exportResult = await exportOBEToMarkdown({
      majorId,
      includeSections,
    });

    if (!exportResult.success || !exportResult.content) {
      return NextResponse.json(
        { error: exportResult.error || '导出失败' },
        { status: 500 }
      );
    }

    console.log(`[OBE Export] Markdown 生成成功，长度: ${exportResult.content.length}`);

    // 2. 上传到对象存储
    const storage = getStorage();
    const fileName = `obe-export/${userId}/${majorId}_${Date.now()}.md`;
    const fileBuffer = Buffer.from(exportResult.content, 'utf-8');

    const fileKey = await storage.uploadFile({
      fileContent: fileBuffer,
      fileName: fileName,
      contentType: 'text/markdown',
    });

    console.log(`[OBE Export] 文件上传成功: ${fileKey}`);

    // 3. 创建书籍记录
    const client_db = getSupabaseClient();
    const knowledgeDataset = getUserDatasetName(userId);

    const { data: book, error: dbError } = await client_db
      .from('user_bookshelf')
      .insert({
        user_id: userId,
        book_title: exportResult.title || 'OBE专业配置',
        book_author: '系统生成',
        book_format: 'md',
        file_key: fileKey,
        file_size: fileBuffer.length,
        status: 'processing',
        knowledge_dataset: knowledgeDataset,
        book_type: 'obe_config',
        source_id: majorId,
        source_type: 'major',
      })
      .select()
      .single();

    if (dbError) {
      console.error('[OBE Export] 数据库错误:', dbError);
      return NextResponse.json({ error: '创建记录失败' }, { status: 500 });
    }

    console.log(`[OBE Export] 书籍记录创建成功: ${book.id}`);

    // 4. 导入知识库
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const knowledgeClient = new KnowledgeClient(config, customHeaders);

    const documents: KnowledgeDocument[] = [
      {
        source: DataSourceType.TEXT,
        raw_data: exportResult.content,
      },
    ];

    const chunkConfig: ChunkConfig = {
      separator: '\n##',
      max_tokens: 2000,
      remove_extra_spaces: true,
      remove_urls_emails: false,
    };

    console.log(`[OBE Export] 导入知识库: ${knowledgeDataset}`);
    const knowledgeResponse = await knowledgeClient.addDocuments(
      documents,
      knowledgeDataset,
      chunkConfig
    );

    if (knowledgeResponse.code !== 0) {
      console.error('[OBE Export] 知识库导入失败:', knowledgeResponse.msg);
      // 更新状态为失败
      await client_db
        .from('user_bookshelf')
        .update({ status: 'failed', description: knowledgeResponse.msg })
        .eq('id', book.id);
      
      return NextResponse.json(
        { error: `知识库导入失败: ${knowledgeResponse.msg}` },
        { status: 500 }
      );
    }

    console.log(`[OBE Export] 知识库导入成功`);

    // 5. 更新状态为就绪
    await client_db
      .from('user_bookshelf')
      .update({
        status: 'ready',
        description: `包含培养目标、毕业要求、课程体系、支撑关系等信息`,
      })
      .eq('id', book.id);

    return NextResponse.json({
      success: true,
      book: {
        id: book.id,
        title: exportResult.title,
        type: 'obe_config',
        majorId: majorId,
      },
      message: '已成功导入到您的书架知识库',
    });

  } catch (error) {
    console.error('[OBE Export] 导出异常:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '导出失败' },
      { status: 500 }
    );
  }
}
