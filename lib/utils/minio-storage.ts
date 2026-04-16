/**
 * MinIO 对象存储客户端
 * 
 * S3 兼容的对象存储，适用于生产环境
 * 支持分布式部署和大规模文件存储
 */

import { Client, BucketItem } from 'minio';
import { Readable } from 'stream';
import { createLogger } from '@/lib/logger';

const log = createLogger('MinIOStorage');

// ==================== 配置 ====================

interface MinIOConfig {
  endPoint: string;
  port: number;
  useSSL: boolean;
  accessKey: string;
  secretKey: string;
  bucket: string;
  publicUrl?: string;  // 公共访问 URL 前缀
}

function getMinIOConfig(): MinIOConfig {
  return {
    endPoint: process.env.MINIO_ENDPOINT || 'localhost',
    port: parseInt(process.env.MINIO_PORT || '9000'),
    useSSL: process.env.MINIO_USE_SSL === 'true',
    accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
    secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin',
    bucket: process.env.MINIO_BUCKET || 'ai-teaching',
    publicUrl: process.env.MINIO_PUBLIC_URL,
  };
}

// MinIO 客户端单例
let minioClient: Client | null = null;

/**
 * 获取 MinIO 客户端
 */
export function getMinIOClient(): Client {
  if (!minioClient) {
    const config = getMinIOConfig();
    minioClient = new Client({
      endPoint: config.endPoint,
      port: config.port,
      useSSL: config.useSSL,
      accessKey: config.accessKey,
      secretKey: config.secretKey,
    });
    log.info('MinIO client created', { 
      endPoint: config.endPoint, 
      port: config.port, 
      bucket: config.bucket 
    });
  }
  return minioClient;
}

/**
 * 确保存储桶存在
 */
export async function ensureBucket(): Promise<void> {
  const client = getMinIOClient();
  const config = getMinIOConfig();
  
  const exists = await client.bucketExists(config.bucket);
  if (!exists) {
    await client.makeBucket(config.bucket);
    log.info(`Created bucket: ${config.bucket}`);
    
    // 设置公开访问策略（可选）
    const policy = {
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: ['*'] },
          Action: ['s3:GetObject'],
          Resource: [`arn:aws:s3:::${config.bucket}/*`],
        },
      ],
    };
    
    try {
      await client.setBucketPolicy(config.bucket, JSON.stringify(policy));
      log.info(`Set public policy for bucket: ${config.bucket}`);
    } catch (error) {
      log.warn('Failed to set bucket policy:', error);
    }
  }
}

// ==================== 核心功能 ====================

/**
 * 上传文件
 * 
 * @param buffer - 文件数据
 * @param objectName - 对象名称（路径）
 * @param contentType - MIME 类型
 * @returns 上传结果
 */
