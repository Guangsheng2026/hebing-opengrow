'use client';

import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import { X, Minimize2, Maximize2, PenLine } from 'lucide-react';
import { HTMLRenderContainer } from './html-render-container';

/**
 * 白板内容类型（兼容旧接口）
 */
export interface WhiteboardItem {
  type: 'text' | 'diagram' | 'image' | 'chart' | 'table' | 'shape' | 'line';
  // 文字内容
  text?: string;
  content?: string;
  position?: { x: number; y: number };
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  // 图表类型
  diagramType?: string;
  chartType?: 'bar' | 'column' | 'line' | 'pie' | 'ring' | 'area' | 'radar' | 'scatter';
  nodes?: Array<{ id: string; text: string; type?: string }>;
  edges?: Array<{ from: string; to: string }>;
  data?: {
    labels: string[];
    legends: string[];
    series: number[][];
  };
  // 图片 URL
  imageUrl?: string;
  // 形状
  shape?: 'rectangle' | 'circle' | 'triangle';
  fillColor?: string;
}

/**
 * 主屏渲染内容类型
 */
export type MainScreenContent = 
  | { type: 'html'; html: string; css?: string; js?: string }
  | { type: 'whiteboard'; items: WhiteboardItem[] };

/**
 * 主屏渲染区 Props
 */
export interface MainScreenRendererProps {
  // 当前内容
  content: MainScreenContent | null;
  
  // 标题（可选）
  title?: string;
  
  // 关闭回调
  onClose: () => void;
  
  // 是否全屏模式
  fullscreen?: boolean;
  
  // 切换全屏回调
  onToggleFullscreen?: () => void;
  
  // 样式
  className?: string;
}

/**
 * ⭐ 将白板内容转换为 HTML（用于渲染图表）
 */
function whiteboardItemsToHTML(items: WhiteboardItem[]): string {
  const htmlParts: string[] = [];
  
  items.forEach((item, index) => {
    switch (item.type) {
      case 'chart':
        htmlParts.push(renderChartToHTML(item));
        break;
      case 'diagram':
        htmlParts.push(renderDiagramToHTML(item));
        break;
      case 'table':
        htmlParts.push(renderTableToHTML(item));
        break;
      case 'text':
        htmlParts.push(`<div style="padding: 16px; background: white; border-radius: 8px; margin: 8px 0;">${item.text || item.content || ''}</div>`);
        break;
      default:
        htmlParts.push(`<div style="padding: 16px; background: #f8fafc; border-radius: 8px; margin: 8px 0;">未知内容类型: ${item.type}</div>`);
    }
  });
  
  return `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { margin: 0; padding: 20px; background: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    .container { max-width: 100%; }
  </style>
</head>
<body>
  <div class="container">
    ${htmlParts.join('\n')}
  </div>
</body>
</html>
`;
}

/**
 * 渲染图表为 HTML
 */
