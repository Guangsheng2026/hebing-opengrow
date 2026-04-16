'use client';

import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';

interface TreeGraphProps {
  data: {
    goals: Array<{ id: string; content: string }>;
    grs: Array<{ id: string; code: string; name: string }>;
    indicators: Array<{ id: string; code: string; name: string; grId: string }>;
    mappings: Array<{ goalId: string; grId: string; level: string }>;
  };
  onNodeClick?: (nodeId: string, nodeType: string) => void;
  selectedNode?: { id: string; type: string } | null;
}

export function TreeGraph({ data, onNodeClick, selectedNode }: TreeGraphProps) {
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!chartRef.current) return;

    if (!chartInstance.current) {
      chartInstance.current = echarts.init(chartRef.current, undefined, {
        renderer: 'canvas',
      });
    }

    // 构建树状数据
    const treeData = {
      name: '专业',
      children: data.goals.map((goal) => ({
        name: goal.content.substring(0, 20) + (goal.content.length > 20 ? '...' : ''),
        id: `goal-${goal.id}`,
        type: 'goal',
        originalData: goal,
        children: data.grs
          .filter((gr) => data.mappings.some((m) => m.goalId === goal.id && m.grId === gr.id))
          .map((gr) => ({
            name: `${gr.code}: ${gr.name.substring(0, 15)}${gr.name.length > 15 ? '...' : ''}`,
            id: `gr-${gr.id}`,
            type: 'gr',
            originalData: gr,
            children: data.indicators
              .filter((ind) => ind.grId === gr.id)
              .map((ind) => ({
                name: `${ind.code}`,
                id: `indicator-${ind.id}`,
                type: 'indicator',
                originalData: ind,
              })),
          })),
      })),
    };

    const option: echarts.EChartsOption = {
      tooltip: {
        trigger: 'item',
        formatter: (params: any) => {
          const data = params.data as any;
          const typeMap: { [key: string]: string } = {
            goal: '培养目标',
            gr: '毕业要求',
            indicator: '指标点',
          };
          return `<div style="padding: 8px;">
            <strong style="font-size: 14px;">${typeMap[data.type] || '节点'}</strong>
            <div style="font-size: 12px; margin-top: 4px;">${data.originalData?.content || data.originalData?.name || data.name}</div>
          </div>`;
        },
      },
      series: [
        {
          type: 'tree',
          data: [treeData],
          top: '10%',
          left: '10%',
          bottom: '10%',
          right: '20%',
          symbolSize: 7,
          symbol: 'emptyCircle',
          expandAndCollapse: true,
          initialTreeDepth: 2,
          label: {
            position: 'left',
            verticalAlign: 'middle',
            align: 'right',
            fontSize: 12,
            color: '#8B6914',
          },
          leaves: {
            label: {
              position: 'right',
              verticalAlign: 'middle',
              align: 'left',
              fontSize: 11,
            },
          },
          emphasis: {
            focus: 'descendant',
          },
          itemStyle: {
            color: '#FF8C42',
            borderColor: '#8B6914',
          },
          lineStyle: {
            color: '#8B6914',
            width: 1.5,
            curveness: 0.3,
          },
        },
      ],
    };

    chartInstance.current.setOption(option, true);

          // 点击事件
    if (onNodeClick) {
      chartInstance.current.off('click');
      chartInstance.current.on('click', (params: any) => {
        const data = params.data as any;
        if (data.id && data.type) {
          onNodeClick(data.id, data.type);
        }
      });
    }

    const handleResize = () => {
      chartInstance.current?.resize();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chartInstance.current?.dispose();
    };
  }, [data, onNodeClick]);

  return (
    <div
      ref={chartRef}
      className="w-full h-full min-h-[500px]"
      style={{ background: '#FDF8F0', borderRadius: '8px' }}
    />
  );
}
