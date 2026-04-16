'use client';

import { useEffect, useRef } from 'react';
import { useSettingsStore } from '@/lib/store/settings';
import { PROVIDERS } from '@/lib/ai/providers';
import type { ProviderId } from '@/lib/ai/providers';

/**
 * Fetches server-configured providers on mount and merges into settings store.
 * Also ensures the default provider is valid (switches to Coze if no API Key).
 * Renders nothing — purely a side-effect component.
 */
export function ServerProvidersInit() {
  const fetchServerProviders = useSettingsStore((state) => state.fetchServerProviders);
  const providerId = useSettingsStore((state) => state.providerId);
  const providersConfig = useSettingsStore((state) => state.providersConfig);
  const setModel = useSettingsStore((state) => state.setModel);
  const hasFetchedRef = useRef(false);

  useEffect(() => {
    // 强制修复：如果当前 provider 需要 API Key 但未配置，切换到 coze
    if (providerId && providerId !== 'coze') {
      const providerConfig = providersConfig[providerId as ProviderId];
      const requiresApiKey = providerConfig?.requiresApiKey ?? PROVIDERS[providerId as ProviderId]?.requiresApiKey ?? true;
      const hasApiKey = !!(providerConfig?.apiKey);

      if (requiresApiKey && !hasApiKey) {
        console.log('[Settings] 自动切换到 Coze 内置模型（无需 API Key）');
        setModel('coze', 'doubao-seed-2-0-pro-260215');
      }
    }

    // 只在首次挂载时 fetch，避免 fetch 更新 providersConfig 导致无限循环
    if (!hasFetchedRef.current) {
      hasFetchedRef.current = true;
      fetchServerProviders();
    }
  }, [fetchServerProviders, providerId, providersConfig, setModel]);

  return null;
}
