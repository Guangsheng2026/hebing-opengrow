import { useSettingsStore } from '@/lib/store/settings';
import { PROVIDERS } from '@/lib/ai/providers';
import type { ProviderId } from '@/lib/ai/providers';
import { createLogger } from '@/lib/logger';

const log = createLogger('ModelConfig');

/**
 * Get current model configuration from settings store
 */
export function getCurrentModelConfig() {
  const { providerId, modelId, providersConfig } = useSettingsStore.getState();
  
  log.debug(`getCurrentModelConfig: providerId=${providerId}, modelId=${modelId}`);
  
  // 强制修复：如果当前 provider 需要 API Key 但未配置，切换到 coze
  let effectiveProviderId = providerId;
  let effectiveModelId = modelId;
  
  // 默认使用 coze（如果没有选择任何 provider）
  if (!providerId) {
    log.debug('No provider selected, defaulting to coze');
    effectiveProviderId = 'coze';
    effectiveModelId = 'doubao-seed-1-8-251228';
  } else if (providerId !== 'coze') {
    // 从 PROVIDERS 对象中获取 requiresApiKey 属性（不是从 providersConfig 中）
    const providerMeta = PROVIDERS[providerId as ProviderId];
    const requiresApiKey = providerMeta?.requiresApiKey ?? true;
    const providerConfig = providersConfig[providerId as ProviderId];
    const hasApiKey = !!(providerConfig?.apiKey);
    
    log.debug(`Provider ${providerId}: requiresApiKey=${requiresApiKey}, hasApiKey=${hasApiKey}`);
    
    if (requiresApiKey && !hasApiKey) {
      log.info(`Switching from ${providerId} to coze (no API key)`);
      effectiveProviderId = 'coze';
      effectiveModelId = 'doubao-seed-1-8-251228';
      
      // 同步更新 store
      useSettingsStore.getState().setModel(effectiveProviderId, effectiveModelId);
    }
  }
  
  const modelString = `${effectiveProviderId}:${effectiveModelId}`;
  log.debug(`Final modelString: ${modelString}`);

  // Get current provider's config
  const providerConfig = providersConfig[effectiveProviderId as ProviderId];
  const providerMeta = PROVIDERS[effectiveProviderId as ProviderId];

  return {
    providerId: effectiveProviderId,
    modelId: effectiveModelId,
    modelString,
    apiKey: providerConfig?.apiKey || '',
    baseUrl: providerConfig?.baseUrl || '',
    providerType: providerMeta?.type,
    requiresApiKey: providerMeta?.requiresApiKey,
    isServerConfigured: providerConfig?.isServerConfigured,
  };
}
