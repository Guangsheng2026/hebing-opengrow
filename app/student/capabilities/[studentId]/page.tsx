'use client';

/**
 * 学生能力画像页面
 * 
 * 路由: /student/capabilities/[studentId]
 * 
 * 功能：
 * - 展示学生10维能力状态
 * - 能力雷达图
 * - 成长曲线
 * - 薄弱能力分析
 */

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { CAPABILITY_DIMENSIONS } from '@/lib/capability-model';
import type { CapabilityDimensionId } from '@/lib/capability-model/types';

interface CapabilityStatus {
  score: number;
  level: number;
  trend: 'up' | 'down' | 'stable';
  lastUpdated: string;
}

interface CapabilityProfile {
  id: string;
  studentId: string;
  capabilities: Record<string, CapabilityStatus>;
  weaknesses: string[];
  strengths: string[];
  history: Array<{
    date: string;
    scenarioId: string;
    scenarioName: string;
    overallScore: number;
    capabilityScores: Record<string, number>;
  }>;
}

export default function CapabilityProfilePage() {
  const params = useParams();
  const studentId = params.studentId as string;

  const [profile, setProfile] = useState<CapabilityProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'radar' | 'history'>('radar');

  useEffect(() => {
    async function fetchProfile() {
      try {
        const response = await fetch(`/api/training/capability-profile?studentId=${studentId}`);
        const data = await response.json();

        if (data.success && data.profile) {
          setProfile(data.profile);
        } else {
          setError('未找到能力画像');
        }
      } catch (err) {
        setError('加载能力画像失败');
      } finally {
        setLoading(false);
      }
    }

    if (studentId) {
      fetchProfile();
    }
  }, [studentId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4" />
          <p className="text-gray-600">加载能力画像中...</p>
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-6xl mb-4">📊</div>
          <h2 className="text-xl font-semibold text-gray-800 mb-2">暂无能力画像</h2>
          <p className="text-gray-600 mb-4">完成实训后，你的能力画像将在这里展示</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-5xl mx-auto px-4">
        {/* 页面标题 */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-800">我的能力画像</h1>
          <p className="text-gray-600 mt-1">
            基于工程教育认证标准的10维能力发展跟踪
          </p>
        </div>

        {/* 标签切换 */}
        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setActiveTab('radar')}
            className={`px-4 py-2 rounded-lg font-medium transition ${
              activeTab === 'radar'
                ? 'bg-blue-500 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            能力雷达
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-lg font-medium transition ${
              activeTab === 'history'
                ? 'bg-blue-500 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            成长曲线
          </button>
        </div>

        {/* 内容区域 */}
        {activeTab === 'radar' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 雷达图 */}
            <div className="bg-white rounded-xl shadow p-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">能力雷达图</h3>
              <div className="h-80">
                <CapabilityRadarChart capabilities={profile.capabilities} />
              </div>
            </div>

            {/* 能力列表 */}
            <div className="bg-white rounded-xl shadow p-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">能力详情</h3>
              <div className="space-y-4">
                {Object.entries(profile.capabilities).map(([dimensionId, status]) => {
                  const dim = CAPABILITY_DIMENSIONS[dimensionId as keyof typeof CAPABILITY_DIMENSIONS];
                  return (
                    <div key={dimensionId} className="flex items-center gap-4">
                      <div className="w-24 text-sm text-gray-700">{dim?.name?.slice(0, 4) || dimensionId}</div>
                      <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${status.score}%`,
                            backgroundColor: getScoreColor(status.score),
                          }}
                        />
                      </div>
                      <div className="w-12 text-sm text-gray-600 text-right">{status.score}分</div>
                      <div className="w-6 text-center">
                        {status.trend === 'up' && <span className="text-green-500">↑</span>}
                        {status.trend === 'down' && <span className="text-red-500">↓</span>}
                        {status.trend === 'stable' && <span className="text-gray-400">→</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 优势与薄弱 */}
            <div className="lg:col-span-2 grid grid-cols-2 gap-6">
              <div className="bg-green-50 rounded-xl p-6">
                <h3 className="font-semibold text-green-800 mb-3">优势能力</h3>
                {profile.strengths.length > 0 ? (
                  <ul className="space-y-2">
                    {profile.strengths.map((s, i) => (
                      <li key={i} className="text-green-700 flex items-center gap-2">
                        <span>✓</span>
                        {s}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-green-600 text-sm">继续努力，发掘你的优势</p>
                )}
              </div>

              <div className="bg-amber-50 rounded-xl p-6">
                <h3 className="font-semibold text-amber-800 mb-3">待提升能力</h3>
                {profile.weaknesses.length > 0 ? (
                  <ul className="space-y-2">
                    {profile.weaknesses.map((s, i) => (
                      <li key={i} className="text-amber-700 flex items-center gap-2">
                        <span>→</span>
                        {s}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-amber-600 text-sm">各项能力发展均衡</p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-xl shadow p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">成长曲线</h3>
            {profile.history.length > 0 ? (
              <div className="h-80">
                <GrowthCurveChart history={profile.history} />
              </div>
            ) : (
              <div className="h-80 flex items-center justify-center text-gray-500">
                暂无成长记录
              </div>
            )}

            {/* 历史记录列表 */}
            {profile.history.length > 0 && (
              <div className="mt-6 border-t pt-4">
                <h4 className="font-medium text-gray-700 mb-3">实训记录</h4>
                <div className="space-y-2">
                  {profile.history.slice(-5).reverse().map((record, i) => (
                    <div key={i} className="flex items-center justify-between py-2 border-b last:border-0">
                      <div>
                        <span className="text-gray-800">{record.scenarioName}</span>
                        <span className="text-gray-500 text-sm ml-2">
                          {new Date(record.date).toLocaleDateString('zh-CN')}
                        </span>
                      </div>
                      <span className={`font-medium ${record.overallScore >= 60 ? 'text-green-600' : 'text-red-600'}`}>
                        {record.overallScore}分
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 雷达图组件
// ============================================================================

function CapabilityRadarChart({ capabilities }: { capabilities: Record<string, CapabilityStatus> }) {
  const size = 300;
  const center = size / 2;
  const maxRadius = 120;
  const levels = 5;

  const entries = Object.entries(capabilities);
  if (entries.length === 0) return null;

  const angleStep = (2 * Math.PI) / entries.length;

  const getPoint = (index: number, value: number) => {
    const angle = index * angleStep - Math.PI / 2;
    const radius = (value / 100) * maxRadius;
    return {
      x: center + radius * Math.cos(angle),
      y: center + radius * Math.sin(angle),
    };
  };

  const polygonPoints = entries
    .map(([_, status], i) => {
      const point = getPoint(i, status.score);
      return `${point.x},${point.y}`;
    })
    .join(' ');

  const gridPolygons = Array.from({ length: levels }, (_, levelIndex) => {
    const levelValue = ((levelIndex + 1) / levels) * 100;
    return entries
      .map(([_, __], i) => {
        const point = getPoint(i, levelValue);
        return `${point.x},${point.y}`;
      })
      .join(' ');
  });

  return (
    <div className="flex justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {gridPolygons.map((points, i) => (
          <polygon key={i} points={points} fill="none" stroke="#e5e7eb" strokeWidth="1" />
        ))}

        {entries.map(([_, __], i) => {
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

        <polygon
          points={polygonPoints}
          fill="rgba(59, 130, 246, 0.2)"
          stroke="rgb(59, 130, 246)"
          strokeWidth="2"
        />

        {entries.map(([_, status], i) => {
          const point = getPoint(i, status.score);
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

        {entries.map(([dimensionId, _], i) => {
          const point = getPoint(i, 130);
          const dim = CAPABILITY_DIMENSIONS[dimensionId as keyof typeof CAPABILITY_DIMENSIONS];
          return (
            <text
              key={i}
              x={point.x}
              y={point.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="text-xs fill-gray-600"
            >
              {dim?.name?.slice(0, 4) || dimensionId}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

// ============================================================================
// 成长曲线图
// ============================================================================

function GrowthCurveChart({ history }: { history: CapabilityProfile['history'] }) {
  const width = 600;
  const height = 300;
  const padding = 40;
  const chartWidth = width - padding * 2;
  const chartHeight = height - padding * 2;

  if (history.length < 2) {
    return (
      <div className="h-full flex items-center justify-center text-gray-500">
        至少需要2次实训记录才能生成成长曲线
      </div>
    );
  }

  const maxScore = 100;
  const xStep = chartWidth / (history.length - 1);

  const points = history.map((record, i) => ({
    x: padding + i * xStep,
    y: padding + chartHeight - (record.overallScore / maxScore) * chartHeight,
    score: record.overallScore,
    label: new Date(record.date).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' }),
  }));

  const pathD = points.map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`)).join(' ');

  return (
    <div className="flex justify-center">
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Y 轴刻度 */}
        {[0, 25, 50, 75, 100].map(value => {
          const y = padding + chartHeight - (value / maxScore) * chartHeight;
          return (
            <g key={value}>
              <line x1={padding} y1={y} x2={width - padding} y2={y} stroke="#e5e7eb" strokeDasharray="4" />
              <text x={padding - 10} y={y} textAnchor="end" dominantBaseline="middle" className="text-xs fill-gray-500">
                {value}
              </text>
            </g>
          );
        })}

        {/* 折线 */}
        <path d={pathD} fill="none" stroke="rgb(59, 130, 246)" strokeWidth="2" />

        {/* 数据点 */}
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="4" fill="rgb(59, 130, 246)" />
            <text x={p.x} y={height - 10} textAnchor="middle" className="text-xs fill-gray-500">
              {p.label}
            </text>
          </g>
        ))}

        {/* Y 轴标签 */}
        <text x={15} y={height / 2} textAnchor="middle" dominantBaseline="middle" 
          transform={`rotate(-90, 15, ${height / 2})`} className="text-xs fill-gray-600">
          综合得分
        </text>
      </svg>
    </div>
  );
}

// ============================================================================
// 辅助函数
// ============================================================================

function getScoreColor(score: number): string {
  if (score >= 80) return 'rgb(34, 197, 94)';
  if (score >= 60) return 'rgb(59, 130, 246)';
  if (score >= 40) return 'rgb(245, 158, 11)';
  return 'rgb(239, 68, 68)';
}
