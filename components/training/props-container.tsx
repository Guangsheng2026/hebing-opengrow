'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { TrainingProp } from '@/lib/training/types';
import { cn } from '@/lib/utils';
import { 
  FileText, 
  Code, 
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  X,
  GripVertical,
  BarChart3,
  FileEdit,
  MousePointer2
} from 'lucide-react';

/**
 * 道具容器组件
 * 
 * 展示实训中需要查看的资料：文档、代码、图片等
 * 支持：拖拽移动、全屏、最小化
 */

interface PropsContainerProps {
  // 道具列表
  props: TrainingProp[];
  
  // 样式
  className?: string;
}

export function PropsContainer({ props, className }: PropsContainerProps) {
  const [activePropId, setActivePropId] = useState<string | null>(
    props.find(p => p.defaultExpanded)?.id || props[0]?.id || null
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  
  // 拖拽状态
  const [position, setPosition] = useState({ x: 20, y: 100 }); // 默认位置
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const panelRef = useRef<HTMLDivElement>(null);
  
  // 拖拽开始
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (isFullscreen) return;
    
    const rect = panelRef.current?.getBoundingClientRect();
    if (rect) {
      setDragOffset({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
      setIsDragging(true);
    }
  }, [isFullscreen]);
  
  // 拖拽中
  useEffect(() => {
    if (!isDragging) return;
    
    const handleMouseMove = (e: MouseEvent) => {
      const newX = e.clientX - dragOffset.x;
      const newY = e.clientY - dragOffset.y;
      
      // 边界限制
      const maxX = window.innerWidth - 400;
      const maxY = window.innerHeight - 200;
      
      setPosition({
        x: Math.max(0, Math.min(newX, maxX)),
        y: Math.max(0, Math.min(newY, maxY)),
      });
    };
    
    const handleMouseUp = () => {
      setIsDragging(false);
    };
    
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, dragOffset]);
  
  if (props.length === 0) return null;
  
  const activeProp = props.find(p => p.id === activePropId);
  
  return (
    <>
      {/* 最小化状态：显示小按钮 */}
      {isMinimized && (
        <button
          onClick={() => setIsMinimized(false)}
          className={cn(
            'fixed z-50',
            'flex items-center gap-2 px-4 py-2',
            'bg-slate-800/95 backdrop-blur-sm text-white rounded-full',
            'border border-slate-600 shadow-lg',
            'hover:bg-slate-700 transition-all'
          )}
          style={{ right: '20px', bottom: '100px' }}
        >
          <FileText className="w-4 h-4" />
          <span className="text-sm font-medium">查看资料</span>
          <span className="px-2 py-0.5 bg-primary rounded-full text-xs">
            {props.length}
          </span>
        </button>
      )}
      
      {/* 展开状态：道具面板 */}
      {!isMinimized && (
        <div
          ref={panelRef}
          className={cn(
            'fixed z-40',
            isFullscreen 
              ? 'inset-4' 
              : 'w-[520px] max-h-[70vh]',
            isDragging && 'cursor-grabbing',
            className
          )}
          style={isFullscreen ? undefined : {
            left: `${position.x}px`,
            top: `${position.y}px`,
          }}
        >
          <div className={cn(
            'bg-slate-900/98 backdrop-blur-md rounded-2xl border border-slate-600',
            'flex flex-col overflow-hidden',
            'shadow-2xl',
            isDragging && 'shadow-primary/20'
          )}>
            {/* 头部：拖拽区域 + 标签切换 */}
            <div 
              className="flex items-center gap-2 border-b border-slate-700 px-2 py-2 bg-slate-800/50 rounded-t-2xl"
              onMouseDown={handleMouseDown}
            >
              {/* 拖拽手柄 */}
              <div className="text-slate-500 hover:text-slate-300 cursor-grab">
                <GripVertical className="w-5 h-5" />
              </div>
              
              {/* Tab 列表 */}
              <div className="flex-1 flex items-center gap-1 overflow-x-auto scrollbar-thin">
                {props.map((prop) => {
                  // 兼容 title 和 name 两种字段
                  const propTitle = prop.title || (prop as any).name || '未命名';
                  return (
                    <button
                      key={prop.id}
                      onClick={() => setActivePropId(prop.id)}
                      className={cn(
                        'flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm whitespace-nowrap transition-all',
                        activePropId === prop.id
                          ? 'bg-primary text-white'
                          : 'text-slate-400 hover:text-white hover:bg-slate-700'
                      )}
                    >
                      {prop.type === 'document' && <FileText className="w-3.5 h-3.5" />}
                      {prop.type === 'code' && <Code className="w-3.5 h-3.5" />}
                      {prop.type === 'image' && <ImageIcon className="w-3.5 h-3.5" />}
                      {prop.type === 'chart' && <BarChart3 className="w-3.5 h-3.5" />}
                      {prop.type === 'form' && <FileEdit className="w-3.5 h-3.5" />}
                      {prop.type === 'whiteboard' && <MousePointer2 className="w-3.5 h-3.5" />}
                      {propTitle}
                    </button>
                  );
                })}
              </div>
              
              {/* 控制按钮 */}
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setIsFullscreen(!isFullscreen)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-all"
                  title={isFullscreen ? '退出全屏' : '全屏'}
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => setIsMinimized(true)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-all"
                  title="最小化"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            
            {/* 内容区域 - 添加滚动条样式 */}
            <div 
              className={cn(
                'flex-1 overflow-auto',
                isFullscreen ? 'p-6' : 'p-4',
                // 自定义滚动条
                'scrollbar-thin scrollbar-thumb-slate-600 scrollbar-track-slate-800',
                'hover:scrollbar-thumb-slate-500'
              )}
              style={{ maxHeight: isFullscreen ? 'calc(100vh - 120px)' : '60vh' }}
            >
              {activeProp && (
                <PropContent prop={activeProp} />
              )}
            </div>
          </div>
        </div>
      )}
      
      {/* 自定义滚动条样式 */}
      <style jsx global>{`
        .scrollbar-thin::-webkit-scrollbar {
          width: 8px;
          height: 8px;
        }
        .scrollbar-thin::-webkit-scrollbar-track {
          background: #1e293b;
          border-radius: 4px;
        }
        .scrollbar-thin::-webkit-scrollbar-thumb {
          background: #475569;
          border-radius: 4px;
        }
        .scrollbar-thin::-webkit-scrollbar-thumb:hover {
          background: #64748b;
        }
        .scrollbar-thin::-webkit-scrollbar-corner {
          background: #1e293b;
        }
      `}</style>
    </>
  );
}

/**
 * 单个道具内容
 */
function PropContent({ prop }: { prop: TrainingProp }) {
  // 确保 content 存在，否则显示占位文本
  const content = prop.content || '暂无内容';
  // 兼容 title 和 name 两种字段
  const title = prop.title || (prop as any).name || '未命名道具';

  // 检查是否有交互式内容
  const interactiveContent = (prop as any).interactiveContent as PropContentHTML | undefined;

  if (prop.type === 'code') {
    return (
      <div className="relative">
        {/* 语言标签 */}
        {prop.language && (
          <div className="sticky top-0 float-right px-2 py-1 bg-slate-700 text-slate-300 text-xs rounded-bl-lg font-mono">
            {prop.language}
          </div>
        )}
        <pre className={cn(
          'text-sm leading-relaxed overflow-x-auto',
          'text-slate-200 font-mono',
          'whitespace-pre-wrap break-words'
        )}>
          <code>{content}</code>
        </pre>
      </div>
    );
  }

  if (prop.type === 'document') {
    return (
      <div className="prose prose-invert prose-sm max-w-none">
        <div
          className="text-slate-200 leading-relaxed prop-document"
          dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }}
        />
      </div>
    );
  }

  if (prop.type === 'image') {
    return (
      <div className="flex items-center justify-center">
        <img
          src={content}
          alt={title}
          className="max-w-full rounded-lg"
        />
      </div>
    );
  }

  // 交互式道具：使用 iframe 渲染
  if (prop.type === 'chart' || prop.type === 'form' || prop.type === 'whiteboard') {
    return (
      <div className="w-full h-full flex flex-col">
        {interactiveContent?.html ? (
          <>
            {/* iframe 容器 */}
            <div className="flex-1 relative bg-slate-800 rounded-lg overflow-hidden">
              <iframe
                srcDoc={createIframeHtml(interactiveContent)}
                title={title}
                className="w-full h-full border-0"
                sandbox="allow-scripts allow-forms allow-same-origin allow-modals allow-popups"
              />
            </div>
            {/* 如果有脚本加载错误，显示提示 */}
            <div className="mt-2 p-3 bg-slate-700/50 rounded-lg border border-slate-600">
              <p className="text-xs text-slate-400">
                💡 {prop.type === 'chart' && '交互式图表：点击图例可显示/隐藏数据系列'}
                {prop.type === 'form' && '可编辑文档：点击内容可直接编辑'}
                {prop.type === 'whiteboard' && '动态白板：支持绘图和标注'}
              </p>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center h-64 text-slate-400">
            <div className="text-4xl mb-3">⏳</div>
            <p className="text-sm">交互式内容生成中...</p>
            <p className="text-xs text-slate-500 mt-1">请稍后刷新页面</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="text-slate-300 whitespace-pre-wrap">
      {content}
    </div>
  );
}

/**
 * 创建 iframe HTML 内容
 */
function createIframeHtml(interactiveContent: PropContentHTML): string {
  return `
    <!DOCTYPE html>
    <html lang="zh-CN">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>交互式道具</title>
      ${interactiveContent.styles || ''}
    </head>
    <body class="bg-slate-800 text-slate-100">
      ${interactiveContent.html}
      ${interactiveContent.scripts || ''}
    </body>
    </html>
  `;
}

/**
 * 交互式内容 HTML 类型
 */
interface PropContentHTML {
  html: string;
  scripts?: string;
  styles?: string;
}

/**
 * 简单的 Markdown 渲染
 */
function renderMarkdown(text: string): string {
  // 处理空值
  if (!text || typeof text !== 'string') {
    return '<p class="text-slate-400">暂无内容</p>';
  }
  
  return text
    // 代码块（必须先处理）
    .replace(/```(\w+)?\n([\s\S]*?)```/g, (_, lang, code) => {
      return `<pre class="bg-slate-800 rounded-lg p-4 my-3 overflow-x-auto border border-slate-700"><code class="text-sm text-slate-200 font-mono">${escapeHtml(code.trim())}</code></pre>`;
    })
    // 标题
    .replace(/^### (.+)$/gm, '<h3 class="text-base font-semibold text-white mt-4 mb-2">$1</h3>')
    .replace(/^## (.+)$/gm, '<h2 class="text-lg font-semibold text-white mt-5 mb-3 border-b border-slate-700 pb-2">$1</h2>')
    .replace(/^# (.+)$/gm, '<h1 class="text-xl font-bold text-white mt-4 mb-4">$1</h1>')
    // 粗体
    .replace(/\*\*(.+?)\*\*/g, '<strong class="text-white font-medium">$1</strong>')
    // 行内代码
    .replace(/`([^`]+)`/g, '<code class="bg-slate-700 px-1.5 py-0.5 rounded text-primary text-sm font-mono">$1</code>')
    // 表格行（简单处理）
    .replace(/^\|(.+)\|$/gm, (_, content) => {
      const cells = content.split('|').map((c: string) => c.trim());
      const isHeader = cells.some((c: string) => c.startsWith('-'));
      if (isHeader) return '';
      return `<div class="flex gap-4 py-1 border-b border-slate-700/50">${cells.map((c: string) => `<span class="flex-1 text-slate-300">${c}</span>`).join('')}</div>`;
    })
    // 列表
    .replace(/^- (.+)$/gm, '<li class="text-slate-300 ml-4 py-0.5">$1</li>')
    // 数字列表
    .replace(/^\d+\. (.+)$/gm, '<li class="text-slate-300 ml-4 py-0.5 list-decimal">$1</li>')
    // 分隔线
    .replace(/^---$/gm, '<hr class="border-slate-600 my-4" />')
    // 段落
    .replace(/\n\n/g, '</p><p class="text-slate-300 mb-3 leading-relaxed">')
    // 换行
    .replace(/\n/g, '<br/>');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
