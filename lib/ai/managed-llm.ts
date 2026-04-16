/**
 * Managed LLM Call Layer
 * 
 * 集成模型配置管理和 Token 使用记录的 LLM 调用层
 * 基于原有的 lib/ai/llm.ts，增加了：
 * 1. 从数据库获取模型配置
 * 2. 自动记录 Token 使用
 * 3. 租户配额检查
 */

import { generateText, streamText } from 'ai';
import type { GenerateTextResult, StreamTextResult } from 'ai';
import { createLogger } from '@/lib/logger';
import { thinkingContext } from './thinking-context';
import {
  getModelConfigResolver,
  getTokenUsageMiddleware,
  type ResolvedModelConfig,
} from '@/lib/ai-management';
import type { ThinkingConfig } from '@/lib/types/provider';
import type { ModelType } from '@/lib/ai-management/types';

const log = createLogger('ManagedLLM');

/**
 * 托管 LLM 调用选项
 */
export interface ManagedLLMOptions {
  /** 租户 ID */
  tenantId?: string;
  /** 用户 ID */
  userId?: string;
  /** 会话 ID */
  sessionId?: string;
  /** 调用来源标识 */
  source?: string;
  /** 模型类型 */
  modelType?: ModelType;
  /** 是否跳过配额检查 */
  skipQuotaCheck?: boolean;
  /** 思考配置 */
  thinking?: ThinkingConfig;
}

/**
 * 从 AI SDK 结果中提取 Token 数量
 */
function extractTokensFromResult(result: GenerateTextResult<unknown, unknown>): {
  inputTokens: number;
  outputTokens: number;
} {
  const usage = result.usage;
  return {
    inputTokens: usage?.promptTokens || 0,
    outputTokens: usage?.completionTokens || 0,
  };
}

/**
 * 托管的 generateText 调用
 * 
 * 自动处理：
 * 1. 从数据库获取模型配置
 * 2. 检查租户配额
 * 3. 记录 Token 使用
 * 
 * @example
 * ```typescript
 * const result = await managedGenerateText(
 *   'gpt-4o',
 *   {
 *     system: 'You are a helpful assistant.',
 *     prompt: 'Hello!',
 *   },
 *   {
 *     tenantId: 'tenant-123',
 *     userId: 'user-456',
 *     source: 'chat',
 *   }
 * );
 * ```
 */
