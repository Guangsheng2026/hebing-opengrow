'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  Trophy,
  Target,
  Clock,
  TrendingUp,
  AlertCircle,
  CheckCircle,
  XCircle,
  BarChart3,
  PieChart,
  Lightbulb,
  RefreshCw,
  FileText,
  Star,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useBookwormContext } from '@/lib/bookworm-context';

interface ChapterProgress {
  chapter_id: string;
  chapter_title: string;
  level: number;
  exercises_done: number;
  correct_count: number;
  progress: number;
  mastery_level: 'mastered' | 'learning' | 'weak' | 'not_started';
  knowledge_points: string[];
  weak_points: string[];
}

interface LearningData {
  summary: {
    total_chapters: number;
    studied_chapters: number;
    total_exercises: number;
    correct_count: number;
    total_time: number;
    average_score: number;
    correct_rate: number;
  };
  chapter_progress: ChapterProgress[];
  mastery_distribution: {
    mastered: number;
    learning: number;
    weak: number;
    not_started: number;
  };
  recommendations: string[];
}

export default function StudentDashboardPage() {
  const router = useRouter();
  const params = useParams();
  const textbookId = params.id as string;

  const [isLoading, setIsLoading] = useState(true);
  const [data, setData] = useState<LearningData | null>(null);
  const [textbook, setTextbook] = useState<{ title: string } | null>(null);

  useEffect(() => {
    loadData();
  }, [textbookId]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      // 获取学生ID（从localStorage或session）
      const studentId = localStorage.getItem('userId') || 'demo-student';

      const [textbookRes, progressRes] = await Promise.all([
        fetch(`/api/textbooks?id=${textbookId}`),
        fetch(`/api/textbooks/learning-progress?student_id=${studentId}&textbook_id=${textbookId}`)
      ]);

      if (textbookRes.ok) {
        const data = await textbookRes.json();
        setTextbook(data.textbook);
      }

      if (progressRes.ok) {
        const result = await progressRes.json();
        setData(result);
      }
    } catch (error) {
      console.error('加载数据失败:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours > 0) {
      return `${hours}小时${minutes}分钟`;
    }
    return `${minutes}分钟`;
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-16 h-16 mx-auto mb-4 text-gray-300" />
          <p className="text-gray-500">暂无学习数据</p>
          <button
            onClick={() => router.push(`/student/read/${textbookId}`)}
            className="mt-4 px-6 py-2 bg-indigo-500 text-white rounded-full"
          >
            开始学习
          </button>
        </div>
      </div>
    );
  }

  const { summary, chapter_progress, mastery_distribution, recommendations } = data;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => router.push('/student')} className="p-2 rounded-lg hover:bg-gray-100">
              <ArrowLeft className="w-5 h-5 text-gray-500" />
            </button>
            <div>
              <h1 className="text-lg font-bold text-gray-800">学习仪表盘</h1>
              <p className="text-sm text-gray-500">{textbook?.title}</p>
            </div>
          </div>
          <button
            onClick={loadData}
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-500"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        {/* 核心指标 */}
        <div className="grid grid-cols-4 gap-4 mb-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-500 text-sm">正确率</span>
              <Target className="w-5 h-5 text-indigo-500" />
            </div>
            <div className="text-3xl font-bold text-gray-800">{summary.correct_rate}%</div>
            <div className="text-xs text-gray-400 mt-1">
              {summary.correct_count}/{summary.total_exercises} 题
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-500 text-sm">学习时长</span>
              <Clock className="w-5 h-5 text-blue-500" />
            </div>
            <div className="text-3xl font-bold text-gray-800">{formatTime(summary.total_time)}</div>
            <div className="text-xs text-gray-400 mt-1">累计学习</div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-500 text-sm">已学章节</span>
              <BookOpen className="w-5 h-5 text-green-500" />
            </div>
            <div className="text-3xl font-bold text-gray-800">
              {chapter_progress.filter(ch => ch.exercises_done > 0).length}
            </div>
            <div className="text-xs text-gray-400 mt-1">/ {summary.total_chapters} 章节</div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-500 text-sm">掌握程度</span>
              <Trophy className="w-5 h-5 text-yellow-500" />
            </div>
            <div className="text-3xl font-bold text-gray-800">{mastery_distribution.mastered}</div>
            <div className="text-xs text-gray-400 mt-1">章节已掌握</div>
          </motion.div>
        </div>

        <div className="grid grid-cols-3 gap-6">
          {/* 左侧：章节进度 */}
          <div className="col-span-2 space-y-6">
            {/* 掌握程度分布 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100"
            >
              <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-indigo-500" />
                掌握程度分布
              </h3>
              <div className="flex items-center gap-4">
                <div className="flex-1 h-4 rounded-full bg-gray-100 overflow-hidden flex">
                  {mastery_distribution.mastered > 0 && (
                    <div
                      className="h-full bg-green-500"
                      style={{ width: `${(mastery_distribution.mastered / summary.total_chapters) * 100}%` }}
                    />
                  )}
                  {mastery_distribution.learning > 0 && (
                    <div
                      className="h-full bg-yellow-500"
                      style={{ width: `${(mastery_distribution.learning / summary.total_chapters) * 100}%` }}
                    />
                  )}
                  {mastery_distribution.weak > 0 && (
                    <div
                      className="h-full bg-red-500"
                      style={{ width: `${(mastery_distribution.weak / summary.total_chapters) * 100}%` }}
                    />
                  )}
                </div>
              </div>
              <div className="flex justify-between mt-3 text-sm">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-green-500" />
                  <span className="text-gray-600">已掌握 {mastery_distribution.mastered}</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-yellow-500" />
                  <span className="text-gray-600">学习中 {mastery_distribution.learning}</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-red-500" />
                  <span className="text-gray-600">待加强 {mastery_distribution.weak}</span>
                </div>
              </div>
            </motion.div>

            {/* 章节列表 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
              className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100"
            >
              <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-500" />
                章节进度详情
              </h3>
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {chapter_progress.map((chapter, idx) => (
                  <div
                    key={chapter.chapter_id}
                    className="flex items-center gap-4 p-3 rounded-xl hover:bg-gray-50 transition-colors"
                  >
                    <div className={cn(
                      'w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold',
                      chapter.mastery_level === 'mastered' && 'bg-green-100 text-green-600',
                      chapter.mastery_level === 'learning' && 'bg-yellow-100 text-yellow-600',
                      chapter.mastery_level === 'weak' && 'bg-red-100 text-red-600',
                      chapter.mastery_level === 'not_started' && 'bg-gray-100 text-gray-400'
                    )}>
                      {chapter.mastery_level === 'mastered' ? (
                        <CheckCircle className="w-5 h-5" />
                      ) : chapter.mastery_level === 'weak' ? (
                        <XCircle className="w-5 h-5" />
                      ) : (
                        idx + 1
                      )}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-gray-800">{chapter.chapter_title}</span>
                        <span className="text-sm text-gray-500">{chapter.progress}%</span>
                      </div>
                      <div className="mt-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className={cn(
                            'h-full transition-all',
                            chapter.mastery_level === 'mastered' && 'bg-green-500',
                            chapter.mastery_level === 'learning' && 'bg-yellow-500',
                            chapter.mastery_level === 'weak' && 'bg-red-500'
                          )}
                          style={{ width: `${chapter.progress}%` }}
                        />
                      </div>
                      {chapter.weak_points.length > 0 && (
                        <div className="mt-1 text-xs text-red-500">
                          薄弱点：{chapter.weak_points.slice(0, 3).join('、')}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>

          {/* 右侧：建议和快捷操作 */}
          <div className="space-y-6">
            {/* AI学习建议 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6 }}
              className="bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl p-6 text-white"
            >
              <h3 className="font-bold mb-4 flex items-center gap-2">
                <Lightbulb className="w-5 h-5" />
                学习建议
              </h3>
              <ul className="space-y-3">
                {recommendations.map((rec, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-sm text-indigo-100">
                    <Star className="w-4 h-4 mt-0.5 flex-shrink-0" />
                    {rec}
                  </li>
                ))}
              </ul>
            </motion.div>

            {/* 快捷操作 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7 }}
              className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100"
            >
              <h3 className="font-bold text-gray-800 mb-4">快捷操作</h3>
              <div className="space-y-2">
                <button
                  onClick={() => router.push(`/student/read/${textbookId}`)}
                  className="w-full py-3 px-4 bg-indigo-50 text-indigo-600 rounded-xl font-medium hover:bg-indigo-100 transition-colors flex items-center justify-center gap-2"
                >
                  <BookOpen className="w-4 h-4" />
                  继续学习
                </button>
                <button
                  onClick={() => router.push(`/student/wrong-answers/${textbookId}`)}
                  className="w-full py-3 px-4 bg-red-50 text-red-600 rounded-xl font-medium hover:bg-red-100 transition-colors flex items-center justify-center gap-2"
                >
                  <AlertCircle className="w-4 h-4" />
                  错题本
                </button>
              </div>
            </motion.div>
          </div>
        </div>
      </main>
    </div>
  );
}
