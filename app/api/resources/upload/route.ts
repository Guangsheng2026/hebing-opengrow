import { NextRequest, NextResponse } from 'next/server';
import { S3Storage } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';

// 支持的文件类型
const ALLOWED_TYPES: Record<string, { mimeTypes: string[]; category: string }> = {
  image: {
    mimeTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'],
    category: 'visual',
  },
  video: {
    mimeTypes: ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'],
    category: 'multimedia',
  },
  audio: {
    mimeTypes: ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp3', 'audio/aac'],
    category: 'audio',
  },
  document: {
    mimeTypes: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    category: 'document',
  },
};

// 懒加载初始化对象存储
let storageInstance: S3Storage | null = null;
function getStorage(): S3Storage {
  if (!storageInstance) {
    storageInstance = new S3Storage({
      endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
      accessKey: "",
      secretKey: "",
      bucketName: process.env.COZE_BUCKET_NAME,
      region: "cn-beijing",
    });
  }
  return storageInstance;
}

// 获取文件类型
function getFileType(mimeType: string): string | null {
  for (const [type, config] of Object.entries(ALLOWED_TYPES)) {
    if (config.mimeTypes.includes(mimeType)) {
      return type;
    }
  }
  return null;
}

// 生成安全的文件名
function sanitizeFileName(fileName: string): string {
  // 移除不允许的字符，保留字母、数字、点、下划线、短横
  const safeName = fileName
    .replace(/[^\w\u4e00-\u9fa5.-]/g, '_')
    .replace(/_{2,}/g, '_')
    .substring(0, 200);
  return safeName || `file_${Date.now()}`;
}

export async function POST(request: NextRequest) {
  try {
    console.log('[UploadResource] 开始处理上传请求');
    
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const textbookId = formData.get('textbook_id') as string;
    const chapterId = formData.get('chapter_id') as string | null;
    const title = formData.get('title') as string | null;

    console.log('[UploadResource] 参数:', { 
      hasFile: !!file, 
      fileName: file?.name, 
      fileType: file?.type,
      fileSize: file?.size,
      textbookId, 
      chapterId 
    });

    if (!file || !textbookId) {
      return NextResponse.json({ 
        error: '缺少必要参数', 
        required: ['file', 'textbook_id'] 
      }, { status: 400 });
    }

    const mimeType = file.type;
    const fileType = getFileType(mimeType);

    if (!fileType) {
      return NextResponse.json({ 
        error: '不支持的文件类型', 
        allowedTypes: Object.keys(ALLOWED_TYPES),
        mimeType 
      }, { status: 400 });
    }

    // 检查文件大小（最大 100MB）
    const maxSize = 100 * 1024 * 1024;
    if (file.size > maxSize) {
      return NextResponse.json({ 
        error: '文件大小超过限制', 
        maxSize: '100MB',
        fileSize: `${(file.size / 1024 / 1024).toFixed(2)}MB` 
      }, { status: 400 });
    }

    // 读取文件内容
    console.log('[UploadResource] 读取文件内容...');
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // 生成存储路径
    const timestamp = Date.now();
    const sanitizedFileName = sanitizeFileName(file.name);
    const storagePath = `textbooks/${textbookId}/resources/${fileType}/${timestamp}_${sanitizedFileName}`;
    console.log('[UploadResource] 存储路径:', storagePath);

    // 上传到对象存储
    console.log('[UploadResource] 开始上传到对象存储...');
    const storage = getStorage();
    let fileKey: string;
    try {
      fileKey = await storage.uploadFile({
        fileContent: buffer,
        fileName: storagePath,
        contentType: mimeType,
      });
      console.log('[UploadResource] 上传成功, fileKey:', fileKey);
    } catch (uploadError) {
      console.error('[UploadResource] 对象存储上传失败:', uploadError);
      return NextResponse.json({ 
        error: '文件存储失败', 
        details: uploadError instanceof Error ? uploadError.message : '未知错误'
      }, { status: 500 });
    }

    // 生成访问 URL（有效期 1 年）
    console.log('[UploadResource] 生成签名 URL...');
    let fileUrl: string;
    try {
      fileUrl = await storage.generatePresignedUrl({
        key: fileKey,
        expireTime: 365 * 24 * 60 * 60, // 1 年
      });
      console.log('[UploadResource] 签名 URL 生成成功');
    } catch (urlError) {
      console.error('[UploadResource] 生成签名 URL 失败:', urlError);
      return NextResponse.json({ 
        error: '生成访问链接失败', 
        details: urlError instanceof Error ? urlError.message : '未知错误'
      }, { status: 500 });
    }

    // 保存到数据库
    console.log('[UploadResource] 保存到数据库...');
    const client = getSupabaseClient();
    
    // 构建插入数据
    const insertData: Record<string, unknown> = {
      textbook_id: textbookId,
      title: title || file.name,
      type: fileType,
      category: ALLOWED_TYPES[fileType].category,
      file_url: fileUrl,
      file_key: fileKey,
      file_size: file.size,
      mime_type: mimeType,
      is_ai_generated: false,
    };
    
    // 可选字段
    if (chapterId) {
      insertData.chapter_id = chapterId;
    }
    
    const { data, error } = await client
      .from('resources')
      .insert(insertData)
      .select()
      .single();

    if (error) {
      console.error('[UploadResource] 数据库保存失败:', error);
      // 尝试删除已上传的文件
      try {
        await storage.deleteFile({ fileKey });
      } catch (deleteError) {
        console.error('[UploadResource] 删除已上传文件失败:', deleteError);
      }
      return NextResponse.json({ 
        error: '保存资源记录失败', 
        details: error.message 
      }, { status: 500 });
    }

    console.log('[UploadResource] 上传完成, resource:', data?.id);

    return NextResponse.json({ 
      success: true,
      resource: {
        ...data,
        file_url: fileUrl, // 返回可访问的 URL
      }
    });
  } catch (error) {
    console.error('[UploadResource] 未预期的错误:', error);
    return NextResponse.json(
      { 
        error: '上传失败', 
        details: error instanceof Error ? error.message : '未知错误' 
      },
      { status: 500 }
    );
  }
}
