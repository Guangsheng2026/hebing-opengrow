'use client';

import { useState, useMemo } from 'react';
import { Maximize2, Minimize2, Network, Loader2, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import ReactECharts from 'echarts-for-react';

interface GraphNode {
  id: string;
  label: string;
  type?: string;
  level?: number;
}

interface GraphEdge {
  source: string;
  target: string;
  label?: string;
}

interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

interface KnowledgeGraphViewerProps {
  knowledgeGraph?: { nodes: unknown[]; edges: unknown[] } | null;
  problemGraph?: { nodes: unknown[]; edges: unknown[] } | null;
  abilityGraph?: { nodes: unknown[]; edges: unknown[] } | null;
  onGenerate?: () => void;
  isGenerating?: boolean;
}

type GraphType = 'knowledge' | 'problem' | 'ability';

// 类型转换函数
function normalizeGraphData(data?: { nodes: unknown[]; edges: unknown[] } | null): GraphData | null {
  if (!data || !data.nodes || !Array.isArray(data.nodes)) {
    return null;
  }
  return {
    nodes: data.nodes as GraphNode[],
    edges: (data.edges || []) as GraphEdge[],
  };
}

export function KnowledgeGraphViewer({
  knowledgeGraph,
  problemGraph,
  abilityGraph,
  onGenerate,
  isGenerating = false,
}: KnowledgeGraphViewerProps) {
  const [graphType, setGraphType] = useState<GraphType>('knowledge');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const getCurrentGraph = (): GraphData | null => {
    switch (graphType) {
      case 'knowledge':
        return normalizeGraphData(knowledgeGraph);
      case 'problem':
        return normalizeGraphData(problemGraph);
      case 'ability':
        return normalizeGraphData(abilityGraph);
      default:
        return null;
    }
  };

  const currentGraph = getCurrentGraph();

  const graphLabels: Record<GraphType, string> = {
    knowledge: '知识图谱',
    problem: '问题图谱',
    ability: '能力图谱',
  };

  // 节点颜色映射
  const typeColors: Record<string, string> = {
    // 知识图谱类型
    concept: '#5B8FF9',
    formula: '#5AD8A6',
    theorem: '#5D7092',
    example: '#F6BD16',
    // 问题图谱类型
    basic: '#E86452',
    applied: '#6DC8EC',
    extended: '#945FB9',
    // 默认
    default: '#91d5ff',
  };

  // ECharts 配置
  const chartOption = useMemo(() => {
    if (!currentGraph || !currentGraph.nodes || currentGraph.nodes.length === 0) {
      return null;
    }

    const categories = [...new Set(currentGraph.nodes.map(n => n.type || 'default'))];

    return {
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        borderColor: '#e2e8f0',
        borderWidth: 1,
        padding: [8, 12],
        formatter: (params: any) => {
          if (params.dataType === 'node') {
            const node = params.data;
            let html = `<div style="font-weight: 600; color: #1e293b; margin-bottom: 4px;">${node.name}</div>`;
            if (node.type) {
              html += `<div style="color: #64748b; font-size: 12px;">类型: ${node.type}</div>`;
            }
            if (node.level) {
              html += `<div style="color: #64748b; font-size: 12px;">级别: ${node.level}</div>`;
            }
            return html;
          } else if (params.dataType === 'edge') {
            return `<div style="color: #64748b;">${params.data.source} → ${params.data.target}</div>${params.data.value ? `<div style="color: #94a3b8; font-size: 12px;">${params.data.value}</div>` : ''}`;
          }
          return params.name;
        },
      },
      legend: {
        bottom: 10,
        data: categories,
        textStyle: {
          color: '#64748b',
          fontSize: 11,
        },
        itemWidth: 12,
        itemHeight: 12,
        itemGap: 16,
      },
      animationDuration: 1500,
      animationEasingUpdate: 'quinticInOut',
      series: [
        {
          type: 'graph',
          layout: 'force',
          data: currentGraph.nodes.map((node) => ({
            id: node.id,
            name: node.label,
            type: node.type,
            level: node.level,
            symbolSize: node.level ? 20 + node.level * 6 : 35,
            category: node.type || 'default',
            itemStyle: {
              color: typeColors[node.type || 'default'] || typeColors.default,
            },
            label: {
              show: true,
              position: 'bottom',
              formatter: '{b}',
              fontSize: 11,
              color: '#475569',
            },
          })),
          links: currentGraph.edges.map((edge) => ({
            source: edge.source,
            target: edge.target,
            value: edge.label,
            lineStyle: {
              width: 1.5,
              color: '#94a3b8',
              curveness: 0.15,
            },
            label: {
              show: !!edge.label,
              formatter: edge.label,
              fontSize: 10,
              color: '#94a3b8',
            },
          })),
          categories: categories.map((cat) => ({
            name: cat,
            itemStyle: { color: typeColors[cat] || typeColors.default },
          })),
          roam: true,
          draggable: true,
          force: {
            repulsion: 180,
            gravity: 0.08,
            edgeLength: [80, 180],
            layoutAnimation: true,
          },
          emphasis: {
            focus: 'adjacency',
            itemStyle: {
              shadowBlur: 10,
              shadowColor: 'rgba(0, 0, 0, 0.2)',
            },
            lineStyle: {
              width: 3,
              color: '#6366f1',
            },
          },
        },
      ],
    };
  }, [currentGraph]);

  const hasGraph = currentGraph && currentGraph.nodes && currentGraph.nodes.length > 0;

  const content = (
    <div className={cn(
      "h-full flex flex-col bg-white dark:bg-gray-800 rounded-xl overflow-hidden border border-gray-100 dark:border-gray-700",
      isFullscreen && "fixed inset-0 z-50 rounded-none"
    )}>
      {/* 头部 */}
      <div className="h-10 px-3 flex items-center justify-between border-b border-gray-100 dark:border-gray-700 bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-900/20 dark:to-purple-900/20 shrink-0">
        <div className="flex items-center gap-2">
          <Network className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
            {graphLabels[graphType]}
          </span>
          {hasGraph && (
            <span className="text-xs text-gray-400 dark:text-gray-500 ml-1">
              ({currentGraph.nodes.length} 节点 / {currentGraph.edges.length} 关系)
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {/* 生成/刷新按钮 */}
          {onGenerate && (
            <button
              onClick={onGenerate}
              disabled={isGenerating}
              className="p-1.5 hover:bg-indigo-100 dark:hover:bg-indigo-900/30 rounded-lg transition-colors disabled:opacity-50"
              title="重新生成图谱"
            >
              {isGenerating ? (
                <Loader2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              )}
            </button>
          )}
          {/* 全屏按钮 */}
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-1.5 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg transition-colors"
            title={isFullscreen ? '退出全屏' : '全屏'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 text-gray-600 dark:text-gray-400" />
            ) : (
              <Maximize2 className="w-4 h-4 text-gray-600 dark:text-gray-400" />
            )}
          </button>
        </div>
      </div>

      {/* 图谱类型切换 */}
      <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-700 shrink-0 bg-gray-50/50 dark:bg-gray-900/30">
        <div className="flex gap-1">
          {[
            { key: 'knowledge' as GraphType, label: '知识', icon: '📚' },
            { key: 'problem' as GraphType, label: '问题', icon: '❓' },
            { key: 'ability' as GraphType, label: '能力', icon: '🎯' },
          ].map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setGraphType(key)}
              className={cn(
                'flex-1 px-2 py-1.5 text-xs font-medium rounded-lg transition-all',
                graphType === key
                  ? 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 图谱内容 */}
      <div className="flex-1 overflow-hidden bg-gray-50 dark:bg-gray-900/20">
        {hasGraph && chartOption ? (
          <ReactECharts
            option={chartOption}
            style={{ height: '100%', width: '100%' }}
            opts={{ renderer: 'canvas' }}
            notMerge={true}
          />
        ) : (
          <div className="h-full flex items-center justify-center">
            {isGenerating ? (
              <div className="text-center">
                <Loader2 className="w-8 h-8 mx-auto text-indigo-500 animate-spin mb-3" />
                <p className="text-sm text-gray-500 dark:text-gray-400">正在生成图谱...</p>
              </div>
            ) : onGenerate ? (
              <div className="text-center">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-indigo-50 dark:bg-indigo-900/30 flex items-center justify-center">
                  <Network className="w-8 h-8 text-indigo-400 dark:text-indigo-500" />
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">暂无图谱数据</p>
                <button
                  onClick={onGenerate}
                  className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-sm"
                >
                  AI 生成图谱
                </button>
              </div>
            ) : (
              <div className="text-center">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
                  <Network className="w-8 h-8 text-gray-400 dark:text-gray-500" />
                </div>
                <p className="text-sm text-gray-400 dark:text-gray-500">暂无图谱数据</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return content;
}
