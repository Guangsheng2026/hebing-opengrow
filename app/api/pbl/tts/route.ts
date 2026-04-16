/**
 * PBL TTS API
 *
 * 转发到主项目的 TTS 服务
 */

import { NextRequest } from 'next/server';
import { generateTTS } from '@/lib/audio/tts-providers';
import { resolveTTSApiKey, resolveTTSBaseUrl } from '@/lib/server/provider-config';
import type { TTSProviderId } from '@/lib/audio/types';
import { createLogger } from '@/lib/logger';
import { apiError, apiSuccess } from '@/lib/server/api-response';

const log = createLogger('PBL-TTS');

export const maxDuration = 30;

interface PBLTTSRequest {
  text: string;
  voice?: string;
  speed?: number;
  providerId?: TTSProviderId;
}

export async function POST(req: NextRequest) {
  try {
    const body: PBLTTSRequest = await req.json();
    const { text, voice, speed, providerId } = body;

    if (!text) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'Missing required field: text');
    }

    log.info(`PBL TTS request: textLen=${text.length}, voice=${voice || 'default'}`);

    // 默认使用 Doubao TTS（与主项目一致）
    const ttsProviderId: TTSProviderId = providerId || 'doubao-tts';
    const ttsVoice = voice || 'zh_female_shuangkuaisisi_moon_bigtts';

    // 解析 API Key 和 BaseUrl
    const apiKey = resolveTTSApiKey(ttsProviderId);
    const baseUrl = resolveTTSBaseUrl(ttsProviderId);

    if (!apiKey) {
      return apiError('MISSING_API_KEY', 400, `Missing API key for TTS provider: ${ttsProviderId}`);
    }

    // 构建配置
    const config = {
      providerId: ttsProviderId,
      voice: ttsVoice,
      speed: speed ?? 1.0,
      apiKey,
      baseUrl,
    };

    // 生成音频
    const { audio, format } = await generateTTS(config, text);

    // 转换为 base64
    const base64 = Buffer.from(audio).toString('base64');

    return apiSuccess({
      audioId: `pbl-tts-${Date.now()}`,
      base64,
      format,
    });
  } catch (error) {
    log.error('PBL TTS generation error:', error);
    return apiError(
      'GENERATION_FAILED',
      500,
      error instanceof Error ? error.message : String(error),
    );
  }
}