function renderChartToHTML(item: WhiteboardItem): string {
  const { chartType, data, width, height } = item;
  
  if (!data || !data.labels || !data.series) {
    return '<div style="padding: 20px; color: #94a3b8;">图表数据缺失</div>';
  }
  
  const themeColors = ['#5b9bd5', '#ed7d31', '#a5a5a5', '#ffc000', '#4472c4'];
  const maxValue = Math.max(...data.series.flat());
  
  // 柱状图
  if (chartType === 'bar' || chartType === 'column') {
    const barsHTML = data.labels.map((label, i) => {
      const value = data.series[0]?.[i] || 0;
      const heightPercent = maxValue > 0 ? (value / maxValue) * 100 : 0;
      const color = themeColors[i % themeColors.length];
      
      return `
        <div style="display: flex; flex-direction: column; align-items: center; gap: 4px; flex: 1;">
          <div style="width: 48px; height: ${Math.max(heightPercent, 2)}%; background: ${color}; border-radius: 4px 4px 0 0; min-height: 4px;"></div>
          <span style="font-size: 12px; color: #64748b;">${label}</span>
          <span style="font-size: 11px; color: #94a3b8;">${value}</span>
        </div>
      `;
    }).join('');
    
    return `
      <div style="background: white; border-radius: 12px; padding: 24px; margin: 8px 0; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
        <div style="display: flex; align-items: flex-end; justify-content: center; gap: 16px; height: ${height || 250}px;">
          ${barsHTML}
        </div>
      </div>
    `;
  }
  
  // 饼图
  if (chartType === 'pie' || chartType === 'ring') {
    const total = data.series[0]?.reduce((a, b) => a + b, 0) || 1;
    let currentAngle = 0;
    
    const paths = data.labels.map((label, i) => {
      const value = data.series[0]?.[i] || 0;
      const angle = (value / total) * 360;
      const startAngle = currentAngle;
      currentAngle += angle;
      
      const x1 = 100 + 80 * Math.cos((startAngle - 90) * Math.PI / 180);
      const y1 = 100 + 80 * Math.cos((startAngle - 90) * Math.PI / 180);
      const x2 = 100 + 80 * Math.cos((currentAngle - 90) * Math.PI / 180);
      const y2 = 100 + 80 * Math.sin((currentAngle - 90) * Math.PI / 180);
      const largeArc = angle > 180 ? 1 : 0;
      const color = themeColors[i % themeColors.length];
      
      return `<path d="M 100 100 L ${x1} ${y1} A 80 80 0 ${largeArc} 1 ${x2} ${y2} Z" fill="${color}"/>`;
    }).join('');
    
    const legend = data.labels.map((label, i) => {
      const color = themeColors[i % themeColors.length];
      return `<div style="display: flex; align-items: center; gap: 8px;"><div style="width: 12px; height: 12px; border-radius: 2px; background: ${color};"></div><span style="font-size: 13px; color: #475569;">${label}</span></div>`;
    }).join('');
    
    return `
      <div style="background: white; border-radius: 12px; padding: 24px; margin: 8px 0; box-shadow: 0 1px 3px rgba(0,0,0,0.1); display: flex; align-items: center; justify-content: center; gap: 32px;">
        <svg viewBox="0 0 200 200" style="width: 200px; height: 200px;">
          ${paths}
        </svg>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${legend}
        </div>
      </div>
    `;
  }
  
  // 折线图
  if (chartType === 'line' || chartType === 'area') {
    const minValue = Math.min(...data.series.flat());
    const range = maxValue - minValue || 1;
    
    const points = data.labels.map((_, i) => {
      const x = (i / Math.max(data.labels.length - 1, 1)) * 380 + 10;
      const y = 190 - ((data.series[0]?.[i] - minValue) / range) * 180;
      return `${x},${y}`;
    }).join(' ');
    
    const dots = data.labels.map((label, i) => {
      const x = (i / Math.max(data.labels.length - 1, 1)) * 380 + 10;
      const y = 190 - ((data.series[0]?.[i] - minValue) / range) * 180;
      return `<circle cx="${x}" cy="${y}" r="4" fill="${themeColors[0]}"/><text x="${x}" y="198" text-anchor="middle" font-size="10" fill="#64748b">${label}</text>`;
    }).join('');
    
    return `
      <div style="background: white; border-radius: 12px; padding: 24px; margin: 8px 0; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
        <svg viewBox="0 0 400 220" style="width: 100%; height: ${height || 220}px;">
          <polyline fill="none" stroke="${themeColors[0]}" stroke-width="2" points="${points}"/>
          ${dots}
        </svg>
      </div>
    `;
  }
  
  return `<div style="padding: 20px; background: white; border-radius: 8px;">图表类型: ${chartType}</div>`;
}

/**
 * 渲染组织架构图/流程图为 HTML
 */
