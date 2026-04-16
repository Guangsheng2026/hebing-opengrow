/**
 * OpenMAIC API 服务层
 * 
 * 实训系统通过此服务调用 OpenMAIC 的底层能力：
 * - 图片生成
 * - TTS 语音生成
 * - 场景动作生成
 * 
 * 设计原则：
 * 1. 复用 OpenMAIC API，避免重复造轮子
 * 2. 提供实训系统友好的接口
 * 3. 处理错误和重试逻辑
 */

import { createLogger } from '@/lib/logger';

const log = createLogger('openmaic-service');

// ==================== 类型定义 ====================

/**
 * 图片生成选项
 */
export interface ImageGenerationOptions {
  prompt: string;
  negativePrompt?: string;
  width?: number;
  height?: number;
  aspectRatio?: '16:9' | '4:3' | '1:1' | '9:16';
  style?: string;
}

/**
 * 图片生成结果
 */
export interface ImageGenerationResult {
  success: boolean;
  url?: string;  // 图片 URL
  base64?: string;  // Base64 编码
  format?: string;
  width?: number;
  height?: number;
  error?: string;
}

/**
 * TTS 生成选项
 */
export interface TTSGenerationOptions {
  text: string;
  audioId: string;
  providerId: string;
  voice: string;
  speed?: number;
}

/**
 * TTS 生成结果
 */
export interface TTSGenerationResult {
  success: boolean;
  audioId?: string;
  base64?: string;
  format?: string;
  error?: string;
}

/**
 * 动作生成选项
 */
export interface ActionGenerationOptions {
  outline: {
    id: string;
    title: string;
    type: string;
    description?: string;
  };
  allOutlines: Array<{
    id: string;
    title: string;
    type: string;
  }>;
  content: {
    type: string;
    [key: string]: any;
  };
  stageId: string;
  agents?: Array<{
    id: string;
    name: string;
    role: string;
  }>;
  previousSpeeches?: string[];
  userProfile?: string;
}

/**
 * 动作生成结果
 */
export interface ActionGenerationResult {
  success: boolean;
  scene?: {
    id: string;
    actions: Array<{
      type: string;
      [key: string]: any;
    }>;
  };
  previousSpeeches?: string[];
  error?: string;
}

// ==================== API 调用函数 ====================

/**
 * 获取基础 URL
 */
function getBaseUrl(): string {
  return process.env.COZE_PROJECT_DOMAIN_DEFAULT || 'http://localhost:5000';
}

/**
 * 生成图片
 * 
 * 调用 /api/generate/image
 */
export async function generateImage(
  options: ImageGenerationOptions,
  headers?: Record<string, string>
): Promise<ImageGenerationResult> {
  try {
    const baseUrl = getBaseUrl();
    
    const response = await fetch(`${baseUrl}/api/generate/image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify({
        prompt: options.prompt,
        negativePrompt: options.negativePrompt,
        width: options.width,
        height: options.height,
        aspectRatio: options.aspectRatio,
        style: options.style,
      }),
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      log.error('[图片生成失败]', { error: data.error, status: response.status });
      return {
        success: false,
        error: data.error || `HTTP ${response.status}`,
      };
    }

    return {
      success: true,
      url: data.result?.url,
      base64: data.result?.base64,
      format: data.result?.format,
      width: data.result?.width,
      height: data.result?.height,
    };
  } catch (error) {
    log.error('[图片生成异常]', { error });
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * 生成 TTS 语音
 * 
 * 调用 /api/generate/tts
 */
export async function generateTTS(
  options: TTSGenerationOptions,
  headers?: Record<string, string>
): Promise<TTSGenerationResult> {
  try {
    const baseUrl = getBaseUrl();
    
    const response = await fetch(`${baseUrl}/api/generate/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify({
        text: options.text,
        audioId: options.audioId,
        ttsProviderId: options.providerId,
        ttsVoice: options.voice,
        ttsSpeed: options.speed,
      }),
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      log.error('[TTS 生成失败]', { error: data.error, status: response.status });
      return {
        success: false,
        error: data.error || `HTTP ${response.status}`,
      };
    }

    return {
      success: true,
      audioId: data.audioId,
      base64: data.base64,
      format: data.format,
    };
  } catch (error) {
    log.error('[TTS 生成异常]', { error });
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * 生成场景动作
 * 
 * 调用 /api/generate/scene-actions
 */
export async function generateSceneActions(
  options: ActionGenerationOptions,
  headers?: Record<string, string>
): Promise<ActionGenerationResult> {
  try {
    const baseUrl = getBaseUrl();
    
    const response = await fetch(`${baseUrl}/api/generate/scene-actions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify({
        outline: options.outline,
        allOutlines: options.allOutlines,
        content: options.content,
        stageId: options.stageId,
        agents: options.agents,
        previousSpeeches: options.previousSpeeches,
        userProfile: options.userProfile,
      }),
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      log.error('[动作生成失败]', { error: data.error, status: response.status });
      return {
        success: false,
        error: data.error || `HTTP ${response.status}`,
      };
    }

    return {
      success: true,
      scene: data.scene,
      previousSpeeches: data.previousSpeeches,
    };
  } catch (error) {
    log.error('[动作生成异常]', { error });
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// ==================== 批量生成函数 ====================

/**
 * 批量生成 TTS
 */
export async function generateTTSBatch(
  items: Array<{
    text: string;
    audioId: string;
    voice: string;
  }>,
  providerId: string = 'coze-tts',
  headers?: Record<string, string>
): Promise<Map<string, TTSGenerationResult>> {
  const results = new Map<string, TTSGenerationResult>();
  
  // 并行生成
  const promises = items.map(async (item) => {
    const result = await generateTTS(
      {
        text: item.text,
        audioId: item.audioId,
        providerId,
        voice: item.voice,
      },
      headers
    );
    results.set(item.audioId, result);
  });
  
  await Promise.all(promises);
  
  return results;
}
