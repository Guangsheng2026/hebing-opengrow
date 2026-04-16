/**
 * 能力评估反馈弹窗组件
 * 
 * 功能：
 * - 展示能力评估报告
 * - 能力雷达图
 * - 各维度得分详情
 * - 导师建议
 * - 咨询导师按钮
 */

'use client';

import { useState, useEffect, useCallback } from 'react';
import { CAPABILITY_DIMENSIONS } from '@/lib/capability-model';
import type { CapabilityEvaluationReport, CapabilityScoreDetail } from '@/lib/capability-model/types';

interface CapabilityEvaluationFeedbackProps {
  // 基础评估数据（从旧系统传入）
  evaluation: {
    taskId: string;
    isCompleted: boolean;
    score: number;
    feedback: string;
    strengths?: string[];
    improvements?: string[];
    dimensionScores?: Record<string, number>;
  };
  // 能力评估报告（可选，如果已获取）
  capabilityReport?: CapabilityEvaluationReport;
  // 获取能力评估报告的函数
  onFetchCapabilityReport?: () => Promise<CapabilityEvaluationReport | null>;
  onClose: () => void;
  onNextTask?: () => void;
  isLastTask?: boolean;
  // 学生信息（用于导师咨询）
  studentId?: string;
  scenarioId?: string;
  sessionId?: string;
}