function renderDiagramToHTML(item: WhiteboardItem): string {
  const { diagramType, nodes, edges } = item;
  
  if (!nodes || nodes.length === 0) {
    return '<div style="padding: 20px; color: #94a3b8;">图表节点数据缺失</div>';
  }
  
  // ⭐ 判断是否有层级关系（有 edges）
  const hasHierarchy = edges && edges.length > 0;
  
  // 组织架构图 / 层级图 - 层级布局
  const isOrgChart = diagramType === 'organization' || 
                     diagramType === 'org_chart' || 
                     diagramType === 'hierarchy' ||
                     (hasHierarchy && !diagramType?.includes('flow'));
  
  if (isOrgChart) {
    // 找出根节点（没有入边的节点）
    const childIds = new Set((edges || []).map(e => e.to));
    const roots = nodes.filter(n => !childIds.has(n.id));
    
    // 如果没有找到根节点，使用第一个节点
    const startNodes = roots.length > 0 ? roots : [nodes[0]];
    
    // 构建层级结构
    const buildHTML = (nodeId: string, level: number): string => {
      const node = nodes.find(n => n.id === nodeId);
      if (!node) return '';
      
      const children = (edges || []).filter(e => e.from === nodeId).map(e => e.to);
      const childHTML = children.map(c => buildHTML(c, level + 1)).join('');
      
      const typeColors: Record<string, string> = {
        'executive': '#3b82f6',
        'department': '#10b981',
        'team': '#f59e0b',
        'role': '#8b5cf6',
      };
      const color = typeColors[node.type || ''] || '#3b82f6';
      
      return `
        <div style="display: flex; flex-direction: column; align-items: center; gap: 16px;">
          <div style="padding: 12px 24px; background: ${color}15; border: 2px solid ${color}; border-radius: 8px; text-align: center; min-width: 140px; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
            <span style="font-size: 14px; font-weight: 500; color: #1e293b;">${node.text}</span>
          </div>
          ${children.length > 0 ? `
            <div style="display: flex; gap: 24px; flex-wrap: wrap; justify-content: center; position: relative; padding-top: 16px;">
              <div style="position: absolute; top: 0; left: 50%; width: 2px; height: 16px; background: #e2e8f0;"></div>
              ${childHTML}
            </div>
          ` : ''}
        </div>
      `;
    };
    
    const contentHTML = startNodes.map(r => buildHTML(r.id, 0)).join('');
    
    return `
      <div style="background: white; border-radius: 12px; padding: 32px; margin: 8px 0; box-shadow: 0 1px 3px rgba(0,0,0,0.1); overflow: auto;">
        <h3 style="margin: 0 0 24px 0; font-size: 18px; color: #1e293b; text-align: center;">${diagramType === 'organization' || diagramType === 'org_chart' ? '组织架构图' : '结构图'}</h3>
        ${contentHTML}
      </div>
    `;
  }
  
  // 流程图 - 水平布局
  const isFlowchart = diagramType === 'flowchart' || 
                      diagramType === 'process' ||
                      diagramType?.includes('flow') ||
                      (!hasHierarchy && nodes.length > 1);
  
  if (isFlowchart) {
    const nodesHTML = nodes.map((node, i) => {
      const color = '#3b82f6';
      const arrow = i < nodes.length - 1 ? '<div style="font-size: 24px; color: #94a3b8; padding: 0 8px;">→</div>' : '';
      return `
        <div style="display: flex; align-items: center;">
          <div style="padding: 12px 24px; background: ${color}15; border: 2px solid ${color}; border-radius: 8px; text-align: center; min-width: 120px; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
            <span style="font-size: 14px; font-weight: 500; color: #1e293b;">${node.text}</span>
          </div>
          ${arrow}
        </div>
      `;
    }).join('');
    
    return `
      <div style="background: white; border-radius: 12px; padding: 32px; margin: 8px 0; box-shadow: 0 1px 3px rgba(0,0,0,0.1); display: flex; justify-content: center; align-items: center; flex-wrap: wrap;">
        <h3 style="width: 100%; margin: 0 0 24px 0; font-size: 18px; color: #1e293b; text-align: center;">流程图</h3>
        ${nodesHTML}
      </div>
    `;
  }
  
  // 默认：卡片网格布局
  const cardsHTML = nodes.map(node => `
    <div style="padding: 16px; background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%); border-radius: 8px; border: 1px solid #e2e8f0; text-align: center;">
      <span style="font-size: 14px; font-weight: 500; color: #1e293b;">${node.text}</span>
    </div>
  `).join('');
  
  return `
    <div style="background: white; border-radius: 12px; padding: 24px; margin: 8px 0; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 16px;">
        ${cardsHTML}
      </div>
    </div>
  `;
}

