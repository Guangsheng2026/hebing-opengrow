/**
 * 本地文件存储模块
 * 
 * 替代 OSS 对象存储，使用本地文件系统存储文件
 * 适用于开发环境和简单的生产部署
 */

import fs from 'fs/promises';
import path from 'path';
import { createWriteStream, existsSync, mkdirSync } from 'fs';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';
import { createLogger } from '@/lib/logger';

const log = createLogger('LocalStorage');

// ==================== 配置 ====================

// 上传目录根路径
const UPLOAD_ROOT = process.env.UPLOAD_ROOT || process.cwd() + '/uploads';

// 公共访问 URL 前缀
const PUBLIC_URL_PREFIX = process.env.PUBLIC_URL_PREFIX || '/uploads';

// 最大文件大小（默认 50MB）
const MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE || '52428800');

// 允许的文件类型
const ALLOWED_TYPES: Record<string, string[]> = {
  image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico'],
  video: ['mp4', 'webm', 'mov', 'avi', 'mkv'],
  audio: ['mp3', 'wav', 'ogg', 'm4a', 'aac'],
  document: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt'],
};

// ==================== 工具函数 ====================

/**
 * 确保目录存在
 */
async function ensureDir(dirPath: string): Promise<void> {
  if (!existsSync(dirPath)) {
    mkdirSync(dirPath, { recursive: true });
    log.debug(`Created directory: ${dirPath}`);
  }
}

/**
 * 获取文件扩展名
 */
function getExtension(filename: string): string {
  return path.extname(filename).toLowerCase().slice(1);
}

/**
 * 获取 MIME 类型
 */
function getMimeType(extension: string): string {
  const mimeTypes: Record<string, string> = {
    // 图片
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    ico: 'image/x-icon',
    // 视频
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    avi: 'video/x-msvideo',
    mkv: 'video/x-matroska',
    // 音频
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
    // 文档
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    txt: 'text/plain',
  };
  return mimeTypes[extension] || 'application/octet-stream';
}

/**
 * 生成唯一文件名
 */
function generateUniqueFilename(originalName: string): string {
  const ext = path.extname(originalName);
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  return `${timestamp}-${random}${ext}`;
}

/**
 * 验证文件类型
 */
function validateFileType(filename: string, allowedCategory?: string): boolean {
  if (!allowedCategory) return true;
  
  const ext = getExtension(filename);
  const allowed = ALLOWED_TYPES[allowedCategory];
  
  if (!allowed) {
    log.warn(`Unknown file category: ${allowedCategory}`);
    return true;
  }
  
  return allowed.includes(ext);
}

// ==================== 核心功能 ====================

/**
 * 上传文件到本地存储
 * 
 * @param file - 文件数据（Buffer 或 Blob）
 * @param options - 上传选项
 * @returns 上传结果
 */
