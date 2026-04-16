'use client';

import { useEffect, useRef } from 'react';
import { useSettingsStore } from '@/lib/store/settings';
import { PROVIDERS } from '@/lib/ai/providers';
import type { ProviderId } from '@/lib/ai/providers';

/**
 * Fetches server-configured providers on mount and merges into settings store.
 * Also ensures the default provider is valid (switches to Coze if no API key).
 * Renders nothing — purely a side-effect component.
 *
 * ⚠️ 关键：useEffect 必须只在挂载时执行一次。
 * 原代码依赖了 [providersConfig]，而 fetchServerProviders() 每次调用
 * 都会 set() 创建新的 providersConfig 引用 → 触发 useEffect → 再调 fetch → 无限循环。
 * 这会导致浏览器事件循环被阻塞，表现为"页面能看到但点击无反应"。
 */
export function ServerProvidersInit() {
  const fetchServerProviders = useSettingsStore((state) => state.fetchServerProviders);
  const providerId = useSettingsStore((state) => state.providerId);
  const providersConfig = useSettingsStore((state) => state.providersConfig);
  const setModel = useSettingsStore((state) => state.setModel);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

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
    
    fetchServerProviders();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps — 必须为空数组，否则无限循环

  return null;
}
