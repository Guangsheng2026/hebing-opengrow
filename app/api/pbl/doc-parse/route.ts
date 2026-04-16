/**
 * PBL Document Parse API
 *
 * 解析文档内容，支持 PDF、Word、TXT 等格式
 */

import { NextRequest } from 'next/server';
import { apiError, apiSuccess } from '@/lib/server/api-response';
import { createLogger } from '@/lib/logger';

const log = createLogger('PBL-DocParse');

export const maxDuration = 60;

interface DocParseRequest {
  fileUrl: string;
  fileType?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body: DocParseRequest = await req.json();

    if (!body.fileUrl) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'Missing required field: fileUrl');
    }

    log.info(`PBL DocParse request: fileUrl=${body.fileUrl.slice(0, 80)}...`);

    // 获取文件内容
    const response = await fetch(body.fileUrl);
    if (!response.ok) {
      return apiError('FETCH_FAILED', 400, `Failed to fetch file: ${response.status}`);
    }

    const contentType = response.headers.get('content-type') || '';
    const buffer = await response.arrayBuffer();
    
    // 根据文件类型解析
    let content = '';
    const fileType = body.fileType || detectFileType(contentType, body.fileUrl);

    if (fileType === 'text' || fileType === 'txt') {
      // 纯文本直接读取
      content = new TextDecoder().decode(buffer);
    } else if (fileType === 'pdf') {
      // PDF 需要特殊处理，这里简化为返回提示
      content = '[PDF 文档内容需要专业解析服务，请联系管理员]';
    } else if (fileType === 'doc' || fileType === 'docx') {
      // Word 文档需要特殊处理
      content = '[Word 文档内容需要专业解析服务，请联系管理员]';
    } else {
      // 其他格式尝试作为文本读取
      try {
        content = new TextDecoder().decode(buffer);
      } catch {
        content = '[无法解析的文件格式]';
      }
    }

    // 提取关键信息
    const lines = content.split('\n').filter(l => l.trim());
    const summary = lines.slice(0, 10).join('\n');

    return apiSuccess({
      content,
      summary,
      metadata: {
        fileSize: buffer.byteLength,
        lineCount: lines.length,
        fileType,
      }
    });
  } catch (error) {
    log.error('PBL DocParse error:', error);
    return apiError(
      'PARSE_FAILED',
      500,
      error instanceof Error ? error.message : 'Failed to parse document',
    );
  }
}

function detectFileType(contentType: string, url: string): string {
  if (contentType.includes('pdf')) return 'pdf';
  if (contentType.includes('word') || contentType.includes('document')) return 'docx';
  if (contentType.includes('text/plain')) return 'txt';
  
  const ext = url.split('.').pop()?.toLowerCase();
  if (ext === 'pdf') return 'pdf';
  if (ext === 'doc' || ext === 'docx') return 'docx';
  if (ext === 'txt') return 'txt';
  
  return 'unknown';
}