/**
 * 渲染表格为 HTML
 */
function renderTableToHTML(item: WhiteboardItem): string {
  const { data } = item as any;
  
  if (!data || !Array.isArray(data)) {
    return '<div style="padding: 20px; color: #94a3b8;">表格数据缺失</div>';
  }
  
  const rowsHTML = data.map((row: string[], i: number) => {
    const cellsHTML = row.map((cell: string) => 
      `<td style="border: 1px solid #e2e8f0; padding: 12px 16px; font-size: 14px; color: #334155; ${i === 0 ? 'font-weight: 500; background: #f8fafc;' : ''}">${cell}</td>`
    ).join('');
    return `<tr>${cellsHTML}</tr>`;
  }).join('');
  
  return `
    <div style="background: white; border-radius: 12px; padding: 24px; margin: 8px 0; box-shadow: 0 1px 3px rgba(0,0,0,0.1); overflow: auto;">
      <table style="width: 100%; border-collapse: collapse;">
        ${rowsHTML}
      </table>
    </div>
  `;
}

/**
 * 主屏渲染区组件
 * 
 * ⭐ v2.1：直接将白板内容转换为 HTML 渲染，确保图表正确显示
 */
export function MainScreenRenderer({
  content,
  title,
  onClose,
  fullscreen = true,
  onToggleFullscreen,
  className,
}: MainScreenRendererProps) {
  // ⭐ 将白板内容转换为 HTML
  const htmlContent = useMemo(() => {
    if (!content) return null;
    
    if (content.type === 'html') {
      return {
        html: content.html,
        css: content.css,
        js: content.js,
      };
    }
    
    // 白板内容 → HTML
    return {
      html: whiteboardItemsToHTML(content.items),
      css: '',
      js: '',
    };
  }, [content]);

  if (!content || !htmlContent) return null;

  return (
    <div className={cn(
      // ⭐ z-30，低于用户输入区 (z-50)，不遮挡对话
      'fixed inset-0 z-30 flex flex-col',
      'bg-slate-900/90 backdrop-blur-sm',
      'animate-in fade-in duration-200',
      className
    )}>
      {/* 顶部工具栏 - 关闭按钮 */}
      <div className="flex items-center justify-between px-4 py-3 bg-white border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-2">
          {content.type === 'html' ? (
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center">
              <span className="text-white text-xs font-bold">H</span>
            </div>
          ) : (
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-500 to-orange-500 flex items-center justify-center">
              <PenLine className="w-4 h-4 text-white" />
            </div>
          )}
          <span className="font-medium text-slate-700">
            {title || (content.type === 'html' ? '交互演示' : '白板')}
          </span>
        </div>
        
        {/* ⭐ 关闭按钮 - 醒目的红色按钮 */}
        <button
          onClick={onClose}
          className="flex items-center gap-2 px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg transition-colors font-medium"
          title="关闭"
        >
          <X className="w-4 h-4" />
          关闭
        </button>
      </div>
      
      {/* 内容区域 - 全屏展示，无滚动条 */}
      <div className="flex-1 overflow-hidden">
        <HTMLRenderContainer
          html={htmlContent.html}
          css={htmlContent.css}
          js={htmlContent.js}
          showClose={false}
          className="w-full h-full"
        />
      </div>
    </div>
  );
}

export default MainScreenRenderer;
