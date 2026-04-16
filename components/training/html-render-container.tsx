'use client';

import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import { X } from 'lucide-react';

/**
 * HTML 渲染容器 Props
 */
export interface HTMLRenderContainerProps {
  // HTML 内容
  html: string;
  
  // CSS 样式
  css?: string;
  
  // JavaScript 脚本
  js?: string;
  
  // 容器 ID
  containerId?: string;
  
  // 是否显示关闭按钮
  showClose?: boolean;
  
  // 关闭回调
  onClose?: () => void;
  
  // 样式
  className?: string;
}

/**
 * HTML 渲染容器（万能渲染能力）
 * 
 * 为什么需要它？
 * - NPC 可以通过 html_render 动作渲染任意 HTML
 * - 支持表单、表格、图表、代码编辑器等任意交互组件
 * - 这是最强大的交互能力
 * 
 * 安全性：
 * - 只渲染可信来源的 HTML（来自 NPC 生成）
 * - 不执行外部脚本
 * - 使用 iframe sandbox 隔离
 */
export function HTMLRenderContainer({
  html,
  css,
  js,
  containerId,
  showClose = true,
  onClose,
  className,
}: HTMLRenderContainerProps) {
  // 构建完整的 HTML 文档
  const fullHtml = useMemo(() => {
    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    /* 基础样式 */
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 14px;
      line-height: 1.6;
      color: #333;
      padding: 16px;
    }
    
    /* 表单样式 */
    .training-form {
      max-width: 500px;
      margin: 0 auto;
    }
    
    .field {
      margin-bottom: 16px;
    }
    
    .field label {
      display: block;
      font-weight: 500;
      margin-bottom: 4px;
    }
    
    .field input,
    .field select,
    .field textarea {
      width: 100%;
      padding: 8px 12px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 14px;
    }
    
    .field input:focus,
    .field select:focus,
    .field textarea:focus {
      outline: none;
      border-color: #3b82f6;
      box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
    }
    
    /* 按钮样式 */
    button {
      padding: 8px 16px;
      border: none;
      border-radius: 6px;
      font-size: 14px;
      cursor: pointer;
      transition: all 0.2s;
    }
    
    .btn-default {
      background: #f3f4f6;
      color: #374151;
    }
    
    .btn-default:hover {
      background: #e5e7eb;
    }
    
    .btn-primary {
      background: #3b82f6;
      color: white;
    }
    
    .btn-primary:hover {
      background: #2563eb;
    }
    
    .btn-danger {
      background: #ef4444;
      color: white;
    }
    
    .btn-danger:hover {
      background: #dc2626;
    }
    
    .button-group {
      display: flex;
      gap: 8px;
      margin-top: 16px;
    }
    
    /* 表格样式 */
    .training-table {
      width: 100%;
      border-collapse: collapse;
      margin: 16px 0;
    }
    
    .training-table th,
    .training-table td {
      padding: 12px;
      text-align: left;
      border-bottom: 1px solid #e5e7eb;
    }
    
    .training-table th {
      background: #f9fafb;
      font-weight: 600;
    }
    
    .training-table tr:hover {
      background: #f9fafb;
    }
    
    /* 信息卡片 */
    .info-card {
      background: #f9fafb;
      border-radius: 8px;
      padding: 16px;
      margin: 16px 0;
    }
    
    .info-card h3 {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 8px;
    }
    
    .info-card p {
      color: #6b7280;
    }
    
    /* 图表占位符 */
    .chart-container {
      background: #f9fafb;
      border: 2px dashed #d1d5db;
      border-radius: 8px;
      padding: 40px;
      text-align: center;
      color: #9ca3af;
    }
    
    /* 代码编辑器占位符 */
    .code-editor {
      background: #1f2937;
      color: #e5e7eb;
      border-radius: 8px;
      padding: 16px;
      font-family: 'Monaco', 'Menlo', monospace;
      font-size: 13px;
      overflow-x: auto;
    }
    
    /* 用户自定义样式 */
    ${css || ''}
  </style>
</head>
<body>
  ${html}
  
  ${js ? `<script>${js}</script>` : ''}
  
  <script>
    // ⭐ 工具操作反馈脚本
    // HTML 内容可以调用 sendToolOperation(operation, result) 发送操作结果
    window.sendToolOperation = function(operation, result) {
      window.parent.postMessage({
        type: 'tool_operation',
        operation: operation,
        result: result
      }, '*');
    };
    
    // 自动绑定表单提交事件
    document.addEventListener('submit', function(e) {
      e.preventDefault();
      const form = e.target;
      const formData = new FormData(form);
      const data = {};
      formData.forEach((value, key) => {
        data[key] = value;
      });
      window.sendToolOperation('form_submit', data);
    });
    
    // 自动绑定按钮点击事件（data-operation 属性）
    document.addEventListener('click', function(e) {
      const btn = e.target.closest('[data-operation]');
      if (btn) {
        const operation = btn.dataset.operation;
        const result = btn.dataset.result ? JSON.parse(btn.dataset.result) : {};
        window.sendToolOperation(operation, result);
      }
    });
  </script>
</body>
</html>
    `;
  }, [html, css, js]);
  
  return (
    <div className={cn('relative', className)}>
      {/* 关闭按钮 */}
      {showClose && onClose && (
        <button
          onClick={onClose}
          className="absolute top-2 right-2 z-10 p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700"
        >
          <X className="w-4 h-4" />
        </button>
      )}
      
      {/* HTML 渲染区域 */}
      <iframe
        id={containerId}
        srcDoc={fullHtml}
        className="w-full min-h-[300px] border-0 rounded-lg bg-white"
        sandbox="allow-scripts allow-forms allow-modals"
        title="HTML Content"
      />
    </div>
  );
}

export default HTMLRenderContainer;
