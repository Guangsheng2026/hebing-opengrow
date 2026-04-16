'use client';

/**
 * 评估报告展示页面
 * 
 * 展示内容：
 * 1. 总分和等级 - 直观展示学习成果
 * 2. 雷达图 - 4个维度的能力分布
 * 3. 知识点分析 - 掌握/薄弱/遗漏
 * 4. 学习建议 - 针对性的改进方案
 * 5. 对话回顾 - 关键对话片段
 */

import { useState, useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Award,
  Target,
  BookOpen,
  MessageSquare,
  Lightbulb,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  Home,
  RefreshCw,
  Loader2,
  Star,
  Zap,
  Clock,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import RadarChart from '@/components/charts/radar-chart';

interface KnowledgePoint {
  name: string;
  status: 'mastered' | 'partial' | 'weak' | 'not_addressed';
  evidence: string[];
  improvement: string;
}

interface LearningSuggestion {
  topic: string;
  priority: 'high' | 'medium' | 'low';
  reason: string;
  resources: string[];
}

interface DimensionScore {
  score: number;
  weight: number;
  description: string;
}

interface EvaluationReport {
  sessionId: string;
  scenarioId: string;
  scenarioTitle: string;
  generatedAt: string;
  overallScore: number;
  grade: 'A' | 'B' | 'C' | 'D';
  dimensionScores: {
    knowledgeMastery: DimensionScore;
    problemAnalysis: DimensionScore;
    solutionQuality: DimensionScore;
    communication: DimensionScore;
  };
  knowledgeAnalysis: {
    mastered: KnowledgePoint[];
    weakPoints: KnowledgePoint[];
    missedPoints: KnowledgePoint[];
  };
  learningGuidance: {
    strengths: string[];
    weaknesses: string[];
    suggestions: LearningSuggestion[];
    followUpTopics: string[];
  };
  dialogueSummary: {
    totalExchanges: number;
    studentExchanges: number;
    avgResponseLength: number;
    professionalTermsUsed: number;
  };
}

export default function EvaluationReportPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = use(params);
  const router = useRouter();
  const [report, setReport] = useState<EvaluationReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'knowledge' | 'suggestions'>('overview');

  useEffect(() => {
    fetchReport();
  }, [sessionId]);

  const fetchReport = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/training/reports/${sessionId}?autoGenerate=true`
      );
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || '获取报告失败');
      }

      setReport(data.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取报告失败');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-amber-50 to-orange-50 dark:from-gray-900 dark:to-gray-800">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-orange-500 mx-auto mb-4" />
          <p className="text-gray-600 dark:text-gray-400">正在生成评估报告...</p>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-amber-50 to-orange-50 dark:from-gray-900 dark:to-gray-800">
        <div className="text-center max-w-md mx-auto px-4">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
            获取报告失败
          </h2>
          <p className="text-gray-600 dark:text-gray-400 mb-6">{error}</p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => router.back()}
              className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              返回
            </button>
            <button
              onClick={fetchReport}
              className="px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              重试
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 计算雷达图数据
  const radarData = [
    {
      subject: '专业知识',
      score: report.dimensionScores.knowledgeMastery.score,
      fullMark: 100,
    },
    {
      subject: '问题分析',
      score: report.dimensionScores.problemAnalysis.score,
      fullMark: 100,
    },
    {
      subject: '方案质量',
      score: report.dimensionScores.solutionQuality.score,
      fullMark: 100,
    },
    {
      subject: '沟通表达',
      score: report.dimensionScores.communication.score,
      fullMark: 100,
    },
  ];

  // 等级颜色
  const gradeColors: Record<string, { bg: string; text: string; label: string }> = {
    A: { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-600 dark:text-green-400', label: '优秀' },
    B: { bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-600 dark:text-blue-400', label: '良好' },
    C: { bg: 'bg-yellow-100 dark:bg-yellow-900/30', text: 'text-yellow-600 dark:text-yellow-400', label: '合格' },
    D: { bg: 'bg-red-100 dark:bg-red-900/30', text: 'text-red-600 dark:text-red-400', label: '需努力' },
  };

  const gradeStyle = gradeColors[report.grade] || gradeColors.D;

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50 to-orange-50 dark:from-gray-900 dark:to-gray-800">
      {/* 头部 */}
      <header className="sticky top-0 z-10 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border-b border-gray-200 dark:border-gray-800">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <button
            onClick={() => router.push('/student/training')}
            className="flex items-center gap-2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-5 h-5" />
            返回
          </button>
          <h1 className="font-semibold text-gray-900 dark:text-white">学习报告</h1>
          <button
            onClick={() => router.push('/student')}
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg"
          >
            <Home className="w-5 h-5 text-gray-600 dark:text-gray-400" />
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6">
        {/* 场景标题 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-8"
        >
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
            {report.scenarioTitle}
          </h2>
          <p className="text-gray-500 dark:text-gray-400">专业能力评估报告</p>
        </motion.div>

        {/* 总分卡片 */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.1 }}
          className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 mb-6"
        >
          <div className="flex flex-col md:flex-row items-center gap-6">
            {/* 分数圆环 */}
            <div className="relative">
              <div className="w-32 h-32 rounded-full border-8 border-orange-200 dark:border-orange-800 flex items-center justify-center">
                <span className="text-4xl font-bold text-orange-600 dark:text-orange-400">
                  {report.overallScore}
                </span>
              </div>
              <div
                className={cn(
                  'absolute -bottom-1 -right-1 px-3 py-1 rounded-full text-sm font-medium',
                  gradeStyle.bg,
                  gradeStyle.text
                )}
              >
                {report.grade}级
              </div>
            </div>

            {/* 等级说明 */}
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-3">
                <Award className="w-6 h-6 text-orange-500" />
                <span className="text-lg font-semibold text-gray-900 dark:text-white">
                  {gradeStyle.label}
                </span>
              </div>
              <p className="text-gray-600 dark:text-gray-400 text-sm leading-relaxed">
                {report.overallScore >= 85
                  ? '你已经扎实掌握了本场景的核心专业知识，能够准确分析问题并提出有效的解决方案。继续挑战更高难度！'
                  : report.overallScore >= 70
                  ? '你对本场景的专业知识有较好的理解，但仍有一些领域需要加强。建议按照学习建议继续提升。'
                  : report.overallScore >= 60
                  ? '你基本了解了本场景的专业知识，但分析和解决问题的能力还需要提升。建议重点学习薄弱知识点。'
                  : '你在本场景的专业知识上还存在较大欠缺，需要系统学习相关知识后再进行实训。'}
              </p>
            </div>

            {/* 学习统计 */}
            <div className="flex gap-4 text-sm text-gray-500 dark:text-gray-400">
              <div className="flex items-center gap-1">
                <MessageSquare className="w-4 h-4" />
                <span>{report.dialogueSummary.studentExchanges} 次发言</span>
              </div>
              <div className="flex items-center gap-1">
                <Clock className="w-4 h-4" />
                <span>{new Date(report.generatedAt).toLocaleDateString()}</span>
              </div>
            </div>
          </div>
        </motion.div>

        {/* 标签切换 */}
        <div className="flex gap-2 mb-6">
          {[
            { key: 'overview', label: '能力概览', icon: Target },
            { key: 'knowledge', label: '知识点分析', icon: BookOpen },
            { key: 'suggestions', label: '学习建议', icon: Lightbulb },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={cn(
                'flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors',
                activeTab === tab.key
                  ? 'bg-orange-500 text-white'
                  : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
              )}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* 能力概览 */}
        {activeTab === 'overview' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-6"
          >
            {/* 雷达图 */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                能力雷达图
              </h3>
              <div className="max-w-md mx-auto">
                <RadarChart data={radarData} />
              </div>
            </div>

            {/* 维度详情 */}
            <div className="grid grid-cols-2 gap-4">
              {[
                {
                  name: '专业知识',
                  score: report.dimensionScores.knowledgeMastery.score,
                  desc: report.dimensionScores.knowledgeMastery.description,
                  icon: BookOpen,
                  color: 'orange',
                },
                {
                  name: '问题分析',
                  score: report.dimensionScores.problemAnalysis.score,
                  desc: report.dimensionScores.problemAnalysis.description,
                  icon: Target,
                  color: 'blue',
                },
                {
                  name: '方案质量',
                  score: report.dimensionScores.solutionQuality.score,
                  desc: report.dimensionScores.solutionQuality.description,
                  icon: Zap,
                  color: 'green',
                },
                {
                  name: '沟通表达',
                  score: report.dimensionScores.communication.score,
                  desc: report.dimensionScores.communication.description,
                  icon: MessageSquare,
                  color: 'purple',
                },
              ].map((dim, i) => (
                <motion.div
                  key={dim.name}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 * i }}
                  className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow"
                >
                  <div className="flex items-center gap-3 mb-2">
                    <div
                      className={cn(
                        'p-2 rounded-lg',
                        dim.color === 'orange' && 'bg-orange-100 dark:bg-orange-900/30 text-orange-600',
                        dim.color === 'blue' && 'bg-blue-100 dark:bg-blue-900/30 text-blue-600',
                        dim.color === 'green' && 'bg-green-100 dark:bg-green-900/30 text-green-600',
                        dim.color === 'purple' && 'bg-purple-100 dark:bg-purple-900/30 text-purple-600'
                      )}
                    >
                      <dim.icon className="w-4 h-4" />
                    </div>
                    <span className="font-medium text-gray-900 dark:text-white">{dim.name}</span>
                  </div>
                  <div className="flex items-end gap-2">
                    <span className="text-2xl font-bold text-gray-900 dark:text-white">
                      {dim.score}
                    </span>
                    <span className="text-sm text-gray-500 mb-1">/100</span>
                  </div>
                  <div className="mt-2 h-2 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-1000',
                        dim.color === 'orange' && 'bg-orange-500',
                        dim.color === 'blue' && 'bg-blue-500',
                        dim.color === 'green' && 'bg-green-500',
                        dim.color === 'purple' && 'bg-purple-500'
                      )}
                      style={{ width: `${dim.score}%` }}
                    />
                  </div>
                </motion.div>
              ))}
            </div>

            {/* 优势 */}
            {report.learningGuidance.strengths.length > 0 && (
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                  <Star className="w-5 h-5 text-yellow-500" />
                  你的优势
                </h3>
                <div className="space-y-2">
                  {report.learningGuidance.strengths.map((strength, i) => (
                    <div key={i} className="flex items-start gap-3">
                      <CheckCircle2 className="w-5 h-5 text-green-500 mt-0.5 flex-shrink-0" />
                      <span className="text-gray-700 dark:text-gray-300">{strength}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* 知识点分析 */}
        {activeTab === 'knowledge' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-6"
          >
            {/* 已掌握 */}
            {report.knowledgeAnalysis.mastered.length > 0 && (
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-green-500" />
                  已掌握的知识点
                </h3>
                <div className="grid gap-3">
                  {report.knowledgeAnalysis.mastered.map((kp, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg"
                    >
                      <div className="flex-1">
                        <span className="font-medium text-green-800 dark:text-green-300">
                          {kp.name}
                        </span>
                        {kp.evidence.length > 0 && (
                          <p className="text-sm text-green-600 dark:text-green-400 mt-1">
                            证据: {kp.evidence[0]}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 薄弱点 */}
            {report.knowledgeAnalysis.weakPoints.length > 0 && (
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 text-orange-500" />
                  薄弱知识点
                </h3>
                <div className="grid gap-3">
                  {report.knowledgeAnalysis.weakPoints.map((kp, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 p-3 bg-orange-50 dark:bg-orange-900/20 rounded-lg"
                    >
                      <div className="flex-1">
                        <span className="font-medium text-orange-800 dark:text-orange-300">
                          {kp.name}
                        </span>
                        {kp.improvement && (
                          <p className="text-sm text-orange-600 dark:text-orange-400 mt-1">
                            建议: {kp.improvement}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 未涉及 */}
            {report.knowledgeAnalysis.missedPoints.length > 0 && (
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-blue-500" />
                  未涉及的知识点
                </h3>
                <div className="grid gap-3">
                  {report.knowledgeAnalysis.missedPoints.map((kp, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg"
                    >
                      <div className="flex-1">
                        <span className="font-medium text-blue-800 dark:text-blue-300">
                          {kp.name}
                        </span>
                        {kp.improvement && (
                          <p className="text-sm text-blue-600 dark:text-blue-400 mt-1">
                            建议: {kp.improvement}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 无数据分析 */}
            {report.knowledgeAnalysis.mastered.length === 0 &&
              report.knowledgeAnalysis.weakPoints.length === 0 &&
              report.knowledgeAnalysis.missedPoints.length === 0 && (
                <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-8 text-center">
                  <BookOpen className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                  <p className="text-gray-500 dark:text-gray-400">
                    对话数据不足，暂无法进行知识点分析
                  </p>
                </div>
              )}
          </motion.div>
        )}

        {/* 学习建议 */}
        {activeTab === 'suggestions' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-6"
          >
            {/* 需要改进 */}
            {report.learningGuidance.weaknesses.length > 0 && (
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                  需要改进的地方
                </h3>
                <div className="space-y-2">
                  {report.learningGuidance.weaknesses.map((weakness, i) => (
                    <div key={i} className="flex items-start gap-3">
                      <AlertCircle className="w-5 h-5 text-orange-500 mt-0.5 flex-shrink-0" />
                      <span className="text-gray-700 dark:text-gray-300">{weakness}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 学习建议 */}
            {report.learningGuidance.suggestions.length > 0 && (
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                  <Lightbulb className="w-5 h-5 text-yellow-500" />
                  学习建议
                </h3>
                <div className="space-y-4">
                  {report.learningGuidance.suggestions.map((suggestion, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg"
                    >
                      <div
                        className={cn(
                          'px-2 py-1 rounded text-xs font-medium',
                          suggestion.priority === 'high' && 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400',
                          suggestion.priority === 'medium' && 'bg-yellow-100 text-yellow-600 dark:bg-yellow-900/30 dark:text-yellow-400',
                          suggestion.priority === 'low' && 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'
                        )}
                      >
                        {suggestion.priority === 'high' ? '高优' : suggestion.priority === 'medium' ? '中优' : '建议'}
                      </div>
                      <div className="flex-1">
                        <span className="font-medium text-gray-900 dark:text-white">
                          {suggestion.topic}
                        </span>
                        <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                          {suggestion.reason}
                        </p>
                        {suggestion.resources.length > 0 && (
                          <p className="text-xs text-gray-500 dark:text-gray-500 mt-2">
                            推荐: {suggestion.resources.join(', ')}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 后续学习主题 */}
            {report.learningGuidance.followUpTopics.length > 0 && (
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                  后续学习主题
                </h3>
                <div className="flex flex-wrap gap-2">
                  {report.learningGuidance.followUpTopics.map((topic, i) => (
                    <span
                      key={i}
                      className="px-3 py-1 bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 rounded-full text-sm"
                    >
                      {topic}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* 无建议 */}
            {report.learningGuidance.suggestions.length === 0 &&
              report.learningGuidance.followUpTopics.length === 0 && (
                <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-8 text-center">
                  <Lightbulb className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                  <p className="text-gray-500 dark:text-gray-400">
                    继续保持当前的学习状态
                  </p>
                </div>
              )}
          </motion.div>
        )}

        {/* 底部操作 */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="mt-8 flex gap-4 justify-center"
        >
          <button
            onClick={() => router.push('/student/training')}
            className="px-6 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
          >
            返回实训广场
          </button>
          <button
            onClick={() => router.push(`/student/training?sceneId=${report.scenarioId}`)}
            className="px-6 py-3 bg-orange-500 text-white rounded-xl font-medium hover:bg-orange-600 flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            再次练习
          </button>
        </motion.div>
      </main>
    </div>
  );
}
