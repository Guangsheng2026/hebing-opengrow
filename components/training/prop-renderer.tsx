'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import {
  FileText,
  Code,
  Image as ImageIcon,
  BarChart3,
  PenTool,
  ClipboardList,
  GitBranch,
  Clock,
  Table,
  Calculator,
  ChevronDown,
  ChevronRight,
  Search,
  ZoomIn,
  ZoomOut,
  Copy,
  Check,
  Undo,
  Redo,
  Trash2,
  Plus,
  Download,
  X,
} from 'lucide-react';

// ========================================
// 类型定义
// ========================================

/**
 * 工具内容格式（来自 create-v2 API）
 */
export interface ToolContent {
  type: string;
  data: Record<string, unknown>;
}

/**
 * 道具生成命令格式（来自 prop-generator-v2）
 */
export interface PropGenerationCommand {
  component: string;
  params: Record<string, unknown>;
}

/**
 * PropRenderer 支持两种输入格式
 */
export interface PropRendererProps {
  // 格式1: { type, data } - 工具内容格式
  content?: ToolContent;
  // 格式2: { component, params } - PropGenerationCommand 格式
  command?: PropGenerationCommand;
  // 标题
  title?: string;
  // 额外样式
  className?: string;
}

// ========================================
// 组件类型到渲染器的映射
// ========================================

const COMPONENT_RENDERERS: Record<string, React.ComponentType<{ data: Record<string, unknown> }>> = {
  'doc-viewer': DocViewerRenderer,
  'code-display': CodeDisplayRenderer,
  'image-viewer': ImageViewerRenderer,
  'chart': ChartRenderer,
  'whiteboard': WhiteboardRenderer,
  'form': FormRenderer,
  'flowchart': FlowchartRenderer,
  'timeline': TimelineRenderer,
  'compare-table': CompareTableRenderer,
  'formula': FormulaRenderer,
};

/**
 * 主渲染器入口
 * 支持两种输入格式：
 * 1. { type, data } - 工具内容格式
 * 2. { component, params } - PropGenerationCommand 格式
 */
