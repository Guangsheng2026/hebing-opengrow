/**
 * AI 模型管理服务
 * 
 * 提供模型配置、租户配额、Token 使用记录的统一管理
 */

import { getSupabaseClient } from '@/storage/database';
import { generateUUID, createLogger } from '@/lib/core';
import type {
  AIModelConfig,
  TenantTokenQuota,
  TenantTokenStats,
  TokenUsageLog,
  GlobalModelSettings,
  CreateModelConfigRequest,
  UpdateModelConfigRequest,
  CreateTenantQuotaRequest,
  UpdateTenantQuotaRequest,
  TokenUsageQuery,
  TokenUsageSummary,
  QuotaCheckResult,
  RecordTokenUsageRequest,
  ModelType,
} from './types';

const log = createLogger('AIManagement');

// ==================== 模型配置服务 ====================

export class ModelConfigService {
  /**
   * 获取所有模型配置
   */
  async getAllModels(): Promise<AIModelConfig[]> {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('ai_model_configs')
      .select('*')
      .order('priority', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      log.error('获取模型配置失败', error);
      return [];
    }

    return data.map(this.dbToModelConfig);
  }

  /**
   * 获取启用的模型
   */
  async getEnabledModels(modelType?: ModelType): Promise<AIModelConfig[]> {
    const client = getSupabaseClient();
    let query = client
      .from('ai_model_configs')
      .select('*')
      .eq('is_enabled', true)
      .order('priority', { ascending: false });

    if (modelType) {
      query = query.eq('model_type', modelType);
    }

    const { data, error } = await query;

    if (error) {
      log.error('获取启用的模型失败', error);
      return [];
    }

    return data.map(this.dbToModelConfig);
  }

  /**
   * 获取默认模型
   */
  async getDefaultModel(modelType: ModelType): Promise<AIModelConfig | null> {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('ai_model_configs')
      .select('*')
      .eq('is_enabled', true)
      .eq('is_default', true)
      .eq('model_type', modelType)
      .single();

    if (error) {
      log.warn('获取默认模型失败，使用第一个启用的模型', error);
      // 回退到第一个启用的模型
      const models = await this.getEnabledModels(modelType);
      return models[0] || null;
    }

    return this.dbToModelConfig(data);
  }

  /**
   * 根据 ID 获取模型配置
   */
  async getModelById(id: string): Promise<AIModelConfig | null> {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('ai_model_configs')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      log.error('获取模型配置失败', error);
      return null;
    }

