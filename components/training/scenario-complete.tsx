/**
 * 实训完成页面
 * 
 * 显示最终成绩、各任务评估详情、综合建议
 */

'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar } from 'recharts';

interface TaskEvaluation {
  taskId: string;
  isCompleted: boolean;
  score: number;
  feedback: string;
  strengths?: string[];
  improvements?: string[];
  dimensionScores?: Record<string, number>;
}

interface ScenarioCompleteProps {
  scenarioTitle: string;
  scenarioDescription?: string;
  finalScore: number;
  evaluationHistory: TaskEvaluation[];
  sessionId?: string; // 用于跳转到详细报告页面
  onRestart?: () => void;
  onExit?: () => void;
}

export function ScenarioComplete({
  scenarioTitle,
  scenarioDescription,
  finalScore,
  evaluationHistory,
  sessionId,
  onRestart,
  onExit,
}: ScenarioCompleteProps) {
  const router = useRouter();
  const [isVisible, setIsVisible] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'details' | 'advice'>('overview');
  
  useEffect(() => {
    setTimeout(() => setIsVisible(true), 100);
  }, []);
  
  // 根据总分获取等级
  const getGrade = (score: number) => {
    if (score >= 90) return { label: '优秀', color: 'text-green-400', bgColor: 'bg-green-500/20', emoji: '🏆' };
    if (score >= 75) return { label: '良好', color: 'text-blue-400', bgColor: 'bg-blue-500/20', emoji: '🥈' };
    if (score >= 60) return { label: '及格', color: 'text-yellow-400', bgColor: 'bg-yellow-500/20', emoji: '🥉' };
    return { label: '需努力', color: 'text-red-400', bgColor: 'bg-red-500/20', emoji: '💪' };
  };
  
  const grade = getGrade(finalScore);
  
  // 计算各维度平均分
  const dimensionAverages: Record<string, number[]> = {};
  evaluationHistory.forEach(e => {
    if (e.dimensionScores) {
      Object.entries(e.dimensionScores).forEach(([dim, score]) => {
        if (!dimensionAverages[dim]) dimensionAverages[dim] = [];
        dimensionAverages[dim].push(score);
      });
    }
  });
  
  const avgDimensionScores = Object.entries(dimensionAverages).map(([name, scores]) => ({
    name,
    score: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
  }));
  
  // 收集所有优势和改进建议
  const allStrengths = evaluationHistory.flatMap(e => e.strengths || []);
  const allImprovements = evaluationHistory.flatMap(e => e.improvements || []);
  
  // 综合建议（根据分数生成）
  const getOverallAdvice = () => {
    if (finalScore >= 90) {
      return {
        title: '出色的表现！',
        content: '你在这次实训中展现了优秀的专业素养和沟通能力。建议你尝试更复杂的场景，挑战更高难度的任务，进一步提升自己的综合能力。',
        nextSteps: ['挑战更高难度的实训场景', '尝试不同类型的角色扮演', '分享你的经验给其他同学'],
      };
    } else if (finalScore >= 75) {
      return {
        title: '表现良好！',
        content: '你完成了实训的主要目标，展现了一定的专业能力。建议针对薄弱环节进行专项训练，特别是在' + (avgDimensionScores.sort((a, b) => a.score - b.score)[0]?.name || '相关领域') + '方面。',
        nextSteps: ['复盘本次实训的对话记录', '针对薄弱环节进行专项学习', '多做几次类似场景的练习'],
      };
    } else if (finalScore >= 60) {
      return {
        title: '还需努力',
        content: '你完成了基本的实训任务，但还有一些地方需要改进。建议你仔细阅读下面的改进建议，并在下次实训中加以注意。',
        nextSteps: ['重新学习相关知识点', '回顾对话记录，找出问题', '向老师或同学请教'],
      };
    } else {
      return {
        title: '需要重新学习',
        content: '本次实训的成绩不太理想，建议你先复习相关知识点，然后再重新尝试这个实训场景。不要气馁，每一次练习都是进步的机会。',
        nextSteps: ['重新学习课程内容', '观看教学视频', '请教老师获取指导', '重新开始本次实训'],
      };
    }
  };
  
  const advice = getOverallAdvice();
  
  // 图表数据
  const chartData = avgDimensionScores.length > 0 
    ? avgDimensionScores 
    : [{ name: '综合评分', score: finalScore }];
  
  const radarData = avgDimensionScores.map(d => ({
    subject: d.name,
    value: d.score,
    fullMark: 100,
  }));
  
  return (
    <div className="fixed inset-0 z-50 overflow-auto bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      <div 
        className={`max-w-4xl w-full mx-auto px-4 py-8 transition-all duration-500 ${
          isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
        }`}
      >
        {/* 标题 */}
        <div className="text-center mb-8">
          <div className="text-6xl mb-4">{grade.emoji}</div>
          <h1 className="text-3xl font-bold text-white mb-2">实训完成</h1>
          <p className="text-slate-400">{scenarioTitle}</p>
          {scenarioDescription && (
            <p className="text-slate-500 text-sm mt-2 max-w-lg mx-auto">{scenarioDescription}</p>
          )}
        </div>
        
        {/* 总分卡片 */}
        <div className={`${grade.bgColor} backdrop-blur rounded-2xl p-8 mb-6 border border-slate-700`}>
          <div className="text-center">
            <p className="text-slate-400 mb-2">综合成绩</p>
            <div className={`text-6xl font-bold ${grade.color}`}>{finalScore}</div>
            <p className={`text-xl mt-2 ${grade.color}`}>{grade.label}</p>
          </div>
        </div>
        
        {/* 标签页 */}
        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              activeTab === 'overview' 
                ? 'bg-primary text-white' 
                : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
            }`}
          >
            总览
          </button>
          <button
            onClick={() => setActiveTab('details')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              activeTab === 'details' 
                ? 'bg-primary text-white' 
                : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
            }`}
          >
            详细评估
          </button>
          <button
            onClick={() => setActiveTab('advice')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              activeTab === 'advice' 
                ? 'bg-primary text-white' 
                : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
            }`}
          >
            改进建议
          </button>
        </div>
        
        {/* 标签页内容 */}
        <div className="bg-slate-800/80 backdrop-blur rounded-2xl p-6 mb-6 border border-slate-700">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* 能力雷达图 */}
              {avgDimensionScores.length > 1 && (
                <div>
                  <h3 className="text-lg font-semibold text-white mb-4">能力画像</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart data={radarData}>
                        <PolarGrid stroke="#475569" />
                        <PolarAngleAxis dataKey="subject" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                        <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fill: '#94a3b8' }} />
                        <Radar
                          name="能力值"
                          dataKey="value"
                          stroke="#3b82f6"
                          fill="#3b82f6"
                          fillOpacity={0.3}
                        />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
              
              {/* 各阶段成绩 */}
              {evaluationHistory.length > 0 && (
                <div>
                  <h3 className="text-lg font-semibold text-white mb-4">各阶段成绩</h3>
                  <div className="space-y-3">
                    {evaluationHistory.map((evaluation, idx) => (
                      <div key={evaluation.taskId} className="flex items-center justify-between p-3 bg-slate-700/50 rounded-lg">
                        <div className="flex items-center gap-3">
                          <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                            evaluation.isCompleted ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'
                          }`}>
                            {evaluation.isCompleted ? '✓' : '✗'}
                          </span>
                          <div>
                            <span className="text-slate-300">阶段 {idx + 1}</span>
                            {evaluation.score < 60 && (
                              <span className="ml-2 text-xs text-red-400">需要改进</span>
                            )}
                          </div>
                        </div>
                        <span className={`font-bold ${
                          evaluation.score >= 80 ? 'text-green-400' :
                          evaluation.score >= 60 ? 'text-yellow-400' : 'text-red-400'
                        }`}>
                          {evaluation.score}分
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          
          {activeTab === 'details' && (
            <div className="space-y-6">
              {/* 维度得分柱状图 */}
              {avgDimensionScores.length > 0 && (
                <div>
                  <h3 className="text-lg font-semibold text-white mb-4">各维度得分</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#475569" />
                        <XAxis type="number" domain={[0, 100]} tick={{ fill: '#94a3b8' }} />
                        <YAxis type="category" dataKey="name" tick={{ fill: '#94a3b8', fontSize: 12 }} width={80} />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: '8px' }}
                          labelStyle={{ color: '#fff' }}
                        />
                        <Bar dataKey="score" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
              
              {/* 各阶段详细评估 */}
              {evaluationHistory.map((evaluation, idx) => (
                <div key={evaluation.taskId} className="p-4 bg-slate-700/30 rounded-xl">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-semibold text-white">阶段 {idx + 1}</h4>
                    <span className={`font-bold ${
                      evaluation.score >= 80 ? 'text-green-400' :
                      evaluation.score >= 60 ? 'text-yellow-400' : 'text-red-400'
                    }`}>
                      {evaluation.score}分
                    </span>
                  </div>
                  
                  {evaluation.feedback && (
                    <p className="text-slate-300 text-sm mb-3">{evaluation.feedback}</p>
                  )}
                  
                  {evaluation.strengths && evaluation.strengths.length > 0 && (
                    <div className="mb-2">
                      <span className="text-green-400 text-xs font-semibold">优势：</span>
                      <ul className="text-slate-400 text-sm mt-1">
                        {evaluation.strengths.map((s, i) => (
                          <li key={i} className="ml-2">• {s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  
                  {evaluation.improvements && evaluation.improvements.length > 0 && (
                    <div>
                      <span className="text-yellow-400 text-xs font-semibold">改进：</span>
                      <ul className="text-slate-400 text-sm mt-1">
                        {evaluation.improvements.map((im, i) => (
                          <li key={i} className="ml-2">• {im}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          
          {activeTab === 'advice' && (
            <div className="space-y-6">
              {/* 综合建议 */}
              <div className="p-4 bg-slate-700/30 rounded-xl">
                <h3 className="text-lg font-semibold text-white mb-2">{advice.title}</h3>
                <p className="text-slate-300">{advice.content}</p>
              </div>
              
              {/* 下一步行动 */}
              <div>
                <h3 className="text-lg font-semibold text-white mb-3">建议下一步</h3>
                <ul className="space-y-2">
                  {advice.nextSteps.map((step, idx) => (
                    <li key={idx} className="flex items-center gap-2 text-slate-300">
                      <span className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-sm font-bold">
                        {idx + 1}
                      </span>
                      {step}
                    </li>
                  ))}
                </ul>
              </div>
              
              {/* 所有优势 */}
              {allStrengths.length > 0 && (
                <div>
                  <h3 className="text-lg font-semibold text-green-400 mb-3">✅ 你的优势</h3>
                  <div className="flex flex-wrap gap-2">
                    {allStrengths.slice(0, 10).map((s, idx) => (
                      <span key={idx} className="px-3 py-1 bg-green-500/10 text-green-400 rounded-full text-sm">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              
              {/* 所有改进建议 */}
              {allImprovements.length > 0 && (
                <div>
                  <h3 className="text-lg font-semibold text-yellow-400 mb-3">💡 改进建议</h3>
                  <div className="flex flex-wrap gap-2">
                    {allImprovements.slice(0, 10).map((im, idx) => (
                      <span key={idx} className="px-3 py-1 bg-yellow-500/10 text-yellow-400 rounded-full text-sm">
                        {im}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        
        {/* 操作按钮 */}
        <div className="flex gap-4">
          <button
            onClick={onExit}
            className="flex-1 px-6 py-4 rounded-xl bg-slate-700 text-slate-300 hover:bg-slate-600 transition-colors font-semibold"
          >
            退出实训
          </button>
          {sessionId && (
            <button
              onClick={() => router.push(`/student/evaluation/${sessionId}`)}
              className="flex-1 px-6 py-4 rounded-xl bg-gradient-to-r from-blue-500 to-purple-500 text-white hover:opacity-90 transition-opacity font-semibold flex items-center justify-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              查看详细报告
            </button>
          )}
          {onRestart && (
            <button
              onClick={onRestart}
              className="flex-1 px-6 py-4 rounded-xl bg-primary text-white hover:bg-primary/90 transition-colors font-semibold"
            >
              重新开始
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