export function PropRenderer({ content, command, title, className }: PropRendererProps) {
  // 统一解析为 type + data 格式
  let type: string;
  let data: Record<string, unknown>;

  if (command) {
    // 格式2: { component, params }
    type = command.component;
    data = command.params;
  } else if (content) {
    // 格式1: { type, data }
    type = content.type;
    data = content.data;
  } else {
    return (
      <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
        <div className="text-sm text-gray-500 dark:text-gray-400">无道具内容</div>
      </div>
    );
  }

  const Renderer = COMPONENT_RENDERERS[type];

  if (!Renderer) {
    return (
      <div className={cn('p-4 bg-amber-50 dark:bg-amber-900/20 rounded-lg', className)}>
        <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
          <FileText className="w-4 h-4" />
          <span className="text-sm font-medium">工具内容</span>
        </div>
        <p className="mt-2 text-sm text-amber-600 dark:text-amber-500">
          组件类型 "{type}" 暂不支持显示
        </p>
        {title && (
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            {title}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className={cn('space-y-2', className)}>
      {title && (
        <div className="flex items-center gap-2 pb-2 border-b border-gray-200 dark:border-gray-700">
          <FileText className="w-4 h-4 text-gray-400" />
          <h4 className="font-medium text-gray-900 dark:text-gray-100">{title}</h4>
        </div>
      )}
      <Renderer data={data} />
    </div>
  );
}

// ========================================
// 1. 文档查看器
// ========================================

interface DocSection {
  id?: string;
  title: string;
  content: string;
  collapsed?: boolean;
}

function DocViewerRenderer({ data }: { data: Record<string, unknown> }) {
  const sections = (data.sections as DocSection[]) || [];
  const keywords = (data.keywords as string[]) || [];
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(sections.map((s) => s.id || s.title))
  );

  const toggleSection = (id: string) => {
    const newExpanded = new Set(expandedSections);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedSections(newExpanded);
  };

  const highlightText = (text: string) => {
    if (!searchTerm) return text;
    const regex = new RegExp(`(${keywords.join('|')})`, 'gi');
    return text.replace(regex, '<mark class="bg-yellow-200 dark:bg-yellow-800 px-0.5 rounded">$1</mark>');
  };

  return (
    <div className="space-y-3">
      {/* 搜索框 */}
      {keywords.length > 0 && (
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="搜索关键词..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
      )}

      {/* 章节列表 */}
      <div className="space-y-2">
        {sections.map((section, index) => {
          const sectionId = section.id || section.title || `section-${index}`;
          const isExpanded = expandedSections.has(sectionId);

          return (
            <div key={sectionId} className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
              <button
                onClick={() => toggleSection(sectionId)}
                className="w-full flex items-center gap-2 px-3 py-2 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors text-left"
              >
                {isExpanded ? (
                  <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
                )}
                <span className="font-medium text-gray-900 dark:text-gray-100">{section.title}</span>
              </button>
              {isExpanded && (
                <div
                  className="px-4 py-3 text-sm text-gray-600 dark:text-gray-400 prose dark:prose-invert max-w-none"
                  dangerouslySetInnerHTML={{ __html: highlightText(section.content) }}
                />
              )}
            </div>
          );
        })}
      </div>

      {sections.length === 0 && (
        <div className="text-center py-8 text-gray-400">
          <FileText className="w-8 h-8 mx-auto mb-2 opacity-50" />
          <p>暂无文档内容</p>
        </div>
      )}
    </div>
  );
}

// ========================================
// 2. 代码展示器
// ========================================

function CodeDisplayRenderer({ data }: { data: Record<string, unknown> }) {
  const code = (data.code as string) || '';
  const language = (data.language as string) || 'plaintext';
  const filename = (data.filename as string) || 'code.txt';
  const highlightLines = (data.highlightLines as number[]) || [];
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // 简单的语法高亮
  const highlightCode = (code: string) => {
    const lines = code.split('\n');
    return lines.map((line, index) => {
      const lineNum = index + 1;
      const isHighlighted = highlightLines.includes(lineNum);
      return (
        <div
          key={index}
          className={cn(
            'px-2 py-0.5 font-mono text-sm leading-6',
            isHighlighted && 'bg-yellow-100 dark:bg-yellow-900/30'
          )}
        >
          <span className="inline-block w-8 text-gray-400 select-none">{lineNum}</span>
          <span>{line || ' '}</span>
        </div>
      );
    });
  };

  return (
    <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
      {/* 头部 */}
      <div className="flex items-center justify-between px-3 py-2 bg-gray-100 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center gap-2">
          <Code className="w-4 h-4 text-gray-500" />
          <span className="text-sm text-gray-600 dark:text-gray-400">{filename}</span>
          <span className="px-1.5 py-0.5 text-xs bg-gray-200 dark:bg-gray-700 rounded text-gray-500 dark:text-gray-400">
            {language}
          </span>
        </div>
        <button
          onClick={handleCopy}
          className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
          title="复制代码"
        >
          {copied ? (
            <Check className="w-4 h-4 text-green-500" />
          ) : (
            <Copy className="w-4 h-4 text-gray-500" />
          )}
        </button>
      </div>

      {/* 代码内容 */}
      <div className="bg-gray-50 dark:bg-gray-900 overflow-x-auto">
        <pre className="p-0">
          <code>{highlightCode(code)}</code>
        </pre>
      </div>
    </div>
  );
}

// ========================================
// 3. 图片展示器
// ========================================

interface Annotation {
  x: number;
  y: number;
  label: string;
}

function ImageViewerRenderer({ data }: { data: Record<string, unknown> }) {
  const src = (data.src as string) || '';
  const alt = (data.alt as string) || '图片';
  const annotations = (data.annotations as Annotation[]) || [];
  const [zoom, setZoom] = useState(1);
  const [showAnnotations, setShowAnnotations] = useState(true);

  return (
    <div className="space-y-3">
      {/* 工具栏 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
            className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
            title="缩小"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-sm text-gray-600 dark:text-gray-400">{Math.round(zoom * 100)}%</span>
          <button
            onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
            className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
            title="放大"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>
        {annotations.length > 0 && (
          <button
            onClick={() => setShowAnnotations(!showAnnotations)}
            className={cn(
              'px-2 py-1 text-xs rounded',
              showAnnotations
                ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
            )}
          >
            标注 ({annotations.length})
          </button>
        )}
      </div>

      {/* 图片容器 */}
      <div className="relative overflow-hidden border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-100 dark:bg-gray-800">
        <img
          src={src}
          alt={alt}
          className="max-w-full transition-transform"
          style={{ transform: `scale(${zoom})` }}
          onError={(e) => {
            (e.target as HTMLImageElement).src = '/placeholder-image.png';
          }}
        />

        {/* 标注点 */}
        {showAnnotations && annotations.map((ann, index) => (
          <div
            key={index}
            className="absolute w-6 h-6 bg-red-500 rounded-full flex items-center justify-center text-white text-xs font-bold shadow-lg transform -translate-x-1/2 -translate-y-1/2 cursor-pointer hover:scale-110 transition-transform"
            style={{ left: `${ann.x}%`, top: `${ann.y}%` }}
            title={ann.label}
          >
            {index + 1}
          </div>
        ))}
      </div>

      {annotations.length > 0 && showAnnotations && (
        <div className="space-y-1">
          {annotations.map((ann, index) => (
            <div key={index} className="flex items-center gap-2 text-sm">
              <span className="w-5 h-5 bg-red-500 rounded-full flex items-center justify-center text-white text-xs font-bold">
                {index + 1}
              </span>
              <span className="text-gray-600 dark:text-gray-400">{ann.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ========================================
// 4. 图表
// ========================================

interface ChartData {
  labels?: string[];
  datasets?: Array<{
    label?: string;
    data: number[];
    backgroundColor?: string | string[];
  }>;
  xAxis?: string[];
  yAxis?: string[];
  series?: Array<{
    name: string;
    data: number[];
  }>;
}

function ChartRenderer({ data }: { data: Record<string, unknown> }) {
  const chartType = (data.chartType as string) || 'bar';
  const chartData = (data.data as ChartData) || { datasets: [] };
  const title = (data.title as string) || '';
  const animate = data.animate !== false;

  // 简单的手绘图表
  const renderSimpleChart = () => {
    const datasets = chartData.datasets || [];
    if (datasets.length === 0) return null;

    const labels = chartData.labels || chartData.xAxis || [];
    const firstDataset = datasets[0];
    const values = firstDataset.data || [];
    const maxValue = Math.max(...values, 1);
    const colors = firstDataset.backgroundColor || '#3B82F6';

    return (
      <div className="space-y-4">
        {labels.map((label, index) => {
          const value = values[index] || 0;
          const percentage = (value / maxValue) * 100;
          const color = Array.isArray(colors) ? colors[index] || colors[0] : colors;

          return (
            <div key={index} className="space-y-1">
              <div className="flex justify-between text-sm">
                <span className="text-gray-700 dark:text-gray-300">{label}</span>
                <span className="text-gray-500 dark:text-gray-400">{value}</span>
              </div>
              <div className="h-6 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    animate && 'duration-500'
                  )}
                  style={{
                    width: `${percentage}%`,
                    backgroundColor: color as string,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {title && (
        <h4 className="text-center font-medium text-gray-900 dark:text-gray-100">{title}</h4>
      )}
      <div className="min-h-[200px]">
        {renderSimpleChart()}
      </div>
      <div className="flex items-center justify-center gap-4">
        <span className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
          <BarChart3 className="w-3 h-3" />
          类型: {chartType}
        </span>
      </div>
    </div>
  );
}

// ========================================
// 5. 白板
// ========================================

interface WhiteboardItem {
  type: 'text' | 'shape' | 'drawing';
  content: string;
  x: number;
  y: number;
  color?: string;
}

function WhiteboardRenderer({ data }: { data: Record<string, unknown> }) {
  const initialContent = (data.initialContent as WhiteboardItem[]) || [];
  const tools = (data.tools as string[]) || ['draw', 'text', 'shape'];
  const [items] = useState<WhiteboardItem[]>(initialContent);
  const [selectedTool, setSelectedTool] = useState<string>(tools[0] || 'text');

  return (
    <div className="space-y-3">
      {/* 工具栏 */}
      <div className="flex items-center gap-2 px-3 py-2 bg-gray-50 dark:bg-gray-800 rounded-lg">
        {tools.includes('text') && (
          <button
            onClick={() => setSelectedTool('text')}
            className={cn(
              'p-1.5 rounded',
              selectedTool === 'text' ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-200 dark:hover:bg-gray-700'
            )}
            title="文字"
          >
            <Plus className="w-4 h-4" />
          </button>
        )}
        {tools.includes('shape') && (
          <button
            onClick={() => setSelectedTool('shape')}
            className={cn(
              'p-1.5 rounded',
              selectedTool === 'shape' ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-200 dark:hover:bg-gray-700'
            )}
            title="形状"
          >
            <GitBranch className="w-4 h-4" />
          </button>
        )}
        {tools.includes('undo') && (
          <button className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700" title="撤销">
            <Undo className="w-4 h-4" />
          </button>
        )}
        {tools.includes('redo') && (
          <button className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700" title="重做">
            <Redo className="w-4 h-4" />
          </button>
        )}
        {tools.includes('clear') && (
          <button className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-red-500" title="清空">
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* 白板区域 */}
      <div className="relative min-h-[300px] border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 overflow-hidden">
        {items.length === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center text-gray-400">
            <PenTool className="w-8 h-8 mr-2 opacity-50" />
            <span>点击添加内容</span>
          </div>
        ) : (
          items.map((item, index) => (
            <div
              key={index}
              className="absolute p-2 bg-white/80 dark:bg-gray-800/80 rounded shadow-sm"
              style={{ left: item.x, top: item.y }}
            >
              {item.content}
            </div>
          ))
        )}
      </div>

      <p className="text-xs text-center text-gray-400">
        可用工具: {tools.join(', ')}
      </p>
    </div>
  );
}

// ========================================
// 6. 表单
// ========================================

interface FormField {
  name: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'textarea';
  required?: boolean;
  options?: string[];
  placeholder?: string;
}

function FormRenderer({ data }: { data: Record<string, unknown> }) {
  const fields = (data.fields as FormField[]) || [];
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    console.log('表单提交:', formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {fields.map((field, index) => (
        <div key={field.name || `field-${index}`} className="space-y-1">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            {field.label}
            {field.required && <span className="text-red-500 ml-1">*</span>}
          </label>
          {field.type === 'text' && (
            <input
              type="text"
              name={field.name}
              placeholder={field.placeholder}
              required={field.required}
              value={formData[field.name] || ''}
              onChange={(e) => setFormData({ ...formData, [field.name]: e.target.value })}
              className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          )}
          {field.type === 'number' && (
            <input
              type="number"
              name={field.name}
              placeholder={field.placeholder}
              required={field.required}
              value={formData[field.name] || ''}
              onChange={(e) => setFormData({ ...formData, [field.name]: e.target.value })}
              className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          )}
          {field.type === 'textarea' && (
            <textarea
              name={field.name}
              placeholder={field.placeholder}
              required={field.required}
              value={formData[field.name] || ''}
              onChange={(e) => setFormData({ ...formData, [field.name]: e.target.value })}
              rows={4}
              className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
            />
          )}
          {field.type === 'select' && (
            <select
              name={field.name}
              required={field.required}
              value={formData[field.name] || ''}
              onChange={(e) => setFormData({ ...formData, [field.name]: e.target.value })}
              className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">请选择</option>
              {field.options?.map((opt, optIndex) => (
                <option key={opt || `opt-${optIndex}`} value={opt}>{opt}</option>
              ))}
            </select>
          )}
        </div>
      ))}

      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={submitted}
          className={cn(
            'px-4 py-2 rounded-lg font-medium transition-colors',
            submitted
              ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
              : 'bg-blue-500 text-white hover:bg-blue-600'
          )}
        >
          {submitted ? '已提交' : '提交'}
        </button>
        <button
          type="reset"
          onClick={() => {
            setFormData({});
            setSubmitted(false);
          }}
          className="px-4 py-2 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
        >
          重置
        </button>
      </div>
    </form>
  );
}

// ========================================
// 7. 流程图
// ========================================

interface FlowNode {
  id: string;
  label: string;
  type?: 'start' | 'end' | 'process' | 'decision';
}

interface FlowEdge {
  from: string;
  to: string;
  label?: string;
}

function FlowchartRenderer({ data }: { data: Record<string, unknown> }) {
  const nodes = (data.nodes as FlowNode[]) || [];
  const edges = (data.edges as FlowEdge[]) || [];
  const direction = (data.direction as string) || 'LR';

  const getNodeStyle = (type?: string) => {
    switch (type) {
      case 'start':
      case 'end':
        return 'rounded-full';
      case 'decision':
        return 'rotate-45';
      default:
        return 'rounded-lg';
    }
  };

  const getNodeColor = (type?: string) => {
    switch (type) {
      case 'start':
        return 'bg-green-100 dark:bg-green-900/30 border-green-500';
      case 'end':
        return 'bg-red-100 dark:bg-red-900/30 border-red-500';
      case 'decision':
        return 'bg-yellow-100 dark:bg-yellow-900/30 border-yellow-500';
      default:
        return 'bg-blue-50 dark:bg-blue-900/30 border-blue-500';
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 text-xs text-gray-500 dark:text-gray-400">
        <span>方向: {direction}</span>
        <span>节点: {nodes.length}</span>
      </div>

      {/* 简化的流程图渲染 */}
      <div className="flex items-center justify-center gap-2 min-h-[150px] flex-wrap">
        {nodes.map((node, index) => (
          <div key={node.id} className="flex items-center">
            <div
              className={cn(
                'px-4 py-2 border-2 min-w-[80px] text-center text-sm',
                getNodeStyle(node.type),
                getNodeColor(node.type)
              )}
            >
              {node.label}
            </div>
            {index < nodes.length - 1 && (
              <div className="w-8 h-0.5 bg-gray-300 dark:bg-gray-600 mx-1" />
            )}
          </div>
        ))}
      </div>

      {nodes.length === 0 && (
        <div className="text-center py-8 text-gray-400">
          <GitBranch className="w-8 h-8 mx-auto mb-2 opacity-50" />
          <p>暂无流程图内容</p>
        </div>
      )}
    </div>
  );
}

// ========================================
// 8. 时间线
// ========================================

interface TimelineEvent {
  date: string;
  title: string;
  description?: string;
}

function TimelineRenderer({ data }: { data: Record<string, unknown> }) {
  const events = (data.events as TimelineEvent[]) || [];
  const direction = (data.direction as string) || 'horizontal';

  const isHorizontal = direction === 'horizontal';

  return (
    <div className="space-y-4">
      <div className={cn(
        'flex gap-4 overflow-x-auto pb-2',
        !isHorizontal && 'flex-col'
      )}>
        {events.map((event, index) => (
          <div key={index} className="flex-shrink-0 relative">
            {/* 连接线 */}
            {index < events.length - 1 && (
              <div className={cn(
                'absolute bg-blue-300 dark:bg-blue-700',
                isHorizontal
                  ? 'top-3 left-full w-8 h-0.5'
                  : 'left-3 top-full w-0.5 h-8'
              )} />
            )}

            {/* 时间点 */}
            <div className={cn(
              'flex items-center gap-2',
              isHorizontal ? 'flex-col' : 'flex-row'
            )}>
              <div className="w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center text-white text-xs font-bold z-10">
                {index + 1}
              </div>
              <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-3 shadow-sm min-w-[120px]">
                <div className="text-xs text-blue-500 font-medium">{event.date}</div>
                <div className="font-medium text-gray-900 dark:text-gray-100 mt-1">{event.title}</div>
                {event.description && (
                  <div className="text-sm text-gray-500 dark:text-gray-400 mt-1">{event.description}</div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {events.length === 0 && (
        <div className="text-center py-8 text-gray-400">
          <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
          <p>暂无时间线内容</p>
        </div>
      )}
    </div>
  );
}

// ========================================
// 9. 对比表格
// ========================================

interface TableColumn {
  key: string;
  label: string;
}

interface TableRow {
  [key: string]: string | number;
}

function CompareTableRenderer({ data }: { data: Record<string, unknown> }) {
  const columns = (data.columns as TableColumn[]) || [];
  const rows = (data.rows as TableRow[]) || [];

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-gray-50 dark:bg-gray-800">
            {columns.map((col) => (
              <th
                key={col.key}
                className="px-4 py-2 text-left font-medium text-gray-700 dark:text-gray-300 border-b border-gray-200 dark:border-gray-700"
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className="px-4 py-2 text-gray-600 dark:text-gray-400 border-b border-gray-100 dark:border-gray-800"
                >
                  {row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {rows.length === 0 && (
        <div className="text-center py-8 text-gray-400">
          <Table className="w-8 h-8 mx-auto mb-2 opacity-50" />
          <p>暂无表格内容</p>
        </div>
      )}
    </div>
  );
}

// ========================================
// 10. 公式
// ========================================

function FormulaRenderer({ data }: { data: Record<string, unknown> }) {
  const formula = (data.formula as string) || '';
  const mode = (data.mode as string) || 'display';

  // 简单的 LaTeX 渲染（使用 Unicode 数学符号）
  const renderFormula = (latex: string) => {
    // 简单的替换规则
    return latex
      .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
      .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
      .replace(/\\sum/g, 'Σ')
      .replace(/\\int/g, '∫')
      .replace(/\\infty/g, '∞')
      .replace(/\\alpha/g, 'α')
      .replace(/\\beta/g, 'β')
      .replace(/\\gamma/g, 'γ')
      .replace(/\\pi/g, 'π')
      .replace(/\\theta/g, 'θ')
      .replace(/\\Delta/g, 'Δ')
      .replace(/\^2/g, '²')
      .replace(/\^3/g, '³')
      .replace(/\{([^}]+)\}/g, '$1');
  };

  return (
    <div className={cn(
      'p-4 bg-gray-50 dark:bg-gray-800 rounded-lg',
      mode === 'display' ? 'text-center' : 'inline'
    )}>
      <code className="font-mono text-lg">
        {formula.includes('\\') ? renderFormula(formula) : formula}
      </code>
    </div>
  );
}