export function CapabilityEvaluationFeedback({
  evaluation,
  capabilityReport: initialReport,
  onFetchCapabilityReport,
  onClose,
  onNextTask,
  isLastTask = false,
  studentId,
  scenarioId,
  sessionId,
}: CapabilityEvaluationFeedbackProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'details'>('overview');
  const [capabilityReport, setCapabilityReport] = useState<CapabilityEvaluationReport | null>(initialReport || null);
  const [isLoading, setIsLoading] = useState(false);
  const [showMentorChat, setShowMentorChat] = useState(false);
  const [mentorMessage, setMentorMessage] = useState<string | null>(null);
  const [mentorLoading, setMentorLoading] = useState(false);

  useEffect(() => {
    // 延迟显示动画
    setTimeout(() => setIsVisible(true), 100);
    
    // 如果没有能力报告但有获取函数，自动获取
    if (!initialReport && onFetchCapabilityReport && evaluation.isCompleted) {
      setIsLoading(true);
      onFetchCapabilityReport()
        .then(report => {
          if (report) {
            setCapabilityReport(report);
          }
        })
        .finally(() => setIsLoading(false));
    }
  }, [initialReport, onFetchCapabilityReport, evaluation.isCompleted]);

  const handleClose = () => {
    setIsVisible(false);
    setTimeout(onClose, 300);
  };

  const handleNext = () => {
    setIsVisible(false);
    setTimeout(() => {
      if (onNextTask) {
        onNextTask();
      } else {
        onClose();
      }
    }, 300);
  };

  const handleConsultMentor = async () => {
    if (!studentId || !capabilityReport) return;
    
    setMentorLoading(true);
    try {
      const response = await fetch('/api/training/mentor-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'evaluation_feedback',
          studentId,
          scenarioId,
          trainingSessionId: sessionId,
          evaluationReport: capabilityReport,
        }),
      });

      const data = await response.json();
      if (data.success && data.message) {
        setMentorMessage(data.message.content);
      }
    } catch (err) {
      console.error('获取导师反馈失败', err);
    } finally {
      setMentorLoading(false);
    }
  };

  // 根据分数获取等级
  const getGrade = (score: number) => {
    if (score >= 90) return { label: '优秀', color: 'text-green-400', bgColor: 'bg-green-500/20', emoji: '🎉' };
    if (score >= 75) return { label: '良好', color: 'text-blue-400', bgColor: 'bg-blue-500/20', emoji: '👍' };
    if (score >= 60) return { label: '及格', color: 'text-yellow-400', bgColor: 'bg-yellow-500/20', emoji: '✅' };
    return { label: '需改进', color: 'text-red-400', bgColor: 'bg-red-500/20', emoji: '💪' };
  };

  const grade = getGrade(evaluation.score);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${
        isVisible ? 'opacity-100' : 'opacity-0'
      }`}
      onClick={handleClose}
    >
      <div
        className={`bg-slate-800 rounded-2xl max-w-2xl w-full mx-4 shadow-2xl border border-slate-700 transition-transform duration-300 max-h-[90vh] overflow-hidden flex flex-col ${
          isVisible ? 'scale-100' : 'scale-95'
        }`}
        onClick={e => e.stopPropagation()}
      >
        {/* 标题区 */}
        <div className="p-6 text-center border-b border-slate-700 shrink-0">
          <div className="text-4xl mb-2">{evaluation.isCompleted ? grade.emoji : '⚠️'}</div>
          <h2 className={`text-2xl font-bold ${evaluation.isCompleted ? grade.color : 'text-red-400'}`}>
            {evaluation.isCompleted ? `任务完成 - ${grade.label}` : '任务未完成'}
          </h2>
          <p className="text-slate-400 mt-1">
            {evaluation.isCompleted ? '恭喜你完成了这个阶段！' : '需要继续努力哦～'}
          </p>
        </div>

        {/* 内容区 */}
        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="p-8 text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto mb-4" />
              <p className="text-slate-400">正在生成能力评估报告...</p>
            </div>
          ) : capabilityReport ? (
            <div className="p-6">
              {/* 标签切换 */}
              <div className="flex gap-2 mb-4">
                <button
                  onClick={() => setActiveTab('overview')}
                  className={`px-4 py-2 rounded-lg font-medium transition ${
                    activeTab === 'overview'
                      ? 'bg-blue-500 text-white'
                      : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                  }`}
                >
                  概览
                </button>
                <button
                  onClick={() => setActiveTab('details')}
                  className={`px-4 py-2 rounded-lg font-medium transition ${
                    activeTab === 'details'
                      ? 'bg-blue-500 text-white'
                      : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                  }`}
                >
                  详情
                </button>
              </div>

              {activeTab === 'overview' ? (
                <div>
                  {/* 综合得分 */}
                  <div className="flex items-center justify-center gap-8 mb-6">
                    <div className="text-center">
                      <div className={`text-5xl font-bold ${grade.color}`}>{capabilityReport.overallScore}</div>
                      <div className="text-slate-400 text-sm mt-1">综合得分</div>
                    </div>
                    <div className="text-center">
                      <div className={`px-4 py-2 rounded-lg ${grade.bgColor} ${grade.color} font-medium`}>
                        {getLevelLabel(capabilityReport.overallLevel)} 级
                      </div>
                      <div className="text-slate-400 text-sm mt-1">能力等级</div>
                    </div>
                  </div>

                  {/* 能力雷达图 */}
                  <div className="bg-slate-700/50 rounded-xl p-4 mb-4">
                    <CapabilityRadarChart details={capabilityReport.capabilityDetails} />
                  </div>

                  {/* 优势与改进 */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-green-500/10 rounded-xl p-4">
                      <h4 className="font-medium text-green-400 mb-2">优势</h4>
                      <ul className="space-y-1">
                        {capabilityReport.strengths.slice(0, 3).map((s, i) => (
                          <li key={i} className="text-sm text-green-300 flex items-start gap-1">
                            <span>✓</span>
                            <span>{s}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="bg-amber-500/10 rounded-xl p-4">
                      <h4 className="font-medium text-amber-400 mb-2">待改进</h4>
                      <ul className="space-y-1">
                        {capabilityReport.improvements.slice(0, 3).map((s, i) => (
                          <li key={i} className="text-sm text-amber-300 flex items-start gap-1">
                            <span>→</span>
                            <span>{s}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {capabilityReport.capabilityDetails.map(detail => (
                    <DimensionDetailCard key={detail.dimensionId} detail={detail} />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="p-6">
              {/* 旧版评估展示 */}
              <div className="bg-slate-700/50 rounded-xl p-4 mb-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-slate-300">综合得分</span>
                  <span className={`text-3xl font-bold ${grade.color}`}>{evaluation.score}</span>
                </div>

                {evaluation.dimensionScores && Object.keys(evaluation.dimensionScores).length > 0 && (
                  <div className="space-y-2 mt-4">
                    {Object.entries(evaluation.dimensionScores).map(([dimension, score]) => (
                      <div key={dimension} className="flex items-center gap-2">
                        <span className="text-slate-400 text-sm w-20">{dimension}</span>
                        <div className="flex-1 h-2 bg-slate-600 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-500 rounded-full"
                            style={{ width: `${score}%` }}
                          />
                        </div>
                        <span className="text-slate-300 text-sm w-8">{score}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 反馈 */}
              <div className="bg-slate-700/30 rounded-xl p-4">
                <p className="text-slate-300">{evaluation.feedback}</p>
              </div>

              {evaluation.strengths && evaluation.strengths.length > 0 && (
                <div className="mt-4">
                  <h4 className="font-medium text-green-400 mb-2">亮点</h4>
                  <ul className="space-y-1">
                    {evaluation.strengths.map((s, i) => (
                      <li key={i} className="text-sm text-green-300 flex items-start gap-1">
                        <span>✓</span>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {evaluation.improvements && evaluation.improvements.length > 0 && (
                <div className="mt-4">
                  <h4 className="font-medium text-amber-400 mb-2">改进建议</h4>
                  <ul className="space-y-1">
                    {evaluation.improvements.map((s, i) => (
                      <li key={i} className="text-sm text-amber-300 flex items-start gap-1">
                        <span>→</span>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 底部按钮 */}
        <div className="p-4 border-t border-slate-700 shrink-0 flex justify-between">
          <div>
            {capabilityReport && evaluation.isCompleted && (
              <button
                onClick={handleConsultMentor}
                disabled={mentorLoading}
                className="px-4 py-2 bg-blue-500/20 text-blue-400 rounded-lg hover:bg-blue-500/30 transition disabled:opacity-50"
              >
                {mentorLoading ? '咨询中...' : '💬 咨询导师'}
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleClose}
              className="px-4 py-2 bg-slate-700 text-slate-300 rounded-lg hover:bg-slate-600 transition"
            >
              关闭
            </button>
            {evaluation.isCompleted && onNextTask && (
              <button
                onClick={handleNext}
                className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
              >
                {isLastTask ? '查看总结' : '进入下一阶段'}
              </button>
            )}
          </div>
        </div>

        {/* 导师消息弹窗 */}
        {mentorMessage && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-slate-700 rounded-xl p-6 max-w-md w-full">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 bg-blue-500/20 rounded-full flex items-center justify-center">
                  <span>👨‍🏫</span>
                </div>
                <h4 className="font-medium text-white">导师建议</h4>
              </div>
              <p className="text-slate-300 whitespace-pre-wrap">{mentorMessage}</p>
              <button
                onClick={() => setMentorMessage(null)}
                className="mt-4 w-full py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
              >
                知道了
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 雷达图组件
// ============================================================================

function CapabilityRadarChart({ details }: { details: CapabilityScoreDetail[] }) {
  const size = 250;
  const center = size / 2;
  const maxRadius = 90;
  const levels = 5;

  if (details.length === 0) return null;

  const angleStep = (2 * Math.PI) / details.length;

  const getPoint = (index: number, value: number) => {
    const angle = index * angleStep - Math.PI / 2;
    const radius = (value / 100) * maxRadius;
    return {
      x: center + radius * Math.cos(angle),
      y: center + radius * Math.sin(angle),
    };
  };

  const polygonPoints = details
    .map((d, i) => {
      const point = getPoint(i, d.score);
      return `${point.x},${point.y}`;
    })
    .join(' ');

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
        {gridPolygons.map((points, i) => (
          <polygon key={i} points={points} fill="none" stroke="#475569" strokeWidth="1" />
        ))}

        {details.map((_, i) => {
          const point = getPoint(i, 100);
          return (
            <line
              key={i}
              x1={center}
              y1={center}
              x2={point.x}
              y2={point.y}
              stroke="#475569"
              strokeWidth="1"
            />
          );
        })}

        <polygon
          points={polygonPoints}
          fill="rgba(59, 130, 246, 0.3)"
          stroke="rgb(59, 130, 246)"
          strokeWidth="2"
        />

        {details.map((d, i) => {
          const point = getPoint(i, d.score);
          return (
            <circle key={i} cx={point.x} cy={point.y} r="4" fill="rgb(59, 130, 246)" />
          );
        })}

        {details.map((d, i) => {
          const point = getPoint(i, 110);
          const dim = CAPABILITY_DIMENSIONS[d.dimensionId as keyof typeof CAPABILITY_DIMENSIONS];
          return (
            <text
              key={i}
              x={point.x}
              y={point.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="text-[10px] fill-slate-400"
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
    <div className="bg-slate-700/50 rounded-lg p-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-slate-200 font-medium">{dim?.name || detail.dimensionId}</span>
        <div className="flex items-center gap-2">
          <div className="w-20 h-1.5 bg-slate-600 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{ width: `${detail.score}%`, backgroundColor: scoreColor }}
            />
          </div>
          <span className="text-sm font-medium" style={{ color: scoreColor }}>
            {detail.score}
          </span>
        </div>
      </div>

      {detail.evidence.length > 0 && (
        <div className="text-xs text-slate-400 mb-1">
          依据: {detail.evidence.slice(0, 2).map(e => e.content).join('；')}
        </div>
      )}

      {detail.improvements.length > 0 && (
        <div className="text-xs text-amber-400">
          建议: {detail.improvements.slice(0, 2).join('；')}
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
  if (score >= 80) return 'rgb(34, 197, 94)';
  if (score >= 60) return 'rgb(59, 130, 246)';
  if (score >= 40) return 'rgb(245, 158, 11)';
  return 'rgb(239, 68, 68)';
}

export default CapabilityEvaluationFeedback;
