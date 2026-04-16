/**
 * 实训 TTS 服务
 * 
 * 复用 OpenMAIC 的 TTS 能力，为实训场景提供语音合成：
 * 1. 角色语音配置
 * 2. 对话语音生成（通过 /api/generate/tts）
 * 3. 批量语音生成
 */

import { createLogger } from '@/lib/logger';
import { nanoid } from 'nanoid';
import { generateTTS as generateTTSViaAPI } from './openmaic-service';

const log = createLogger('training-tts-service');

// ==================== 类型定义 ====================

/**
 * TTS 提供商
 */
export type TTSProvider = 'coze' | 'openai' | 'azure' | 'elevenlabs';

/**
 * 语音配置
 */
export interface VoiceConfig {
  provider: TTSProvider;
  voiceId: string;
  speed?: number;
  pitch?: number;
}

/**
 * 角色语音映射
 */
export interface CharacterVoiceMapping {
  characterId: string;
  characterName: string;
  gender: 'male' | 'female';
  role: string;
  voiceConfig: VoiceConfig;
}

/**
 * TTS 生成结果
 */
export interface TTSResult {
  audioUrl: string;
  ossKey?: string;
  duration: number;
}

// ==================== 默认语音配置 ====================

/**
 * 可用的女性语音列表（从 constants.ts 同步）
 */
const FEMALE_VOICES = [
  'zh_female_xiaohe_uranus_bigtts',  // 小何
  'zh_female_vv_uranus_bigtts',       // Vivi
  'zh_female_xueayi_saturn_bigtts',   // 雪爱 (儿童有声书)
];

/**
 * 可用的男性语音列表（从 constants.ts 同步）
 */
const MALE_VOICES = [
  'zh_male_m191_uranus_bigtts',       // 云舟
  'zh_male_taocheng_uranus_bigtts',   // 小天
  'zh_male_dayi_saturn_bigtts',       // 大益
];

/**
 * 角色类型到性别映射（仅当角色没有 gender 字段时使用）
 */
const ROLE_GENDER_MAP: Record<string, 'male' | 'female'> = {
  evaluator: 'male',
  mentor: 'male',
  expert: 'male',
  collaborator: 'female',
  stakeholder: 'male',  // 默认值，实际应根据角色名判断
  opponent: 'male',
};

// ==================== 核心服务 ====================

/**
 * 根据角色名推断性别（中文姓名特征）
 */
function inferGenderFromName(name: string): 'male' | 'female' | null {
  // 常见女性名字特征
  const femalePatterns = [
    /婷$/, /娜$/, /莉$/, /敏$/, /芳$/, /娟$/, /琳$/, /霞$/, /燕$/, /丽$/,
    /女士$/, /小姐$/, /阿姨$/, /姐姐$/, /妹$/,
    /张婷/, /李女士/, /王芳/, /刘敏/, /陈娜/,
    /红梅/, /桂兰/, // 常见女性名字
  ];
  
  // 常见男性名字特征
  const malePatterns = [
    /浩$/, /强$/, /伟$/, /军$/, /勇$/, /杰$/, /磊$/, /明$/, /华$/, /鹏$/,
    /先生$/, /大哥$/, /叔叔$/, /哥哥$/, /弟$/,
    /王浩/, /张伟/, /李强/, /刘军/, /陈勇/,
    /建国/, /卫/, /伟$/, /涛/, // 常见男性名字
  ];
  
  for (const pattern of femalePatterns) {
    if (pattern.test(name)) return 'female';
  }
  
  for (const pattern of malePatterns) {
    if (pattern.test(name)) return 'male';
  }
  
  return null;
}

// ⭐ 角色音色缓存（确保同一角色每次使用相同音色）
const characterVoiceCache: Map<string, string> = new Map();

/**
 * 为角色分配语音
 * 
 * ⚠️ 重要：同一角色每次调用都会返回相同的音色（通过缓存）
 */
export function assignVoiceToCharacter(
  character: {
    id: string;
    name: string;
    role: string;
    gender?: 'male' | 'female';
  },
  provider: TTSProvider = 'coze'
): CharacterVoiceMapping {
  // ⭐ 直接使用传入的 gender（必须有，场景生成器已确保）
  const gender: 'male' | 'female' = character.gender || 'male';
  
  // ⭐ 检查缓存：同一角色使用相同的音色
  const cacheKey = `${character.id}_${gender}`;
  let voiceId = characterVoiceCache.get(cacheKey);
  
  if (!voiceId) {
    // 根据角色 ID 的哈希值选择音色（确保同一角色每次选择相同音色）
    const voiceList = gender === 'female' ? FEMALE_VOICES : MALE_VOICES;
    const hash = character.id.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
    voiceId = voiceList[hash % voiceList.length];
    
    // 缓存音色
    characterVoiceCache.set(cacheKey, voiceId);
    
    log.info('[分配语音] 新角色', {
      characterId: character.id,
      characterName: character.name,
      role: character.role,
      gender,
      voiceId,
    });
  } else {
    log.info('[分配语音] 使用缓存', {
      characterId: character.id,
      characterName: character.name,
      voiceId,
    });
  }
  
  return {
    characterId: character.id,
    characterName: character.name,
    gender,
    role: character.role,
    voiceConfig: {
      provider,
      voiceId,
      speed: 1.0,
    },
  };
}

