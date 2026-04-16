/**
 * 统一模型配置服务
 * 
 * 配置优先级：数据库 > 环境变量 > 代码默认值
 * 
 * 这个服务确保：
 * 1. 扣子部署：开箱即用，使用内置模型
 * 2. 私有部署：配置环境变量即可切换模型
 * 3. 运行时：管理员可通过数据库动态切换模型
 */

import { getSupabaseClient } from '@/storage/database';
import { createCozeModel } from '@/lib/ai/coze-adapter';
import { createLogger } from '@/lib/logger';
import type { ProviderId } from '@/lib/ai/providers';

const log = createLogger('ModelConfigService');

// ============ 类型定义 ============

/** 模型类型（按用途分类） */
export type ModelType = 'llm' | 'image' | 'video' | 'tts' | 'asr' | 'embedding';

/** 模型配置 */
export interface ModelConfig {
  /** 提供商 ID（coze, openai, deepseek 等） */
  provider: string;
  /** 模型 ID */
  modelId: string;
  /** 完整模型字符串（provider/modelId 格式） */
  modelString: string;
  /** API Key（扣子内置模型为空） */
  apiKey?: string;
  /** 自定义 API 端点 */
  baseUrl?: string;
  /** 默认参数（temperature, max_tokens 等） */
  defaultParams?: Record<string, unknown>;
  /** 是否来自数据库配置 */
  fromDatabase: boolean;
}

/** 解析后的可用模型 */
export interface ResolvedModel {
  /** LanguageModel 实例（用于 ai SDK） */
  model: any;
  /** 配置信息 */
  config: ModelConfig;
}

// ============ 代码默认值（扣子内置模型，开箱即用） ============

const DEFAULT_MODELS: Record<ModelType, { provider: string; modelId: string }> = {
  llm:      { provider: 'coze', modelId: 'doubao-seed-1-8-251228' },      // 多模态 Agent 优化模型（默认）
  image:    { provider: 'coze', modelId: 'doubao-seed-2-0-pro-260215' },  // 复用 LLM 生成图片描述
  video:    { provider: 'coze', modelId: 'doubao-seed-2-0-pro-260215' },  // 复用 LLM
  tts:      { provider: 'coze', modelId: 'doubao-seed-2-0-pro-260215' },  // 复用 LLM（实际 TTS 有独立接口）
  asr:      { provider: 'coze', modelId: 'doubao-seed-2-0-pro-260215' },  // 复用 LLM
  embedding:{ provider: 'coze', modelId: 'doubao-seed-2-0-pro-260215' },  // 复用 LLM
};

// ============ 环境变量映射 ============

const ENV_VAR_MAP: Record<ModelType, { model: string; apiKey: string; baseUrl: string }> = {
  llm:       { model: 'DEFAULT_LLM_MODEL',       apiKey: 'LLM_API_KEY',       baseUrl: 'LLM_BASE_URL' },
  image:     { model: 'DEFAULT_IMAGE_MODEL',     apiKey: 'IMAGE_API_KEY',     baseUrl: 'IMAGE_BASE_URL' },
  video:     { model: 'DEFAULT_VIDEO_MODEL',     apiKey: 'VIDEO_API_KEY',     baseUrl: 'VIDEO_BASE_URL' },
  tts:       { model: 'DEFAULT_TTS_MODEL',       apiKey: 'TTS_API_KEY',       baseUrl: 'TTS_BASE_URL' },
  asr:       { model: 'DEFAULT_ASR_MODEL',       apiKey: 'ASR_API_KEY',       baseUrl: 'ASR_BASE_URL' },
  embedding: { model: 'DEFAULT_EMBEDDING_MODEL', apiKey: 'EMBEDDING_API_KEY', baseUrl: 'EMBEDDING_BASE_URL' },
};

// ============ 数据库查询 ============

/** 缓存数据库配置，避免重复查询 */
let configCache: {
  data: Record<ModelType, ModelConfig | null> | null;
  timestamp: number;
} | null = null;

const CACHE_TTL = 30 * 1000; // 30 秒缓存

/**
 * 从数据库获取模型配置
 */
