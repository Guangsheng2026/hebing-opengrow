/**
 * AI Management Module
 * 统一的 AI 模型管理和 Token 监控模块
 */

// 类型定义
export type {
  AIModelConfig,
  TenantTokenQuota,
  TokenUsageLog,
  GlobalModelSettings,
  ModelType,
  ModelProvider,
  TenantTokenStats,
  TokenUsageSummary,
} from './types';

// 服务层（使用 getter 函数获取单例）
export {
  ModelConfigService,
  TenantQuotaService,
  TokenUsageService,
  GlobalSettingsService,
  getModelConfigService,
  getTenantQuotaService,
  getTokenUsageService,
  getGlobalSettingsService,
} from './model-management-service';

// 模型配置解析器
export {
  ModelConfigResolver,
  getModelConfigResolver,
  getDefaultLLMModel,
  getDefaultImageModel,
  getDefaultTTSModel,
  type ResolvedModelConfig,
} from './model-config-resolver';

// Token 使用中间件
export {
  TokenUsageMiddleware,
  getTokenUsageMiddleware,
  checkTokenQuota,
  recordTokenUsage,
  type TokenUsageResult,
  type LLMCallContext,
} from './token-usage-middleware';
