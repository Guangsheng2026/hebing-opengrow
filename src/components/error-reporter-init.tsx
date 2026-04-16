/**
 * 全局错误监听初始化组件
 * 在 App 入口处初始化全局错误监听
 */

'use client';

import { useEffect } from 'react';
import { initGlobalErrorHandlers, ErrorBoundary } from '@/lib/error-reporter/error-boundary';

export function ErrorReporterInit() {
  useEffect(() => {
    // 初始化全局错误处理器
    initGlobalErrorHandlers();
    
    console.log('[App] Error reporter initialized');
  }, []);

  return null;
}

// 导出 ErrorBoundary 供页面使用
export { ErrorBoundary } from '@/lib/error-reporter/error-boundary';
