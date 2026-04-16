import { NextRequest, NextResponse } from 'next/server';
import { S3Storage } from 'coze-coding-dev-sdk';
import { createLogger } from '@/lib/logger';

const log = createLogger('MediaUploadAPI');

// Initialize S3Storage singleton
let storage: S3Storage | null = null;

function getStorage(): S3Storage {
  if (!storage) {
    storage = new S3Storage({
      endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
      accessKey: '',
      secretKey: '',
      bucketName: process.env.COZE_BUCKET_NAME,
      region: 'cn-beijing',
    });
  }
  return storage;
}

/**
 * POST /api/media/upload
 * Upload media file (image/video/audio) to OSS
 * 
 * Request body (multipart/form-data):
 * - file: File blob
 * - fileName: Original file name
 * - type: 'image' | 'video' | 'audio'
 * - stageId: Stage ID for organizing files
 * - elementId: Element ID (optional, for media files)
 * 
 * Response:
 * - success: boolean
 * - key: OSS object key
 * - url: Presigned URL (valid for 7 days)
 */
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    
    const file = formData.get('file') as File | null;
    const fileName = formData.get('fileName') as string | null;
    const type = formData.get('type') as string | null;
    const stageId = formData.get('stageId') as string | null;
    const elementId = formData.get('elementId') as string | null;

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'Missing file' },
        { status: 400 }
      );
    }

    if (!stageId) {
      return NextResponse.json(
        { success: false, error: 'Missing stageId' },
        { status: 400 }
      );
    }

    // Determine content type
    const contentType = file.type || getContentType(type, fileName);
    
    // Build file path in OSS: media/{stageId}/{type}/{elementId}.{ext}
    const ext = getFileExtension(fileName) || getDefaultExtension(type);
    const ossFileName = elementId 
      ? `media/${stageId}/${type || 'media'}/${elementId}.${ext}`
      : `media/${stageId}/${type || 'media'}/${Date.now()}.${ext}`;

    // Read file content as buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Upload to OSS
    const storage = getStorage();
    const key = await storage.uploadFile({
      fileContent: buffer,
      fileName: ossFileName,
      contentType,
    });

    // Generate presigned URL (valid for 7 days)
    const url = await storage.generatePresignedUrl({
      key,
      expireTime: 7 * 24 * 60 * 60, // 7 days
    });

    log.info(`Uploaded media file: ${key}, size: ${buffer.length} bytes`);

    return NextResponse.json({
      success: true,
      key,
      url,
    });
  } catch (error) {
    log.error('Media upload failed:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: error instanceof Error ? error.message : 'Upload failed' 
      },
      { status: 500 }
    );
  }
}

/**
 * GET /api/media/upload?key=xxx
 * Get presigned URL for an existing OSS object
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const key = searchParams.get('key');

    if (!key) {
      return NextResponse.json(
        { success: false, error: 'Missing key' },
        { status: 400 }
      );
    }

    const storage = getStorage();
    
    // Check if file exists
    const exists = await storage.fileExists({ fileKey: key });
    if (!exists) {
      return NextResponse.json(
        { success: false, error: 'File not found' },
        { status: 404 }
      );
    }

    // Generate presigned URL
    const url = await storage.generatePresignedUrl({
      key,
      expireTime: 7 * 24 * 60 * 60, // 7 days
    });

    return NextResponse.json({
      success: true,
      url,
    });
  } catch (error) {
    log.error('Get media URL failed:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: error instanceof Error ? error.message : 'Failed to get URL' 
      },
      { status: 500 }
    );
  }
}

// Helper functions
function getContentType(type: string | null, fileName: string | null): string {
  if (type === 'image') return 'image/png';
  if (type === 'video') return 'video/mp4';
  if (type === 'audio') return 'audio/mpeg';
  
  // Try to guess from file name
  if (fileName) {
    const ext = getFileExtension(fileName);
    if (ext === 'png') return 'image/png';
    if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
    if (ext === 'webp') return 'image/webp';
    if (ext === 'mp4') return 'video/mp4';
    if (ext === 'mp3') return 'audio/mpeg';
    if (ext === 'wav') return 'audio/wav';
  }
  
  return 'application/octet-stream';
}

function getFileExtension(fileName: string | null): string | undefined {
  if (!fileName) return undefined;
  const parts = fileName.split('.');
  return parts.length > 1 ? parts[parts.length - 1].toLowerCase() : undefined;
}

function getDefaultExtension(type: string | null): string {
  if (type === 'image') return 'png';
  if (type === 'video') return 'mp4';
  if (type === 'audio') return 'mp3';
  return 'bin';
}
