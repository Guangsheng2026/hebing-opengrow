/**
 * 智能错误上报系统
 * 
 * 功能：
 * 1. 自动捕获前端错误
 * 2. 智能分类错误类型
 * 3. AI 分析错误原因并给出建议
 * 4. 平台管理员后台查看和管理错误
 */

'use client';

import { createContext, useContext, useState, useCallback, ReactNode } from 'react';

// 错误严重程度
export type ErrorSeverity = 'low' | 'medium' | 'high' | 'critical';

// 错误类型分类
export type ErrorCategory = 
  | 'frontend'        // 前端错误（JS 错误、组件渲染错误）
  | 'backend'         // 后端错误（API 返回错误）
  | 'network'         // 网络错误（请求失败、超时）
  | 'auth'            // 认证错误（登录失效、权限不足）
  | 'data'            // 数据错误（数据格式错误、解析失败）
  | 'ui'              // UI/交互错误（用户操作异常）
  | 'unknown';        // 未知错误

// 错误报告结构
export interface ErrorReport {
  id?: string;
  timestamp: string;
  
  // 错误基本信息
  message: string;
  name: string;           // Error name
  stack?: string;         // Stack trace
  
  // 分类信息
  category: ErrorCategory;
  severity: ErrorSeverity;
  
  // 上下文信息
  userId?: string;
  userRole?: string;
  tenantId?: string;
  pageUrl: string;
  userAgent: string;
  
  // 附加信息
  metadata?: Record<string, unknown>;
  
  // 状态
  status: 'new' | 'analyzing' | 'resolved' | 'ignored';
  
  // AI 分析结果
  aiAnalysis?: {
    category: string;
    rootCause: string;
    suggestion: string;
    confidence: number;
    analyzedAt: string;
  };
}

// 错误上报配置
export interface ErrorReporterConfig {
  enableAutoCapture: boolean;      // 是否自动捕获未处理错误
  enableUnhandledRejection: boolean; // 是否捕获 Promise 拒绝
  maxQueueSize: number;             // 最大队列长度
  flushInterval: number;            // 批量上报间隔（ms）
  apiEndpoint: string;              // 上报 API 地址
  filterErrors?: (error: Error) => boolean; // 过滤函数
}

// 错误上报上下文
interface ErrorReporterContextType {
  reports: ErrorReport[];
  addReport: (report: ErrorReport) => void;
  getReports: (filters?: {
    category?: ErrorCategory;
    severity?: ErrorSeverity;
    status?: ErrorReport['status'];
    tenantId?: string;
  }) => ErrorReport[];
  clearReports: () => void;
}

const ErrorReporterContext = createContext<ErrorReporterContextType | null>(null);

// 智能分类器 - 根据错误信息判断错误类型
function classifyError(error: Error, pageUrl: string): {
  category: ErrorCategory;
  severity: ErrorSeverity;
} {
  const message = (error.message || '').toLowerCase();
  const stack = (error.stack || '').toLowerCase();
  const combined = message + ' ' + stack;

  // 网络错误
  if (
    message.includes('fetch') ||
    message.includes('network') ||
    message.includes('timeout') ||
    message.includes('abort') ||
    message.includes('断开') ||
    message.includes('连接失败')
  ) {
    return { category: 'network', severity: 'medium' };
  }

  // 认证错误
  if (
    message.includes('unauthorized') ||
    message.includes('401') ||
    message.includes('403') ||
    message.includes('登录') ||
    message.includes('认证') ||
    message.includes('permission') ||
    message.includes('权限')
  ) {
    return { category: 'auth', severity: 'high' };
  }

  // 后端 API 错误
  if (
    message.includes('api') ||
    message.includes('500') ||
    message.includes('502') ||
    message.includes('503') ||
    message.includes('server') ||
    pageUrl.includes('/api/')
  ) {
    return { category: 'backend', severity: 'high' };
  }

  // 数据解析错误
  if (
    message.includes('parse') ||
    message.includes('json') ||
    message.includes('undefined') ||
    message.includes('null') ||
    message.includes('cannot read') ||
    message.includes('is not a function') ||
    message.includes('is not defined')
  ) {
    return { category: 'data', severity: 'medium' };
  }

  // React 渲染错误
  if (
    stack.includes('in') ||
    stack.includes('at ') ||
    message.includes('minified') ||
    message.includes('render')
  ) {
    return { category: 'frontend', severity: 'medium' };
  }

  // 严重错误关键词
  if (
    message.includes('fatal') ||
    message.includes('crash') ||
    message.includes('崩溃') ||
    message.includes('critical')
  ) {
    return { category: 'unknown', severity: 'critical' };
  }

  return { category: 'unknown', severity: 'low' };
}