export async function uploadFile(
  file: Buffer | Blob | ReadableStream,
  options: {
    filename: string;
    path?: string;        // 存储子路径，如 'media/images/'
    category?: string;    // 文件类别：image, video, audio, document
    maxSize?: number;     // 最大文件大小
  }
): Promise<{
  success: boolean;
  url?: string;
  key?: string;
  error?: string;
}> {
  try {
    const { filename, path: subPath = '', category, maxSize = MAX_FILE_SIZE } = options;
    
    // 验证文件类型
    if (!validateFileType(filename, category)) {
      return {
        success: false,
        error: `File type not allowed for category: ${category}`,
      };
    }
    
    // 转换为 Buffer
    let buffer: Buffer;
    if (Buffer.isBuffer(file)) {
      buffer = file;
    } else if (file instanceof Blob) {
      buffer = Buffer.from(await file.arrayBuffer());
    } else {
      // ReadableStream
      const reader = file.getReader();
      const chunks: Uint8Array[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
      }
      buffer = Buffer.concat(chunks);
    }
    
    // 验证文件大小
    if (buffer.length > maxSize) {
      return {
        success: false,
        error: `File size exceeds limit: ${buffer.length} > ${maxSize}`,
      };
    }
    
    // 生成存储路径
    const uniqueFilename = generateUniqueFilename(filename);
    const relativePath = subPath ? `${subPath}/${uniqueFilename}` : uniqueFilename;
    const fullPath = path.join(UPLOAD_ROOT, relativePath);
    
    // 确保目录存在
    await ensureDir(path.dirname(fullPath));
    
    // 写入文件
    await fs.writeFile(fullPath, buffer);
    
    log.info(`File uploaded: ${relativePath} (${buffer.length} bytes)`);
    
    return {
      success: true,
      url: `${PUBLIC_URL_PREFIX}/${relativePath}`,
      key: relativePath,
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
 * 从 URL 下载并上传到本地存储
 * 
 * @param url - 文件 URL
 * @param options - 上传选项
 * @returns 上传结果
 */
export async function uploadFromUrl(
  url: string,
  options: {
    path?: string;
    category?: string;
    filename?: string;
  }
): Promise<{
  success: boolean;
  url?: string;
  key?: string;
  error?: string;
}> {
  try {
    // 从 URL 获取文件
    const response = await fetch(url);
    if (!response.ok) {
      return {
        success: false,
        error: `Failed to fetch: ${response.status} ${response.statusText}`,
      };
    }
    
    // 获取文件名
    let filename = options.filename;
    if (!filename) {
      const urlPath = new URL(url).pathname;
      filename = path.basename(urlPath) || `download-${Date.now()}`;
    }
    
    // 转换为 Buffer
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    
    return uploadFile(buffer, {
      ...options,
      filename,
    });
    
  } catch (error) {
    log.error('Failed to upload from URL:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * 获取文件访问 URL
 * 
 * @param key - 文件存储路径
 * @returns 访问 URL
 */
export function getFileUrl(key: string): string {
  return `${PUBLIC_URL_PREFIX}/${key}`;
}

/**
 * 获取文件信息
 * 
 * @param key - 文件存储路径
 * @returns 文件信息
 */
export async function getFileInfo(key: string): Promise<{
  exists: boolean;
  size?: number;
  mimeType?: string;
  createdAt?: Date;
  error?: string;
}> {
  try {
    const fullPath = path.join(UPLOAD_ROOT, key);
    const stats = await fs.stat(fullPath);
    
    return {
      exists: true,
      size: stats.size,
      mimeType: getMimeType(getExtension(key)),
      createdAt: stats.birthtime,
    };
    
  } catch (error) {
    if ((error as any).code === 'ENOENT') {
      return { exists: false };
    }
    return {
      exists: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * 读取文件内容
 * 
 * @param key - 文件存储路径
 * @returns 文件 Buffer
 */
export async function readFile(key: string): Promise<Buffer | null> {
  try {
    const fullPath = path.join(UPLOAD_ROOT, key);
    return await fs.readFile(fullPath);
  } catch (error) {
    log.error('Failed to read file:', error);
    return null;
  }
}

/**
 * 删除文件
 * 
 * @param key - 文件存储路径
 * @returns 是否成功
 */
export async function deleteFile(key: string): Promise<boolean> {
  try {
    const fullPath = path.join(UPLOAD_ROOT, key);
    await fs.unlink(fullPath);
    log.info(`File deleted: ${key}`);
    return true;
  } catch (error) {
    if ((error as any).code === 'ENOENT') {
      log.warn(`File not found: ${key}`);
      return true;
    }
    log.error('Failed to delete file:', error);
    return false;
  }
}

/**
 * 列出目录下的文件
 * 
 * @param prefix - 路径前缀
 * @returns 文件列表
 */
export async function listFiles(prefix: string = ''): Promise<string[]> {
  try {
    const fullPath = path.join(UPLOAD_ROOT, prefix);
    const files = await fs.readdir(fullPath, { recursive: true });
    return files.map(f => f.toString());
  } catch (error) {
    if ((error as any).code === 'ENOENT') {
      return [];
    }
    throw error;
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
  const filename = `${options.elementId}.${ext}`;
  const subPath = `media/${options.stageId}/${options.type}`;
  
  return uploadFile(options.blob, {
    filename,
    path: subPath,
    category: options.type,
  });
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
  const filename = `${options.audioId}.${ext}`;
  const subPath = `media/${options.stageId}/audio`;
  
  return uploadFile(options.blob, {
    filename,
    path: subPath,
    category: 'audio',
  });
}

/**
 * 获取 OSS 媒体 URL（兼容 OSS API）
 */
export async function getOSSMediaUrl(key: string): Promise<string | null> {
  const info = await getFileInfo(key);
  if (info.exists) {
    return getFileUrl(key);
  }
  return null;
}

// ==================== 导出 ====================

export default {
  uploadFile,
  uploadFromUrl,
  getFileUrl,
  getFileInfo,
  readFile,
  deleteFile,
  listFiles,
  uploadMediaToOSS,
  uploadAudioToOSS,
  getOSSMediaUrl,
};
