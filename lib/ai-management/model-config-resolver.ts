/**
 * 模型配置解析器
 * 从数据库获取模型配置，替代硬编码的 PROVIDERS
 */

import { createOpenAI } from '@ai-sdk/openai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import type { LanguageModel } from 'ai';
import { createLogger } from '@/lib/logger';
import { getModelConfigService } from './model-management-service';
import type { AIModelConfig, ModelProvider, ModelType } from './types';
import type { ProviderId, ProviderConfig, ModelInfo } from '@/lib/types/provider';

const log = createLogger('ModelConfigResolver');

/**
 * 提供商类型映射
 */
const PROVIDER_TYPE_MAP: Record<ModelProvider, ProviderId> = {
  coze: 'openai',        // Coze 使用 OpenAI 兼容接口
  openai: 'openai',
  deepseek: 'openai',    // DeepSeek 使用 OpenAI 兼容接口
  anthropic: 'anthropic',
  google: 'google',
  custom: 'openai',      // 自定义提供商默认使用 OpenAI 兼容接口
};

/**
 * 将数据库模型配置转换为 ModelInfo 格式
 */
function dbConfigToModelInfo(config: AIModelConfig): ModelInfo {
  const capabilities: ModelInfo['capabilities'] = {
    streaming: true,
    tools: true,
  };

  // 解析能力列表
  if (config.capabilities) {
    capabilities.vision = config.capabilities.includes('vision');
    capabilities.streaming = config.capabilities.includes('streaming');
    capabilities.tools = config.capabilities.includes('tools');
    
    // 思考能力
    if (config.capabilities.includes('thinking')) {
      capabilities.thinking = {
        toggleable: true,
        budgetAdjustable: true,
        defaultEnabled: false,
      };
    }
  }

  return {
    id: config.modelId,
    name: config.modelName,
    contextWindow: config.contextWindow || 128000,
    outputWindow: config.maxOutputTokens || 4096,
    capabilities,
  };
}

/**
 * 创建 OpenAI 客户端
 */
function createOpenAIClient(config: AIModelConfig) {
  return createOpenAI({
    apiKey: config.apiKey || process.env.OPENAI_API_KEY,
    baseURL: config.baseUrl || 'https://api.openai.com/v1',
  });
}

/**
 * 创建 Anthropic 客户端
 */
function createAnthropicClient(config: AIModelConfig) {
  return createAnthropic({
    apiKey: config.apiKey || process.env.ANTHROPIC_API_KEY,
    baseURL: config.baseUrl,
  });
}

/**
 * 创建 Google 客户端
 */
function createGoogleClient(config: AIModelConfig) {
  return createGoogleGenerativeAI({
    apiKey: config.apiKey || process.env.GOOGLE_API_KEY,
    baseURL: config.baseUrl,
  });
}

/**
 * 根据提供商类型创建客户端
 */
function createProviderClient(config: AIModelConfig) {
  switch (config.provider) {
    case 'anthropic':
      return createAnthropicClient(config);
    case 'google':
      return createGoogleClient(config);
    case 'openai':
    case 'coze':
    case 'deepseek':
    case 'custom':
    default:
      return createOpenAIClient(config);
  }
}

/**
 * 解析后的模型配置
 */
export interface ResolvedModelConfig {
  client: ReturnType<typeof createOpenAI | typeof createAnthropic | typeof createGoogleGenerativeAI>;
  modelId: string;
  model: LanguageModel;
  config: AIModelConfig;
}

/**
 * 模型配置解析器
 */
export class ModelConfigResolver {
  private cache: Map<string, ResolvedModelConfig> = new Map();
  private cacheTime: number = 0;
  private readonly CACHE_TTL = 60 * 1000; // 1 分钟缓存

