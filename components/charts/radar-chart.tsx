'use client';

/**
 * 雷达图组件
 * 
 * 使用 recharts 库绘制能力雷达图
 */

import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';

interface RadarDataItem {
  subject: string;
  score: number;
  fullMark: number;
}

interface RadarChartProps {
  data: RadarDataItem[];
}

export default function RadarChartComponent({ data }: RadarChartProps) {
  return (
    <ResponsiveContainer width="100%" height={300}>
      <RadarChart cx="50%" cy="50%" outerRadius="70%" data={data}>
        <PolarGrid stroke="currentColor" className="stroke-gray-200 dark:stroke-gray-700" />
        <PolarAngleAxis
          dataKey="subject"
          tick={{ fill: 'currentColor', fontSize: 12 }}
          className="text-gray-600 dark:text-gray-400"
        />
        <PolarRadiusAxis
          angle={90}
          domain={[0, 100]}
          tick={{ fill: 'currentColor', fontSize: 10 }}
          className="text-gray-400 dark:text-gray-500"
        />
        <Radar
          name="能力得分"
          dataKey="score"
          stroke="#f97316"
          fill="#f97316"
          fillOpacity={0.4}
          strokeWidth={2}
        />
        <Tooltip
          formatter={(value) => [`${value}分`, '得分']}
          contentStyle={{
            backgroundColor: 'var(--tooltip-bg, #fff)',
            border: '1px solid var(--tooltip-border, #e5e7eb)',
            borderRadius: '8px',
            padding: '8px 12px',
          }}
          labelStyle={{
            color: 'var(--tooltip-text, #1f2937)',
            fontWeight: 500,
          }}
        />
      </RadarChart>
    </ResponsiveContainer>
  );
}
