'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CheckCircle2,
  XCircle,
  Loader2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  HelpCircle,
  Check,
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

interface ExerciseBlock {
  id: string;
  chapter_id: string;
  questions: Exercise[];
}

interface InlineExerciseProps {
  exerciseId: string;
  /** 是否为教师预览模式（显示答案和解析） */
  isTeacherPreview?: boolean;
}

export function InlineExercise({ exerciseId, isTeacherPreview = false }: InlineExerciseProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [evaluations, setEvaluations] = useState<Record<string, {
    is_correct: boolean;
    score: number;
    feedback: string;
    analysis?: string;
  }>>({});
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 加载习题
  useEffect(() => {
    loadExercises();
  }, [exerciseId]);

  const loadExercises = async () => {
    setIsLoading(true);
    setError(null);
    try {
      // exerciseId 实际上是 chapter_id
      const res = await fetch(`/api/textbooks/exercises?chapter_id=${exerciseId}`);
      const data = await res.json();
      if (res.ok && data.exercises) {
        setExercises(data.exercises);
      } else {
        setError(data.error || '加载习题失败');
      }
    } catch (err) {
      setError('加载习题失败');
      console.error('加载习题失败:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAnswer = (exerciseId: string, answer: string) => {
    setAnswers(prev => ({ ...prev, [exerciseId]: answer }));
  };

  const submitAnswer = async () => {
    const current = exercises[currentIndex];
    const studentAnswer = answers[current.id];
    
    if (!studentAnswer || studentAnswer.trim() === '') {
      return;
    }

    setIsEvaluating(true);
    try {
      const res = await fetch('/api/textbooks/evaluate-answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exercise_id: current.id,
          student_answer: studentAnswer,
        }),
      });
      const data = await res.json();
      
      if (data.evaluation) {
        setEvaluations(prev => ({
          ...prev,
          [current.id]: data.evaluation
        }));
      }
    } catch (err) {
      console.error('评价失败:', err);
    } finally {
      setIsEvaluating(false);
    }
  };

  const calculateTotalScore = () => {
    const scores = Object.values(evaluations);
    if (scores.length === 0) return 0;
    return Math.round(scores.reduce((sum, ev) => sum + ev.score, 0) / scores.length);
  };

  const currentExercise = exercises[currentIndex];
  const evaluation = currentExercise ? evaluations[currentExercise.id] : null;
  const isAnswered = !!evaluation;

  if (isLoading) {
    return (
      <div className="my-4 p-4 bg-indigo-50 rounded-xl border border-indigo-200">
        <div className="flex items-center gap-2 text-indigo-600">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span className="text-sm">加载习题中...</span>
        </div>
      </div>
    );
  }

  if (error || exercises.length === 0) {
    return (
      <div className="my-4 p-4 bg-gray-50 rounded-xl border border-gray-200">
        <div className="flex items-center gap-2 text-gray-500">
          <HelpCircle className="w-4 h-4" />
          <span className="text-sm">{error || '暂无习题'}</span>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="my-6 bg-gradient-to-br from-indigo-50 to-purple-50 rounded-2xl border border-indigo-200 overflow-hidden shadow-sm"
    >
      {/* Header */}
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex items-center justify-between px-5 py-3 bg-gradient-to-r from-indigo-500 to-purple-500 text-white cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <HelpCircle className="w-5 h-5" />
          <span className="font-bold">互动练习</span>
          <span className="text-indigo-100 text-sm">
            ({exercises.length} 题)
          </span>
        </div>
        <button className="p-1 hover:bg-white/20 rounded transition-colors">
          {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
        </button>
      </div>

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="p-5">
              {showResults ? (
                // 显示结果
                <div className="text-center py-6">
                  <div className={cn(
                    'w-16 h-16 mx-auto mb-4 rounded-full flex items-center justify-center',
                    calculateTotalScore() >= 80 ? 'bg-green-100' : calculateTotalScore() >= 60 ? 'bg-blue-100' : 'bg-gray-100'
                  )}>
                    <Sparkles className={cn(
                      'w-8 h-8',
                      calculateTotalScore() >= 80 ? 'text-green-500' : calculateTotalScore() >= 60 ? 'text-blue-500' : 'text-gray-400'
                    )} />
                  </div>
                  <div className="text-3xl font-bold text-indigo-600 mb-2">{calculateTotalScore()}分</div>
                  <p className="text-gray-500 mb-4">
                    完成 {Object.keys(evaluations).length}/{exercises.length} 题
                  </p>
                  <button
                    onClick={() => {
                      setShowResults(false);
                      setCurrentIndex(0);
                      setAnswers({});
                      setEvaluations({});
                    }}
                    className="px-4 py-2 bg-indigo-100 text-indigo-700 rounded-lg text-sm font-medium hover:bg-indigo-200 transition-colors"
                  >
                    重新作答
                  </button>
                </div>
              ) : (
                <>
                  {/* 进度条 */}
                  <div className="flex items-center gap-3 mb-4">
                    <div className="flex-1 h-2 bg-indigo-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all"
                        style={{ width: `${(Object.keys(evaluations).length / exercises.length) * 100}%` }}
                      />
                    </div>
                    <span className="text-xs text-gray-500">
                      {Object.keys(evaluations).length}/{exercises.length}
                    </span>
                  </div>

                  {/* 当前题目 */}
                  <div className="space-y-4">
                    {/* 题目标签 */}
                    <div className="flex items-center gap-2">
                      <span className={cn(
                        'px-2.5 py-1 rounded-full text-xs font-medium',
                        currentExercise.question_type === 'choice' && 'bg-blue-100 text-blue-700',
                        currentExercise.question_type === 'fill' && 'bg-green-100 text-green-700',
                        currentExercise.question_type === 'short' && 'bg-purple-100 text-purple-700'
                      )}>
                        {currentExercise.question_type === 'choice' && '选择题'}
                        {currentExercise.question_type === 'fill' && '填空题'}
                        {currentExercise.question_type === 'short' && '简答题'}
                      </span>
                      <span className="text-xs text-gray-400">
                        第 {currentIndex + 1} 题
                      </span>
                    </div>

                    {/* 题目内容 */}
                    <div className="text-gray-800 font-medium leading-relaxed">
                      {currentExercise.question}
                    </div>

                    {/* 选择题选项 */}
                    {currentExercise.question_type === 'choice' && currentExercise.options && (
                      <div className="space-y-2">
                        {currentExercise.options.map((option, idx) => {
                          const optionKey = option.charAt(0);
                          const isSelected = answers[currentExercise.id] === optionKey;
                          const isCorrect = isAnswered && optionKey === currentExercise.answer;
                          const isWrong = isAnswered && isSelected && optionKey !== currentExercise.answer;

                          return (
                            <button
                              key={idx}
                              onClick={() => !isAnswered && handleAnswer(currentExercise.id, optionKey)}
                              disabled={isAnswered}
                              className={cn(
                                'w-full p-3 text-left rounded-xl border-2 transition-all text-sm',
                                !isAnswered && !isSelected && 'border-gray-200 hover:border-indigo-300 bg-white',
                                !isAnswered && isSelected && 'border-indigo-500 bg-indigo-50',
                                isCorrect && 'border-green-500 bg-green-50',
                                isWrong && 'border-red-400 bg-red-50'
                              )}
                            >
                              {option}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* 填空题 */}
                    {currentExercise.question_type === 'fill' && (
                      <input
                        type="text"
                        value={answers[currentExercise.id] || ''}
                        onChange={(e) => handleAnswer(currentExercise.id, e.target.value)}
                        disabled={isAnswered}
                        placeholder="请输入答案..."
                        className={cn(
                          'w-full p-3 rounded-xl border-2 text-sm',
                          isAnswered ? 'border-gray-200 bg-gray-50' : 'border-gray-200 focus:border-indigo-500'
                        )}
                      />
                    )}

                    {/* 简答题 */}
                    {currentExercise.question_type === 'short' && (
                      <textarea
                        value={answers[currentExercise.id] || ''}
                        onChange={(e) => handleAnswer(currentExercise.id, e.target.value)}
                        disabled={isAnswered}
                        placeholder="请输入你的答案..."
                        rows={4}
                        className={cn(
                          'w-full p-3 rounded-xl border-2 text-sm resize-none',
                          isAnswered ? 'border-gray-200 bg-gray-50' : 'border-gray-200 focus:border-indigo-500'
                        )}
                      />
                    )}

                    {/* 评价结果 */}
                    <AnimatePresence>
                      {evaluation && (
                        <motion.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          className={cn(
                            'p-4 rounded-xl',
                            evaluation.is_correct ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'
                          )}
                        >
                          <div className="flex items-center gap-2 mb-2">
                            {evaluation.is_correct ? (
                              <CheckCircle2 className="w-5 h-5 text-green-500" />
                            ) : (
                              <XCircle className="w-5 h-5 text-red-500" />
                            )}
                            <span className="font-medium">{evaluation.feedback}</span>
                            <span className="text-sm text-gray-500 ml-auto">{evaluation.score}分</span>
                          </div>
                          <p className="text-sm text-gray-600 mb-2">
                            <span className="font-medium">解析：</span>{currentExercise.explanation}
                          </p>
                          {evaluation.analysis && (
                            <p className="text-sm text-gray-500 bg-white/50 p-2 rounded-lg">
                              <Sparkles className="w-3 h-3 inline mr-1 text-indigo-500" />
                              {evaluation.analysis}
                            </p>
                          )}
                          {!evaluation.is_correct && (
                            <p className="text-sm text-green-700 mt-2">
                              正确答案：{currentExercise.answer}
                            </p>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* 教师预览模式：显示答案 */}
                    {isTeacherPreview && !isAnswered && (
                      <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-sm">
                        <div className="font-medium text-amber-700 mb-1">答案（教师可见）</div>
                        <div className="text-amber-600">{currentExercise.answer}</div>
                        <div className="text-amber-600 mt-1">{currentExercise.explanation}</div>
                      </div>
                    )}

                    {/* 操作按钮 */}
                    <div className="flex justify-between items-center pt-4 border-t border-indigo-100">
                      <button
                        onClick={() => setCurrentIndex(Math.max(0, currentIndex - 1))}
                        disabled={currentIndex === 0}
                        className="px-3 py-1.5 text-sm text-gray-500 disabled:opacity-30"
                      >
                        ← 上一题
                      </button>

                      {!isAnswered ? (
                        <button
                          onClick={submitAnswer}
                          disabled={isEvaluating || !answers[currentExercise.id]}
                          className={cn(
                            'px-5 py-2 rounded-xl text-sm font-medium transition-all',
                            answers[currentExercise.id]
                              ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-sm'
                              : 'bg-gray-100 text-gray-400'
                          )}
                        >
                          {isEvaluating ? (
                            <span className="flex items-center gap-1">
                              <Loader2 className="w-4 h-4 animate-spin" /> 评价中...
                            </span>
                          ) : '提交答案'}
                        </button>
                      ) : currentIndex === exercises.length - 1 ? (
                        <button
                          onClick={() => setShowResults(true)}
                          className="px-5 py-2 bg-green-500 text-white rounded-xl text-sm font-medium"
                        >
                          查看结果
                        </button>
                      ) : (
                        <button
                          onClick={() => setCurrentIndex(currentIndex + 1)}
                          className="px-5 py-2 bg-indigo-500 text-white rounded-xl text-sm font-medium"
                        >
                          下一题 →
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
