/**
 * Token 使用记录中间件
 * 在 LLM 调用后自动记录 Token 使用情况
 */

import { createLogger } from '@/lib/logger';
import { getTokenUsageService, getTenantQuotaService } from './model-management-service';
import type { AIModelConfig, ModelType, TokenUsageLog } from './types';

const log = createLogger('TokenUsageMiddleware');

/**
 * Token 使用结果
 */
export interface TokenUsageResult {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost?: number;
  latencyMs: number;
}

/**
 * LLM 调用上下文
 */
export interface LLMCallContext {
  tenantId?: string;
  userId?: string;
  sessionId?: string;
  modelType: ModelType;
  modelId: string;
  modelConfig?: AIModelConfig;
  source?: string;
}

/**
 * 计算调用成本
 */
function calculateCost(
  inputTokens: number,
  outputTokens: number,
  config: AIModelConfig
): number | undefined {
  if (!config.inputPricePer1k && !config.outputPricePer1k) {
    return undefined;
  }
  const inputCost = (inputTokens / 1000) * (config.inputPricePer1k || 0);
  const outputCost = (outputTokens / 1000) * (config.outputPricePer1k || 0);
  return inputCost + outputCost;
}

/**
 * Token 使用记录中间件
 */
export class TokenUsageMiddleware {
  /**
   * 检查租户配额
   * 返回 true 表示配额充足，false 表示配额不足
   */
  async checkQuota(tenantId: string): Promise<{
    allowed: boolean;
    remaining: number;
    message?: string;
  }> {
    try {
      const quotaService = getTenantQuotaService();
      const quotaStatus = await quotaService.checkQuota(tenantId);
      
      if (!quotaStatus.allowed) {
        log.warn(`Tenant ${tenantId} has exceeded quota: ${quotaStatus.reason}`);
        return {
          allowed: false,
          remaining: 0,
          message: quotaStatus.reason,
        };
      }
      
      return {
        allowed: true,
        remaining: quotaStatus.remaining,
      };
    } catch (error) {
      log.error('Failed to check quota', error);
      // 配额检查失败时默认允许（避免影响业务）
      return {
        allowed: true,
        remaining: Infinity,
      };
    }
  }

  /**
   * 记录 Token 使用
   */
  async recordUsage(
    context: LLMCallContext,
    result: TokenUsageResult
  ): Promise<TokenUsageLog | null> {
    try {
      const usageService = getTokenUsageService();
      const logEntry: Omit<TokenUsageLog, 'id' | 'createdAt'> = {
        tenantId: context.tenantId,
        userId: context.userId,
        sessionId: context.sessionId,
        modelType: context.modelType,
        modelId: context.modelId,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        totalTokens: result.totalTokens,
        cost: result.cost,
        latencyMs: result.latencyMs,
        isSuccess: true,
        metadata: {
          source: context.source,
        },
      };

      const recorded = await usageService.recordUsage(logEntry);
      
      log.info(
        `Token usage recorded: ${result.totalTokens} tokens for ${context.modelId} (tenant: ${context.tenantId})`
      );
      
      return recorded;
    } catch (error) {
      log.error('Failed to record token usage', error);
      return null;
    }
  }

  /**
   * 包装 LLM 调用，自动记录 Token 使用
   */
  async wrapCall<T>(
    context: LLMCallContext,
    callFn: () => Promise<T>,
    extractTokens: (result: T) => { inputTokens: number; outputTokens: number }
  ): Promise<T> {
    const startTime = Date.now();
    
    // 1. 检查配额（如果提供了租户 ID）
    if (context.tenantId) {
      const quotaCheck = await this.checkQuota(context.tenantId);
      if (!quotaCheck.allowed) {
        throw new Error(`Token quota exceeded: ${quotaCheck.message}`);
      }
    }
    
    let result: T;
    let inputTokens = 0;
    let outputTokens = 0;
    
    try {
      // 2. 执行调用
      result = await callFn();
      
      // 3. 提取 Token 数量
      const tokens = extractTokens(result);
      inputTokens = tokens.inputTokens;
      outputTokens = tokens.outputTokens;
      
      // 4. 计算成本
      let cost: number | undefined;
      if (context.modelConfig) {
        cost = calculateCost(inputTokens, outputTokens, context.modelConfig);
      }
      
      // 5. 记录使用情况
      await this.recordUsage(context, {
        inputTokens,
        outputTokens,
        totalTokens: inputTokens + outputTokens,
        cost,
        latencyMs: Date.now() - startTime,
      });
      
      return result;
    } catch (error) {
      // 记录失败的调用
      const latencyMs = Date.now() - startTime;
      await this.recordError(context, error, latencyMs);
      throw error;
    }
  }

  /**
   * 记录调用错误
   */
  private async recordError(
    context: LLMCallContext,
    error: unknown,
    latencyMs: number
  ): Promise<void> {
    try {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      const usageService = getTokenUsageService();
      
      await usageService.recordUsage({
        tenantId: context.tenantId,
        userId: context.userId,
        sessionId: context.sessionId,
        modelType: context.modelType,
        modelId: context.modelId,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        latencyMs,
        isSuccess: false,
        errorMessage,
        metadata: {
          source: context.source,
        },
      });
    } catch (logError) {
      log.error('Failed to record error', logError);
    }
  }
}

// 单例
let middlewareInstance: TokenUsageMiddleware | null = null;

export function getTokenUsageMiddleware(): TokenUsageMiddleware {
  if (!middlewareInstance) {
    middlewareInstance = new TokenUsageMiddleware();
  }
  return middlewareInstance;
}

/**
 * 便捷方法：检查配额
 */
export async function checkTokenQuota(
  tenantId: string
): Promise<{ allowed: boolean; remaining: number; message?: string }> {
  const middleware = getTokenUsageMiddleware();
  return middleware.checkQuota(tenantId);
}

/**
 * 便捷方法：记录 Token 使用
 */
export async function recordTokenUsage(
  context: LLMCallContext,
  result: TokenUsageResult
): Promise<TokenUsageLog | null> {
  const middleware = getTokenUsageMiddleware();
  return middleware.recordUsage(context, result);
}
