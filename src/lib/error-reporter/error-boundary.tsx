/**
 * 全局错误边界组件
 * 
 * 捕获 React 组件渲染错误，自动上报到服务器
 */

'use client';

import { Component, ReactNode } from 'react';
import { reportError } from './index';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: React.ErrorInfo) => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    // 上报错误
    reportError(error, {
      componentStack: errorInfo.componentStack,
      errorBoundary: true,
    });

    // 调用自定义错误处理
    this.props.onError?.(error, errorInfo);

    console.error('[ErrorBoundary] Caught error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      // 默认错误 UI
      return (
        <div className="min-h-[200px] flex items-center justify-center p-8">
          <div className="text-center">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-coral-red/10 flex items-center justify-center">
              <svg className="w-8 h-8 text-coral-red" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-warm-wood mb-2">页面出现了一些问题</h3>
            <p className="text-sm text-warm-wood/60 mb-4">
              错误已被记录，我们将尽快修复
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-morning-orange text-white rounded-lg hover:bg-morning-orange/90 transition-colors"
            >
              刷新页面
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

/**
 * 初始化全局错误监听
 * 调用一次即可，在 App 入口处使用
 */
export function initGlobalErrorHandlers() {
  if (typeof window === 'undefined') return;

  // 监听未处理的 JavaScript 错误
  window.onerror = (message, source, lineno, colno, error) => {
    if (error) {
      reportError(error, {
        type: 'window.onerror',
        source,
        lineno,
        colno,
        message: String(message),
      });
    }
    return false; // 不阻止默认错误处理
  };

  // 监听未处理的 Promise 拒绝
  window.addEventListener('unhandledrejection', (event) => {
    const error = event.reason;
    
    if (error instanceof Error) {
      reportError(error, {
        type: 'unhandledrejection',
        reason: String(error),
      });
    } else {
      reportError(new Error(String(error)), {
        type: 'unhandledrejection',
        reason: String(error),
      });
    }
  });

  // 监听资源加载错误
  window.addEventListener('error', (event) => {
    const target = event.target;
    
    if (target instanceof HTMLImageElement || 
        target instanceof HTMLScriptElement || 
        target instanceof HTMLLinkElement) {
      // 资源加载错误不上报（太频繁）
      console.warn('[Resource Error]', target.src || target.href);
    }
  }, true);

  console.log('[ErrorReporter] Global error handlers initialized');
}
