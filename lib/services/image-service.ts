/**
 * 统一图片生成服务
 * 
 * 优先级：
 * 1. 如果用户在 OpenMAIC 设置中配置了图片提供商，使用该配置
 * 2. 否则使用 Coze 内置的图片生成 SDK（无需 API Key）
 */

import 'server-only';

import { generateImage } from '@/lib/media/image-providers';
import { resolveImageApiKey, resolveImageBaseUrl } from '@/lib/server/provider-config';
import { S3Storage, ImageGenerationClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import type { ImageProviderId, ImageGenerationOptions } from '@/lib/media/types';
import { createLogger } from '@/lib/logger';
import type { NextRequest } from 'next/server';

const log = createLogger('ImageService');

// 默认使用 Coze 内置图片生成
const USE_COZE_BUILTIN = true;

// 对象存储配置
function getStorage() {
  return new S3Storage({
    endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
    accessKey: '',
    secretKey: '',
    bucketName: process.env.COZE_BUCKET_NAME,
    region: 'cn-beijing',
  });
}

export interface GenerateImageOptions {
  prompt: string;
  negativePrompt?: string;
  width?: number;
  height?: number;
  aspectRatio?: '16:9' | '4:3' | '1:1' | '9:16';
  style?: string;
  provider?: ImageProviderId;
  model?: string;
  /** 从请求中提取的 headers，用于 Coze SDK */
  customHeaders?: Record<string, string>;
}

export interface GeneratedImageResult {
  success: boolean;
  url?: string; // 签名访问 URL
  key?: string; // 对象存储 key
  error?: string;
}

/**
 * 使用 Coze 内置 SDK 生成图片
 */
async function generateWithCozeBuiltin(
  options: GenerateImageOptions,
  customHeaders?: Record<string, string>
): Promise<{ url?: string; base64?: string }> {
  const config = new Config();
  const client = new ImageGenerationClient(config, customHeaders);

  // 计算尺寸
  let size = '2K';
  if (options.width && options.height) {
    // 确保尺寸在有效范围内 [2560x1440, 4096x4096]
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

/**
 * 生成图片并上传到对象存储
 */
export async function generateAndUploadImage(
  options: GenerateImageOptions,
  storagePath: string = 'images/'
): Promise<GeneratedImageResult> {
  try {
    const providerId = options.provider;
    let imageUrl: string | undefined;
    let imageBase64: string | undefined;

    // 如果指定了提供商且有 API Key，使用传统方式
    if (providerId) {
      const apiKey = resolveImageApiKey(providerId);
      if (apiKey) {
        log.info(`Using configured image provider: ${providerId}`);
        const model = options.model;
        const baseUrl = resolveImageBaseUrl(providerId);

        const genOptions: ImageGenerationOptions = {
          prompt: options.prompt,
          negativePrompt: options.negativePrompt,
          width: options.width,
          height: options.height,
          aspectRatio: options.aspectRatio || '4:3',
          style: options.style,
        };

        const result = await generateImage(
          { providerId, apiKey, baseUrl, model },
          genOptions
        );

        if (result.url) {
          imageUrl = result.url;
        } else if (result.base64) {
          imageBase64 = result.base64;
        }
      }
    }

    // 如果没有配置提供商或 API Key，使用 Coze 内置 SDK
    if (!imageUrl && !imageBase64) {
      log.info('Using Coze built-in image generation');
      const result = await generateWithCozeBuiltin(options, options.customHeaders);
      imageUrl = result.url;
      imageBase64 = result.base64;
    }

    // 处理 base64 图片
    if (!imageUrl && imageBase64) {
      const buffer = Buffer.from(imageBase64, 'base64');
      const uploadResult = await uploadImageBuffer(
        buffer,
        `${storagePath}${Date.now()}.png`,
        'image/png'
      );
      return uploadResult;
    }

    if (!imageUrl) {
      return { success: false, error: 'No image URL or base64 in response' };
    }

    // 下载图片并上传到对象存储
    const uploadResult = await uploadImageFromUrl(imageUrl, storagePath);
    return uploadResult;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log.error('Image generation error:', error);
    return { success: false, error: message };
  }
}

/**
 * 从请求中提取 headers 并生成图片
 * 用于 API 路由中调用
 */
export async function generateImageFromRequest(
  request: NextRequest,
  options: Omit<GenerateImageOptions, 'customHeaders'>
): Promise<GeneratedImageResult> {
  const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
  return generateAndUploadImage({
    ...options,
    customHeaders,
  });
}

/**
 * 从 URL 下载图片并上传到对象存储
 */
export async function uploadImageFromUrl(
  url: string,
  storagePath: string = 'images/'
): Promise<GeneratedImageResult> {
  try {
    const storage = getStorage();

    // 从 URL 下载并上传
    const key = await storage.uploadFromUrl({
      url,
      timeout: 60000,
    });

    // 生成签名访问 URL（有效期 30 天）
    const signedUrl = await storage.generatePresignedUrl({
      key,
      expireTime: 2592000, // 30 天
    });

    log.info(`Image uploaded: key=${key}`);

    return {
      success: true,
      url: signedUrl,
      key,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log.error('Image upload error:', error);
    return { success: false, error: message };
  }
}

/**
 * 从 Buffer 上传图片到对象存储
 */
export async function uploadImageBuffer(
  buffer: Buffer,
  fileName: string,
  contentType: string = 'image/png'
): Promise<GeneratedImageResult> {
  try {
    const storage = getStorage();

    const key = await storage.uploadFile({
      fileContent: buffer,
      fileName,
      contentType,
    });

    const signedUrl = await storage.generatePresignedUrl({
      key,
      expireTime: 2592000,
    });

    return {
      success: true,
      url: signedUrl,
      key,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log.error('Image upload error:', error);
    return { success: false, error: message };
  }
}

/**
 * 获取图片访问 URL
 */
export async function getImageUrl(key: string, expireTime: number = 2592000): Promise<string> {
  const storage = getStorage();
  return storage.generatePresignedUrl({ key, expireTime });
}
