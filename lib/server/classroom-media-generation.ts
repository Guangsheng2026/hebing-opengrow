/**
 * Server-side media and TTS generation for classrooms.
 *
 * Generates image/video files and TTS audio for a classroom,
 * uploads them to OSS, and returns serving URL mappings.
 */

import 'server-only';

import { promises as fs } from 'fs';
import path from 'path';
import { createLogger } from '@/lib/logger';
import { CLASSROOMS_DIR } from '@/lib/server/classroom-storage';
import { generateImage } from '@/lib/media/image-providers';
import { generateVideo, normalizeVideoOptions } from '@/lib/media/video-providers';
import { generateTTS } from '@/lib/audio/tts-providers';
import { DEFAULT_TTS_VOICES, TTS_PROVIDERS, getTTSVoices } from '@/lib/audio/constants';
import { IMAGE_PROVIDERS } from '@/lib/media/image-providers';
import { VIDEO_PROVIDERS } from '@/lib/media/video-providers';
import { isMediaPlaceholder } from '@/lib/store/media-generation';
import {
  getServerImageProviders,
  getServerVideoProviders,
  getServerTTSProviders,
  resolveImageApiKey,
  resolveImageBaseUrl,
  resolveVideoApiKey,
  resolveVideoBaseUrl,
  resolveTTSApiKey,
  resolveTTSBaseUrl,
} from '@/lib/server/provider-config';
import { ImageGenerationClient, Config, S3Storage } from 'coze-coding-dev-sdk';
import type { SceneOutline } from '@/lib/types/generation';
import type { Scene } from '@/lib/types/stage';
import type { SpeechAction } from '@/lib/types/action';
import type { ImageProviderId } from '@/lib/media/types';
import type { VideoProviderId } from '@/lib/media/types';
import type { TTSProviderId } from '@/lib/audio/types';
import { splitLongSpeechActions } from '@/lib/audio/tts-utils';

const log = createLogger('ClassroomMedia');

// ---------------------------------------------------------------------------
// OSS Upload Helper
// ---------------------------------------------------------------------------

let s3Storage: S3Storage | null = null;

function getS3Storage(): S3Storage | null {
  if (!s3Storage) {
    const endpointUrl = process.env.COZE_BUCKET_ENDPOINT_URL;
    const bucketName = process.env.COZE_BUCKET_NAME;
    
    if (!endpointUrl || !bucketName) {
      log.warn('OSS not configured, falling back to local file storage');
      return null;
    }
    
    s3Storage = new S3Storage({
      endpointUrl,
      accessKey: '',
      secretKey: '',
      bucketName,
      region: 'cn-beijing',
    });
  }
  return s3Storage;
}

