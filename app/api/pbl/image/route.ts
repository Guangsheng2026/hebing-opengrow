/**
 * PBL Image Generation API
 *
 * 转发到主项目的图片生成服务
 */

import { NextRequest } from 'next/server';
import { apiError, apiSuccess } from '@/lib/server/api-response';
import { createLogger } from '@/lib/logger';
import { generateImage, aspectRatioToDimensions } from '@/lib/media/image-providers';
import { resolveImageApiKey, resolveImageBaseUrl } from '@/lib/server/provider-config';
import type { ImageProviderId } from '@/lib/media/types';
import { ImageGenerationClient, Config } from 'coze-coding-dev-sdk';

const log = createLogger('PBL-Image');

export const maxDuration = 60;

interface PBLImageRequest {
  prompt: string;
  negativePrompt?: string;
  width?: number;
  height?: number;
  aspectRatio?: string;
  style?: string;
}

/**
 * 使用 Coze 内置 SDK 生成图片
 */
async function generateWithCozeBuiltin(
  options: PBLImageRequest,
  customHeaders?: Record<string, string>
): Promise<{ url?: string; base64?: string }> {
  const config = new Config();
  const client = new ImageGenerationClient(config, customHeaders);

  // 计算尺寸
  let size = '2K';
  if (options.width && options.height) {
    const minSize = 2560;
    const maxSize = 4096;
    const width = Math.min(maxSize, Math.max(minSize, options.width));
    const height = Math.min(maxSize, Math.max(minSize, options.height));
    size = `${width}x${height}`;
  }

  const response = await client.generate({
    prompt: options.prompt,
    size,
    watermark: false,
  });

  const helper = client.getResponseHelper(response);

  if (!helper.success) {
    throw new Error(helper.errorMessages.join('; ') || 'Image generation failed');
  }

  return {
    url: helper.imageUrls[0],
    base64: helper.imageB64List[0],
  };
}

export async function POST(req: NextRequest) {
  try {
    const body: PBLImageRequest = await req.json();

    if (!body.prompt) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'Missing prompt');
    }

    log.info(`PBL Image request: prompt="${body.prompt.slice(0, 80)}..."`);

    // 提取 customHeaders for Coze SDK
    const customHeaders: Record<string, string> = {};
    req.headers.forEach((value, key) => {
      if (key.startsWith('x-')) {
        customHeaders[key] = value;
      }
    });

    // Resolve dimensions from aspect ratio if not explicitly set
    if (!body.width && !body.height && body.aspectRatio) {
      const dims = aspectRatioToDimensions(body.aspectRatio);
      body.width = dims.width;
      body.height = dims.height;
    }

    // 使用 Coze 内置 SDK 生成图片
    const result = await generateWithCozeBuiltin(body, customHeaders);

    return apiSuccess({ 
      url: result.url,
      base64: result.base64 
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('SensitiveContent') || message.includes('sensitive information')) {
      log.warn(`Image blocked by content safety filter: ${message}`);
      return apiError('CONTENT_SENSITIVE', 400, message);
    }
    log.error('PBL Image generation error:', error);
    return apiError('INTERNAL_ERROR', 500, message);
  }
}
