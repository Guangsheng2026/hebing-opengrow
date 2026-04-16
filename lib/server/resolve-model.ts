/**
 * Shared model resolution utilities for API routes.
 *
 * Extracts the repeated parseModelString → resolveApiKey → resolveBaseUrl →
 * resolveProxy → getModel boilerplate into a single call.
 * 
 * Supports both:
 * - Synchronous resolution (from env vars / YAML)
 * - Async resolution (from database - ai_model_configs table)
 */

import type { NextRequest } from 'next/server';
import { getModel, parseModelString, type ModelWithInfo } from '@/lib/ai/providers';
import { resolveApiKey, resolveBaseUrl, resolveProxy } from '@/lib/server/provider-config';
import { validateUrlForSSRF } from '@/lib/server/ssrf-guard';
import type { LanguageModel } from 'ai';
import { createCozeModel } from '@/lib/ai/coze-adapter';
import { getSupabaseClient } from '@/storage/database';

export interface ResolvedModel extends ModelWithInfo {
  /** Original model string (e.g. "openai/gpt-4o-mini") */
  modelString: string;
  /** Effective API key after server-side fallback resolution */
  apiKey: string;
}

/**
 * 从数据库获取提供商配置
 */
async function getProviderConfigFromDB(providerId: string): Promise<{ apiKey?: string; baseUrl?: string } | null> {
  try {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('ai_model_configs')
      .select('api_key, base_url')
      .eq('provider', providerId)
      .eq('is_enabled', true)
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;
    
    return {
      apiKey: data.api_key || undefined,
      baseUrl: data.base_url || undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Resolve a language model from explicit parameters.
 *
 * Use this when model config comes from the request body.
 * This is the synchronous version - uses env vars / YAML only.
 */
export function resolveModel(params: {
  modelString?: string;
  apiKey?: string;
  baseUrl?: string;
  providerType?: string;
  requiresApiKey?: boolean;
}): ResolvedModel {
  const modelString = params.modelString || process.env.DEFAULT_MODEL || 'coze:doubao-seed-1-8-251228';
  const { providerId, modelId } = parseModelString(modelString);

  // Handle Coze provider specially - it uses built-in SDK
  if (providerId === 'coze') {
    const model = createCozeModel({ modelId }) as LanguageModel;

    return {
      model,
      modelInfo: null,
      modelString,
      apiKey: '',
    };
  }

  const clientBaseUrl = params.baseUrl || undefined;
  if (clientBaseUrl && process.env.NODE_ENV === 'production') {
    const ssrfError = validateUrlForSSRF(clientBaseUrl);
    if (ssrfError) {
      throw new Error(ssrfError);
    }
  }

  const apiKey = clientBaseUrl
    ? params.apiKey || ''
    : resolveApiKey(providerId, params.apiKey || '');
  const baseUrl = clientBaseUrl ? clientBaseUrl : resolveBaseUrl(providerId, params.baseUrl);
  const proxy = resolveProxy(providerId);
  const { model, modelInfo } = getModel({
    providerId,
    modelId,
    apiKey,
    baseUrl,
    proxy,
    providerType: params.providerType as 'openai' | 'anthropic' | 'google' | undefined,
    requiresApiKey: params.requiresApiKey,
  });

  return { model, modelInfo, modelString, apiKey };
}

/**
 * 异步解析模型 - 优先从数据库获取配置
 * 
 * 这个函数会：
 * 1. 先检查数据库中是否有该提供商的配置
 * 2. 如果有，使用数据库配置
 * 3. 如果没有，回退到环境变量/YAML 配置
 */
export async function resolveModelAsync(params: {
  modelString?: string;
  apiKey?: string;
  baseUrl?: string;
  providerType?: string;
  requiresApiKey?: boolean;
}): Promise<ResolvedModel> {
  const modelString = params.modelString || process.env.DEFAULT_MODEL || 'coze:doubao-seed-1-8-251228';
  const { providerId, modelId } = parseModelString(modelString);

  // Handle Coze provider specially - it uses built-in SDK
  if (providerId === 'coze') {
    const model = createCozeModel({ modelId }) as LanguageModel;

    return {
      model,
      modelInfo: null,
      modelString,
      apiKey: '',
    };
  }

  // 1. 尝试从数据库获取配置
  let dbApiKey: string | undefined;
  let dbBaseUrl: string | undefined;
  
  if (!params.apiKey && !params.baseUrl) {
    const dbConfig = await getProviderConfigFromDB(providerId);
    if (dbConfig) {
      dbApiKey = dbConfig.apiKey;
      dbBaseUrl = dbConfig.baseUrl;
    }
  }

  const clientBaseUrl = params.baseUrl || dbBaseUrl || undefined;
  if (clientBaseUrl && process.env.NODE_ENV === 'production') {
    const ssrfError = validateUrlForSSRF(clientBaseUrl);
    if (ssrfError) {
      throw new Error(ssrfError);
    }
  }

  // 优先级: params > db > env
  const apiKey = clientBaseUrl
    ? params.apiKey || ''
    : resolveApiKey(providerId, params.apiKey || dbApiKey || '');
  const baseUrl = clientBaseUrl ? clientBaseUrl : resolveBaseUrl(providerId, params.baseUrl || dbBaseUrl);
  const proxy = resolveProxy(providerId);
  const { model, modelInfo } = getModel({
    providerId,
    modelId,
    apiKey,
    baseUrl,
    proxy,
    providerType: params.providerType as 'openai' | 'anthropic' | 'google' | undefined,
    requiresApiKey: params.requiresApiKey,
  });

  return { model, modelInfo, modelString, apiKey };
}

/**
 * Resolve a language model from standard request headers.
 *
 * Reads: x-model, x-api-key, x-base-url, x-provider-type, x-requires-api-key
 */
export function resolveModelFromHeaders(req: NextRequest): ResolvedModel {
  return resolveModel({
    modelString: req.headers.get('x-model') || undefined,
    apiKey: req.headers.get('x-api-key') || undefined,
    baseUrl: req.headers.get('x-base-url') || undefined,
    providerType: req.headers.get('x-provider-type') || undefined,
    requiresApiKey: req.headers.get('x-requires-api-key') === 'true' ? true : undefined,
  });
}

/**
 * 异步从请求头解析模型 - 优先从数据库获取配置
 */
export async function resolveModelFromHeadersAsync(req: NextRequest): Promise<ResolvedModel> {
  return resolveModelAsync({
    modelString: req.headers.get('x-model') || undefined,
    apiKey: req.headers.get('x-api-key') || undefined,
    baseUrl: req.headers.get('x-base-url') || undefined,
    providerType: req.headers.get('x-provider-type') || undefined,
    requiresApiKey: req.headers.get('x-requires-api-key') === 'true' ? true : undefined,
  });
}
