/**
 * 任务评估反馈组件
 * 
 * 显示 AI 对学生任务完成情况的评估结果
 */

'use client';

import { useState, useEffect } from 'react';

interface EvaluationFeedbackProps {
  evaluation: {
    taskId: string;
    isCompleted: boolean;
    score: number;
    feedback: string;
    strengths?: string[];
    improvements?: string[];
    dimensionScores?: Record<string, number>;
  };
  onClose: () => void;
  onNextTask?: () => void;
  isLastTask?: boolean;
}

export function EvaluationFeedback({
  evaluation,
  onClose,
  onNextTask,
  isLastTask = false,
}: EvaluationFeedbackProps) {
  const [isVisible, setIsVisible] = useState(false);
  
  useEffect(() => {
    // 延迟显示动画
    setTimeout(() => setIsVisible(true), 100);
  }, []);
  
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
  
  // 根据分数获取等级
  const getGrade = (score: number) => {
    if (score >= 90) return { label: '优秀', color: 'text-green-400', emoji: '🎉' };
    if (score >= 75) return { label: '良好', color: 'text-blue-400', emoji: '👍' };
    if (score >= 60) return { label: '及格', color: 'text-yellow-400', emoji: '✅' };
    return { label: '需改进', color: 'text-red-400', emoji: '💪' };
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
        className={`bg-slate-800 rounded-2xl p-6 max-w-lg w-full mx-4 shadow-2xl border border-slate-700 transition-transform duration-300 ${
          isVisible ? 'scale-100' : 'scale-95'
        }`}
        onClick={e => e.stopPropagation()}
      >
        {/* 标题 */}
        <div className="text-center mb-6">
          <div className="text-4xl mb-2">{evaluation.isCompleted ? grade.emoji : '⚠️'}</div>
          <h2 className={`text-2xl font-bold ${evaluation.isCompleted ? grade.color : 'text-red-400'}`}>
            {evaluation.isCompleted ? `任务完成 - ${grade.label}` : '任务未完成'}
          </h2>
          <p className="text-slate-400 mt-1">
            {evaluation.isCompleted ? '恭喜你完成了这个阶段！' : '需要继续努力哦～'}
          </p>
        </div>
        
        {/* 分数 */}
        <div className="bg-slate-700/50 rounded-xl p-4 mb-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-slate-300">综合得分</span>
            <span className={`text-3xl font-bold ${grade.color}`}>{evaluation.score}</span>
          </div>
          
          {/* 维度分数 */}
          {evaluation.dimensionScores && Object.keys(evaluation.dimensionScores).length > 0 && (
            <div className="space-y-2 mt-4">
              {Object.entries(evaluation.dimensionScores).map(([dimension, score]) => (
                <div key={dimension} className="flex items-center gap-2">
                  <span className="text-sm text-slate-400 w-24">{dimension}</span>
                  <div className="flex-1 h-2 bg-slate-600 rounded-full overflow-hidden">
                    <div 
                      className={`h-full rounded-full ${
                        score >= 80 ? 'bg-green-500' :
                        score >= 60 ? 'bg-yellow-500' : 'bg-red-500'
                      }`}
                      style={{ width: `${score}%` }}
                    />
                  </div>
                  <span className="text-sm text-slate-300 w-10 text-right">{score}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        
        {/* 反馈 */}
        <div className="bg-slate-700/30 rounded-xl p-4 mb-4">
          <p className="text-slate-200 text-sm leading-relaxed">{evaluation.feedback}</p>
        </div>
        
        {/* 优势 */}
        {evaluation.strengths && evaluation.strengths.length > 0 && (
          <div className="mb-4">
            <h3 className="text-green-400 text-sm font-semibold mb-2">✅ 你的优势</h3>
            <ul className="space-y-1">
              {evaluation.strengths.map((item, idx) => (
                <li key={idx} className="text-slate-300 text-sm flex items-start gap-2">
                  <span className="text-green-400">•</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}
        
        {/* 改进建议 */}
        {evaluation.improvements && evaluation.improvements.length > 0 && (
          <div className="mb-6">
            <h3 className="text-yellow-400 text-sm font-semibold mb-2">💡 改进建议</h3>
            <ul className="space-y-1">
              {evaluation.improvements.map((item, idx) => (
                <li key={idx} className="text-slate-300 text-sm flex items-start gap-2">
                  <span className="text-yellow-400">•</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}
        
        {/* 操作按钮 */}
        <div className="flex gap-3">
          <button
            onClick={handleClose}
            className="flex-1 px-4 py-3 rounded-xl bg-slate-700 text-slate-300 hover:bg-slate-600 transition-colors"
          >
            关闭
          </button>
          {evaluation.isCompleted && !isLastTask && (
            <button
              onClick={handleNext}
              className="flex-1 px-4 py-3 rounded-xl bg-primary text-white hover:bg-primary/90 transition-colors font-semibold"
            >
              进入下一阶段 →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
