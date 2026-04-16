/**
 * OSS Media Storage Utilities
 * 
 * Provides functions to upload and retrieve media files from OSS.
 * This ensures media files persist across page refreshes and devices.
 */

import { createLogger } from '@/lib/logger';

const log = createLogger('OSSMedia');

export interface UploadResult {
  success: boolean;
  key?: string;
  url?: string;
  error?: string;
}

/**
 * Upload a blob to OSS
 */
export async function uploadMediaToOSS(options: {
  blob: Blob;
  stageId: string;
  elementId: string;
  type: 'image' | 'video' | 'audio';
  mimeType?: string;
}): Promise<UploadResult> {
  const { blob, stageId, elementId, type, mimeType } = options;

  try {
    const formData = new FormData();
    formData.append('file', blob, `${elementId}.${getExtension(type)}`);
    formData.append('fileName', `${elementId}.${getExtension(type)}`);
    formData.append('type', type);
    formData.append('stageId', stageId);
    formData.append('elementId', elementId);

    const response = await fetch('/api/media/upload', {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || `Upload failed: ${response.status}`);
    }

    const data = await response.json();
    
    if (!data.success) {
      throw new Error(data.error || 'Upload failed');
    }

    log.info(`Uploaded ${type} to OSS: ${data.key}`);

    return {
      success: true,
      key: data.key,
      url: data.url,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    log.error(`Failed to upload ${type} to OSS:`, message);
    return {
      success: false,
      error: message,
    };
  }
}

/**
 * Get presigned URL for an OSS object
 */
export async function getOSSMediaUrl(key: string): Promise<string | null> {
  try {
    const response = await fetch(`/api/media/upload?key=${encodeURIComponent(key)}`);
    
    if (!response.ok) {
      log.warn(`Failed to get OSS URL for key: ${key}`);
      return null;
    }

    const data = await response.json();
    
    if (!data.success || !data.url) {
      return null;
    }

    return data.url;
  } catch (error) {
    log.error('Failed to get OSS URL:', error);
    return null;
  }
}

/**
 * Upload audio blob to OSS
 */
export async function uploadAudioToOSS(options: {
  blob: Blob;
  stageId: string;
  audioId: string;
  format?: string;
}): Promise<UploadResult> {
  const { blob, stageId, audioId, format = 'mp3' } = options;

  try {
    const formData = new FormData();
    formData.append('file', blob, `${audioId}.${format}`);
    formData.append('fileName', `${audioId}.${format}`);
    formData.append('type', 'audio');
    formData.append('stageId', stageId);
    formData.append('elementId', audioId);

    const response = await fetch('/api/media/upload', {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || `Upload failed: ${response.status}`);
    }

    const data = await response.json();
    
    if (!data.success) {
      throw new Error(data.error || 'Upload failed');
    }

    log.info(`Uploaded audio to OSS: ${data.key}`);

    return {
      success: true,
      key: data.key,
      url: data.url,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    log.error('Failed to upload audio to OSS:', message);
    return {
      success: false,
      error: message,
    };
  }
}

// Helper
function getExtension(type: 'image' | 'video' | 'audio'): string {
  switch (type) {
    case 'image':
      return 'png';
    case 'video':
      return 'mp4';
    case 'audio':
      return 'mp3';
    default:
      return 'bin';
  }
}
