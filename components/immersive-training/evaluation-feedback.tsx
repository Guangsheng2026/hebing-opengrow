'use client';

import { motion } from 'motion/react';
import { 
  CheckCircle2, 
  AlertCircle, 
  Lightbulb, 
  Target, 
  TrendingUp,
  BookOpen,
  MessageSquare,
  Brain,
  Sparkles,
  ArrowRight,
  RotateCcw
} from 'lucide-react';

interface EvaluationFeedbackProps {
  /** 评估报告数据 */
  report: {
    /** 综合评分 */
    overallScore: number;
    /** 评估时间 */
    evaluatedAt: string;
    /** 评估维度 */
    dimensions: {
      /** 专业知识掌握 (0-100) */
      knowledge: {
        score: number;
        isAccurate: boolean;
        misconceptions: string[];
        correctPoints: string[];
      };
      /** 问题分析能力 (0-100) */
      analysis: {
        score: number;
        approach: string;
        depth: string;
      };
      /** 解决方案质量 (0-100) */
      solution: {
        score: number;
        quality: string;
        effectiveness: string;
      };
      /** 沟通表达能力 (0-100) */
      communication: {
        score: number;
        clarity: number;
        structure: number;
      };
    };
    /** 行为类型 */
    behavior?: {
      type: string;
      description: string;
    };
    /** 优点列表 */
    strengths: string[];
    /** 改进建议 */
    improvements: string[];
    /** 知识掌握详情 */
    knowledgeDetails?: {
      masteredTopics: string[];
      weakTopics: string[];
      recommendations: string[];
    };
  };
  /** 是否显示 */
  visible: boolean;
  /** 关闭回调 */
  onClose?: () => void;
  /** 重新开始回调 */
  onRestart?: () => void;
  /** 继续学习回调 */
  onContinue?: () => void;
}

/**
 * 评估反馈组件
 * 
 * 根据专业能力评估结果，为学生提供清晰的反馈和指导建议
 * 
 * 评估维度：
 * - 专业知识掌握 (30%)
 * - 问题分析能力 (25%)
 * - 解决方案质量 (25%)
 * - 沟通表达能力 (20%)
 */
