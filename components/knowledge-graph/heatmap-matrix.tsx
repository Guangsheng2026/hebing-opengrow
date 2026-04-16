'use client';

import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';

interface HeatmapMatrixProps {
  data: {
    courses: Array<{ id: string; name: string; type: string; semester: string }>;
    indicators: Array<{ id: string; code: string; name: string }>;
    supports: Array<{ courseId: string; indicatorId: string; level: string }>;
  };
  highlightedIndicatorId?: string | null;
}

export function HeatmapMatrix({ data, highlightedIndicatorId }: HeatmapMatrixProps) {
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!chartRef.current) return;

    if (!chartInstance.current) {
      chartInstance.current = echarts.init(chartRef.current, undefined, {
        renderer: 'canvas',
      });
    }

    // 构建矩阵数据
    const xData = data.indicators.map((ind) => ind.code);
    const yData = data.courses.map((course) => {
      const semester = course.semester || '';
      const type = course.type || '';
      return `${semester} ${course.name.substring(0, 15)}${course.name.length > 15 ? '...' : ''}`;
    });

    // 映射课程到索引
    const courseIndexMap = new Map<string, number>();
    data.courses.forEach((c, i) => courseIndexMap.set(c.id, i));

    // 映射指标点到索引
    const indicatorIndexMap = new Map<string, number>();
    data.indicators.forEach((ind, i) => indicatorIndexMap.set(ind.id, i));

    // 构建热力图数据 [x, y, value]
    const heatmapData: [number, number, number][] = [];
    data.supports.forEach((support) => {
      const x = indicatorIndexMap.get(support.indicatorId);
      const y = courseIndexMap.get(support.courseId);
      if (x !== undefined && y !== undefined) {
        // 映射强度到数值：H=3, M=2, L=1
        const levelValue = support.level === 'H' ? 3 : support.level === 'M' ? 2 : 1;
        heatmapData.push([x, y, levelValue]);
      }
    });

    const option: echarts.EChartsOption = {
      tooltip: {
        position: 'top',
        formatter: (params: any) => {
          const indicator = data.indicators[params.data[0]];
          const course = data.courses[params.data[1]];
          const level = params.data[2] === 3 ? 'H (强支撑)' : params.data[2] === 2 ? 'M (中等支撑)' : 'L (弱支撑)';

          return `<div style="padding: 8px; max-width: 300px;">
            <strong style="font-size: 14px;">${course?.name || '未知课程'}</strong>
            <div style="font-size: 12px; margin-top: 4px;">
              <div>指标点：${indicator?.code} - ${indicator?.name || ''}</div>
              <div style="margin-top: 4px; color: #FF8C42;">支撑强度：${level}</div>
            </div>
          </div>`;
        },
      },
      grid: {
        height: '70%',
        top: '10%',
        left: '10%',
        right: '15%',
      },
      xAxis: {
        type: 'category',
        data: xData,
        splitArea: {
          show: true,
        },
        axisLabel: {
          rotate: 45,
          fontSize: 10,
        },
      },
      yAxis: {
        type: 'category',
        data: yData,
        splitArea: {
          show: true,
        },
        axisLabel: {
          fontSize: 10,
        },
      },
      visualMap: {
        min: 0,
        max: 3,
        calculable: true,
        orient: 'horizontal',
        left: 'center',
        bottom: '5%',
        inRange: {
          color: ['#FDF8F0', '#FFD4A3', '#FF8C42', '#8B6914'],
        },
        categories: ['无支撑', 'L 弱支撑', 'M 中等支撑', 'H 强支撑'],
      },
      series: [
        {
          name: '支撑强度',
          type: 'heatmap',
          data: heatmapData,
          label: {
            show: true,
            fontSize: 10,
            color: '#333',
            formatter: (params: any) => {
              const levelValue = params.data[2];
              return levelValue === 0 ? '' : levelValue === 3 ? 'H' : levelValue === 2 ? 'M' : 'L';
            },
          },
          emphasis: {
            itemStyle: {
              shadowBlur: 10,
              shadowColor: 'rgba(0, 0, 0, 0.5)',
            },
          },
        },
      ],
    };

    chartInstance.current.setOption(option, true);

    const handleResize = () => {
      chartInstance.current?.resize();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chartInstance.current?.dispose();
    };
  }, [data, highlightedIndicatorId]);

  return (
    <div
      ref={chartRef}
      className="w-full h-full min-h-[500px]"
      style={{ background: '#FDF8F0', borderRadius: '8px' }}
    />
  );
}