/**
 * 批量为角色分配语音
 */
export function assignVoicesToCharacters(
  characters: Array<{
    id: string;
    name: string;
    role: string;
    gender?: 'male' | 'female';
  }>,
  provider: TTSProvider = 'coze'
): CharacterVoiceMapping[] {
  return characters.map(char => assignVoiceToCharacter(char, provider));
}

/**
 * 生成单条语音
 * 
 * 通过 /api/generate/tts 调用 OpenMAIC 的 TTS 能力
 */
export async function generateTTS(
  text: string,
  voiceConfig: VoiceConfig,
  options?: {
    customHeaders?: Record<string, string>;
    baseUrl?: string;
  }
): Promise<TTSResult> {
  const { provider, voiceId, speed = 1.0 } = voiceConfig;
  
  try {
    // 转换提供商名称
    const providerId = provider === 'coze' ? 'coze-tts' : provider;
    
    // 调用 OpenMAIC API
    const result = await generateTTSViaAPI(
      {
        text,
        audioId: `tts-${nanoid(8)}`,
        providerId,
        voice: voiceId,
        speed,
      },
      options?.customHeaders
    );
    
    if (!result.success) {
      throw new Error(result.error || 'TTS 生成失败');
    }
    
    // 将 Base64 转为 Data URL
    const audioUrl = result.base64 
      ? `data:audio/${result.format || 'mp3'};base64,${result.base64}`
      : '';
    
    return {
      audioUrl,
      duration: estimateAudioDuration(text),
    };
  } catch (error) {
    log.error('[TTS 生成失败]', { error, text: text.slice(0, 50) });
    throw error;
  }
}

/**
 * 估算音频时长（秒）
 */
function estimateAudioDuration(text: string): number {
  // 中文平均语速：约 3-4 字/秒
  // 英文平均语速：约 150 词/分钟
  const chineseChars = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
  const englishWords = (text.match(/[a-zA-Z]+/g) || []).length;
  
  const chineseDuration = chineseChars / 3.5;
  const englishDuration = englishWords / 2.5;
  
  return Math.ceil(chineseDuration + englishDuration);
}

/**
 * 批量生成对话语音
 */
export async function generateDialogueTTS(
  dialogues: Array<{
    id: string;
    speakerId: string;
    content: string;
  }>,
  voiceMappings: CharacterVoiceMapping[],
  options?: {
    customHeaders?: Record<string, string>;
    baseUrl?: string;
  }
): Promise<Map<string, TTSResult>> {
  const results = new Map<string, TTSResult>();
  
  // 并行生成语音
  const promises = dialogues.map(async (dialogue) => {
    const voiceMapping = voiceMappings.find(m => m.characterId === dialogue.speakerId);
    
    if (!voiceMapping) {
      log.warn(`[找不到角色语音配置] ${dialogue.speakerId}`);
      return;
    }
    
    try {
      const result = await generateTTS(
        dialogue.content,
        voiceMapping.voiceConfig,
        options
      );
      results.set(dialogue.id, result);
    } catch (error) {
      log.error(`[对话 TTS 生成失败] ${dialogue.id}`, { error });
    }
  });
  
  await Promise.all(promises);
  
  return results;
}

/**
 * 为场景生成所有角色的语音配置
 */
export async function generateScenarioTTSConfig(
  scenarioId: string,
  characters: Array<{
    id: string;
    name: string;
    role: string;
    gender?: 'male' | 'female';
  }>,
  provider: TTSProvider = 'coze'
): Promise<{
  voiceMappings: CharacterVoiceMapping[];
}> {
  const voiceMappings = assignVoicesToCharacters(characters, provider);
  
  log.info('[场景语音配置生成完成]', {
    scenarioId,
    characterCount: characters.length,
  });
  
  return {
    voiceMappings,
  };
}

// ==================== 导出 ====================

export const TrainingTTSService = {
  assignVoiceToCharacter,
  assignVoicesToCharacters,
  generateTTS,
  generateDialogueTTS,
  generateScenarioTTSConfig,
  estimateAudioDuration,
};

export default TrainingTTSService;