async function getModelConfigFromDB(modelType: ModelType): Promise<ModelConfig | null> {
  try {
    const client = getSupabaseClient();
    
    // 1. 先查 global_model_settings 获取默认模型 ID
    const { data: globalSettings, error: globalError } = await client
      .from('global_model_settings')
      .select(`default_${modelType}_model`)
      .limit(1)
      .maybeSingle();
    
    if (globalError) {
      log.warn(`查询全局设置失败: ${globalError.message}`);
    }
    
    const defaultModelId = (globalSettings as Record<string, unknown>)?.[`default_${modelType}_model`] as string | undefined;
    
    // 2. 查询模型详细配置
    let query = client
      .from('ai_model_configs')
      .select('model_id, provider, api_endpoint, default_params, is_default, is_enabled')
      .eq('model_type', modelType)
      .eq('is_enabled', true);
    
    if (defaultModelId) {
      // 如果有全局默认模型，优先查它
      query = query.eq('model_id', defaultModelId);
    } else {
      // 否则查 is_default = true 的
      query = query.eq('is_default', true);
    }
    
    const { data: modelConfig, error: modelError } = await query
      .limit(1)
      .maybeSingle();
    
    if (modelError || !modelConfig) {
      return null;
    }
    
    return {
      provider: modelConfig.provider,
      modelId: modelConfig.model_id,
      modelString: `${modelConfig.provider}:${modelConfig.model_id}`,
      baseUrl: modelConfig.api_endpoint || undefined,
      defaultParams: modelConfig.default_params || undefined,
      fromDatabase: true,
    };
  } catch (error) {
    log.error(`数据库查询失败: ${error}`);
    return null;
  }
}

/**
 * 从环境变量获取模型配置
 */
function getModelConfigFromEnv(modelType: ModelType): ModelConfig | null {
  const envMap = ENV_VAR_MAP[modelType];
  const modelString = process.env[envMap.model];
  
  if (!modelString) return null;
  
  // 解析 modelString（格式：provider:modelId 或 modelId）
  let provider: string;
  let modelId: string;
  
  if (modelString.includes(':')) {
    [provider, modelId] = modelString.split(':');
  } else if (modelString.includes('/')) {
    [provider, modelId] = modelString.split('/');
  } else {
    // 只有 modelId，尝试从环境变量推断 provider
    provider = process.env.DEFAULT_PROVIDER || 'openai';
    modelId = modelString;
  }
  
  return {
    provider,
    modelId,
    modelString: `${provider}:${modelId}`,
    apiKey: process.env[envMap.apiKey] || undefined,
    baseUrl: process.env[envMap.baseUrl] || undefined,
    fromDatabase: false,
  };
}

/**
 * 获取代码默认配置（扣子内置模型）
 */
function getDefaultConfig(modelType: ModelType): ModelConfig {
  const defaultModel = DEFAULT_MODELS[modelType];
  return {
    provider: defaultModel.provider,
    modelId: defaultModel.modelId,
    modelString: `${defaultModel.provider}:${defaultModel.modelId}`,
    fromDatabase: false,
  };
}

// ============ 公共 API ============

/**
 * 获取模型配置（统一入口）
 * 
 * 优先级：数据库 > 环境变量 > 代码默认值
 * 
 * @param modelType 模型类型
 * @param skipCache 是否跳过缓存
 */
export async function getModelConfig(modelType: ModelType, skipCache = false): Promise<ModelConfig> {
  // 检查缓存
  const now = Date.now();
  if (!skipCache && configCache && (now - configCache.timestamp) < CACHE_TTL) {
    const cached = configCache.data?.[modelType];
    if (cached) return cached;
  }
  
  // 1. 尝试数据库
  const dbConfig = await getModelConfigFromDB(modelType);
  if (dbConfig) {
    log.debug(`[DB] ${modelType} -> ${dbConfig.modelString}`);
    // 更新缓存
    if (!configCache) {
      configCache = { data: {} as Record<ModelType, ModelConfig | null>, timestamp: now };
    }
    if (configCache.data) {
      configCache.data[modelType] = dbConfig;
    }
    return dbConfig;
  }
  
  // 2. 尝试环境变量
  const envConfig = getModelConfigFromEnv(modelType);
  if (envConfig) {
    log.debug(`[ENV] ${modelType} -> ${envConfig.modelString}`);
    return envConfig;
  }
  
  // 3. 代码默认值
  const defaultConfig = getDefaultConfig(modelType);
  log.debug(`[DEFAULT] ${modelType} -> ${defaultConfig.modelString}`);
  return defaultConfig;
}

/**
 * 获取 LLM 模型实例（用于 ai SDK）
 * 
 * 这个函数返回一个可以直接用于 streamText/generateText 的模型实例
 */
export async function getLLMModel(modelType: ModelType = 'llm'): Promise<ResolvedModel> {
  const config = await getModelConfig(modelType);
  
  // 扣子内置模型使用特殊适配器
  if (config.provider === 'coze') {
    const model = createCozeModel({ modelId: config.modelId });
    return { model, config };
  }
  
  // 其他提供商需要动态导入
  const { getModel } = await import('@/lib/ai/providers');
  const { resolveApiKey, resolveBaseUrl } = await import('@/lib/server/provider-config');
  
  const apiKey = config.apiKey || resolveApiKey(config.provider, '');
  const baseUrl = config.baseUrl || resolveBaseUrl(config.provider);
  
  const { model } = getModel({
    providerId: config.provider as ProviderId,
    modelId: config.modelId,
    apiKey,
    baseUrl,
  });
  
  return { model, config };
}

