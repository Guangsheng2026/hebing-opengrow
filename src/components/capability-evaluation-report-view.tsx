'use client';

/**
 * 能力评估报告展示组件
 * 
 * 展示内容：
 * - 综合得分和等级
 * - 10维能力雷达图
 * - 各维度详细评估（得分、依据、丢分原因、改进建议）
 * - 优势和建议汇总
 */

import React from 'react';
import {
  CAPABILITY_DIMENSIONS,
} from '@/lib/capability-model';
import type {
  CapabilityEvaluationReport,
  CapabilityScoreDetail,
  CapabilityDimensionId,
} from '@/lib/capability-model/types';

// ============================================================================
// 类型定义
// ============================================================================

interface CapabilityEvaluationReportViewProps {
  report: CapabilityEvaluationReport;
  onClose?: () => void;
  showMentorFeedback?: boolean;
  onMentorFeedback?: () => void;
}

// ============================================================================
// 主组件
// ============================================================================

export function CapabilityEvaluationReportView({
  report,
  onClose,
  showMentorFeedback = true,
  onMentorFeedback,
}: CapabilityEvaluationReportViewProps) {
  const { overallScore, overallLevel, capabilityDetails, strengths, improvements, passed } = report;

  // 获取等级标签
  const levelLabel = getLevelLabel(overallLevel);

  // 获取分数颜色
  const scoreColor = getScoreColor(overallScore);

  return (
    <div className="bg-white rounded-xl shadow-lg max-w-4xl mx-auto p-6">
      {/* 头部：综合得分 */}
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-32 h-32 rounded-full border-4 mb-4" 
          style={{ borderColor: scoreColor }}>
          <div>
            <div className="text-4xl font-bold" style={{ color: scoreColor }}>
              {overallScore}
            </div>
            <div className="text-sm text-gray-500">综合得分</div>
          </div>
        </div>
        
        <div className="flex items-center justify-center gap-4">
          <span className="text-lg font-medium text-gray-700">{levelLabel} 级</span>
          <span className={`px-3 py-1 rounded-full text-sm font-medium ${
            passed ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
          }`}>
            {passed ? '通过' : '未通过'}
          </span>
        </div>
      </div>

      {/* 雷达图区域 */}
      <div className="mb-8">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">能力雷达图</h3>
        <div className="h-80">
          <CapabilityRadarChart details={capabilityDetails} />
        </div>
      </div>

      {/* 各维度详情 */}
      <div className="mb-8">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">各维度评估详情</h3>
        <div className="space-y-4">
          {capabilityDetails.map(detail => (
            <DimensionDetailCard key={detail.dimensionId} detail={detail} />
          ))}
        </div>
      </div>

      {/* 优势和建议 */}
      <div className="grid grid-cols-2 gap-6 mb-8">
        <div className="bg-green-50 rounded-lg p-4">
          <h4 className="font-medium text-green-800 mb-2">优势</h4>
          <ul className="space-y-1">
            {strengths.map((s, i) => (
              <li key={i} className="text-sm text-green-700 flex items-start">
                <span className="mr-2">✓</span>
                {s}
              </li>
            ))}
          </ul>
        </div>
        
        <div className="bg-amber-50 rounded-lg p-4">
          <h4 className="font-medium text-amber-800 mb-2">改进建议</h4>
          <ul className="space-y-1">
            {improvements.map((s, i) => (
              <li key={i} className="text-sm text-amber-700 flex items-start">
                <span className="mr-2">→</span>
                {s}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* 操作按钮 */}
      <div className="flex justify-end gap-3">
        {showMentorFeedback && onMentorFeedback && (
          <button
            onClick={onMentorFeedback}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
          >
            咨询导师
          </button>
        )}
        {onClose && (
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
          >
            关闭
          </button>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 雷达图组件
// ============================================================================

function CapabilityRadarChart({ details }: { details: CapabilityScoreDetail[] }) {
  // 使用简单的 SVG 绘制雷达图
  const size = 300;
  const center = size / 2;
  const maxRadius = 120;
  const levels = 5;

  // 计算角度
  const angleStep = (2 * Math.PI) / details.length;

  // 计算点位置
  const getPoint = (index: number, value: number) => {
    const angle = index * angleStep - Math.PI / 2;
    const radius = (value / 100) * maxRadius;
    return {
      x: center + radius * Math.cos(angle),
      y: center + radius * Math.sin(angle),
    };
  };

  // 绘制多边形路径
  const polygonPoints = details
    .map((d, i) => {
      const point = getPoint(i, d.score);
      return `${point.x},${point.y}`;
    })
    .join(' ');

  // 绘制背景网格
  const gridPolygons = Array.from({ length: levels }, (_, levelIndex) => {
    const levelValue = ((levelIndex + 1) / levels) * 100;
    return details
      .map((_, i) => {
        const point = getPoint(i, levelValue);
        return `${point.x},${point.y}`;
      })
      .join(' ');
  });

  return (
    <div className="flex justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* 背景网格 */}
        {gridPolygons.map((points, i) => (
          <polygon
            key={i}
            points={points}
            fill="none"
            stroke="#e5e7eb"
            strokeWidth="1"
          />
        ))}

        {/* 轴线 */}
        {details.map((_, i) => {
          const point = getPoint(i, 100);
          return (
            <line
              key={i}
              x1={center}
              y1={center}
              x2={point.x}
              y2={point.y}
              stroke="#e5e7eb"
              strokeWidth="1"
            />
          );
        })}

        {/* 数据多边形 */}
        <polygon
          points={polygonPoints}
          fill="rgba(59, 130, 246, 0.2)"
          stroke="rgb(59, 130, 246)"
          strokeWidth="2"
        />

        {/* 数据点 */}
        {details.map((d, i) => {
          const point = getPoint(i, d.score);
          return (
            <circle
              key={i}
              cx={point.x}
              cy={point.y}
              r="4"
              fill="rgb(59, 130, 246)"
            />
          );
        })}

        {/* 标签 */}
        {details.map((d, i) => {
          const point = getPoint(i, 120);
          const dim = CAPABILITY_DIMENSIONS[d.dimensionId as keyof typeof CAPABILITY_DIMENSIONS];
          return (
            <text
              key={i}
              x={point.x}
              y={point.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="text-xs fill-gray-600"
            >
              {dim?.name?.slice(0, 4) || d.dimensionId}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

// ============================================================================
// 维度详情卡片
// ============================================================================

function DimensionDetailCard({ detail }: { detail: CapabilityScoreDetail }) {
  const dim = CAPABILITY_DIMENSIONS[detail.dimensionId as keyof typeof CAPABILITY_DIMENSIONS];
  const scoreColor = getScoreColor(detail.score);

  return (
    <div className="bg-gray-50 rounded-lg p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="font-medium text-gray-800">{dim?.name || detail.dimensionId}</span>
          <span className="text-sm text-gray-500">({getLevelLabel(detail.level)} 级)</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-32 h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${detail.score}%`,
                backgroundColor: scoreColor,
              }}
            />
          </div>
          <span className="text-sm font-medium" style={{ color: scoreColor }}>
            {detail.score}分
          </span>
        </div>
      </div>

      {/* 得分依据 */}
      {detail.evidence.length > 0 && (
        <div className="mb-2">
          <div className="text-xs text-gray-500 mb-1">得分依据</div>
          <div className="space-y-1">
            {detail.evidence.slice(0, 2).map((e, i) => (
              <div key={i} className="text-sm text-gray-600 bg-white rounded p-2">
                {e.content}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 丢分原因 */}
      {detail.deductions.length > 0 && (
        <div className="mb-2">
          <div className="text-xs text-red-500 mb-1">丢分原因</div>
          <ul className="space-y-1">
            {detail.deductions.slice(0, 2).map((d, i) => (
              <li key={i} className="text-sm text-red-600 flex items-start">
                <span className="mr-1">-</span>
                {d.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 改进建议 */}
      {detail.improvements.length > 0 && (
        <div>
          <div className="text-xs text-amber-600 mb-1">改进建议</div>
          <ul className="space-y-1">
            {detail.improvements.slice(0, 2).map((s, i) => (
              <li key={i} className="text-sm text-amber-700 flex items-start">
                <span className="mr-1">→</span>
                {s}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 辅助函数
// ============================================================================

function getLevelLabel(level: number): string {
  const labels: Record<number, string> = {
    1: '入门',
    2: '基础',
    3: '熟练',
    4: '精通',
    5: '专家',
  };
  return labels[level] || '未知';
}

function getScoreColor(score: number): string {
  if (score >= 80) return 'rgb(34, 197, 94)';  // green-500
  if (score >= 60) return 'rgb(59, 130, 246)';  // blue-500
  if (score >= 40) return 'rgb(245, 158, 11)'; // amber-500
  return 'rgb(239, 68, 68)'; // red-500
}

export default CapabilityEvaluationReportView;
