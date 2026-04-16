'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  AlertCircle,
  CheckCircle,
  Clock,
  BookOpen,
  Filter,
  RefreshCw,
  Trash2,
  Eye,
  X,
  ChevronRight,
  Target,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useBookwormContext } from '@/lib/bookworm-context';

interface WrongAnswer {
  id: string;
  student_answer: string;
  is_correct: boolean;
  score: number;
  ai_feedback: string;
  detailed_analysis: string;
  time_spent: number;
  created_at: string;
  days_since_wrong: number;
  need_review_today: boolean;
  is_priority: boolean;
  exercise: {
    id: string;
    question_type: string;
    question: string;
    options?: string[];
    answer: string;
    explanation: string;
    difficulty: string;
    knowledge_points: string[];
    chapters?: { title: string };
  };
}

interface Stats {
  total: number;
  by_type: Record<string, number>;
  by_difficulty: Record<string, number>;
  need_review_count: number;
  priority_count: number;
}

export default function WrongAnswersPage() {
  const router = useRouter();
  const params = useParams();
  const textbookId = params.id as string;

  const [isLoading, setIsLoading] = useState(true);
  const [wrongAnswers, setWrongAnswers] = useState<WrongAnswer[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [filter, setFilter] = useState<'all' | 'review' | 'priority'>('all');
  const [selectedAnswer, setSelectedAnswer] = useState<WrongAnswer | null>(null);
  const [isGeneratingPractice, setIsGeneratingPractice] = useState(false);

  useEffect(() => {
    loadData();
  }, [textbookId]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const studentId = localStorage.getItem('userId') || 'demo-student';
      const res = await fetch(`/api/textbooks/wrong-answers?student_id=${studentId}&textbook_id=${textbookId}`);
      const data = await res.json();
      
      setWrongAnswers(data.wrong_answers || []);
      setStats(data.stats);
    } catch (error) {
      console.error('加载错题失败:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const generatePractice = async () => {
    setIsGeneratingPractice(true);
    try {
      const studentId = localStorage.getItem('userId') || 'demo-student';
      const res = await fetch('/api/textbooks/wrong-answers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: studentId,
          textbook_id: textbookId,
          count: 5
        }),
      });
      
      const data = await res.json();
      if (data.exercises) {
        // 跳转到专项练习页面或显示练习
        alert(`已生成 ${data.exercises.length} 道针对性练习题`);
      }
    } catch (error) {
      console.error('生成练习失败:', error);
    } finally {
      setIsGeneratingPractice(false);
    }
  };

  const filteredAnswers = wrongAnswers.filter(a => {
    if (filter === 'review') return a.need_review_today;
    if (filter === 'priority') return a.is_priority;
    return true;
  });

  const getTypeName = (type: string) => {
    const names: Record<string, string> = {
      choice: '选择题',
      fill: '填空题',
      short: '简答题',
      calculation: '计算题',
      proof: '证明题'
    };
    return names[type] || type;
  };

  const getDifficultyName = (difficulty: string) => {
    const names: Record<string, string> = {
      easy: '基础',
      medium: '中等',
      hard: '较难'
    };
    return names[difficulty] || difficulty;
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-red-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => router.back()} className="p-2 rounded-lg hover:bg-gray-100">
              <ArrowLeft className="w-5 h-5 text-gray-500" />
            </button>
            <div>
              <h1 className="text-lg font-bold text-gray-800">错题本</h1>
              <p className="text-sm text-gray-500">共 {stats?.total || 0} 道错题</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={loadData}
              className="p-2 rounded-lg hover:bg-gray-100 text-gray-500"
            >
              <RefreshCw className="w-5 h-5" />
            </button>
            <button
              onClick={generatePractice}
              disabled={isGeneratingPractice}
              className="px-4 py-2 bg-red-500 text-white rounded-lg font-medium disabled:opacity-50 flex items-center gap-2"
            >
              {isGeneratingPractice ? (
                <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> 生成中...</>
              ) : (
                <><Target className="w-4 h-4" /> 专项练习</>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        {/* 统计卡片 */}
        {stats && (
          <div className="grid grid-cols-4 gap-4 mb-6">
            <div className="bg-white rounded-xl p-4 border border-gray-100">
              <div className="text-2xl font-bold text-gray-800">{stats.total}</div>
              <div className="text-sm text-gray-500">总错题</div>
            </div>
            <div className="bg-white rounded-xl p-4 border border-red-100 bg-red-50">
              <div className="text-2xl font-bold text-red-600">{stats.need_review_count}</div>
              <div className="text-sm text-red-500">今日待复习</div>
            </div>
            <div className="bg-white rounded-xl p-4 border border-orange-100 bg-orange-50">
              <div className="text-2xl font-bold text-orange-600">{stats.priority_count}</div>
              <div className="text-sm text-orange-500">重点攻克</div>
            </div>
            <div className="bg-white rounded-xl p-4 border border-gray-100">
              <div className="text-2xl font-bold text-gray-800">
                {Object.values(stats.by_type).reduce((a, b) => a + b, 0)}
              </div>
              <div className="text-sm text-gray-500">已做题目</div>
            </div>
          </div>
        )}

        {/* 筛选 */}
        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setFilter('all')}
            className={cn(
              'px-4 py-2 rounded-lg font-medium transition-colors',
              filter === 'all' ? 'bg-gray-800 text-white' : 'bg-white text-gray-600 hover:bg-gray-100'
            )}
          >
            全部
          </button>
          <button
            onClick={() => setFilter('review')}
            className={cn(
              'px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2',
              filter === 'review' ? 'bg-red-500 text-white' : 'bg-white text-gray-600 hover:bg-gray-100'
            )}
          >
            <Clock className="w-4 h-4" />
            今日复习
          </button>
          <button
            onClick={() => setFilter('priority')}
            className={cn(
              'px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2',
              filter === 'priority' ? 'bg-orange-500 text-white' : 'bg-white text-gray-600 hover:bg-gray-100'
            )}
          >
            <AlertCircle className="w-4 h-4" />
            重点攻克
          </button>
        </div>

        {/* 错题列表 */}
        {filteredAnswers.length === 0 ? (
          <div className="text-center py-16">
            <CheckCircle className="w-16 h-16 mx-auto mb-4 text-green-300" />
            <h3 className="text-xl font-medium text-gray-600 mb-2">
              {filter === 'all' ? '太棒了，没有错题！' : '暂无需要复习的错题'}
            </h3>
            <p className="text-gray-400">继续保持，加油！</p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredAnswers.map((answer, idx) => (
              <motion.div
                key={answer.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
                className="bg-white rounded-2xl p-5 border border-gray-100 hover:shadow-md transition-shadow cursor-pointer"
                onClick={() => setSelectedAnswer(answer)}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className={cn(
                      'px-2 py-1 rounded text-xs font-medium',
                      answer.exercise.question_type === 'choice' && 'bg-blue-100 text-blue-700',
                      answer.exercise.question_type === 'fill' && 'bg-green-100 text-green-700',
                      answer.exercise.question_type === 'short' && 'bg-purple-100 text-purple-700'
                    )}>
                      {getTypeName(answer.exercise.question_type)}
                    </span>
                    <span className={cn(
                      'px-2 py-1 rounded text-xs font-medium',
                      answer.exercise.difficulty === 'easy' && 'bg-gray-100 text-gray-600',
                      answer.exercise.difficulty === 'medium' && 'bg-yellow-100 text-yellow-700',
                      answer.exercise.difficulty === 'hard' && 'bg-red-100 text-red-700'
                    )}>
                      {getDifficultyName(answer.exercise.difficulty)}
                    </span>
                    {answer.need_review_today && (
                      <span className="px-2 py-1 rounded text-xs font-medium bg-red-500 text-white">
                        今日复习
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-gray-400">
                    {answer.days_since_wrong}天前
                  </div>
                </div>
                
                <div className="text-gray-800 mb-3 line-clamp-2">
                  {answer.exercise.question}
                </div>
                
                <div className="flex items-center justify-between">
                  <div className="text-sm text-red-500">
                    你的答案：{answer.student_answer}
                  </div>
                  <ChevronRight className="w-5 h-5 text-gray-300" />
                </div>
                
                {answer.exercise.knowledge_points && answer.exercise.knowledge_points.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1">
                    {answer.exercise.knowledge_points.map((p, i) => (
                      <span key={i} className="px-2 py-0.5 bg-gray-100 text-gray-600 text-xs rounded-full">
                        {p}
                      </span>
                    ))}
                  </div>
                )}
              </motion.div>
            ))}
          </div>
        )}
      </main>

      {/* 详情弹窗 */}
      <AnimatePresence>
        {selectedAnswer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
            onClick={() => setSelectedAnswer(null)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-2xl w-full max-w-2xl max-h-[80vh] overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-6 border-b border-gray-200 flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-800">错题详情</h3>
                <button
                  onClick={() => setSelectedAnswer(null)}
                  className="p-2 hover:bg-gray-100 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto max-h-[calc(80vh-80px)]">
                <div className="space-y-6">
                  {/* 题目 */}
                  <div>
                    <div className="text-sm text-gray-500 mb-2">题目</div>
                    <div className="text-gray-800">{selectedAnswer.exercise.question}</div>
                    {selectedAnswer.exercise.options && (
                      <div className="mt-2 space-y-1">
                        {selectedAnswer.exercise.options.map((opt, i) => (
                          <div key={i} className="text-gray-600">{opt}</div>
                        ))}
                      </div>
                    )}
                  </div>
                  
                  {/* 答案对比 */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-4 bg-red-50 rounded-xl">
                      <div className="text-sm text-red-500 mb-1">你的答案</div>
                      <div className="text-gray-800">{selectedAnswer.student_answer}</div>
                    </div>
                    <div className="p-4 bg-green-50 rounded-xl">
                      <div className="text-sm text-green-500 mb-1">正确答案</div>
                      <div className="text-gray-800">{selectedAnswer.exercise.answer}</div>
                    </div>
                  </div>
                  
                  {/* 解析 */}
                  <div>
                    <div className="text-sm text-gray-500 mb-2">解析</div>
                    <div className="text-gray-700 bg-gray-50 p-4 rounded-xl">
                      {selectedAnswer.exercise.explanation}
                    </div>
                  </div>
                  
                  {/* AI反馈 */}
                  {selectedAnswer.ai_feedback && (
                    <div>
                      <div className="text-sm text-gray-500 mb-2">AI点评</div>
                      <div className="text-gray-700 bg-indigo-50 p-4 rounded-xl">
                        {selectedAnswer.ai_feedback}
                      </div>
                    </div>
                  )}
                  
                  {/* 知识点 */}
                  {selectedAnswer.exercise.knowledge_points && selectedAnswer.exercise.knowledge_points.length > 0 && (
                    <div>
                      <div className="text-sm text-gray-500 mb-2">涉及知识点</div>
                      <div className="flex flex-wrap gap-2">
                        {selectedAnswer.exercise.knowledge_points.map((p, i) => (
                          <span key={i} className="px-3 py-1 bg-indigo-100 text-indigo-700 rounded-full text-sm">
                            {p}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
