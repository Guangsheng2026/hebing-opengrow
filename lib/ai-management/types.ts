/**
 * AI 模型管理与 Token 监控类型定义
 */

// ==================== 模型配置 ====================

export type ModelProvider = 'coze' | 'openai' | 'deepseek' | 'anthropic' | 'google' | 'custom';
export type ModelType = 'llm' | 'image' | 'tts' | 'embedding' | 'vision';

export interface AIModelConfig {
  id: string;
  modelId: string;
  modelName: string;
  provider: ModelProvider;
  modelType: ModelType;
  
  apiEndpoint?: string;
  apiKeyRef?: string;
  apiKey?: string;       // 运行时 API Key（可选，某些提供商需要）
  baseUrl?: string;      // 自定义 API 端点
  defaultParams: Record<string, any>;
  
  capabilities: string[];
  
  contextWindow?: number;      // 上下文窗口大小
  maxOutputTokens?: number;    // 最大输出 token 数
  
  isEnabled: boolean;
  isDefault: boolean;
  priority: number;
  
  inputPricePer1k?: number;
  outputPricePer1k?: number;
  
  description?: string;
  createdAt: string;
  updatedAt?: string;
  createdBy?: string;
}

// ==================== 租户配额 ====================

export interface TenantTokenQuota {
  id: string;
  tenantId: string;
  year: number;
  totalQuota: number;
  usedQuota: number;
  monthlyQuota?: number;
  
  alertThreshold: number;
  alertEmails?: string[];
  
  isEnabled: boolean;
  overageAllowed: boolean;
  
  createdAt: string;
  updatedAt?: string;
}

export interface TenantTokenStats {
  tenantId: string;
  tenantName: string;
  year: number;
  totalQuota: number;
  usedQuota: number;
  remainingQuota: number;
  usagePercentage: number;
  isEnabled: boolean;
  alertThreshold: number;
}

// ==================== Token 日志 ====================

export interface TokenUsageLog {
  id: string;
  tenantId?: string;
  userId?: string;
  sessionId?: string;
  
  modelId: string;
  modelType: ModelType;
  
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost?: number;
  
  latencyMs?: number;
  isSuccess: boolean;
  errorMessage?: string;
  
  metadata?: Record<string, any>;
  createdAt: string;
}

// ==================== 全局设置 ====================

export interface GlobalModelSettings {
  id: string;
  defaultLlmModel?: string;
  defaultImageModel?: string;
  defaultTtsModel?: string;
  defaultEmbeddingModel?: string;
  
  llmEnabled: boolean;
  imageEnabled: boolean;
  ttsEnabled: boolean;
  
  globalTokenLimit?: number;
  perRequestTokenLimit: number;
  
  updatedAt: string;
  updatedBy?: string;
}

// ==================== API 请求/响应 ====================

export interface CreateModelConfigRequest {
  modelId: string;
  modelName: string;
  provider: ModelProvider;
  modelType: ModelType;
  apiEndpoint?: string;
  apiKeyRef?: string;
  defaultParams?: Record<string, any>;
  capabilities?: string[];
  isEnabled?: boolean;
  isDefault?: boolean;
  priority?: number;
  inputPricePer1k?: number;
  outputPricePer1k?: number;
  description?: string;
}

export interface UpdateModelConfigRequest {
  modelName?: string;
  apiEndpoint?: string;
  apiKeyRef?: string;
  defaultParams?: Record<string, any>;
  capabilities?: string[];
  isEnabled?: boolean;
  isDefault?: boolean;
  priority?: number;
  inputPricePer1k?: number;
  outputPricePer1k?: number;
  description?: string;
}

export interface CreateTenantQuotaRequest {
  tenantId: string;
  year: number;
  totalQuota: number;
  monthlyQuota?: number;
  alertThreshold?: number;
  alertEmails?: string[];
  isEnabled?: boolean;
  overageAllowed?: boolean;
}

export interface UpdateTenantQuotaRequest {
  totalQuota?: number;
  monthlyQuota?: number;
  alertThreshold?: number;
  alertEmails?: string[];
  isEnabled?: boolean;
  overageAllowed?: boolean;
}

export interface TokenUsageQuery {
  tenantId?: string;
  userId?: string;
  modelId?: string;
  callType?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

export interface TokenUsageSummary {
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  totalCost: number;
  callCount: number;
  avgLatencyMs: number;
  byModel: Array<{
    modelId: string;
    modelName: string;
    totalTokens: number;
    callCount: number;
  }>;
  byTenant: Array<{
    tenantId: string;
    tenantName: string;
    totalTokens: number;
    callCount: number;
  }>;
  byType: Array<{
    callType: string;
    totalTokens: number;
    callCount: number;
  }>;
  daily: Array<{
    date: string;
    totalTokens: number;
    callCount: number;
  }>;
}

// ==================== 配额检查结果 ====================

export interface QuotaCheckResult {
  allowed: boolean;
  reason?: string;
  currentUsage?: number;
  quota?: number;
  remaining?: number;
}

// ==================== Token 记录请求 ====================

export interface RecordTokenUsageRequest {
  tenantId?: string;
  userId?: string;
  sessionId?: string;
  modelId: string;
  modelType: ModelType;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost?: number;
  latencyMs?: number;
  isSuccess?: boolean;
  errorMessage?: string;
  metadata?: Record<string, any>;
}