export async function uploadFile(
  buffer: Buffer,
  objectName: string,
  contentType: string = 'application/octet-stream'
): Promise<{ success: boolean; url?: string; key?: string; error?: string }> {
  try {
    await ensureBucket();
    
    const client = getMinIOClient();
    const config = getMinIOConfig();
    
    await client.putObject(config.bucket, objectName, buffer, buffer.length, {
      'Content-Type': contentType,
    });
    
    log.info(`File uploaded: ${objectName}`);
    
    // 生成访问 URL
    const url = config.publicUrl 
      ? `${config.publicUrl}/${config.bucket}/${objectName}`
      : await getPresignedUrl(objectName);
    
    return {
      success: true,
      url,
      key: objectName,
    };
    
  } catch (error) {
    log.error('Failed to upload file:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * 从流上传文件
 */
export async function uploadStream(
  stream: Readable,
  objectName: string,
  size: number,
  contentType: string = 'application/octet-stream'
): Promise<{ success: boolean; url?: string; key?: string; error?: string }> {
  try {
    await ensureBucket();
    
    const client = getMinIOClient();
    const config = getMinIOConfig();
    
    await client.putObject(config.bucket, objectName, stream, size, {
      'Content-Type': contentType,
    });
    
    log.info(`Stream uploaded: ${objectName}`);
    
    const url = config.publicUrl 
      ? `${config.publicUrl}/${config.bucket}/${objectName}`
      : await getPresignedUrl(objectName);
    
    return { success: true, url, key: objectName };
    
  } catch (error) {
    log.error('Failed to upload stream:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * 从 URL 下载并上传
 */
export async function uploadFromUrl(
  url: string,
  objectName: string,
  contentType?: string
): Promise<{ success: boolean; url?: string; key?: string; error?: string }> {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      return {
        success: false,
        error: `Failed to fetch: ${response.status}`,
      };
    }
    
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    
    // 自动检测 Content-Type
    const finalContentType = contentType || response.headers.get('content-type') || 'application/octet-stream';
    
    return uploadFile(buffer, objectName, finalContentType);
    
  } catch (error) {
    log.error('Failed to upload from URL:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * 获取预签名 URL（临时访问链接）
 * 
 * @param objectName - 对象名称
 * @param expiry - 过期时间（秒），默认 1 小时
 * @returns 预签名 URL
 */
export async function getPresignedUrl(objectName: string, expiry: number = 3600): Promise<string> {
  const client = getMinIOClient();
  const config = getMinIOConfig();
  
  return await client.presignedGetObject(config.bucket, objectName, expiry);
}

/**
 * 获取文件内容
 */
export async function getFile(objectName: string): Promise<Buffer | null> {
  try {
    const client = getMinIOClient();
    const config = getMinIOConfig();
    
    const stream = await client.getObject(config.bucket, objectName);
    
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      stream.on('error', reject);
    });
    
  } catch (error) {
    log.error('Failed to get file:', error);
    return null;
  }
}

/**
 * 获取文件信息
 */
export async function getFileInfo(objectName: string): Promise<{
  exists: boolean;
  size?: number;
  contentType?: string;
  lastModified?: Date;
  error?: string;
}> {
  try {
    const client = getMinIOClient();
    const config = getMinIOConfig();
    
    const stat = await client.statObject(config.bucket, objectName);
    
    return {
      exists: true,
      size: stat.size,
      contentType: stat.metaData?.['content-type'],
      lastModified: stat.lastModified,
    };
    
  } catch (error) {
    if ((error as any).code === 'NoSuchKey') {
      return { exists: false };
    }
    return {
      exists: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * 删除文件
 */
export async function deleteFile(objectName: string): Promise<boolean> {
  try {
    const client = getMinIOClient();
    const config = getMinIOConfig();
    
    await client.removeObject(config.bucket, objectName);
    log.info(`File deleted: ${objectName}`);
    return true;
    
  } catch (error) {
    log.error('Failed to delete file:', error);
    return false;
  }
}

/**
 * 批量删除文件
 */
export async function deleteFiles(objectNames: string[]): Promise<void> {
  const client = getMinIOClient();
  const config = getMinIOConfig();
  
  await client.removeObjects(config.bucket, objectNames);
  log.info(`Deleted ${objectNames.length} files`);
}

/**
 * 列出文件
 */
export async function listFiles(prefix: string = ''): Promise<BucketItem[]> {
  const client = getMinIOClient();
  const config = getMinIOConfig();
  
  return new Promise((resolve, reject) => {
    const items: BucketItem[] = [];
    const stream = client.listObjects(config.bucket, prefix, true);
    
    stream.on('data', (obj: BucketItem) => items.push(obj));
    stream.on('end', () => resolve(items));
    stream.on('error', reject);
  });
}

/**
 * 复制文件
 */
export async function copyFile(
  sourceObjectName: string,
  destObjectName: string
): Promise<boolean> {
  try {
    const client = getMinIOClient();
    const config = getMinIOConfig();
    
    await client.copyObject(
      config.bucket,
      destObjectName,
      `/${config.bucket}/${sourceObjectName}`
    );
    
    log.info(`File copied: ${sourceObjectName} -> ${destObjectName}`);
    return true;
    
  } catch (error) {
    log.error('Failed to copy file:', error);
    return false;
  }
}

// ==================== OSS 兼容 API ====================

/**
 * 上传媒体文件（兼容 OSS API）
 */
export async function uploadMediaToOSS(options: {
  blob: Buffer | Blob;
  stageId: string;
  elementId: string;
  type: 'image' | 'video' | 'audio';
}): Promise<{ success: boolean; url?: string; key?: string; error?: string }> {
  const ext = options.type === 'image' ? 'png' : options.type === 'video' ? 'mp4' : 'mp3';
  const objectName = `media/${options.stageId}/${options.type}/${options.elementId}.${ext}`;
  
  const contentType = options.type === 'image' 
    ? 'image/png' 
    : options.type === 'video' 
      ? 'video/mp4' 
      : 'audio/mpeg';
  
  let buffer: Buffer;
  if (Buffer.isBuffer(options.blob)) {
    buffer = options.blob;
  } else {
    buffer = Buffer.from(await options.blob.arrayBuffer());
  }
  
  return uploadFile(buffer, objectName, contentType);
}

/**
 * 上传音频文件（兼容 OSS API）
 */
export async function uploadAudioToOSS(options: {
  blob: Buffer | Blob;
  stageId: string;
  audioId: string;
  format?: string;
}): Promise<{ success: boolean; url?: string; key?: string; error?: string }> {
  const ext = options.format || 'mp3';
  const objectName = `media/${options.stageId}/audio/${options.audioId}.${ext}`;
  
  let buffer: Buffer;
  if (Buffer.isBuffer(options.blob)) {
    buffer = options.blob;
  } else {
    buffer = Buffer.from(await options.blob.arrayBuffer());
  }
  
  return uploadFile(buffer, objectName, 'audio/mpeg');
}

/**
 * 获取 OSS 媒体 URL（兼容 OSS API）
 */
export async function getOSSMediaUrl(key: string): Promise<string | null> {
  const info = await getFileInfo(key);
  if (info.exists) {
    return getPresignedUrl(key);
  }
  return null;
}

// ==================== 导出 ====================

export default {
  getMinIOClient,
  ensureBucket,
  uploadFile,
  uploadStream,
  uploadFromUrl,
  getPresignedUrl,
  getFile,
  getFileInfo,
  deleteFile,
  deleteFiles,
  listFiles,
  copyFile,
  uploadMediaToOSS,
  uploadAudioToOSS,
  getOSSMediaUrl,
};
