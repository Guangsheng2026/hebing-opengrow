'use client';

import { useEffect, useRef } from 'react';
import { useSettingsStore } from '@/lib/store/settings';
import { PROVIDERS } from '@/lib/ai/providers';
import type { ProviderId } from '@/lib/ai/providers';

/**
 * Fetches server-configured providers on mount and merges into settings store.
 * Also ensures the default provider is valid (switches to Coze if no API key).
 * Renders nothing — purely a side-effect component.
 */
export function ServerProvidersInit() {
  const fetchServerProviders = useSettingsStore((state) => state.fetchServerProviders);
  const providerId = useSettingsStore((state) => state.providerId);
  const providersConfig = useSettingsStore((state) => state.providersConfig);
  const setModel = useSettingsStore((state) => state.setModel);
  const hasFetchedRef = useRef(false);
  const hasCheckedProviderRef = useRef(false);

  // 仅在挂载时执行一次：获取服务端 provider 配置
  useEffect(() => {
    if (!hasFetchedRef.current) {
      hasFetchedRef.current = true;
      fetchServerProviders();
    }
  }, [fetchServerProviders]);

  // 仅在挂载时执行一次：检查是否需要切换到 Coze 内置模型
  useEffect(() => {
    if (hasCheckedProviderRef.current) return;
    // 等待 providersConfig 有值后再检查（首次渲染时 localStorage 恢复的值已可用）
    if (!providersConfig || Object.keys(providersConfig).length === 0) return;
    
    hasCheckedProviderRef.current = true;

    if (providerId && providerId !== 'coze') {
      const providerConfig = providersConfig[providerId as ProviderId];
      const requiresApiKey = providerConfig?.requiresApiKey ?? PROVIDERS[providerId as ProviderId]?.requiresApiKey ?? true;
      const hasApiKey = !!(providerConfig?.apiKey);
      
      if (requiresApiKey && !hasApiKey) {
        console.log('[Settings] 自动切换到 Coze 内置模型（无需 API Key）');
        setModel('coze', 'doubao-seed-2-0-pro-260215');
      }
    }
  }, [providerId, providersConfig, setModel]);

  return null;
}