    return this.dbToModelConfig(data);
  }

  /**
   * 根据 modelId 获取模型配置
   */
  async getModelByModelId(modelId: string): Promise<AIModelConfig | null> {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('ai_model_configs')
      .select('*')
      .eq('model_id', modelId)
      .single();

    if (error) {
      log.error('获取模型配置失败', error);
      return null;
    }

    return this.dbToModelConfig(data);
  }

  /**
   * 创建模型配置
   */
  async createModelConfig(data: CreateModelConfigRequest, userId: string): Promise<AIModelConfig> {
    const client = getSupabaseClient();
    const id = generateUUID();
    const now = new Date().toISOString();

    // 如果设置为默认，先取消同类型其他模型的默认状态
    if (data.isDefault) {
      await client
        .from('ai_model_configs')
        .update({ is_default: false, updated_at: now })
        .eq('model_type', data.modelType);
    }

    const { error } = await client.from('ai_model_configs').insert({
      id,
      model_id: data.modelId,
      model_name: data.modelName,
      provider: data.provider,
      model_type: data.modelType,
      api_endpoint: data.apiEndpoint,
      api_key_ref: data.apiKeyRef,
      default_params: data.defaultParams || {},
      capabilities: data.capabilities || [],
      is_enabled: data.isEnabled ?? true,
      is_default: data.isDefault ?? false,
      priority: data.priority ?? 0,
      input_price_per_1k: data.inputPricePer1k,
      output_price_per_1k: data.outputPricePer1k,
      description: data.description,
      created_at: now,
      created_by: userId,
    });

    if (error) {
      log.error('创建模型配置失败', error);
      throw new Error(`创建模型配置失败: ${error.message}`);
    }

    return (await this.getModelById(id))!;
  }

  /**
   * 更新模型配置
   */
  async updateModelConfig(id: string, data: UpdateModelConfigRequest, userId: string): Promise<AIModelConfig | null> {
    const client = getSupabaseClient();
    const now = new Date().toISOString();

    const updateData: Record<string, any> = { updated_at: now };
    if (data.modelName !== undefined) updateData.model_name = data.modelName;
    if (data.apiEndpoint !== undefined) updateData.api_endpoint = data.apiEndpoint;
    if (data.apiKeyRef !== undefined) updateData.api_key_ref = data.apiKeyRef;
    if (data.defaultParams !== undefined) updateData.default_params = data.defaultParams;
    if (data.capabilities !== undefined) updateData.capabilities = data.capabilities;
    if (data.isEnabled !== undefined) updateData.is_enabled = data.isEnabled;
    if (data.priority !== undefined) updateData.priority = data.priority;
    if (data.inputPricePer1k !== undefined) updateData.input_price_per_1k = data.inputPricePer1k;
    if (data.outputPricePer1k !== undefined) updateData.output_price_per_1k = data.outputPricePer1k;
    if (data.description !== undefined) updateData.description = data.description;

    // 如果设置为默认
    if (data.isDefault) {
      const model = await this.getModelById(id);
      if (model) {
        await client
          .from('ai_model_configs')
          .update({ is_default: false, updated_at: now })
          .eq('model_type', model.modelType);
      }
      updateData.is_default = true;
    }

    const { error } = await client
      .from('ai_model_configs')
      .update(updateData)
      .eq('id', id);

    if (error) {
      log.error('更新模型配置失败', error);
      return null;
    }

    return this.getModelById(id);
  }

  /**
   * 删除模型配置
   */
  async deleteModelConfig(id: string): Promise<boolean> {
    const client = getSupabaseClient();
    const { error } = await client.from('ai_model_configs').delete().eq('id', id);

    if (error) {
      log.error('删除模型配置失败', error);
      return false;
    }

    return true;
  }

  /**
   * 设置默认模型
   */
  async setDefaultModel(id: string): Promise<boolean> {
    const model = await this.getModelById(id);
    if (!model) return false;

    const client = getSupabaseClient();
    const now = new Date().toISOString();

    // 取消同类型其他模型的默认状态
    await client
      .from('ai_model_configs')
      .update({ is_default: false, updated_at: now })
      .eq('model_type', model.modelType);

    // 设置当前模型为默认
    const { error } = await client
      .from('ai_model_configs')
      .update({ is_default: true, updated_at: now })
      .eq('id', id);

    return !error;
  }

  // 数据库记录转对象
  private dbToModelConfig(data: Record<string, any>): AIModelConfig {
    return {
      id: data.id,
      modelId: data.model_id,
      modelName: data.model_name,
      provider: data.provider,
      modelType: data.model_type,
      apiEndpoint: data.api_endpoint,
      apiKeyRef: data.api_key_ref,
      defaultParams: data.default_params || {},
      capabilities: data.capabilities || [],
      isEnabled: data.is_enabled,
      isDefault: data.is_default,
      priority: data.priority,
      inputPricePer1k: data.input_price_per_1k,
      outputPricePer1k: data.output_price_per_1k,
      description: data.description,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
      createdBy: data.created_by,
    };
  }
}

// ==================== 租户配额服务 ====================

export class TenantQuotaService {
  /**
   * 获取租户配额
   */
  async getTenantQuota(tenantId: string, year?: number): Promise<TenantTokenQuota | null> {
    const client = getSupabaseClient();
    const targetYear = year || new Date().getFullYear();

    const { data, error } = await client
      .from('tenant_token_quotas')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('year', targetYear)
      .single();

    if (error) {
      log.warn('获取租户配额失败', error);
      return null;
    }

    return this.dbToQuota(data);
  }