export async function managedGenerateText<T extends Record<string, unknown>>(
  modelIdOrType: string,
  params: T,
  options: ManagedLLMOptions = {}
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<GenerateTextResult<any, any>> {
  const {
    tenantId,
    userId,
    sessionId,
    source,
    modelType = 'llm',
    skipQuotaCheck = false,
    thinking,
  } = options;

  const startTime = Date.now();

  // 1. 获取模型配置
  const resolver = getModelConfigResolver();
  let resolvedModel: ResolvedModelConfig | null = null;

  // 先尝试按 modelId 查找，找不到则获取默认模型
  resolvedModel = await resolver.getModelById(modelIdOrType);
  if (!resolvedModel) {
    resolvedModel = await resolver.getDefaultModel(modelType);
  }

  if (!resolvedModel) {
    throw new Error(`No enabled model found for: ${modelIdOrType}`);
  }

  const { model, config } = resolvedModel;

  // 2. 检查配额
  const middleware = getTokenUsageMiddleware();
  if (tenantId && !skipQuotaCheck) {
    const quotaCheck = await middleware.checkQuota(tenantId);
    if (!quotaCheck.allowed) {
      throw new Error(`Token quota exceeded: ${quotaCheck.message}`);
    }
  }

  // 3. 执行调用
  try {
    const result = await thinkingContext.run(thinking, async () => {
      return generateText({
        ...params,
        model,
      } as Parameters<typeof generateText>[0]);
    });

    // 4. 提取 Token 数量
    const tokens = extractTokensFromResult(result);

    // 5. 记录使用情况
    await middleware.recordUsage(
      {
        tenantId,
        userId,
        sessionId,
        modelType,
        modelId: config.modelId,
        modelConfig: config,
        source,
      },
      {
        inputTokens: tokens.inputTokens,
        outputTokens: tokens.outputTokens,
        totalTokens: tokens.inputTokens + tokens.outputTokens,
        cost: calculateCost(tokens.inputTokens, tokens.outputTokens, config),
        latencyMs: Date.now() - startTime,
      }
    );

    return result;
  } catch (error) {
    // 记录失败
    const latencyMs = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    await middleware.recordUsage(
      {
        tenantId,
        userId,
        sessionId,
        modelType,
        modelId: config.modelId,
        source,
      },
      {
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        latencyMs,
      }
    );

    log.error(`Managed LLM call failed: ${errorMessage}`, error);
    throw error;
  }
}

/**
 * 托管的 streamText 调用
 * 
 * 注意：流式调用的 Token 记录在流结束后进行
 */
export function managedStreamText<T extends Record<string, unknown>>(
  modelIdOrType: string,
  params: T,
  options: ManagedLLMOptions = {}
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): StreamTextResult<any, any> {
  const {
    tenantId,
    userId,
    sessionId,
    source,
    modelType = 'llm',
    thinking,
  } = options;

  // 获取模型配置（同步启动，但会在首次使用时完成）
  const resolver = getModelConfigResolver();
  
  // 创建一个 Promise 来获取模型配置
  const modelPromise = resolver.getModelById(modelIdOrType)
    .then(m => m || resolver.getDefaultModel(modelType))
    .then(m => {
      if (!m) {
        throw new Error(`No enabled model found for: ${modelIdOrType}`);
      }
      return m;
    });

  const startTime = Date.now();

  // 创建流式响应
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let streamResult: StreamTextResult<any, any>;

  // 使用异步包装器
  const wrappedStream = (async () => {
    const resolvedModel = await modelPromise;
    const { model, config } = resolvedModel;

    // 检查配额
    const middleware = getTokenUsageMiddleware();
    if (tenantId) {
      const quotaCheck = await middleware.checkQuota(tenantId);
      if (!quotaCheck.allowed) {
        throw new Error(`Token quota exceeded: ${quotaCheck.message}`);
      }
    }

    // 创建流
    streamResult = thinkingContext.run(thinking, () =>
      streamText({
        ...params,
        model,
      } as Parameters<typeof streamText>[0])
    );

    // 监听流结束事件
    streamResult.text.then(async (text) => {
      try {
        const usage = await streamResult.usage;
        const tokens = {
          inputTokens: usage?.promptTokens || 0,
          outputTokens: usage?.completionTokens || 0,
        };

        await middleware.recordUsage(
          {
            tenantId,
            userId,
            sessionId,
            modelType,
            modelId: config.modelId,
            modelConfig: config,
            source,
          },
          {
            inputTokens: tokens.inputTokens,
            outputTokens: tokens.outputTokens,
            totalTokens: tokens.inputTokens + tokens.outputTokens,
            cost: calculateCost(tokens.inputTokens, tokens.outputTokens, config),
            latencyMs: Date.now() - startTime,
          }
        );
      } catch (recordError) {
        log.error('Failed to record streaming token usage', recordError);
      }
    });

    return streamResult;
  })();

  // 返回一个代理流结果
  // 注意：这是一个简化的实现，实际使用时可能需要更复杂的处理
  return {
    get text() {
      return wrappedStream.then(s => s.text);
    },
    get usage() {
      return wrappedStream.then(s => s.usage);
    },
    get fullStream() {
      return wrappedStream.then(s => s.fullStream);
    },
    get textStream() {
      // 返回一个异步生成器
      return (async function* () {
        const s = await wrappedStream;
        for await (const chunk of s.textStream) {
          yield chunk;
        }
      })();
    },
  } as unknown as StreamTextResult<any, any>;
}

/**
 * 计算调用成本
 */
function calculateCost(
  inputTokens: number,
  outputTokens: number,
  config: { inputPricePer1k?: number; outputPricePer1k?: number }
): number | undefined {
  if (config.inputPricePer1k === undefined && config.outputPricePer1k === undefined) {
    return undefined;
  }
  
  const inputCost = (inputTokens / 1000) * (config.inputPricePer1k || 0);
  const outputCost = (outputTokens / 1000) * (config.outputPricePer1k || 0);
  return inputCost + outputCost;
}

/**
 * 便捷方法：使用默认 LLM 模型调用
 */
export async function callDefaultLLM(
  params: Record<string, unknown>,
  options: ManagedLLMOptions = {}
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<GenerateTextResult<any, any>> {
  return managedGenerateText('default', params, { ...options, modelType: 'llm' });
}

/**
 * 便捷方法：使用默认图片模型
 */
export async function callDefaultImageModel(
  params: Record<string, unknown>,
  options: ManagedLLMOptions = {}
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<GenerateTextResult<any, any>> {
  return managedGenerateText('default', params, { ...options, modelType: 'image' });
}