/**
 * 获取模型字符串（用于 coze-coding-dev-sdk）
 * 
 * 这个函数返回可以直接传给 SDK 的模型 ID
 */
export async function getModelId(modelType: ModelType = 'llm'): Promise<string> {
  const config = await getModelConfig(modelType);
  return config.modelId;
}

/**
 * 获取完整模型配置字符串（provider:modelId 格式）
 */
export async function getModelString(modelType: ModelType = 'llm'): Promise<string> {
  const config = await getModelConfig(modelType);
  return config.modelString;
}

/**
 * 清除配置缓存（用于管理员更新配置后刷新）
 */
export function clearConfigCache(): void {
  configCache = null;
  log.info('模型配置缓存已清除');
}

// ============ 便捷导出 ============

/**
 * 获取默认 LLM 模型（最常用的快捷方式）
 */
export async function getDefaultLLMModel(): Promise<ResolvedModel> {
  return getLLMModel('llm');
}

/**
 * 获取图片生成模型
 */
export async function getImageModel(): Promise<ResolvedModel> {
  return getLLMModel('image');
}

/**
 * 获取 TTS 模型
 */
export async function getTTSModel(): Promise<ResolvedModel> {
  return getLLMModel('tts');
}

// ============ coze-coding-dev-sdk 便捷函数 ============

/**
 * 创建 LLM 调用函数（用于替代硬编码的 LLMClient）
 * 
 * 这个函数返回一个可以直接调用的 AI 函数，
 * 自动处理不同提供商的调用方式。
 * 
 * @example
 * ```typescript
 * // 旧代码
 * const { LLMClient } = await import('coze-coding-dev-sdk');
 * const llmClient = new LLMClient();
 * const response = await llmClient.invoke([...], { model: 'doubao-xxx' });
 * 
 * // 新代码
 * const { invokeLLM, streamLLM, modelId } = await createLLMCaller();
 * const response = await invokeLLM([...], { temperature: 0.7 });
 * ```
 */
export async function createLLMCaller(modelType: ModelType = 'llm'): Promise<{
  /** 模型 ID */
  modelId: string;
  /** 提供商 */
  provider: string;
  /** 非流式调用 */
  invoke: (messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>, options?: { temperature?: number; maxTokens?: number }) => Promise<string>;
  /** 流式调用 */
  stream: (messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>, options?: { temperature?: number; maxTokens?: number }) => AsyncGenerator<string>;
}> {
  const config = await getModelConfig(modelType);
  
  // 扣子内置模型 - 使用 coze-coding-dev-sdk
  if (config.provider === 'coze') {
    const { LLMClient } = await import('coze-coding-dev-sdk');
    const llmClient = new LLMClient();
    
    return {
      modelId: config.modelId,
      provider: config.provider,
      invoke: async (messages, options = {}) => {
        const response = await llmClient.invoke(messages, {
          model: config.modelId,
          temperature: options.temperature ?? 0.7,
        });
        return response.content || '';
      },
      stream: async function* (messages, options = {}) {
        const stream = await llmClient.stream(messages, {
          model: config.modelId,
          temperature: options.temperature ?? 0.7,
        });
        for await (const chunk of stream) {
          if (chunk && typeof chunk === 'object') {
            const content = (chunk as any).content || '';
            if (content) yield content;
          }
        }
      },
    };
  }
  
  // 其他提供商 - 使用 ai SDK
  const { generateText, streamText } = await import('ai');
  const resolvedModel = await getLLMModel(modelType);
  
  return {
    modelId: config.modelId,
    provider: config.provider,
    invoke: async (messages, options = {}) => {
      const result = await generateText({
        model: resolvedModel.model,
        messages,
        temperature: options.temperature,
      });
      return result.text;
    },
    stream: async function* (messages, options = {}) {
      const result = await streamText({
        model: resolvedModel.model,
        messages,
        temperature: options.temperature,
      });
      for await (const chunk of result.textStream) {
        yield chunk;
      }
    },
  };
}

/**
 * 快速获取模型 ID（最简化的 API）
 * 
 * 用于直接替换硬编码的模型 ID 字符串
 * 
 * @example
 * ```typescript
 * // 旧代码
 * model: 'doubao-seed-2-0-pro-260215'
 * 
 * // 新代码
 * model: await getQuickModelId()
 * ```
 */
export async function getQuickModelId(modelType: ModelType = 'llm'): Promise<string> {
  const config = await getModelConfig(modelType);
  return config.modelId;
}