  /**
   * 获取所有租户配额统计
   */
  async getAllTenantStats(year?: number): Promise<TenantTokenStats[]> {
    const client = getSupabaseClient();
    const targetYear = year || new Date().getFullYear();

    const { data, error } = await client
      .from('tenant_token_stats')
      .select('*')
      .eq('year', targetYear);

    if (error) {
      log.error('获取租户配额统计失败', error);
      return [];
    }

    return data.map((d: Record<string, any>) => ({
      tenantId: d.tenant_id,
      tenantName: d.tenant_name,
      year: d.year,
      totalQuota: d.total_quota,
      usedQuota: d.used_quota,
      remainingQuota: d.remaining_quota,
      usagePercentage: d.usage_percentage,
      isEnabled: d.is_enabled,
      alertThreshold: d.alert_threshold,
    }));
  }

  /**
   * 创建或更新租户配额
   */
  async upsertTenantQuota(data: CreateTenantQuotaRequest): Promise<TenantTokenQuota> {
    const client = getSupabaseClient();
    const id = generateUUID();
    const now = new Date().toISOString();

    const { error } = await client
      .from('tenant_token_quotas')
      .upsert({
        id,
        tenant_id: data.tenantId,
        year: data.year,
        total_quota: data.totalQuota,
        monthly_quota: data.monthlyQuota,
        alert_threshold: data.alertThreshold ?? 80,
        alert_emails: data.alertEmails || [],
        is_enabled: data.isEnabled ?? true,
        overage_allowed: data.overageAllowed ?? false,
        created_at: now,
        updated_at: now,
      }, {
        onConflict: 'tenant_id,year',
      });

    if (error) {
      log.error('创建/更新租户配额失败', error);
      throw new Error(`创建/更新租户配额失败: ${error.message}`);
    }

    return (await this.getTenantQuota(data.tenantId, data.year))!;
  }

  /**
   * 更新租户配额
   */
  async updateTenantQuota(tenantId: string, year: number, data: UpdateTenantQuotaRequest): Promise<TenantTokenQuota | null> {
    const client = getSupabaseClient();
    const now = new Date().toISOString();

    const updateData: Record<string, any> = { updated_at: now };
    if (data.totalQuota !== undefined) updateData.total_quota = data.totalQuota;
    if (data.monthlyQuota !== undefined) updateData.monthly_quota = data.monthlyQuota;
    if (data.alertThreshold !== undefined) updateData.alert_threshold = data.alertThreshold;
    if (data.alertEmails !== undefined) updateData.alert_emails = data.alertEmails;
    if (data.isEnabled !== undefined) updateData.is_enabled = data.isEnabled;
    if (data.overageAllowed !== undefined) updateData.overage_allowed = data.overageAllowed;

    const { error } = await client
      .from('tenant_token_quotas')
      .update(updateData)
      .eq('tenant_id', tenantId)
      .eq('year', year);

    if (error) {
      log.error('更新租户配额失败', error);
      return null;
    }

    return this.getTenantQuota(tenantId, year);
  }

  /**
   * 检查配额是否允许使用
   */
  async checkQuota(tenantId: string, estimatedTokens: number = 0): Promise<QuotaCheckResult> {
    const quota = await this.getTenantQuota(tenantId);

    // 没有配额记录，默认允许
    if (!quota) {
      return { allowed: true };
    }

    // 配额被禁用
    if (!quota.isEnabled) {
      return {
        allowed: false,
        reason: '租户 AI 能力已被禁用',
      };
    }

    // 检查是否超出配额
    const remaining = quota.totalQuota - quota.usedQuota;
    if (remaining < estimatedTokens && !quota.overageAllowed) {
      return {
        allowed: false,
        reason: `配额不足。剩余: ${remaining.toLocaleString()}, 需要: ${estimatedTokens.toLocaleString()}`,
        currentUsage: quota.usedQuota,
        quota: quota.totalQuota,
        remaining,
      };
    }

    return {
      allowed: true,
      currentUsage: quota.usedQuota,
      quota: quota.totalQuota,
      remaining,
    };
  }

