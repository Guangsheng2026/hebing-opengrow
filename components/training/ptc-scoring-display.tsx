'use client';

import { cn } from '@/lib/utils';
import type { PTC_ScoringEngine, PTC_ScoringDef } from '@/lib/training/ptc/ptc-types';
import {
  Award,
  TrendingUp,
  TrendingDown,
  Star,
  BarChart3,
} from 'lucide-react';

/**
 * PTC 判分引擎组件
 *
 * 展示实时评分状态：
 * - 总分和等级
 * - 得分/扣分明细
 * - 能力维度评分
 */

interface PTCScoringDisplayProps {
  /** 判分引擎 */
  scoringEngine?: PTC_ScoringEngine;
  /** 考核标准 */
  scoringDef?: PTC_ScoringDef;
  /** 当前总分 */
  currentScore: number;
  /** 已触发的得分规则 ID 集合 */
  triggeredAddRules?: Set<string>;
  /** 已触发的扣分规则 ID 集合 */
  triggeredSubtractRules?: Set<string>;
  /** 能力维度得分 */
  dimensionScores?: Record<string, number>;
  /** 样式 */
  className?: string;
}

export function PTCScoringDisplay({
  scoringEngine,
  scoringDef,
  currentScore,
  triggeredAddRules = new Set(),
  triggeredSubtractRules = new Set(),
  dimensionScores = {},
  className,
}: PTCScoringDisplayProps) {
  const passingScore = scoringEngine?.passingScore || scoringDef?.totalPassingScore || 60;
  const isPassed = currentScore >= passingScore;
  const grade = getGrade(currentScore, scoringDef?.gradeThresholds);

  return (
    <div className={cn('space-y-3', className)}>
      {/* 总分和等级 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Award className="w-5 h-5 text-[var(--morning-orange)]" />
          <span className="text-sm font-medium text-[var(--warm-wood)]">评分</span>
        </div>
        <div className="flex items-center gap-2">
          <span className={cn(
            'text-2xl font-bold',
            isPassed ? 'text-[var(--mint-green)]' : 'text-[var(--warm-wood)]'
          )}>
            {currentScore}
          </span>
          <span className="text-sm text-[var(--warm-wood)]/60">/100</span>
          <span className={cn(
            'text-xs px-2 py-0.5 rounded-full font-medium',
            grade === 'excellent' && 'bg-[var(--mint-green)]/10 text-[var(--mint-green)]',
            grade === 'good' && 'bg-[var(--sky-blue)]/10 text-[var(--sky-blue)]',
            grade === 'pass' && 'bg-[var(--morning-orange)]/10 text-[var(--morning-orange)]',
            grade === 'fail' && 'bg-[var(--coral-red)]/10 text-[var(--coral-red)]',
          )}>
            {grade === 'excellent' ? '优秀' : grade === 'good' ? '良好' : grade === 'pass' ? '及格' : '不及格'}
          </span>
        </div>
      </div>

      {/* 及格线标记 */}
      <div className="relative h-3 bg-[var(--warm-wood)]/10 rounded-full overflow-hidden">
        <div
          className={cn(
            'h-full rounded-full transition-all',
            isPassed ? 'bg-[var(--mint-green)]' : 'bg-[var(--morning-orange)]'
          )}
          style={{ width: `${Math.min(100, currentScore)}%` }}
        />
        {/* 及格线标记 */}
        <div
          className="absolute top-0 h-full w-0.5 bg-[var(--warm-wood)]/40"
          style={{ left: `${passingScore}%` }}
        />
      </div>

      {/* 得分明细 */}
      {scoringEngine && (
        <div className="space-y-1">
          <div className="flex items-center gap-1 text-xs text-[var(--warm-wood)]/60">
            <BarChart3 className="w-3 h-3" />
            <span>评分明细</span>
          </div>
          {scoringEngine.scoreRules.map(rule => {
            const isAdd = rule.type === 'add';
            const isTriggered = isAdd
              ? triggeredAddRules.has(rule.ruleId)
              : triggeredSubtractRules.has(rule.ruleId);

            return (
              <div
                key={rule.ruleId}
                className={cn(
                  'flex items-center justify-between text-xs px-2 py-1 rounded',
                  isTriggered
                    ? isAdd
                      ? 'bg-[var(--mint-green)]/5 text-[var(--mint-green)]'
                      : 'bg-[var(--coral-red)]/5 text-[var(--coral-red)]'
                    : 'text-[var(--warm-wood)]/40'
                )}
              >
                <div className="flex items-center gap-1">
                  {isAdd ? (
                    <TrendingUp className="w-3 h-3" />
                  ) : (
                    <TrendingDown className="w-3 h-3" />
                  )}
                  <span>{rule.description}</span>
                </div>
                <span className={cn(
                  'font-medium',
                  isAdd ? '+10' : '-20'
                )}>
                  {isAdd ? '+' : ''}{rule.score}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* 能力维度评分 */}
      {scoringDef && Object.keys(dimensionScores).length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center gap-1 text-xs text-[var(--warm-wood)]/60">
            <Star className="w-3 h-3" />
            <span>能力维度</span>
          </div>
          {scoringDef.capabilityDimensions.map(dim => {
            const score = dimensionScores[dim.dimensionId] || 0;
            return (
              <div key={dim.dimensionId} className="flex items-center gap-2 text-xs">
                <span className="text-[var(--warm-wood)]/70 w-20 truncate">
                  {dim.dimensionName}
                </span>
                <div className="flex-1 h-1.5 bg-[var(--warm-wood)]/10 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      score >= dim.passingScore
                        ? 'bg-[var(--mint-green)]'
                        : 'bg-[var(--morning-orange)]'
                    )}
                    style={{ width: `${Math.min(100, score)}%` }}
                  />
                </div>
                <span className={cn(
                  'w-8 text-right',
                  score >= dim.passingScore ? 'text-[var(--mint-green)]' : 'text-[var(--warm-wood)]/60'
                )}>
                  {score}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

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
