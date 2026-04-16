'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { TrainingTool, ToolCapability, TrainingToolOutline } from '@/lib/training/types';
import type { ToolComponent } from '@/lib/training/task-tool-mapping';
import { PropRenderer } from './prop-renderer';
import { cn } from '@/lib/utils';
import { 
  FileText, 
  Code, 
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  X,
  GripVertical,
  BookOpen,
  Wrench,
  FlaskConical,
  MessageSquare,
  BarChart3,
  Sparkles,
  Loader2,
  StickyNote,
  Database,
  ClipboardList,
  FileCheck,
  Settings,
  Users,
  BookMarked
} from 'lucide-react';

/**
 * 工具容器组件
 * 
 * 展示实训中的动态工具：
 * - reference: 参考文档、知识库
 * - manipulation: 操作指南、模拟器
 * - simulation: 模拟场景、数据
 * - communication: 沟通模板、话术库
 * - analysis: 分析工具、报告生成器
 * 
 * v4.0 支持 ToolComponent 类型（14种工具组件）
 */

// 工具组件到图标的映射
const TOOL_COMPONENT_ICONS: Record<string, React.ReactNode> = {
  knowledge_base: <BookMarked className="w-4 h-4" />,
  document_analyzer: <FileText className="w-4 h-4" />,
  operation_manual: <BookOpen className="w-4 h-4" />,
  case_library: <Database className="w-4 h-4" />,
  practice_record: <ClipboardList className="w-4 h-4" />,
  work_order: <FileCheck className="w-4 h-4" />,
  checklist: <Settings className="w-4 h-4" />,
  template: <StickyNote className="w-4 h-4" />,
  communication_script: <MessageSquare className="w-4 h-4" />,
  role_card: <Users className="w-4 h-4" />,
  whiteboard: <Code className="w-4 h-4" />,
  calculator: <BarChart3 className="w-4 h-4" />,
  report_generator: <FileCheck className="w-4 h-4" />,
  summary_template: <Sparkles className="w-4 h-4" />,
};

// 工具组件到能力的映射
const TOOL_COMPONENT_CAPABILITY: Record<string, ToolCapability> = {
  knowledge_base: 'reference',
  document_analyzer: 'reference',
  operation_manual: 'manipulation',
  case_library: 'simulation',
  practice_record: 'analysis',
  work_order: 'manipulation',
  checklist: 'manipulation',
  template: 'communication',
  communication_script: 'communication',
  role_card: 'communication',
  whiteboard: 'manipulation',
  calculator: 'analysis',
  report_generator: 'analysis',
  summary_template: 'analysis',
};

interface ToolsContainerProps {
  // 工具列表（支持多种格式）
  tools: (TrainingTool | TrainingToolOutline | ToolComponent)[];
  
  // 加载状态
  isLoading?: boolean;
  
  // 工具使用回调
  onToolUse?: (toolId: string) => void;
  
  // 样式
  className?: string;
}

/**
 * 获取能力图标（支持 ToolCapability 和 ToolComponent）
 */
function getCapabilityIcon(capabilityOrComponent: ToolCapability | string) {
  // 如果是 ToolComponent 类型，使用预设图标
  if (TOOL_COMPONENT_ICONS[capabilityOrComponent]) {
    return TOOL_COMPONENT_ICONS[capabilityOrComponent];
  }
  
  // 否则按照 ToolCapability 处理
  const capability = capabilityOrComponent as ToolCapability;
  switch (capability) {
    case 'reference':
      return <BookOpen className="w-4 h-4" />;
    case 'manipulation':
      return <Wrench className="w-4 h-4" />;
    case 'simulation':
      return <FlaskConical className="w-4 h-4" />;
    case 'communication':
      return <MessageSquare className="w-4 h-4" />;
    case 'analysis':
      return <BarChart3 className="w-4 h-4" />;
    default:
      return <Sparkles className="w-4 h-4" />;
  }
}

/**
 * 获取能力标签颜色
 */