async function uploadToOSS(
  buffer: Buffer,
  key: string,
  contentType: string,
): Promise<string | null> {
  const storage = getS3Storage();
  if (!storage) return null;
  
  try {
    await storage.uploadFile({
      fileContent: buffer,
      fileName: key,
      contentType,
    });
    
    const url = await storage.generatePresignedUrl({
      key,
      expireTime: 7 * 24 * 60 * 60, // 7 days
    });
    
    log.info(`Uploaded to OSS: ${key}`);
    return url;
  } catch (err) {
    log.error(`Failed to upload to OSS: ${key}`, err);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function ensureDir(dir: string) {
  await fs.mkdir(dir, { recursive: true });
}

const DOWNLOAD_TIMEOUT_MS = 120_000; // 2 minutes
const DOWNLOAD_MAX_SIZE = 100 * 1024 * 1024; // 100 MB

async function downloadToBuffer(url: string): Promise<Buffer> {
  const resp = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!resp.ok) throw new Error(`Download failed: ${resp.status} ${resp.statusText}`);
  const contentLength = Number(resp.headers.get('content-length') || 0);
  if (contentLength > DOWNLOAD_MAX_SIZE) {
    throw new Error(`File too large: ${contentLength} bytes (max ${DOWNLOAD_MAX_SIZE})`);
  }
  return Buffer.from(await resp.arrayBuffer());
}

function mediaServingUrl(baseUrl: string, classroomId: string, subPath: string): string {
  return `${baseUrl}/api/classroom-media/${classroomId}/${subPath}`;
}

// ---------------------------------------------------------------------------
// Image / Video generation
// ---------------------------------------------------------------------------

export async function generateMediaForClassroom(
  outlines: SceneOutline[],
  classroomId: string,
  baseUrl: string,
): Promise<Record<string, string>> {
  const mediaDir = path.join(CLASSROOMS_DIR, classroomId, 'media');
  await ensureDir(mediaDir);

  // Collect all media generation requests from outlines
  const requests = outlines.flatMap((o) => o.mediaGenerations ?? []);
  if (requests.length === 0) return {};

  // Resolve providers
  const imageProviderIds = Object.keys(getServerImageProviders());
  const videoProviderIds = Object.keys(getServerVideoProviders());

  const mediaMap: Record<string, string> = {};

  // Separate image and video requests, generate each type sequentially
  // but run the two types in parallel (providers often have limited concurrency).
  const imageRequests = requests.filter((r) => r.type === 'image' && imageProviderIds.length > 0);
  const videoRequests = requests.filter((r) => r.type === 'video' && videoProviderIds.length > 0);

  const generateImages = async () => {
    for (const req of imageRequests) {
      try {
        let buf: Buffer | undefined;
        let ext: string = 'png';
        
        // 首先尝试使用配置的图片提供商
        if (imageProviderIds.length > 0) {
          const providerId = imageProviderIds[0] as ImageProviderId;
          const apiKey = resolveImageApiKey(providerId);
          
          if (apiKey) {
            const providerConfig = IMAGE_PROVIDERS[providerId];
            const model = providerConfig?.models?.[0]?.id;

            const result = await generateImage(
              { providerId, apiKey, baseUrl: resolveImageBaseUrl(providerId), model },
              { prompt: req.prompt, aspectRatio: req.aspectRatio || '16:9' },
            );

            if (result.base64) {
              buf = Buffer.from(result.base64, 'base64');
            } else if (result.url) {
              buf = await downloadToBuffer(result.url);
              const urlExt = path.extname(new URL(result.url).pathname).replace('.', '');
              ext = ['png', 'jpg', 'jpeg', 'webp'].includes(urlExt) ? urlExt : 'png';
            } else {
              log.warn(`Image generation returned no data for ${req.elementId}`);
            }
          }
        }
        
        // 如果没有配置图片提供商，使用 Coze 内置图片生成
        if (!buf) {
          log.info(`Using Coze built-in image generation for ${req.elementId}`);
          const config = new Config();
          const client = new ImageGenerationClient(config);
          
          const result = await client.generate({
            prompt: req.prompt,
            size: '2K',
            watermark: false,
          });
          
          const helper = client.getResponseHelper(result);
          if (!helper.success) {
            log.warn(`Coze image generation failed for ${req.elementId}: ${helper.errorMessages.join('; ')}`);
            continue;
          }
          
          if (helper.imageUrls[0]) {
            buf = await downloadToBuffer(helper.imageUrls[0]);
          } else if (helper.imageB64List[0]) {
            buf = Buffer.from(helper.imageB64List[0], 'base64');
          } else {
            log.warn(`Coze image generation returned no data for ${req.elementId}`);
            continue;
          }
        }

        if (!buf) {
          log.warn(`No image data generated for ${req.elementId}`);
          continue;
        }

        const filename = `${req.elementId}.${ext}`;
        const ossKey = `media/${classroomId}/image/${filename}`;
        const contentType = ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/webp';
        
        // 优先上传到 OSS
        const ossUrl = await uploadToOSS(buf, ossKey, contentType);
        if (ossUrl) {
          mediaMap[req.elementId] = ossUrl;
          log.info(`Generated image (OSS): ${filename}`);
        } else {
          // 回退到本地文件系统
          await fs.writeFile(path.join(mediaDir, filename), buf);
          mediaMap[req.elementId] = mediaServingUrl(baseUrl, classroomId, `media/${filename}`);
          log.info(`Generated image (local): ${filename}`);
        }
      } catch (err) {
        log.warn(`Image generation failed for ${req.elementId}:`, err);
      }
    }
  };

  const generateVideos = async () => {
    for (const req of videoRequests) {
      try {
        const providerId = videoProviderIds[0] as VideoProviderId;
        const apiKey = resolveVideoApiKey(providerId);
        if (!apiKey) {
          log.warn(`No API key for video provider "${providerId}", skipping ${req.elementId}`);
          continue;
        }
        const providerConfig = VIDEO_PROVIDERS[providerId];
        const model = providerConfig?.models?.[0]?.id;

        const normalized = normalizeVideoOptions(providerId, {
          prompt: req.prompt,
          aspectRatio: (req.aspectRatio as '16:9' | '4:3' | '1:1' | '9:16') || '16:9',
        });

        const result = await generateVideo(
          { providerId, apiKey, baseUrl: resolveVideoBaseUrl(providerId), model },
          normalized,
        );

        const buf = await downloadToBuffer(result.url);
        const filename = `${req.elementId}.mp4`;
        const ossKey = `media/${classroomId}/video/${filename}`;
        
        // 优先上传到 OSS
        const ossUrl = await uploadToOSS(buf, ossKey, 'video/mp4');
        if (ossUrl) {
          mediaMap[req.elementId] = ossUrl;
          log.info(`Generated video (OSS): ${filename}`);
        } else {
          // 回退到本地文件系统
          await fs.writeFile(path.join(mediaDir, filename), buf);
          mediaMap[req.elementId] = mediaServingUrl(baseUrl, classroomId, `media/${filename}`);
          log.info(`Generated video (local): ${filename}`);
        }
      } catch (err) {
        log.warn(`Video generation failed for ${req.elementId}:`, err);
      }
    }
  };

  await Promise.all([generateImages(), generateVideos()]);

  return mediaMap;
}

// ---------------------------------------------------------------------------
// Placeholder replacement in scene content
// ---------------------------------------------------------------------------

export function replaceMediaPlaceholders(scenes: Scene[], mediaMap: Record<string, string>): void {
  if (Object.keys(mediaMap).length === 0) return;

  for (const scene of scenes) {
    if (scene.type !== 'slide') continue;
    const canvas = (
      scene.content as {
        canvas?: { elements?: Array<{ id: string; src?: string; type?: string }> };
      }
    )?.canvas;
    if (!canvas?.elements) continue;

    for (const el of canvas.elements) {
      if (
        (el.type === 'image' || el.type === 'video') &&
        typeof el.src === 'string' &&
        isMediaPlaceholder(el.src) &&
        mediaMap[el.src]
      ) {
        el.src = mediaMap[el.src];
      }
    }
  }
}

// ---------------------------------------------------------------------------
// TTS generation
// ---------------------------------------------------------------------------

/**
 * Select an appropriate voice for the given language and provider.
 * Prefers a voice matching the language; falls back to default if none found.
 */
function selectVoiceForLanguage(
  providerId: TTSProviderId,
  language: 'zh-CN' | 'en-US',
): string {
  const voices = getTTSVoices(providerId);

  // Normalize language for comparison (zh-CN matches 'zh-CN' or 'zh')
  const targetLang = language === 'zh-CN' ? 'zh' : 'en';

  // Find a voice matching the target language
  const matchingVoice = voices.find((v) => v.language.toLowerCase().startsWith(targetLang));
  if (matchingVoice) {
    return matchingVoice.id;
  }

  // Fall back to provider default
  return DEFAULT_TTS_VOICES[providerId] || 'default';
}

export interface TTSGenerationOptions {
  /** User's preferred TTS provider (e.g., 'coze-tts', 'openai-tts') */
  providerId?: string;
  /** User's preferred voice ID for the teacher (e.g., 'zh_female_xiaohe_uranus_bigtts') */
  voice?: string;
  /** Speech speed (provider-specific range) */
  speed?: number;
}

export async function generateTTSForClassroom(
  scenes: Scene[],
  classroomId: string,
  baseUrl: string,
  language: 'zh-CN' | 'en-US' = 'zh-CN',
  ttsOptions?: TTSGenerationOptions,
): Promise<void> {
  const audioDir = path.join(CLASSROOMS_DIR, classroomId, 'audio');
  await ensureDir(audioDir);

  // Resolve TTS provider (exclude browser-native-tts)
  const ttsProviderIds = Object.keys(getServerTTSProviders()).filter(
    (id) => id !== 'browser-native-tts',
  );
  if (ttsProviderIds.length === 0) {
    log.warn('No server TTS provider configured, skipping TTS generation');
    return;
  }

  // Determine provider: user preference > coze-tts (built-in) > first available
  let providerId: TTSProviderId;
  if (ttsOptions?.providerId && ttsProviderIds.includes(ttsOptions.providerId)) {
    providerId = ttsOptions.providerId as TTSProviderId;
  } else if (ttsProviderIds.includes('coze-tts')) {
    providerId = 'coze-tts';
  } else {
    providerId = ttsProviderIds[0] as TTSProviderId;
  }

  const providerConfig = TTS_PROVIDERS[providerId];
  const apiKey = resolveTTSApiKey(providerId);

  // Skip API key check for providers that don't require it (like coze-tts)
  if (providerConfig?.requiresApiKey !== false && !apiKey) {
    log.warn(`No API key for TTS provider "${providerId}", skipping TTS generation`);
    return;
  }
  const ttsBaseUrl = resolveTTSBaseUrl(providerId) || TTS_PROVIDERS[providerId]?.defaultBaseUrl;
  
  // Determine default voice: user preference > language-based selection
  const defaultVoice = ttsOptions?.voice || selectVoiceForLanguage(providerId, language);
  log.info(`Using TTS provider "${providerId}" with default voice "${defaultVoice}" for language "${language}"`);
  const format = TTS_PROVIDERS[providerId]?.supportedFormats?.[0] || 'mp3';

  for (const scene of scenes) {
    if (!scene.actions) continue;

    // Split long speech actions into multiple shorter ones before TTS generation,
    // mirroring the client-side approach. Each sub-action gets its own audio file.
    scene.actions = splitLongSpeechActions(scene.actions, providerId);

    for (const action of scene.actions) {
      if (action.type !== 'speech' || !(action as SpeechAction).text) continue;
      const speechAction = action as SpeechAction;
      const audioId = `tts_${action.id}`;

      // Voice priority: action.voice > user default > language-based
      const voiceToUse = speechAction.voice || defaultVoice;

      try {
        const result = await generateTTS(
          { providerId, apiKey, baseUrl: ttsBaseUrl, voice: voiceToUse, speed: speechAction.speed ?? ttsOptions?.speed },
          speechAction.text,
        );

        const filename = `${audioId}.${format}`;
        const ossKey = `media/${classroomId}/audio/${filename}`;
        const contentType = format === 'mp3' ? 'audio/mpeg' : 'audio/wav';
        
        // 转换为 Buffer
        const audioBuffer = Buffer.isBuffer(result.audio) ? result.audio : Buffer.from(result.audio);
        
        // 优先上传到 OSS
        const ossUrl = await uploadToOSS(audioBuffer, ossKey, contentType);
        if (ossUrl) {
          speechAction.audioId = audioId;
          speechAction.audioUrl = ossUrl;
          log.info(`Generated TTS (OSS): ${filename} (${audioBuffer.length} bytes)`);
        } else {
          // 回退到本地文件系统
          await fs.writeFile(path.join(audioDir, filename), audioBuffer);
          speechAction.audioId = audioId;
          speechAction.audioUrl = mediaServingUrl(baseUrl, classroomId, `audio/${filename}`);
          log.info(`Generated TTS (local): ${filename} (${audioBuffer.length} bytes)`);
        }
      } catch (err) {
        log.warn(`TTS generation failed for action ${action.id}:`, err);
      }
    }
  }
}