// 从 cookie 获取用户信息
function getUserFromCookie(): { id?: string; roles?: string[]; tenantId?: string } | null {
  if (typeof document === 'undefined') return null;
  
  const cookies = document.cookie.split('; ');
  const userCookie = cookies.find(c => c.startsWith('user='));
  
  if (userCookie) {
    try {
      return JSON.parse(decodeURIComponent(userCookie.split('=')[1]));
    } catch {
      return null;
    }
  }
  return null;
}

// 创建错误报告
export function createErrorReport(error: Error | string, metadata?: Record<string, unknown>): ErrorReport {
  const errorObj = typeof error === 'string' ? new Error(error) : error;
  const { category, severity } = classifyError(errorObj, typeof window !== 'undefined' ? window.location.href : '');
  const user = getUserFromCookie();

  return {
    timestamp: new Date().toISOString(),
    message: errorObj.message || 'Unknown error',
    name: errorObj.name || 'Error',
    stack: errorObj.stack,
    category,
    severity,
    userId: user?.id,
    userRole: user?.roles?.[0],
    tenantId: user?.tenantId,
    pageUrl: typeof window !== 'undefined' ? window.location.href : '',
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    metadata,
    status: 'new',
  };
}

// 错误上报 Hook
export function useErrorReporter() {
  const context = useContext(ErrorReporterContext);
  
  if (!context) {
    // 如果没有 Provider，返回默认实现
    return {
      reports: [],
      addReport: (report: ErrorReport) => {
        // 默认实现：发送到服务器
        fetch('/api/errors/report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(report),
        }).catch(console.error);
      },
      getReports: () => [],
      clearReports: () => {},
    };
  }
  
  return context;
}

// 错误上报 Provider
export function ErrorReporterProvider({ 
  children, 
  config 
}: { 
  children: ReactNode;
  config?: Partial<ErrorReporterConfig>;
}) {
  const [reports, setReports] = useState<ErrorReport[]>([]);
  const [queue, setQueue] = useState<ErrorReport[]>([]);

  // 添加错误报告
  const addReport = useCallback((report: ErrorReport) => {
    // 过滤重复错误（同一分钟内同一错误只上报一次）
    setReports(prev => {
      const isDuplicate = prev.some(r => 
        r.message === report.message && 
        new Date(r.timestamp).getTime() > Date.now() - 60000
      );
      
      if (isDuplicate) return prev;
      
      const newReports = [report, ...prev].slice(0, 100); // 保留最近 100 条
      return newReports;
    });

    // 发送到服务器
    fetch('/api/errors/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
    }).catch(console.error);
  }, []);

  // 获取过滤后的报告
  const getReports = useCallback((filters?: {
    category?: ErrorCategory;
    severity?: ErrorSeverity;
    status?: ErrorReport['status'];
    tenantId?: string;
  }) => {
    if (!filters) return reports;
    
    return reports.filter(report => {
      if (filters.category && report.category !== filters.category) return false;
      if (filters.severity && report.severity !== filters.severity) return false;
      if (filters.status && report.status !== filters.status) return false;
      if (filters.tenantId && report.tenantId !== filters.tenantId) return false;
      return true;
    });
  }, [reports]);

  // 清除报告
  const clearReports = useCallback(() => {
    setReports([]);
  }, []);

  return (
    <ErrorReporterContext.Provider value={{ reports, addReport, getReports, clearReports }}>
      {children}
    </ErrorReporterContext.Provider>
  );
}

// 手动上报错误
export function reportError(error: Error | string, metadata?: Record<string, unknown>) {
  const report = createErrorReport(error, metadata);
  
  fetch('/api/errors/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(report),
  }).catch(console.error);
}
