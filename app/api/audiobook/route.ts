/**
 * 听书 API
 *
 * 为教材和书籍提供语音朗读服务，复用项目已有的 TTS 系统
 *
 * POST /api/audiobook
 * - text: 要朗读的文本
 * - voice: 声音ID（可选，默认使用 Coze 内置语音）
 * - speed: 语速（可选，默认 1.0）
 *
 * GET /api/audiobook/voices
 * - 返回可用的声音列表
 */

import { NextRequest, NextResponse } from 'next/server';
import { generateTTS } from '@/lib/audio/tts-providers';
import { TTS_PROVIDERS, DEFAULT_TTS_VOICES } from '@/lib/audio/constants';
import type { TTSProviderId } from '@/lib/audio/types';
import { createLogger } from '@/lib/logger';
import { apiError, apiSuccess } from '@/lib/server/api-response';

const log = createLogger('Audiobook API');

export const maxDuration = 60;

// 默认使用 Coze TTS（内置，免费）
const DEFAULT_PROVIDER: TTSProviderId = 'coze-tts';

// 有声书推荐声音
const AUDIOBOOK_VOICES = {
  'coze-tts': {
    children: 'zh_female_xueayi_saturn_bigtts', // 雪爱 - 儿童有声书
    male: 'zh_male_dayi_saturn_bigtts', // 大益 - 男声播音
    female: 'zh_female_xiaohe_uranus_bigtts', // 小何 - 女声通用
  },
  'qwen-tts': {
    children: 'Bella', // 萌宝
    male: 'Ethan', // 晨煦
    female: 'Cherry', // 芊悦
  },
};

/**
 * POST - 生成音频
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      text,
      voice,
      speed = 1.0,
      providerId = DEFAULT_PROVIDER,
    } = body as {
      text: string;
      voice?: string;
      speed?: number;
      providerId?: TTSProviderId;
    };

    if (!text || typeof text !== 'string') {
      return apiError('MISSING_REQUIRED_FIELD', 400, '缺少要朗读的文本');
    }

    // 限制单次请求的文本长度
    if (text.length > 4000) {
      return apiError(
        'INVALID_REQUEST',
        400,
        `文本过长（${text.length}字），请分段朗读（最大4000字）`
      );
    }

    // 获取声音配置
    const provider = TTS_PROVIDERS[providerId];
    if (!provider) {
      return apiError('INVALID_REQUEST', 400, `不支持的语音提供商: ${providerId}`);
    }

    // 如果需要 API Key 但未配置，回退到 Coze TTS
    let actualProviderId = providerId;
    if (provider.requiresApiKey && providerId !== 'coze-tts') {
      // 检查是否配置了 API Key（这里简化处理，实际应该从设置中获取）
      actualProviderId = 'coze-tts';
      log.info(`Provider ${providerId} requires API key, falling back to coze-tts`);
    }

    // 使用默认声音或用户指定的声音
    const actualVoice = voice || AUDIOBOOK_VOICES['coze-tts'].female;

    log.info(
      `Generating audiobook: provider=${actualProviderId}, voice=${actualVoice}, textLen=${text.length}`
    );

    // 生成音频
    const { audio, format } = await generateTTS(
      {
        providerId: actualProviderId,
        voice: actualVoice,
        speed,
      },
      text
    );

    // 返回 base64 编码的音频
    const base64 = Buffer.from(audio).toString('base64');

    return apiSuccess({
      audio: base64,
      format,
      providerId: actualProviderId,
      voice: actualVoice,
    });
  } catch (error) {
    log.error('Audiobook generation error:', error);
    return apiError(
      'GENERATION_FAILED',
      500,
      error instanceof Error ? error.message : '音频生成失败'
    );
  }
}

/**
 * GET - 获取可用的声音列表
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const action = searchParams.get('action');

  if (action === 'voices') {
    // 返回推荐的有声书声音
    const recommendedVoices = Object.entries(AUDIOBOOK_VOICES).map(([providerId, voices]) => ({
      providerId,
      providerName: TTS_PROVIDERS[providerId as TTSProviderId]?.name || providerId,
      requiresApiKey: TTS_PROVIDERS[providerId as TTSProviderId]?.requiresApiKey || false,
      voices: Object.entries(voices).map(([type, voiceId]) => {
        const voiceInfo = TTS_PROVIDERS[providerId as TTSProviderId]?.voices.find(
          (v) => v.id === voiceId
        );
        return {
          id: voiceId,
          type, // children, male, female
          name: voiceInfo?.name || voiceId,
          gender: voiceInfo?.gender,
        };
      }),
    }));

    return apiSuccess({ providers: recommendedVoices });
  }

  // 默认返回所有可用提供商
  const providers = Object.values(TTS_PROVIDERS).map((p) => ({
    id: p.id,
    name: p.name,
    requiresApiKey: p.requiresApiKey,
    voiceCount: p.voices.length,
    defaultVoice: DEFAULT_TTS_VOICES[p.id],
  }));

  return apiSuccess({ providers });
}
