'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Loader2,
  Target,
  Sparkles,
  CheckCircle,
  AlertCircle,
  PlusCircle,
  Eye,
  EyeOff,
  Trash2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface Exercise {
  id: string;
  question_type: 'choice' | 'fill' | 'short' | 'calculation' | 'proof';
  question: string;
  options?: string[];
  answer: string;
  explanation: string;
  difficulty: string;
  knowledge_points: string[];
}

interface ExerciseGeneratorPanelProps {
  chapterId: string;
  textbookId: string;
  chapterTitle: string;
  onClose: () => void;
  onInsert: (exercises: Exercise[]) => void;
}

// 单个习题卡片组件
function ExerciseCard({
  exercise,
  index,
  showAnswers,
  onDelete,
}: {
  exercise: Exercise;
  index: number;
  showAnswers: boolean;
  onDelete: () => void;
}) {
  const [isExpanded, setIsExpanded] = useState(true);

  const typeConfig = {
    choice: { label: '选择题', color: 'bg-blue-100 text-blue-700' },
    fill: { label: '填空题', color: 'bg-green-100 text-green-700' },
    short: { label: '简答题', color: 'bg-purple-100 text-purple-700' },
    calculation: { label: '计算题', color: 'bg-orange-100 text-orange-700' },
    proof: { label: '证明题', color: 'bg-red-100 text-red-700' },
  };

  const difficultyConfig = {
    easy: { label: '基础', color: 'bg-gray-100 text-gray-600' },
    medium: { label: '中等', color: 'bg-yellow-100 text-yellow-700' },
    hard: { label: '较难', color: 'bg-red-100 text-red-700' },
  };

  const typeInfo = typeConfig[exercise.question_type] || typeConfig.choice;
  const diffInfo = difficultyConfig[exercise.difficulty as keyof typeof difficultyConfig] || difficultyConfig.medium;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -100 }}
      className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm"
    >
      {/* 题目头部 */}
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex items-center justify-between px-4 py-3 bg-gray-50 cursor-pointer hover:bg-gray-100 transition-colors"
      >
        <div className="flex items-center gap-3">
          <span className="w-7 h-7 flex items-center justify-center bg-indigo-500 text-white text-sm font-bold rounded-full">
            {index + 1}
          </span>
          <span className={cn('px-2 py-0.5 rounded text-xs font-medium', typeInfo.color)}>
            {typeInfo.label}
          </span>
          <span className={cn('px-2 py-0.5 rounded text-xs font-medium', diffInfo.color)}>
            {diffInfo.label}
          </span>
          <span className="text-sm text-gray-600 truncate max-w-[300px]">
            {exercise.question.slice(0, 50)}...
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors"
            title="删除此题"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          {isExpanded ? (
            <ChevronUp className="w-4 h-4 text-gray-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-gray-400" />
          )}
        </div>
      </div>

      {/* 展开内容 */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="p-4 space-y-3">
              {/* 题目内容 */}
              <div className="text-gray-800 font-medium leading-relaxed">
                {exercise.question}
              </div>

              {/* 选择题选项 */}
              {exercise.question_type === 'choice' && exercise.options && (
                <div className="space-y-2">
                  {exercise.options.map((option, idx) => {
                    const optionKey = option.charAt(0);
                    const isCorrect = optionKey === exercise.answer;

                    return (
                      <div
                        key={idx}
                        className={cn(
                          'p-2.5 rounded-lg border text-sm flex items-center justify-between',
                          isCorrect && showAnswers
                            ? 'border-green-400 bg-green-50'
                            : 'border-gray-200 bg-gray-50'
                        )}
                      >
                        <span>{option}</span>
                        {isCorrect && showAnswers && (
                          <CheckCircle className="w-4 h-4 text-green-500" />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 答案和解析 */}
              {showAnswers && (
                <div className="mt-3 p-3 bg-amber-50 rounded-lg border border-amber-200">
                  <div className="flex items-center gap-2 text-amber-700 font-medium mb-1.5">
                    <AlertCircle className="w-4 h-4" />
                    <span>答案与解析</span>
                  </div>
                  <div className="text-amber-800 font-medium text-sm mb-1">
                    答案：{exercise.answer}
                  </div>
                  <div className="text-amber-700 text-sm">
                    {exercise.explanation}
                  </div>
                  {exercise.knowledge_points && exercise.knowledge_points.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {exercise.knowledge_points.map((point, idx) => (
                        <span key={idx} className="px-2 py-0.5 bg-amber-100 text-amber-700 text-xs rounded-full">
                          {point}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export function ExerciseGeneratorPanel({
  chapterId,
  textbookId,
  chapterTitle,
  onClose,
  onInsert,
}: ExerciseGeneratorPanelProps) {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showAnswers, setShowAnswers] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 加载已有习题
  useEffect(() => {
    loadExercises();
  }, [chapterId]);

  const loadExercises = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/textbooks/exercises?chapter_id=${chapterId}`);
      const data = await res.json();
      if (res.ok) {
        setExercises(data.exercises || []);
      } else {
        setError(data.error || '加载失败');
      }
    } catch (err) {
      setError('加载习题失败');
      console.error('加载习题失败:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // 生成习题
  const generateExercises = async () => {
    setIsGenerating(true);
    setError(null);
    try {
      const res = await fetch('/api/textbooks/exercises', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chapter_id: chapterId,
          textbook_id: textbookId,
          chapter_title: chapterTitle, // 传递章节标题作为备选
          question_types: ['choice', 'fill', 'short'],
          difficulty: 'medium',
          count: 5
        }),
      });
      const data = await res.json();
      if (res.ok && data.exercises) {
        setExercises(data.exercises);
      } else {
        // 友好的错误提示
        const errorMsg = data.error || '生成失败，请重试';
        if (errorMsg.includes('章节内容为空')) {
          setError('当前章节还没有内容，请先生成章节内容，或选择其他已有内容的章节');
        } else {
          setError(errorMsg);
        }
      }
    } catch (err) {
      setError('网络错误，请检查网络连接后重试');
      console.error('生成习题失败:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  // 删除单个习题（本地删除，不删除数据库）
  const removeExercise = (exerciseId: string) => {
    setExercises(prev => prev.filter(ex => ex.id !== exerciseId));
  };

  // 一键插入所有习题
  const handleInsertAll = () => {
    if (exercises.length === 0) return;
    onInsert(exercises);
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-gray-200 flex items-center justify-between bg-gradient-to-r from-indigo-500 to-purple-600 text-white shrink-0">
          <div>
            <h2 className="text-lg font-bold">习题生成器</h2>
            <p className="text-indigo-100 text-sm">{chapterTitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowAnswers(!showAnswers)}
              className="px-3 py-1.5 hover:bg-white/20 rounded-lg transition-colors flex items-center gap-1.5 text-sm"
            >
              {showAnswers ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              {showAnswers ? '隐藏答案' : '显示答案'}
            </button>
            <button onClick={onClose} className="p-2 hover:bg-white/20 rounded-lg transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {isLoading ? (
            <div className="flex items-center justify-center h-64">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
            </div>
          ) : exercises.length === 0 ? (
            <div className="text-center py-16">
              <Target className="w-16 h-16 mx-auto mb-4 text-gray-300" />
              <h3 className="text-xl font-medium text-gray-600 mb-2">还没有习题</h3>
              <p className="text-gray-400 mb-6">AI将根据章节内容自动生成配套练习题</p>
              <button
                onClick={generateExercises}
                disabled={isGenerating}
                className="px-6 py-3 bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-bold rounded-xl disabled:opacity-50 flex items-center gap-2 mx-auto"
              >
                {isGenerating ? (
                  <><Loader2 className="w-5 h-5 animate-spin" /> 生成中...</>
                ) : (
                  <><Sparkles className="w-5 h-5" /> AI生成习题</>
                )}
              </button>
            </div>
          ) : (
            <>
              {/* 习题统计和操作栏 */}
              <div className="flex items-center justify-between mb-4 pb-4 border-b border-gray-100">
                <div className="flex items-center gap-4">
                  <span className="text-gray-600">
                    已生成 <span className="font-bold text-indigo-600">{exercises.length}</span> 道习题
                  </span>
                  <button
                    onClick={generateExercises}
                    disabled={isGenerating}
                    className="px-3 py-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg text-sm font-medium flex items-center gap-1 disabled:opacity-50"
                  >
                    {isGenerating ? (
                      <><Loader2 className="w-4 h-4 animate-spin" /> 生成中...</>
                    ) : (
                      <><PlusCircle className="w-4 h-4" /> 重新生成</>
                    )}
                  </button>
                </div>
                <p className="text-xs text-gray-400">
                  点击题目展开查看详情，不想要的题目可以删除
                </p>
              </div>

              {/* 习题列表 */}
              <div className="space-y-3">
                <AnimatePresence>
                  {exercises.map((exercise, index) => (
                    <ExerciseCard
                      key={exercise.id}
                      exercise={exercise}
                      index={index}
                      showAnswers={showAnswers}
                      onDelete={() => removeExercise(exercise.id)}
                    />
                  ))}
                </AnimatePresence>
              </div>
            </>
          )}

          {/* 错误提示 */}
          {error && (
            <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        {exercises.length > 0 && (
          <div className="p-4 border-t border-gray-200 bg-gray-50 shrink-0">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">
                将插入 <span className="font-bold text-indigo-600">{exercises.length}</span> 道习题到教材末尾
              </p>
              <button
                onClick={handleInsertAll}
                disabled={exercises.length === 0}
                className="px-6 py-2.5 bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-bold rounded-xl disabled:opacity-50 flex items-center gap-2 shadow-lg shadow-indigo-200/50 hover:shadow-xl transition-shadow"
              >
                <CheckCircle className="w-5 h-5" />
                一键插入全部习题
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
