'use client';

import { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';
import type { PTC_ScoringEngine, PTC_ScoringDef } from '@/lib/training/ptc/ptc-types';
import {
  Award,
  TrendingUp,
  TrendingDown,
  Star,
  BarChart3,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  Brain,
  MessageSquare,
  Target,
  ArrowRight,
  Loader2,
} from 'lucide-react';

/**
 * PTC 实训评估报告组件
 *
 * 设计理念：
 * - AI 分析是主体，规则评分是辅助参考
 * - 像真正的导师评语一样：有整体印象、有具体分析、有学习指导
 * - 不是冷冰冰的数字，而是有温度、有深度的评估
 */

interface TaskEvaluationResult {
  taskId: string;
  isCompleted: boolean;
  isPassed: boolean;
  score: number;
  feedback: string;
  strengths: string[];
  improvements: string[];
  dimensionScores: Record<string, number>;
}

interface PTCEvaluationReportProps {
  /** AI 评估报告的总结 */
  summary: string;
  /** AI 分析的优势 */
  strengths: string[];
  /** AI 分析的改进建议 */
  improvements: string[];
  /** 最终得分 */
  finalScore: number;
  /** 是否及格 */
  isPassed?: boolean;
  /** 能力维度得分 */
  dimensionScores: Record<string, number>;
  /** 规则评分引擎（辅助参考） */
  scoringEngine?: PTC_ScoringEngine;
  scoringDef?: PTC_ScoringDef;
  triggeredAddRules?: Set<string>;
  triggeredSubtractRules?: Set<string>;
  /** 评估是否还在加载中 */
  isLoading?: boolean;
  /** 样式 */
  className?: string;
  /** 重新开始 */
  onRestart?: () => void;
  /** 退出 */
  onExit?: () => void;
}

export function PTCEvaluationReport({
  summary,
  strengths,
  improvements,
  finalScore,
  isPassed,
  dimensionScores,
  scoringEngine,
  scoringDef,
  triggeredAddRules = new Set(),
  triggeredSubtractRules = new Set(),
  isLoading = false,
  className,
  onRestart,
  onExit,
}: PTCEvaluationReportProps) {
  const passingScore = scoringEngine?.passingScore || scoringDef?.totalPassingScore || 60;
  const passed = isPassed ?? finalScore >= passingScore;
  const grade = getGrade(finalScore, scoringDef?.gradeThresholds);

  return (
    <div className={cn('min-h-screen bg-[var(--cream-white)] flex flex-col', className)}>
      {/* 顶部 - 总分卡片 */}
      <div className={cn(
        'px-8 pt-10 pb-8',
        passed
          ? 'bg-gradient-to-b from-[var(--mint-green)]/8 to-transparent'
          : 'bg-gradient-to-b from-[var(--morning-orange)]/8 to-transparent'
      )}>
        <div className="max-w-2xl mx-auto">
          <div className="flex items-center gap-4">
            {/* 分数圆环 */}
            <div className={cn(
              'w-24 h-24 rounded-full flex flex-col items-center justify-center border-4',
              passed
                ? 'border-[var(--mint-green)] bg-[var(--mint-green)]/10'
                : 'border-[var(--morning-orange)] bg-[var(--morning-orange)]/10'
            )}>
              <span className={cn(
                'text-3xl font-bold leading-none',
                passed ? 'text-[var(--mint-green)]' : 'text-[var(--morning-orange)]'
              )}>
                {finalScore}
              </span>
              <span className="text-xs text-[var(--warm-wood)]/50 mt-0.5">/100</span>
            </div>

            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <Award className={cn('w-5 h-5', passed ? 'text-[var(--mint-green)]' : 'text-[var(--morning-orange)]')} />
                <span className="text-lg font-bold text-[var(--warm-wood)]">
                  实训评估报告
                </span>
              </div>
              <span className={cn(
                'inline-block text-sm px-3 py-1 rounded-full font-medium',
                grade === 'excellent' && 'bg-[var(--mint-green)]/10 text-[var(--mint-green)]',
                grade === 'good' && 'bg-[var(--sky-blue)]/10 text-[var(--sky-blue)]',
                grade === 'pass' && 'bg-[var(--morning-orange)]/10 text-[var(--morning-orange)]',
                grade === 'fail' && 'bg-[var(--coral-red)]/10 text-[var(--coral-red)]',
              )}>
                {grade === 'excellent' ? '优秀' : grade === 'good' ? '良好' : grade === 'pass' ? '及格' : '不及格'}
              </span>
            </div>
          </div>

          {/* 进度条 */}
          <div className="mt-4 relative h-2.5 bg-[var(--warm-wood)]/10 rounded-full overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-1000',
                passed ? 'bg-[var(--mint-green)]' : 'bg-[var(--morning-orange)]'
              )}
              style={{ width: `${Math.min(100, finalScore)}%` }}
            />
            <div
              className="absolute top-0 h-full w-0.5 bg-[var(--warm-wood)]/30"
              style={{ left: `${passingScore}%` }}
            />
          </div>
        </div>
      </div>

      {/* 主体内容 */}
      <div className="flex-1 px-8 py-6 max-w-2xl mx-auto w-full space-y-6">

        {/* ⭐ AI 导师评语（最核心） */}
        <section className="rounded-xl border border-[var(--warm-wood)]/10 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <Brain className="w-4 h-4 text-[var(--morning-orange)]" />
            <h3 className="text-sm font-bold text-[var(--warm-wood)]">导师评语</h3>
          </div>
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-[var(--warm-wood)]/50 py-4">
              <Loader2 className="w-4 h-4 animate-spin" />
              AI 正在分析你的实训表现...
            </div>
          ) : (
            <div className="text-sm leading-relaxed text-[var(--warm-wood)]/80 whitespace-pre-wrap">
              {summary || '暂无评估总结'}
            </div>
          )}
        </section>

        {/* 优势与改进 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 优势 */}
          <section className="rounded-xl border border-[var(--mint-green)]/15 bg-[var(--mint-green)]/3 p-5">
            <div className="flex items-center gap-2 mb-3">
              <CheckCircle2 className="w-4 h-4 text-[var(--mint-green)]" />
              <h3 className="text-sm font-bold text-[var(--mint-green)]">表现亮点</h3>
            </div>
            {isLoading ? (
              <div className="space-y-2">
                {[1, 2].map(i => (
                  <div key={i} className="h-4 bg-[var(--mint-green)]/10 rounded animate-pulse" />
                ))}
              </div>
            ) : strengths.length > 0 ? (
              <ul className="space-y-2">
                {strengths.map((s, i) => (
                  <li key={i} className="text-sm text-[var(--warm-wood)]/75 flex items-start gap-2">
                    <span className="text-[var(--mint-green)] mt-0.5 shrink-0">•</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[var(--warm-wood)]/40">暂无亮点</p>
            )}
          </section>

          {/* 改进建议 */}
          <section className="rounded-xl border border-[var(--morning-orange)]/15 bg-[var(--morning-orange)]/3 p-5">
            <div className="flex items-center gap-2 mb-3">
              <Lightbulb className="w-4 h-4 text-[var(--morning-orange)]" />
              <h3 className="text-sm font-bold text-[var(--morning-orange)]">改进方向</h3>
            </div>
            {isLoading ? (
              <div className="space-y-2">
                {[1, 2].map(i => (
                  <div key={i} className="h-4 bg-[var(--morning-orange)]/10 rounded animate-pulse" />
                ))}
              </div>
            ) : improvements.length > 0 ? (
              <ul className="space-y-2">
                {improvements.map((s, i) => (
                  <li key={i} className="text-sm text-[var(--warm-wood)]/75 flex items-start gap-2">
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--morning-orange)] mt-0.5 shrink-0" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[var(--warm-wood)]/40">暂无改进建议</p>
            )}
          </section>
        </div>

        {/* 能力维度评分 */}
        {Object.keys(dimensionScores).length > 0 && (
          <section className="rounded-xl border border-[var(--warm-wood)]/10 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <Star className="w-4 h-4 text-[var(--morning-orange)]" />
              <h3 className="text-sm font-bold text-[var(--warm-wood)]">能力维度分析</h3>
            </div>
            <div className="space-y-3">
              {Object.entries(dimensionScores).map(([dimId, score]) => {
                const dimName = DIMENSION_NAMES[dimId] || dimId;
                return (
                  <div key={dimId} className="flex items-center gap-3">
                    <span className="text-xs text-[var(--warm-wood)]/60 w-20 shrink-0 truncate">
                      {dimName}
                    </span>
                    <div className="flex-1 h-2 bg-[var(--warm-wood)]/8 rounded-full overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-700',
                          score >= 70 ? 'bg-[var(--mint-green)]' :
                          score >= 50 ? 'bg-[var(--morning-orange)]' :
                          'bg-[var(--coral-red)]'
                        )}
                        style={{ width: `${Math.min(100, score)}%` }}
                      />
                    </div>
                    <span className={cn(
                      'text-xs font-medium w-8 text-right',
                      score >= 70 ? 'text-[var(--mint-green)]' :
                      score >= 50 ? 'text-[var(--morning-orange)]' :
                      'text-[var(--coral-red)]'
                    )}>
                      {score}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 规则评分明细（折叠，辅助参考） */}
        {scoringEngine && scoringEngine.scoreRules.length > 0 && (
          <details className="rounded-xl border border-[var(--warm-wood)]/10 bg-white shadow-sm">
            <summary className="px-5 py-3 cursor-pointer flex items-center gap-2 text-sm font-medium text-[var(--warm-wood)]/60 hover:text-[var(--warm-wood)]">
              <BarChart3 className="w-4 h-4" />
              规则评分明细（参考）
              <span className="text-xs text-[var(--warm-wood)]/30 ml-auto">点击展开</span>
            </summary>
            <div className="px-5 pb-4 space-y-1">
              {scoringEngine.scoreRules.map(rule => {
                const isAdd = rule.type === 'add';
                const isTriggered = isAdd
                  ? triggeredAddRules.has(rule.ruleId)
                  : triggeredSubtractRules.has(rule.ruleId);

                return (
                  <div
                    key={rule.ruleId}
                    className={cn(
                      'flex items-center justify-between text-xs px-2 py-1.5 rounded',
                      isTriggered
                        ? isAdd
                          ? 'bg-[var(--mint-green)]/5 text-[var(--mint-green)]'
                          : 'bg-[var(--coral-red)]/5 text-[var(--coral-red)]'
                        : 'text-[var(--warm-wood)]/30'
                    )}
                  >
                    <div className="flex items-center gap-1.5">
                      {isTriggered ? (
                        isAdd ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />
                      ) : (
                        isAdd ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />
                      )}
                      <span>{rule.description}</span>
                    </div>
                    <span className="font-medium">
                      {isAdd ? '+' : ''}{rule.score}
                    </span>
                  </div>
                );
              })}
            </div>
          </details>
        )}
      </div>

      {/* 底部操作按钮 */}
      <div className="px-8 py-6 border-t border-[var(--warm-wood)]/10">
        <div className="max-w-2xl mx-auto flex gap-4">
          <button
            onClick={onRestart}
            className="flex-1 px-6 py-3 rounded-xl bg-[var(--morning-orange)] text-white font-medium hover:bg-[var(--morning-orange)]/90 transition-colors shadow-sm"
          >
            重新开始
          </button>
          <button
            onClick={onExit}
            className="flex-1 px-6 py-3 rounded-xl border border-[var(--warm-wood)]/15 text-[var(--warm-wood)] font-medium hover:bg-[var(--warm-wood)]/5 transition-colors"
          >
            退出实训
          </button>
        </div>
      </div>
    </div>
  );
}

// 能力维度名称映射
const DIMENSION_NAMES: Record<string, string> = {
  practical_operation: '实践操作',
  innovation_design: '创新设计',
  teamwork: '团队协作',
  project_management: '项目管理',
  communication: '沟通表达',
  self_learning: '自主学习',
  problem_solving: '问题解决',
  critical_thinking: '批判思维',
  information_literacy: '信息素养',
  engineering_ethics: '工程伦理',
};

function getGrade(
  score: number,
  thresholds?: { excellent: number; good: number; pass: number }
): 'excellent' | 'good' | 'pass' | 'fail' {
  if (!thresholds) {
    if (score >= 85) return 'excellent';
    if (score >= 75) return 'good';
    if (score >= 60) return 'pass';
    return 'fail';
  }
  if (score >= thresholds.excellent) return 'excellent';
  if (score >= thresholds.good) return 'good';
  if (score >= thresholds.pass) return 'pass';
  return 'fail';
}

// ============================================
// 保留旧组件名兼容
// ============================================
export function PTCScoringDisplay(props: any) {
  return <PTCEvaluationReport {...props} />;
}