export function EvaluationFeedback({
  report,
  visible,
  onClose,
  onRestart,
  onContinue,
}: EvaluationFeedbackProps) {
  if (!visible) return null;

  // 计算等级
  const getGrade = (score: number) => {
    if (score >= 90) return { label: '优秀', color: 'text-green-600', bg: 'bg-green-100' };
    if (score >= 75) return { label: '良好', color: 'text-blue-600', bg: 'bg-blue-100' };
    if (score >= 60) return { label: '及格', color: 'text-yellow-600', bg: 'bg-yellow-100' };
    return { label: '需提升', color: 'text-red-600', bg: 'bg-red-100' };
  };

  const overallGrade = getGrade(report.overallScore);

  // 维度配置
  const dimensionConfig = [
    {
      key: 'knowledge',
      label: '专业知识',
      icon: BookOpen,
      weight: 30,
      color: 'from-blue-500 to-cyan-500',
      bgColor: 'bg-blue-50 border-blue-200',
    },
    {
      key: 'analysis',
      label: '问题分析',
      icon: Brain,
      weight: 25,
      color: 'from-purple-500 to-pink-500',
      bgColor: 'bg-purple-50 border-purple-200',
    },
    {
      key: 'solution',
      label: '解决方案',
      icon: Lightbulb,
      weight: 25,
      color: 'from-orange-500 to-amber-500',
      bgColor: 'bg-orange-50 border-orange-200',
    },
    {
      key: 'communication',
      label: '沟通表达',
      icon: MessageSquare,
      weight: 20,
      color: 'from-green-500 to-emerald-500',
      bgColor: 'bg-green-50 border-green-200',
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl shadow-2xl"
      >
        {/* 头部 */}
        <div className="relative p-6 pb-0">
          <div className="text-center">
            <div className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full ${overallGrade.bg} ${overallGrade.color} text-sm font-medium mb-3`}>
              <Sparkles className="w-4 h-4" />
              {overallGrade.label}
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-1">实训评估报告</h2>
            <p className="text-sm text-gray-500">
              评估时间：{new Date(report.evaluatedAt).toLocaleString('zh-CN')}
            </p>
          </div>
        </div>

        {/* 综合评分 */}
        <div className="px-6 py-4">
          <div className="flex items-center justify-center gap-8">
            <div className="relative">
              <svg className="w-32 h-32 transform -rotate-90">
                <circle
                  cx="64"
                  cy="64"
                  r="56"
                  strokeWidth="12"
                  stroke="currentColor"
                  className="text-gray-200"
                  fill="none"
                />
                <circle
                  cx="64"
                  cy="64"
                  r="56"
                  strokeWidth="12"
                  stroke="currentColor"
                  className="text-orange-500"
                  fill="none"
                  strokeDasharray={`${(report.overallScore / 100) * 352} 352`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-4xl font-bold text-gray-900">{report.overallScore}</span>
                <span className="text-sm text-gray-500">综合评分</span>
              </div>
            </div>
          </div>
        </div>

        {/* 维度评分 */}
        <div className="px-6 py-4 border-t border-gray-100">
          <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
            <Target className="w-5 h-5 text-orange-500" />
            能力维度分析
          </h3>
          <div className="grid grid-cols-2 gap-3">
            {dimensionConfig.map((dim) => {
              const dimData = report.dimensions[dim.key as keyof typeof report.dimensions];
              const dimScore = typeof dimData === 'object' && 'score' in dimData ? dimData.score : 0;
              const Grade = getGrade(dimScore);
              
              return (
                <div
                  key={dim.key}
                  className={`p-4 rounded-xl border ${dim.bgColor}`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${dim.color} flex items-center justify-center`}>
                        <dim.icon className="w-4 h-4 text-white" />
                      </div>
                      <span className="font-medium text-gray-900">{dim.label}</span>
                    </div>
                    <span className={`text-lg font-bold ${Grade.color}`}>{dimScore}</span>
                  </div>
                  <div className="text-xs text-gray-500">
                    权重 {dim.weight}%
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 知识详情 */}
        {report.knowledgeDetails && (
          <div className="px-6 py-4 border-t border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-blue-500" />
              知识掌握情况
            </h3>
            
            {/* 已掌握知识点 */}
            {report.knowledgeDetails.masteredTopics.length > 0 && (
              <div className="mb-4">
                <div className="flex items-center gap-2 mb-2">
                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                  <span className="font-medium text-gray-900">已掌握</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {report.knowledgeDetails.masteredTopics.map((topic, i) => (
                    <span
                      key={i}
                      className="px-3 py-1 rounded-full bg-green-100 text-green-700 text-sm"
                    >
                      {topic}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* 薄弱知识点 */}
            {report.knowledgeDetails.weakTopics.length > 0 && (
              <div className="mb-4">
                <div className="flex items-center gap-2 mb-2">
                  <AlertCircle className="w-4 h-4 text-orange-500" />
                  <span className="font-medium text-gray-900">需加强</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {report.knowledgeDetails.weakTopics.map((topic, i) => (
                    <span
                      key={i}
                      className="px-3 py-1 rounded-full bg-orange-100 text-orange-700 text-sm"
                    >
                      {topic}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 优点与建议 */}
        <div className="px-6 py-4 border-t border-gray-100">
          <div className="grid grid-cols-2 gap-4">
            {/* 优点 */}
            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-green-500" />
                你的优势
              </h3>
              <ul className="space-y-2">
                {report.strengths.slice(0, 3).map((strength, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                    <CheckCircle2 className="w-4 h-4 text-green-500 mt-0.5 flex-shrink-0" />
                    {strength}
                  </li>
                ))}
              </ul>
            </div>

            {/* 改进建议 */}
            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <Lightbulb className="w-5 h-5 text-orange-500" />
                提升建议
              </h3>
              <ul className="space-y-2">
                {report.improvements.slice(0, 3).map((improvement, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                    <ArrowRight className="w-4 h-4 text-orange-500 mt-0.5 flex-shrink-0" />
                    {improvement}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* 学习推荐 */}
        {report.knowledgeDetails?.recommendations && report.knowledgeDetails.recommendations.length > 0 && (
          <div className="px-6 py-4 border-t border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-blue-500" />
              推荐学习内容
            </h3>
            <div className="flex flex-wrap gap-2">
              {report.knowledgeDetails.recommendations.map((rec, i) => (
                <span
                  key={i}
                  className="px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-sm"
                >
                  {rec}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 操作按钮 */}
        <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-center gap-4">
          <button
            onClick={onRestart}
            className="flex items-center gap-2 px-6 py-3 rounded-xl border-2 border-gray-200 text-gray-700 font-medium hover:bg-gray-50 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            重新实训
          </button>
          <button
            onClick={onContinue}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-medium hover:from-orange-600 hover:to-amber-600 transition-colors shadow-lg shadow-orange-500/25"
          >
            继续学习
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default EvaluationFeedback;