  /**
   * 增加已使用配额
   */
  async incrementUsedQuota(tenantId: string, tokens: number): Promise<void> {
    const client = getSupabaseClient();
    const year = new Date().getFullYear();

    // 获取当前配额
    const quota = await this.getTenantQuota(tenantId, year);
    if (!quota) return;

    // 更新已使用配额
    await client
      .from('tenant_token_quotas')
      .update({
        used_quota: quota.usedQuota + tokens,
        updated_at: new Date().toISOString(),
      })
      .eq('id', quota.id);

    // 检查是否需要预警
    const usagePercentage = ((quota.usedQuota + tokens) / quota.totalQuota) * 100;
    if (usagePercentage >= quota.alertThreshold && quota.alertEmails && quota.alertEmails.length > 0) {
      log.warn(`租户 ${tenantId} Token 使用已达 ${usagePercentage.toFixed(2)}%`);
      // TODO: 发送预警邮件
    }
  }

  private dbToQuota(data: Record<string, any>): TenantTokenQuota {
    return {
      id: data.id,
      tenantId: data.tenant_id,
      year: data.year,
      totalQuota: data.total_quota,
      usedQuota: data.used_quota,
      monthlyQuota: data.monthly_quota,
      alertThreshold: data.alert_threshold,
      alertEmails: data.alert_emails,
      isEnabled: data.is_enabled,
      overageAllowed: data.overage_allowed,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }
}

// ==================== Token 使用记录服务 ====================

export class TokenUsageService {
  /**
   * 记录 Token 使用
   */
  async recordUsage(data: RecordTokenUsageRequest): Promise<TokenUsageLog> {
    const client = getSupabaseClient();
    const id = generateUUID();
    const now = new Date().toISOString();

    // 计算成本
    const modelService = new ModelConfigService();
    const model = await modelService.getModelByModelId(data.modelId);
    const inputCost = model?.inputPricePer1k ? (data.inputTokens / 1000) * model.inputPricePer1k : 0;
    const outputCost = model?.outputPricePer1k ? (data.outputTokens / 1000) * model.outputPricePer1k : 0;
    const totalCost = data.cost ?? (inputCost + outputCost);

    const { error } = await client.from('token_usage_logs').insert({
      id,
      tenant_id: data.tenantId,
      user_id: data.userId,
      session_id: data.sessionId,
      model_id: data.modelId,
      model_type: data.modelType,
      input_tokens: data.inputTokens,
      output_tokens: data.outputTokens,
      total_tokens: data.totalTokens || (data.inputTokens + data.outputTokens),
      cost: totalCost,
      latency_ms: data.latencyMs,
      is_success: data.isSuccess ?? true,
      error_message: data.errorMessage,
      metadata: data.metadata || {},
      created_at: now,
    });

    if (error) {
      log.error('记录 Token 使用失败', error);
      throw new Error(`记录 Token 使用失败: ${error.message}`);
    }

    // 更新租户配额（如果有租户 ID）
    if (data.tenantId) {
      const quotaService = new TenantQuotaService();
      await quotaService.incrementUsedQuota(data.tenantId, data.totalTokens || (data.inputTokens + data.outputTokens));
    }

    return {
      id,
      tenantId: data.tenantId,
      userId: data.userId,
      sessionId: data.sessionId,
      modelId: data.modelId,
      modelType: data.modelType,
      inputTokens: data.inputTokens,
      outputTokens: data.outputTokens,
      totalTokens: data.totalTokens || (data.inputTokens + data.outputTokens),
      cost: totalCost,
      latencyMs: data.latencyMs,
      isSuccess: data.isSuccess ?? true,
      errorMessage: data.errorMessage,
      metadata: data.metadata,
      createdAt: now,
    };
  }

  /**
   * 查询 Token 使用日志
   */
  async queryUsageLogs(query: TokenUsageQuery): Promise<{ data: TokenUsageLog[]; total: number }> {
    const client = getSupabaseClient();
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;

    let request = client
      .from('token_usage_logs')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false });