function getCapabilityColor(capability: ToolCapability) {
  switch (capability) {
    case 'reference':
      return 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400';
    case 'manipulation':
      return 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400';
    case 'simulation':
      return 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400';
    case 'communication':
      return 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400';
    case 'analysis':
      return 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400';
    default:
      return 'bg-gray-100 text-gray-700 dark:bg-gray-900/30 dark:text-gray-400';
  }
}

/**
 * 获取工具的能力类型（支持 ToolComponent 转换）
 */
function getToolCapability(tool: TrainingTool | TrainingToolOutline | ToolComponent): ToolCapability {
  // 如果是 ToolComponent，使用映射表
  if ('component' in tool) {
    return TOOL_COMPONENT_CAPABILITY[tool.component] || 'manipulation';
  }
  // 否则直接返回
  return tool.capability;
}

export function ToolsContainer({ 
  tools, 
  isLoading = false,
  onToolUse,
  className 
}: ToolsContainerProps) {
  // 为每个工具生成唯一 id，统一处理三种类型
  const toolsWithIds = tools.map((tool, index) => {
    const id = 'id' in tool && tool.id ? tool.id : `tool-${index}`;
    // 获取标题
    const title = 'title' in tool ? tool.title : ('label' in tool ? tool.label : '工具');
    // 获取描述
    const description = 'description' in tool ? tool.description : '';
    // 获取能力类型
    const capability = getToolCapability(tool);
    
    return {
      ...tool,
      id,
      title,
      description,
      capability,
    };
  });
  
  const [activeToolId, setActiveToolId] = useState<string | null>(
    toolsWithIds[0]?.id || null
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(true);  // ⭐ 默认收起，减少占用面积
  
  // 拖拽状态
  const [position, setPosition] = useState({ x: 20, y: 100 });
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
  
  if (toolsWithIds.length === 0) return null;
  
  const activeTool = toolsWithIds.find(t => t.id === activeToolId) || toolsWithIds[0];
  
  return (
    <>
      {/* 最小化状态：显示小按钮 */}
      {isMinimized && (
        <button
          onClick={() => setIsMinimized(false)}
          className={cn(
            'fixed z-50',
            'bottom-4 right-4',
            'px-3 py-2 rounded-lg',
            'bg-white dark:bg-gray-800 shadow-lg',
            'border border-gray-200 dark:border-gray-700',
            'flex items-center gap-2',
            'text-sm text-gray-600 dark:text-gray-300',
            'hover:bg-gray-50 dark:hover:bg-gray-700',
            'transition-colors'
          )}
        >
          <FileText className="w-4 h-4" />
          <span>工具 ({tools.length})</span>
        </button>
      )}
      
      {/* 展开状态 */}
      {!isMinimized && (
        <div
          ref={panelRef}
          className={cn(
            'fixed z-20',
            isFullscreen 
              ? 'inset-4 rounded-xl' 
              : 'w-[450px] max-h-[70vh] rounded-xl',
            'bg-white/95 dark:bg-gray-900/95',
            'backdrop-blur-sm',
            'shadow-2xl',
            'border border-gray-200/50 dark:border-gray-700/50',
            'flex flex-col',
            'overflow-hidden',
            className
          )}
          style={!isFullscreen ? { left: position.x, top: position.y } : undefined}
        >
          {/* 标题栏 - 可拖拽 */}
          <div
            className={cn(
              'flex items-center justify-between',
              'px-4 py-3',
              'border-b border-gray-200/50 dark:border-gray-700/50',
              'bg-gray-50/50 dark:bg-gray-800/50',
              'cursor-move'
            )}
            onMouseDown={handleMouseDown}
          >
            <div className="flex items-center gap-2">
              <GripVertical className="w-4 h-4 text-gray-400" />
              <h3 className="font-medium text-gray-900 dark:text-gray-100">
                工具箱
              </h3>
              {isLoading && (
                <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
              )}
            </div>
            
            <div className="flex items-center gap-1">
              <button
                onClick={() => setIsFullscreen(!isFullscreen)}
                className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
              <button
                onClick={() => setIsMinimized(true)}
                className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          
          {/* 工具标签栏 */}
          <div className="flex gap-1 px-3 py-2 border-b border-gray-100 dark:border-gray-800 overflow-x-auto">
            {toolsWithIds.map((tool) => (
              <button
                key={tool.id}
                onClick={() => {
                  setActiveToolId(tool.id);
                  onToolUse?.(tool.id);
                }}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm',
                  'transition-colors whitespace-nowrap',
                  activeToolId === tool.id
                    ? 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                    : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800/50'
                )}
              >
                {getCapabilityIcon(tool.capability)}
                <span>{tool.title}</span>
              </button>
            ))}
          </div>
          
          {/* 工具内容 */}
          <div className="flex-1 overflow-y-auto p-4">
            {activeTool ? (
              <ToolContentV2 tool={activeTool} />
            ) : (
              <div className="text-center text-gray-400 py-8">
                选择一个工具查看
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/**
 * 工具内容渲染器（支持三种工具格式）
 */
function ToolContentV2({ tool }: { tool: {
  capability: ToolCapability;
  title: string;
  description: string;
  content?: TrainingTool['content'];
  renderHint?: string;
} }) {
  const { capability, title, description } = tool;
  const content = 'content' in tool ? tool.content : null;
  const renderHint = 'renderHint' in tool ? tool.renderHint : null;
  
  // 渲染能力标签
  const renderCapabilityTag = () => (
    <div className={cn(
      'inline-flex items-center gap-1 px-2 py-1 rounded text-xs',
      getCapabilityColor(capability)
    )}>
      {getCapabilityIcon(capability)}
      <span className="capitalize">{capability}</span>
    </div>
  );
  
  // ⭐ 新格式: { type, data } - 使用 PropRenderer 渲染
  if (content && 'type' in content && 'data' in content) {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="font-medium text-lg">{title}</h4>
          {renderCapabilityTag()}
        </div>
        <PropRenderer
          content={{ type: content.type as string, data: content.data as Record<string, unknown> }}
        />
      </div>
    );
  }
  
  // 如果没有内容
  if (!content) {
    if (renderHint) {
      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-medium text-lg">{title}</h4>
            {renderCapabilityTag()}
          </div>
          <p className="text-gray-600 dark:text-gray-400 text-sm">{description}</p>
          <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
            <div className="text-sm text-blue-700 dark:text-blue-300">
              <span className="font-medium">工具提示：</span>
              {renderHint}
            </div>
          </div>
        </div>
      );
    }
    
    return (
      <div className="text-center py-8">
        <div className="text-gray-400">内容加载中...</div>
      </div>
    );
  }
  
  // ⭐ 旧格式: { html, css?, js? } - 使用 iframe 渲染（兼容 OpenMAIC）
  if ('html' in content) {
    // 检测是否是完整的 HTML5 文档（OpenMAIC 生成的格式）
    const isFullHtmlDocument = content.html.trim().startsWith('<!DOCTYPE html>') ||
                               content.html.trim().startsWith('<html');

    let fullHtml: string;

    if (isFullHtmlDocument) {
      // OpenMAIC 生成的完整文档，直接使用
      fullHtml = content.html;
    } else {
      // 旧格式：需要包装成完整文档
      fullHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: system-ui, sans-serif; line-height: 1.6; padding: 16px; }
    ${content.css || ''}
  </style>
</head>
<body>
  ${content.html}
  ${content.js ? `<script>${content.js}</script>` : ''}
</body>
</html>`;
    }

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="font-medium text-lg">{title}</h4>
          {renderCapabilityTag()}
        </div>
        <iframe
          srcDoc={fullHtml}
          className="w-full min-h-[300px] border-0 rounded-lg bg-white"
          sandbox="allow-scripts allow-forms allow-same-origin"
          title={title}
        />
      </div>
    );
  }
  
  // 兜底：显示描述
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="font-medium text-lg">{title}</h4>
        {renderCapabilityTag()}
      </div>
      {description && (
        <p className="text-gray-600 dark:text-gray-400 text-sm">{description}</p>
      )}
    </div>
  );
}
