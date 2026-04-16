/**
 * AI 调用抽象层
 * 
 * 复用 OpenMAIC 的 AI 调用模式，提供：
 * 1. 统一的错误处理
 * 2. 多模态支持
 * 3. 重试机制
 * 4. 模型配置管理
 */

import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { createLogger } from '@/lib/logger';
import { resolveModel } from '@/lib/server/resolve-model';
import { callLLM } from '@/lib/ai/llm';
import { getQuickModelId } from '@/lib/server/model-config-service';
import type { Message } from 'coze-coding-dev-sdk';

const log = createLogger('ai-call-wrapper');

/**
 * AI 调用函数类型（与 OpenMAIC 一致）
 */
export type AICallFn = (
  systemPrompt: string,
  userPrompt: string,
  images?: string[]
) => Promise<string>;

/**
 * 创建 AI 调用包装器
 */
export function createAICallWrapper(
  customHeaders?: Record<string, string>
): AICallFn {
  return async (systemPrompt, userPrompt, images) => {
    try {
      // 使用服务端模型配置
      const { model: languageModel, modelInfo } = resolveModel({});
      
      // 构建消息
      const messages: Message[] = [
        { role: 'system', content: systemPrompt },
      ];
      
      // 多模态支持
      if (images && images.length > 0) {
        messages.push({
          role: 'user',
          content: [
            { type: 'text', text: userPrompt },
            ...images.map(url => ({ type: 'image_url' as const, image_url: { url } })),
          ],
        });
      } else {
        messages.push({ role: 'user', content: userPrompt });
      }
      
      // 调用 LLM
      const result = await callLLM(
        {
          model: languageModel,
          messages: messages as any,
          maxOutputTokens: modelInfo?.outputWindow,
        },
        'training-generation',
        customHeaders
      );
      
      return result.text;
    } catch (error) {
      log.error('[AI 调用失败]', { error });
      throw error;
    }
  };
}

/**
 * 创建简化的 Coze 调用包装器（无需 resolveModel）
 */
export function createSimpleAICallWrapper(
  customHeaders?: Record<string, string>,
  model?: string // 模型 ID 应该从外部传入
): AICallFn {
  return async (systemPrompt, userPrompt, images) => {
    try {
      const effectiveModel = model || await getQuickModelId('llm');
      const config = new Config();
      const client = new LLMClient(config, customHeaders);
      
      const messages: Message[] = [
        { role: 'system', content: systemPrompt },
      ];
      
      if (images && images.length > 0) {
        messages.push({
          role: 'user',
          content: [
            { type: 'text', text: userPrompt },
            ...images.map(url => ({ type: 'image_url' as const, image_url: { url } })),
          ],
        });
      } else {
        messages.push({ role: 'user', content: userPrompt });
      }
      
      const result = await client.invoke(messages, {
        model: effectiveModel,
        temperature: 0.7,
      });
      
      return result.content;
    } catch (error) {
      log.error('[AI 调用失败]', { error });
      throw error;
    }
  };
}

/**
 * 去除代码围栏
 */
export function stripCodeFences(text: string): string {
  let cleaned = text.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*\n?/, '')
      .replace(/\n?```\s*$/, '');
  }
  return cleaned.trim();
}

/**
 * 安全解析 JSON
 */
export function safeParseJSON<T>(
  text: string,
  fallback?: T
): T | null {
  try {
    const cleaned = stripCodeFences(text);
    return JSON.parse(cleaned) as T;
  } catch (error) {
    log.warn('[JSON 解析失败]', { error, text: text.slice(0, 200) });
    return fallback ?? null;
  }
}

/**
 * 语言标准化（与 OpenMAIC 一致）
 */
export function normalizeLanguage(language?: string): 'zh-CN' | 'en-US' {
  return language === 'en-US' ? 'en-US' : 'zh-CN';
}

/**
 * 初始化验证
 */
export async function validateInitialization(
  customHeaders?: Record<string, string>
): Promise<{ valid: boolean; error?: string }> {
  try {
    const config = new Config();
    const client = new LLMClient(config, customHeaders);
    const modelId = await getQuickModelId('llm');
    
    // 测试调用
    await client.invoke([
      { role: 'user', content: 'ping' }
    ], {
      model: modelId,
    });
    
    return { valid: true };
  } catch (error) {
    return {
      valid: false,
      error: error instanceof Error ? error.message : '初始化失败'
    };
  }
}

/**
 * 带重试的 AI 调用
 */
export async function callWithRetry<T>(
  fn: () => Promise<T>,
  options: {
    maxRetries?: number;
    delay?: number;
    onRetry?: (attempt: number, error: Error) => void;
  } = {}
): Promise<T> {
  const { maxRetries = 3, delay = 1000, onRetry } = options;
  
  let lastError: Error | null = null;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      
      if (attempt < maxRetries) {
        onRetry?.(attempt, lastError);
        await new Promise(resolve => setTimeout(resolve, delay * attempt));
      }
    }
  }
  
  throw lastError;
}