  /**
   * 获取默认模型（按类型）
   */
  async getDefaultModel(modelType: ModelType): Promise<ResolvedModelConfig | null> {
    const configs = await this.getAllConfigs();
    const defaultConfig = configs.find(
      c => c.modelType === modelType && c.isDefault && c.isEnabled
    );
    
    if (!defaultConfig) {
      // 如果没有默认模型，返回第一个启用的模型
      const firstEnabled = configs.find(c => c.modelType === modelType && c.isEnabled);
      if (firstEnabled) {
        return this.resolveConfig(firstEnabled);
      }
      return null;
    }
    
    return this.resolveConfig(defaultConfig);
  }

  /**
   * 根据模型 ID 获取配置
   */
  async getModelById(modelId: string): Promise<ResolvedModelConfig | null> {
    const configs = await this.getAllConfigs();
    const config = configs.find(c => c.modelId === modelId && c.isEnabled);
    
    if (!config) {
      return null;
    }
    
    return this.resolveConfig(config);
  }

  /**
   * 获取所有启用的模型配置
   */
  async getAllConfigs(): Promise<AIModelConfig[]> {
    const now = Date.now();
    
    // 检查缓存
    if (this.cacheTime && now - this.cacheTime < this.CACHE_TTL) {
      // 返回缓存中的配置
      return Array.from(this.cache.values()).map(c => c.config);
    }
    
    // 从数据库获取
    const service = getModelConfigService();
    const configs = await service.getEnabledModels();
    
    // 更新缓存
    this.cache.clear();
    for (const config of configs) {
      const resolved = this.resolveConfig(config);
      if (resolved) {
        this.cache.set(config.modelId, resolved);
      }
    }
    this.cacheTime = now;
    
    return configs;
  }

  /**
   * 解析单个配置
   */
  private resolveConfig(config: AIModelConfig): ResolvedModelConfig | null {
    try {
      const client = createProviderClient(config);
      const model = client(config.modelId);
      
      return {
        client,
        modelId: config.modelId,
        model,
        config,
      };
    } catch (error) {
      log.error(`Failed to resolve model config: ${config.modelId}`, error);
      return null;
    }
  }

  /**
   * 清除缓存
   */
  clearCache(): void {
    this.cache.clear();
    this.cacheTime = 0;
  }

  /**
   * 获取 PROVIDERS 格式的配置（兼容旧代码）
   */
  async getProvidersFormat(): Promise<Record<string, ProviderConfig>> {
    const configs = await this.getAllConfigs();
    const providers: Record<string, ProviderConfig> = {};
    
    for (const config of configs) {
      const providerKey = config.provider;
      
      if (!providers[providerKey]) {
        providers[providerKey] = {
          id: providerKey as ProviderId,
          name: config.provider.charAt(0).toUpperCase() + config.provider.slice(1),
          type: PROVIDER_TYPE_MAP[config.provider] || 'openai',
          defaultBaseUrl: config.baseUrl || '',
          requiresApiKey: !!config.apiKey,
          models: [],
        };
      }
      
      providers[providerKey].models.push(dbConfigToModelInfo(config));
    }
    
    return providers;
  }
}

// 单例
let resolverInstance: ModelConfigResolver | null = null;

export function getModelConfigResolver(): ModelConfigResolver {
  if (!resolverInstance) {
    resolverInstance = new ModelConfigResolver();
  }
  return resolverInstance;
}

/**
 * 获取默认 LLM 模型
 */
export async function getDefaultLLMModel(): Promise<ResolvedModelConfig | null> {
  const resolver = getModelConfigResolver();
  return resolver.getDefaultModel('llm');
}

/**
 * 获取默认图片生成模型
 */
export async function getDefaultImageModel(): Promise<ResolvedModelConfig | null> {
  const resolver = getModelConfigResolver();
  return resolver.getDefaultModel('image');
}

/**
 * 获取默认 TTS 模型
 */
export async function getDefaultTTSModel(): Promise<ResolvedModelConfig | null> {
  const resolver = getModelConfigResolver();
  return resolver.getDefaultModel('tts');
}