    if (query.tenantId) request = request.eq('tenant_id', query.tenantId);
    if (query.userId) request = request.eq('user_id', query.userId);
    if (query.modelId) request = request.eq('model_id', query.modelId);
    if (query.callType) request = request.eq('call_type', query.callType);
    if (query.startDate) request = request.gte('created_at', query.startDate);
    if (query.endDate) request = request.lte('created_at', query.endDate);

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    request = request.range(from, to);

    const { data, count, error } = await request;

    if (error) {
      log.error('查询 Token 使用日志失败', error);
      return { data: [], total: 0 };
    }

    return {
      data: data.map(this.dbToLog),
      total: count || 0,
    };
  }

  /**
   * 获取使用统计汇总
   */
  async getUsageSummary(query: TokenUsageQuery): Promise<TokenUsageSummary> {
    const client = getSupabaseClient();
    const summary: TokenUsageSummary = {
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalTokens: 0,
      totalCost: 0,
      callCount: 0,
      avgLatencyMs: 0,
      byModel: [],
      byTenant: [],
      byType: [],
      daily: [],
    };

    // 构建基础查询条件
    let baseFilter = client.from('token_usage_logs').select('*');
    if (query.tenantId) baseFilter = baseFilter.eq('tenant_id', query.tenantId);
    if (query.startDate) baseFilter = baseFilter.gte('created_at', query.startDate);
    if (query.endDate) baseFilter = baseFilter.lte('created_at', query.endDate);

    const { data, error } = await baseFilter;

    if (error || !data) {
      return summary;
    }

    // 计算汇总
    summary.callCount = data.length;
    summary.totalInputTokens = data.reduce((sum, d) => sum + (d.input_tokens || 0), 0);
    summary.totalOutputTokens = data.reduce((sum, d) => sum + (d.output_tokens || 0), 0);
    summary.totalTokens = summary.totalInputTokens + summary.totalOutputTokens;
    summary.totalCost = data.reduce((sum, d) => sum + (d.cost || 0), 0);
    
    const totalLatency = data.reduce((sum, d) => sum + (d.latency_ms || 0), 0);
    summary.avgLatencyMs = summary.callCount > 0 ? Math.round(totalLatency / summary.callCount) : 0;

    // 按模型分组
    const modelMap = new Map<string, { totalTokens: number; callCount: number }>();
    data.forEach(d => {
      const existing = modelMap.get(d.model_id) || { totalTokens: 0, callCount: 0 };
      existing.totalTokens += d.total_tokens || 0;
      existing.callCount += 1;
      modelMap.set(d.model_id, existing);
    });
    summary.byModel = Array.from(modelMap.entries()).map(([modelId, stats]) => ({
      modelId,
      modelName: modelId,
      totalTokens: stats.totalTokens,
      callCount: stats.callCount,
    }));

    // 按类型分组
    const typeMap = new Map<string, { totalTokens: number; callCount: number }>();
    data.forEach(d => {
      const existing = typeMap.get(d.call_type) || { totalTokens: 0, callCount: 0 };
      existing.totalTokens += d.total_tokens || 0;
      existing.callCount += 1;
      typeMap.set(d.call_type, existing);
    });
    summary.byType = Array.from(typeMap.entries()).map(([callType, stats]) => ({
      callType,
      totalTokens: stats.totalTokens,
      callCount: stats.callCount,
    }));

    // 按日期分组
    const dateMap = new Map<string, { totalTokens: number; callCount: number }>();
    data.forEach(d => {
      const date = d.created_at?.split('T')[0] || '';
      const existing = dateMap.get(date) || { totalTokens: 0, callCount: 0 };
      existing.totalTokens += d.total_tokens || 0;
      existing.callCount += 1;
      dateMap.set(date, existing);
    });
    summary.daily = Array.from(dateMap.entries())
      .map(([date, stats]) => ({
        date,
        totalTokens: stats.totalTokens,
        callCount: stats.callCount,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return summary;
  }

  private dbToLog(data: Record<string, any>): TokenUsageLog {
    return {
      id: data.id,
      tenantId: data.tenant_id,
      userId: data.user_id,
      sessionId: data.session_id,
      modelId: data.model_id,
      modelType: data.model_type,
      inputTokens: data.input_tokens,
      outputTokens: data.output_tokens,
      totalTokens: data.total_tokens,
      cost: data.cost,
      latencyMs: data.latency_ms,
      isSuccess: data.is_success,
      errorMessage: data.error_message,
      metadata: data.metadata,
      createdAt: data.created_at,
    };
  }
}

// ==================== 全局设置服务 ====================

export class GlobalSettingsService {
  async getSettings(): Promise<GlobalModelSettings | null> {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('global_model_settings')
      .select('*')
      .limit(1)
      .single();

    if (error) {
      log.warn('获取全局设置失败', error);
      return null;
    }

    return {
      id: data.id,
      defaultLlmModel: data.default_llm_model,
      defaultImageModel: data.default_image_model,
      defaultTtsModel: data.default_tts_model,
      defaultEmbeddingModel: data.default_embedding_model,
      llmEnabled: data.llm_enabled,
      imageEnabled: data.image_enabled,
      ttsEnabled: data.tts_enabled,
      globalTokenLimit: data.global_token_limit,
      perRequestTokenLimit: data.per_request_token_limit,
      updatedAt: data.updated_at,
      updatedBy: data.updated_by,
    };
  }

  async updateSettings(data: Partial<GlobalModelSettings>, userId: string): Promise<GlobalModelSettings | null> {
    const client = getSupabaseClient();
    const now = new Date().toISOString();

    const updateData: Record<string, any> = { updated_at: now, updated_by: userId };
    if (data.defaultLlmModel !== undefined) updateData.default_llm_model = data.defaultLlmModel;
    if (data.defaultImageModel !== undefined) updateData.default_image_model = data.defaultImageModel;
    if (data.defaultTtsModel !== undefined) updateData.default_tts_model = data.defaultTtsModel;
    if (data.defaultEmbeddingModel !== undefined) updateData.default_embedding_model = data.defaultEmbeddingModel;
    if (data.llmEnabled !== undefined) updateData.llm_enabled = data.llmEnabled;
    if (data.imageEnabled !== undefined) updateData.image_enabled = data.imageEnabled;
    if (data.ttsEnabled !== undefined) updateData.tts_enabled = data.ttsEnabled;
    if (data.globalTokenLimit !== undefined) updateData.global_token_limit = data.globalTokenLimit;
    if (data.perRequestTokenLimit !== undefined) updateData.per_request_token_limit = data.perRequestTokenLimit;

    const { error } = await client
      .from('global_model_settings')
      .update(updateData)
      .neq('id', '00000000-0000-0000-0000-000000000000'); // 更新所有记录

    if (error) {
      log.error('更新全局设置失败', error);
      return null;
    }

    return this.getSettings();
  }
}

// ==================== 单例导出 ====================

let modelConfigService: ModelConfigService | null = null;
let tenantQuotaService: TenantQuotaService | null = null;
let tokenUsageService: TokenUsageService | null = null;
let globalSettingsService: GlobalSettingsService | null = null;

export function getModelConfigService(): ModelConfigService {
  if (!modelConfigService) {
    modelConfigService = new ModelConfigService();
  }
  return modelConfigService;
}

export function getTenantQuotaService(): TenantQuotaService {
  if (!tenantQuotaService) {
    tenantQuotaService = new TenantQuotaService();
  }
  return tenantQuotaService;
}

export function getTokenUsageService(): TokenUsageService {
  if (!tokenUsageService) {
    tokenUsageService = new TokenUsageService();
  }
  return tokenUsageService;
}

export function getGlobalSettingsService(): GlobalSettingsService {
  if (!globalSettingsService) {
    globalSettingsService = new GlobalSettingsService();
  }
  return globalSettingsService;
}
