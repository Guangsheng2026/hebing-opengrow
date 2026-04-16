'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/hooks/use-auth';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronRight,
  FileText,
  Sparkles,
  Plus,
  Trash2,
  Clock,
  Calendar,
  Users,
  BookOpen,
  Database,
  ChevronDown,
  CheckCircle,
  AlertCircle,
  Copy,
  GripVertical,
  Loader2,
  Settings,
  Send,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { performLogout } from '@/lib/auth/logout';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';
import type { AssignmentType, Question, QuestionType, QuestionOption } from '@/lib/modules/assignment/types';

// 题型配置
const QUESTION_TYPES: { type: QuestionType; label: string; icon: string }[] = [
  { type: 'single_choice', label: '单选题', icon: '⭕' },
  { type: 'multiple_choice', label: '多选题', icon: '☑️' },
  { type: 'true_false', label: '判断题', icon: '✓✗' },
  { type: 'fill_blank', label: '填空题', icon: '📝' },
  { type: 'short_answer', label: '简答题', icon: '📄' },
  { type: 'essay', label: '论述题', icon: '📃' },
];

// 书架数据
interface BookshelfItem {
  id: string;
  book_title: string;  // API 返回的字段名
  title?: string;      // 兼容字段
  book_author?: string;
  author?: string;
  book_type?: string;
  type?: string;
  book_format?: string;
  created_at: string;
}

// 班级数据
interface ClassItem {
  id: string;
  name: string;
  student_count: number;
}

export default function CreateAssignmentPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gradient-to-b from-cream-white to-cream-white/80 flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-morning-orange border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-warm-wood/60">加载中...</p>
        </div>
      </div>
    }>
      <CreateAssignmentContent />
    </Suspense>
  );
}

function CreateAssignmentContent() {
  const { user, loading: userLoading } = useAuth({
    allowedUserTypes: ['teacher', 'major_admin', 'platform_admin', 'tenant_admin', 'college_admin'],
  });
  const router = useRouter();
  const searchParams = useSearchParams();
  
  // 从URL获取类型
  const initialType = (searchParams.get('type') as AssignmentType) || 'homework';
  
  // 基本信息
  const [assignmentType, setAssignmentType] = useState<AssignmentType>(initialType);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  
  // 创建方式
  const [createMode, setCreateMode] = useState<'manual' | 'ai'>('manual');
  const [selectedBook, setSelectedBook] = useState<string | null>(null);
  const [books, setBooks] = useState<BookshelfItem[]>([]);
  const [aiTopic, setAiTopic] = useState('');
  const [aiQuestionCount, setAiQuestionCount] = useState(10);
  const [aiGenerating, setAiGenerating] = useState(false);
  
  // 题目列表
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<Partial<Question>>({
    type: 'single_choice',
    content: '',
    points: 10,
    options: [{ id: '1', content: '' }, { id: '2', content: '' }],
  });
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  
  // 发布设置
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [duration, setDuration] = useState<number>(60);
  const [allowLateSubmission, setAllowLateSubmission] = useState(true);
  const [showAnswersAt, setShowAnswersAt] = useState('');
  
  // 班级选择
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [showClassSelector, setShowClassSelector] = useState(false);
  
  // 提交状态
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPublishModal, setShowPublishModal] = useState(false);

  useEffect(() => {
    if (!userLoading && !user) {
      router.push('/auth');
    }
    if (user) {
      fetchBooks();
      fetchClasses();
    }
  }, [user, userLoading, router]);

  const fetchBooks = async () => {
    if (!user) return;
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      const res = await fetch(`/api/bookshelf/list?userId=${user.id}`, {
        credentials: 'include',
        headers,
      });
      
      if (!res.ok) {
        console.error('获取书架失败，状态码:', res.status);
        setBooks([]);
        return;
      }
      
      const data = await res.json();
      console.log('[fetchBooks] 书架数据:', data);
      
      if (data.books && Array.isArray(data.books)) {
        // 映射数据，确保字段名正确
        const mappedBooks = data.books.map((book: any) => ({
          ...book,
          title: book.book_title || book.title,
          author: book.book_author || book.author,
          type: book.book_type || book.type || 'document',
        }));
        setBooks(mappedBooks);
      } else {
        setBooks([]);
      }
    } catch (error) {
      console.error('获取书架失败:', error);
      setBooks([]);
    }
  };

  const fetchClasses = async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      const res = await fetch('/api/classes', {
        credentials: 'include',
        headers,
      });
      
      if (!res.ok) {
        console.error('获取班级列表失败，状态码:', res.status);
        setClasses([]);
        return;
      }
      
      const data = await res.json();
      console.log('[fetchClasses] 班级数据:', data);
      
      if (data.classes && Array.isArray(data.classes)) {
        setClasses(data.classes);
      } else {
        setClasses([]);
      }
    } catch (error) {
      console.error('获取班级列表失败:', error);
      setClasses([]);
    }
  };

  // AI智能生成题目
  const handleAIGenerate = async () => {
    if (!selectedBook && !aiTopic) {
      alert('请选择知识库或输入主题');
      return;
    }
    
    setAiGenerating(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      const res = await fetch('/api/assignments/ai-generate', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          type: assignmentType,
          bookId: selectedBook,
          topic: aiTopic,
          questionCount: aiQuestionCount,
        }),
      });
      
      const data = await res.json();
      if (data.questions) {
        setQuestions(data.questions);
        setCreateMode('manual'); // 切换到手动编辑模式
      } else if (data.error) {
        alert(data.error);
      }
    } catch (error) {
      console.error('AI生成失败:', error);
      alert('AI生成失败，请稍后重试');
    } finally {
      setAiGenerating(false);
    }
  };

  // 添加题目
  const addQuestion = () => {
    if (!currentQuestion.content) {
      alert('请输入题目内容');
      return;
    }
    
    const newQuestion: Question = {
      id: `q-${Date.now()}`,
      type: currentQuestion.type || 'single_choice',
      content: currentQuestion.content,
      points: currentQuestion.points || 10,
      order: questions.length + 1,
      options: currentQuestion.options,
      correctAnswer: currentQuestion.correctAnswer,
      explanation: currentQuestion.explanation,
    };
    
    if (editingIndex !== null) {
      const updated = [...questions];
      updated[editingIndex] = newQuestion;
      setQuestions(updated);
      setEditingIndex(null);
    } else {
      setQuestions([...questions, newQuestion]);
    }
    
    // 重置当前题目
    setCurrentQuestion({
      type: 'single_choice',
      content: '',
      points: 10,
      options: [{ id: '1', content: '' }, { id: '2', content: '' }],
    });
  };

  // 删除题目
  const deleteQuestion = (index: number) => {
    const updated = questions.filter((_, i) => i !== index);
    setQuestions(updated.map((q, i) => ({ ...q, order: i + 1 })));
  };

  // 编辑题目
  const editQuestion = (index: number) => {
    setCurrentQuestion(questions[index]);
    setEditingIndex(index);
  };

  // 更新选项
  const updateOption = (optionIndex: number, content: string) => {
    const options = currentQuestion.options || [];
    const updated = [...options];
    updated[optionIndex] = { ...updated[optionIndex], content };
    setCurrentQuestion({ ...currentQuestion, options: updated });
  };

  // 添加选项
  const addOption = () => {
    const options = currentQuestion.options || [];
    setCurrentQuestion({
      ...currentQuestion,
      options: [...options, { id: `${options.length + 1}`, content: '' }],
    });
  };

  // 删除选项
  const removeOption = (optionIndex: number) => {
    const options = currentQuestion.options || [];
    if (options.length <= 2) {
      alert('至少保留2个选项');
      return;
    }
    setCurrentQuestion({
      ...currentQuestion,
      options: options.filter((_, i) => i !== optionIndex),
    });
  };

  // 设置正确答案
  const setCorrectAnswer = (optionId: string) => {
    if (currentQuestion.type === 'multiple_choice') {
      const current = (currentQuestion.correctAnswer as string[]) || [];
      if (current.includes(optionId)) {
        setCurrentQuestion({
          ...currentQuestion,
          correctAnswer: current.filter(id => id !== optionId),
        });
      } else {
        setCurrentQuestion({
          ...currentQuestion,
          correctAnswer: [...current, optionId],
        });
      }
    } else {
      setCurrentQuestion({ ...currentQuestion, correctAnswer: optionId });
    }
  };

  // 计算总分
  const totalPoints = questions.reduce((sum, q) => sum + (q.points || 0), 0);

  // 保存草稿
  const saveDraft = async () => {
    if (!title) {
      alert('请输入标题');
      return;
    }
    await handleSubmit('draft');
  };

  // 发布
  const publish = async () => {
    if (!title) {
      alert('请输入标题');
      return;
    }
    if (questions.length === 0) {
      alert('请至少添加一道题目');
      return;
    }
    setShowPublishModal(true);
  };

  // 提交
  const handleSubmit = async (status: 'draft' | 'published') => {
    setIsSubmitting(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      const res = await fetch('/api/assignments', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          title,
          description,
          type: assignmentType,
          questions: questions.map((q, i) => ({ ...q, order: i + 1 })),
          startTime: startTime || undefined,
          endTime: endTime || undefined,
          duration: assignmentType === 'exam' ? duration : undefined,
          settings: {
            allowLateSubmission,
            showAnswersAt: showAnswersAt || undefined,
            showScore: true,
            showRanking: false,
          },
          targetClasses: status === 'published' ? selectedClasses : undefined,
          status,
        }),
      });
      
      const data = await res.json();
      if (data.id) {
        if (status === 'published') {
          alert('发布成功！');
        } else {
          alert('草稿已保存');
        }
        router.push('/teacher/assignments');
      } else if (data.error) {
        alert(data.error);
      }
    } catch (error) {
      console.error('保存失败:', error);
      alert('保存失败，请稍后重试');
    } finally {
      setIsSubmitting(false);
      setShowPublishModal(false);
    }
  };

  if (userLoading || !user) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="text-warm-wood/50">加载中...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream-white">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-cream-white/80 backdrop-blur-xl border-b border-warm-wood/10">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={() => router.back()}
                className="p-2 rounded-lg hover:bg-warm-wood/5 transition-colors"
              >
                <ChevronRight className="w-5 h-5 text-warm-wood rotate-180" />
              </button>
              <div>
                <h1 className="text-xl font-bold text-warm-wood">
                  创建{assignmentType === 'homework' ? '作业' : assignmentType === 'exam' ? '考试' : '测验'}
                </h1>
                <p className="text-xs text-warm-wood/50">填写信息并添加题目</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={saveDraft}
                disabled={isSubmitting}
                className="px-4 py-2 text-sm font-medium text-warm-wood/70 bg-warm-wood/10 rounded-full hover:bg-warm-wood/15 transition-all"
              >
                保存草稿
              </button>
              <button
                onClick={publish}
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-morning-orange to-morning-orange/80 text-white text-sm font-bold rounded-full hover:shadow-lg hover:shadow-morning-orange/25 transition-all disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                发布
              </button>
              <UserAvatarDropdown user={user} onLogout={() => performLogout()} />
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* 左侧：基本信息和题目编辑 */}
          <div className="lg:col-span-2 space-y-6">
            {/* 类型选择 */}
            <section className="bg-cream-white rounded-xl border border-warm-wood/10 p-6">
              <h2 className="text-lg font-bold text-warm-wood mb-4">选择类型</h2>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { type: 'homework' as const, label: '作业', desc: '日常作业', color: 'sky-blue' },
                  { type: 'exam' as const, label: '考试', desc: '限时考试', color: 'coral-red' },
                  { type: 'quiz' as const, label: '测验', desc: '随堂测验', color: 'mint-green' },
                ].map(item => (
                  <button
                    key={item.type}
                    onClick={() => setAssignmentType(item.type)}
                    className={cn(
                      'p-4 rounded-xl border-2 transition-all text-left',
                      assignmentType === item.type
                        ? item.color === 'sky-blue'
                          ? 'border-sky-blue bg-sky-blue/10'
                          : item.color === 'coral-red'
                          ? 'border-coral-red bg-coral-red/10'
                          : 'border-mint-green bg-mint-green/10'
                        : 'border-warm-wood/10 hover:border-warm-wood/30'
                    )}
                  >
                    <div className="font-semibold text-warm-wood">{item.label}</div>
                    <div className="text-xs text-warm-wood/50">{item.desc}</div>
                  </button>
                ))}
              </div>
            </section>

            {/* 基本信息 */}
            <section className="bg-cream-white rounded-xl border border-warm-wood/10 p-6">
              <h2 className="text-lg font-bold text-warm-wood mb-4">基本信息</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-1">
                    标题 <span className="text-coral-red">*</span>
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={`请输入${assignmentType === 'homework' ? '作业' : assignmentType === 'exam' ? '考试' : '测验'}标题`}
                    className="w-full px-4 py-3 bg-cream-white border-2 border-warm-wood/20 rounded-xl text-warm-wood placeholder:text-warm-wood/40 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-1">
                    描述说明
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="可选，添加作业说明或注意事项"
                    rows={3}
                    className="w-full px-4 py-3 bg-cream-white border-2 border-warm-wood/20 rounded-xl text-warm-wood placeholder:text-warm-wood/40 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none resize-none"
                  />
                </div>
              </div>
            </section>

            {/* 创建方式选择 */}
            <section className="bg-cream-white rounded-xl border border-warm-wood/10 p-6">
              <h2 className="text-lg font-bold text-warm-wood mb-4">创建方式</h2>
              <div className="grid grid-cols-2 gap-4 mb-4">
                <button
                  onClick={() => setCreateMode('manual')}
                  className={cn(
                    'p-4 rounded-xl border-2 transition-all',
                    createMode === 'manual'
                      ? 'border-morning-orange bg-morning-orange/10'
                      : 'border-warm-wood/10 hover:border-warm-wood/30'
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-warm-wood/10 flex items-center justify-center">
                      <FileText className="w-5 h-5 text-warm-wood" />
                    </div>
                    <div className="text-left">
                      <div className="font-semibold text-warm-wood">手动创建</div>
                      <div className="text-xs text-warm-wood/50">逐题添加内容</div>
                    </div>
                  </div>
                </button>
                <button
                  onClick={() => setCreateMode('ai')}
                  className={cn(
                    'p-4 rounded-xl border-2 transition-all',
                    createMode === 'ai'
                      ? 'border-morning-orange bg-morning-orange/10'
                      : 'border-warm-wood/10 hover:border-warm-wood/30'
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-morning-orange/10 flex items-center justify-center">
                      <Sparkles className="w-5 h-5 text-morning-orange" />
                    </div>
                    <div className="text-left">
                      <div className="font-semibold text-warm-wood">AI智能创建</div>
                      <div className="text-xs text-warm-wood/50">基于知识库生成</div>
                    </div>
                  </div>
                </button>
              </div>

              {/* AI创建选项 */}
              <AnimatePresence>
                {createMode === 'ai' && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="space-y-4 pt-4 border-t border-warm-wood/10"
                  >
                    {/* 知识库选择 */}
                    <div>
                      <label className="block text-sm font-medium text-warm-wood mb-2">
                        <Database className="w-4 h-4 inline mr-1" />
                        选择知识库（可选）
                      </label>
                      {books.length > 0 ? (
                        <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                          {books.map(book => (
                            <button
                              key={book.id}
                              onClick={() => setSelectedBook(selectedBook === book.id ? null : book.id)}
                              className={cn(
                                'p-3 rounded-lg border text-left transition-all',
                                selectedBook === book.id
                                  ? 'border-morning-orange bg-morning-orange/10'
                                  : 'border-warm-wood/10 hover:border-warm-wood/30'
                              )}
                            >
                              <div className="font-medium text-warm-wood text-sm truncate">
                                {book.title || book.book_title}
                              </div>
                              <div className="text-xs text-warm-wood/50">
                                {book.type === 'obe_config' ? '专业配置' : 
                                 book.type === 'course_config' ? '课程大纲' : 
                                 book.type || '文档'}
                              </div>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="text-sm text-warm-wood/50 py-4 text-center border border-dashed border-warm-wood/20 rounded-lg">
                          <p>书架暂无书籍</p>
                          <button
                            onClick={() => window.open('/teacher/bookshelf', '_blank')}
                            className="text-morning-orange hover:underline mt-1"
                          >
                            前往书架上传
                          </button>
                        </div>
                      )}
                    </div>

                    {/* 主题输入 */}
                    <div>
                      <label className="block text-sm font-medium text-warm-wood mb-1">
                        或输入主题/知识点
                      </label>
                      <input
                        type="text"
                        value={aiTopic}
                        onChange={(e) => setAiTopic(e.target.value)}
                        placeholder="例如：数据结构基础、网络协议原理"
                        className="w-full px-4 py-3 bg-cream-white border-2 border-warm-wood/20 rounded-xl text-warm-wood placeholder:text-warm-wood/40 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none"
                      />
                    </div>

                    {/* 题目数量 */}
                    <div>
                      <label className="block text-sm font-medium text-warm-wood mb-1">
                        生成题目数量
                      </label>
                      <div className="flex items-center gap-2">
                        {[5, 10, 15, 20].map(num => (
                          <button
                            key={num}
                            onClick={() => setAiQuestionCount(num)}
                            className={cn(
                              'px-4 py-2 rounded-lg text-sm font-medium transition-all',
                              aiQuestionCount === num
                                ? 'bg-morning-orange text-white'
                                : 'bg-warm-wood/10 text-warm-wood hover:bg-warm-wood/15'
                            )}
                          >
                            {num}题
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 生成按钮 */}
                    <button
                      onClick={handleAIGenerate}
                      disabled={aiGenerating}
                      className="w-full py-3 bg-gradient-to-r from-morning-orange to-morning-orange/80 text-white font-bold rounded-xl hover:shadow-lg transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {aiGenerating ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          AI生成中...
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-5 h-5" />
                          开始生成
                        </>
                      )}
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>

            {/* 题目列表 */}
            <section className="bg-cream-white rounded-xl border border-warm-wood/10 p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-warm-wood">
                  题目列表
                  <span className="text-sm font-normal text-warm-wood/50 ml-2">
                    共 {questions.length} 题，{totalPoints} 分
                  </span>
                </h2>
              </div>

              {/* 已添加的题目 */}
              {questions.length > 0 && (
                <div className="space-y-3 mb-6">
                  {questions.map((q, index) => (
                    <div
                      key={q.id}
                      className="flex items-start gap-3 p-4 bg-warm-wood/5 rounded-lg group"
                    >
                      <div className="text-sm font-bold text-warm-wood/50 w-6">
                        {index + 1}.
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs px-2 py-0.5 bg-warm-wood/10 rounded text-warm-wood/60">
                            {QUESTION_TYPES.find(t => t.type === q.type)?.label}
                          </span>
                          <span className="text-xs text-warm-wood/50">{q.points}分</span>
                        </div>
                        <div className="text-sm text-warm-wood line-clamp-2">{q.content}</div>
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => editQuestion(index)}
                          className="p-1.5 hover:bg-warm-wood/10 rounded"
                        >
                          <FileText className="w-4 h-4 text-warm-wood/50" />
                        </button>
                        <button
                          onClick={() => deleteQuestion(index)}
                          className="p-1.5 hover:bg-coral-red/10 rounded"
                        >
                          <Trash2 className="w-4 h-4 text-coral-red/50" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* 添加题目表单 */}
              <div className="border border-warm-wood/10 rounded-xl p-4 space-y-4">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-warm-wood">题型：</span>
                  <div className="flex flex-wrap gap-2">
                    {QUESTION_TYPES.map(t => (
                      <button
                        key={t.type}
                        onClick={() => setCurrentQuestion({ ...currentQuestion, type: t.type })}
                        className={cn(
                          'px-3 py-1.5 rounded-lg text-sm transition-all',
                          currentQuestion.type === t.type
                            ? 'bg-morning-orange text-white'
                            : 'bg-warm-wood/10 text-warm-wood hover:bg-warm-wood/15'
                        )}
                      >
                        {t.icon} {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-1">题目内容</label>
                  <textarea
                    value={currentQuestion.content}
                    onChange={(e) => setCurrentQuestion({ ...currentQuestion, content: e.target.value })}
                    placeholder="请输入题目内容..."
                    rows={3}
                    className="w-full px-4 py-3 bg-cream-white border-2 border-warm-wood/20 rounded-xl text-warm-wood placeholder:text-warm-wood/40 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none resize-none"
                  />
                </div>

                {/* 选择题选项 */}
                {['single_choice', 'multiple_choice'].includes(currentQuestion.type || '') && (
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-2">选项</label>
                    <div className="space-y-2">
                      {currentQuestion.options?.map((opt, idx) => (
                        <div key={opt.id} className="flex items-center gap-2">
                          <button
                            onClick={() => setCorrectAnswer(opt.id)}
                            className={cn(
                              'w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-all',
                              currentQuestion.type === 'multiple_choice' ? 'rounded-md' : 'rounded-full',
                              Array.isArray(currentQuestion.correctAnswer)
                                ? currentQuestion.correctAnswer.includes(opt.id)
                                  ? 'border-mint-green bg-mint-green'
                                  : 'border-warm-wood/30'
                                : currentQuestion.correctAnswer === opt.id
                                ? 'border-mint-green bg-mint-green'
                                : 'border-warm-wood/30'
                            )}
                          >
                            {(Array.isArray(currentQuestion.correctAnswer)
                              ? currentQuestion.correctAnswer.includes(opt.id)
                              : currentQuestion.correctAnswer === opt.id) && (
                              <CheckCircle className="w-4 h-4 text-white" />
                            )}
                          </button>
                          <input
                            type="text"
                            value={opt.content}
                            onChange={(e) => updateOption(idx, e.target.value)}
                            placeholder={`选项 ${String.fromCharCode(65 + idx)}`}
                            className="flex-1 px-3 py-2 bg-cream-white border border-warm-wood/20 rounded-lg text-sm"
                          />
                          <button
                            onClick={() => removeOption(idx)}
                            className="p-1 hover:bg-coral-red/10 rounded"
                          >
                            <Trash2 className="w-4 h-4 text-coral-red/50" />
                          </button>
                        </div>
                      ))}
                      <button
                        onClick={addOption}
                        className="flex items-center gap-1 text-sm text-warm-wood/50 hover:text-warm-wood"
                      >
                        <Plus className="w-4 h-4" />
                        添加选项
                      </button>
                    </div>
                    <p className="text-xs text-warm-wood/40 mt-2">点击选项前的圆圈设置正确答案</p>
                  </div>
                )}

                {/* 判断题 */}
                {currentQuestion.type === 'true_false' && (
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-2">正确答案</label>
                    <div className="flex gap-3">
                      <button
                        onClick={() => setCurrentQuestion({ ...currentQuestion, correctAnswer: 'true' })}
                        className={cn(
                          'px-6 py-2 rounded-lg font-medium transition-all',
                          currentQuestion.correctAnswer === 'true'
                            ? 'bg-mint-green text-white'
                            : 'bg-warm-wood/10 text-warm-wood hover:bg-warm-wood/15'
                        )}
                      >
                        ✓ 正确
                      </button>
                      <button
                        onClick={() => setCurrentQuestion({ ...currentQuestion, correctAnswer: 'false' })}
                        className={cn(
                          'px-6 py-2 rounded-lg font-medium transition-all',
                          currentQuestion.correctAnswer === 'false'
                            ? 'bg-coral-red text-white'
                            : 'bg-warm-wood/10 text-warm-wood hover:bg-warm-wood/15'
                        )}
                      >
                        ✗ 错误
                      </button>
                    </div>
                  </div>
                )}

                {/* 填空题答案 */}
                {currentQuestion.type === 'fill_blank' && (
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">参考答案</label>
                    <input
                      type="text"
                      value={currentQuestion.correctAnswer as string || ''}
                      onChange={(e) => setCurrentQuestion({ ...currentQuestion, correctAnswer: e.target.value })}
                      placeholder="请输入正确答案"
                      className="w-full px-4 py-3 bg-cream-white border-2 border-warm-wood/20 rounded-xl text-warm-wood placeholder:text-warm-wood/40 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none"
                    />
                  </div>
                )}

                {/* 分值 */}
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <label className="text-sm font-medium text-warm-wood">分值：</label>
                    <input
                      type="number"
                      value={currentQuestion.points}
                      onChange={(e) => setCurrentQuestion({ ...currentQuestion, points: Number(e.target.value) })}
                      min={1}
                      max={100}
                      className="w-20 px-3 py-2 bg-cream-white border border-warm-wood/20 rounded-lg text-sm text-center"
                    />
                    <span className="text-sm text-warm-wood/50">分</span>
                  </div>
                </div>

                {/* 添加按钮 */}
                <button
                  onClick={addQuestion}
                  className="w-full py-3 bg-warm-wood/10 text-warm-wood font-medium rounded-xl hover:bg-warm-wood/15 transition-all flex items-center justify-center gap-2"
                >
                  <Plus className="w-5 h-5" />
                  {editingIndex !== null ? '更新题目' : '添加题目'}
                </button>
              </div>
            </section>
          </div>

          {/* 右侧：发布设置 */}
          <div className="space-y-6">
            {/* 时间设置 */}
            <section className="bg-cream-white rounded-xl border border-warm-wood/10 p-6">
              <h2 className="text-lg font-bold text-warm-wood mb-4 flex items-center gap-2">
                <Clock className="w-5 h-5" />
                时间设置
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-1">开始时间</label>
                  <input
                    type="datetime-local"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-4 py-3 bg-cream-white border-2 border-warm-wood/20 rounded-xl text-warm-wood"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-1">截止时间</label>
                  <input
                    type="datetime-local"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-4 py-3 bg-cream-white border-2 border-warm-wood/20 rounded-xl text-warm-wood"
                  />
                </div>
                {assignmentType === 'exam' && (
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">
                      考试时长（分钟）
                    </label>
                    <input
                      type="number"
                      value={duration}
                      onChange={(e) => setDuration(Number(e.target.value))}
                      min={10}
                      max={180}
                      className="w-full px-4 py-3 bg-cream-white border-2 border-warm-wood/20 rounded-xl text-warm-wood"
                    />
                  </div>
                )}
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowLateSubmission}
                    onChange={(e) => setAllowLateSubmission(e.target.checked)}
                    className="w-4 h-4 rounded border-warm-wood/30"
                  />
                  <span className="text-sm text-warm-wood">允许迟交</span>
                </label>
              </div>
            </section>

            {/* 答案设置 */}
            <section className="bg-cream-white rounded-xl border border-warm-wood/10 p-6">
              <h2 className="text-lg font-bold text-warm-wood mb-4 flex items-center gap-2">
                <Settings className="w-5 h-5" />
                其他设置
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-1">显示答案时间</label>
                  <input
                    type="datetime-local"
                    value={showAnswersAt}
                    onChange={(e) => setShowAnswersAt(e.target.value)}
                    className="w-full px-4 py-3 bg-cream-white border-2 border-warm-wood/20 rounded-xl text-warm-wood"
                  />
                  <p className="text-xs text-warm-wood/40 mt-1">留空则不自动显示答案</p>
                </div>
              </div>
            </section>

            {/* 题目统计 */}
            <section className="bg-cream-white rounded-xl border border-warm-wood/10 p-6">
              <h2 className="text-lg font-bold text-warm-wood mb-4">题目统计</h2>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-warm-wood/60">题目总数</span>
                  <span className="font-medium text-warm-wood">{questions.length} 题</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-warm-wood/60">总分值</span>
                  <span className="font-medium text-warm-wood">{totalPoints} 分</span>
                </div>
                {questions.length > 0 && (
                  <div className="pt-2 border-t border-warm-wood/10 mt-2">
                    <div className="text-xs text-warm-wood/50 mb-1">题型分布</div>
                    {Object.entries(
                      questions.reduce((acc, q) => {
                        acc[q.type] = (acc[q.type] || 0) + 1;
                        return acc;
                      }, {} as Record<string, number>)
                    ).map(([type, count]) => (
                      <div key={type} className="flex justify-between text-xs">
                        <span className="text-warm-wood/60">
                          {QUESTION_TYPES.find(t => t.type === type)?.label}
                        </span>
                        <span className="text-warm-wood">{count} 题</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      </main>

      {/* 发布弹窗 */}
      <AnimatePresence>
        {showPublishModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-warm-wood/30 flex items-center justify-center z-50 p-4"
            onClick={() => setShowPublishModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-cream-white rounded-2xl p-6 w-full max-w-lg border border-warm-wood/10 shadow-xl"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-bold text-warm-wood">发布设置</h3>
                <button
                  onClick={() => setShowPublishModal(false)}
                  className="p-1 text-warm-wood/40 hover:text-warm-wood"
                >
                  ✕
                </button>
              </div>

              {/* 班级选择 */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-warm-wood mb-2">
                  <Users className="w-4 h-4 inline mr-1" />
                  发布到班级
                </label>
                {classes.length > 0 ? (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {classes.map(cls => (
                      <label
                        key={cls.id}
                        className="flex items-center gap-3 p-3 bg-warm-wood/5 rounded-lg cursor-pointer hover:bg-warm-wood/10 transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={selectedClasses.includes(cls.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedClasses([...selectedClasses, cls.id]);
                            } else {
                              setSelectedClasses(selectedClasses.filter(id => id !== cls.id));
                            }
                          }}
                          className="w-4 h-4 rounded"
                        />
                        <div className="flex-1">
                          <div className="font-medium text-warm-wood">{cls.name}</div>
                          <div className="text-xs text-warm-wood/50">{cls.student_count} 名学生</div>
                        </div>
                      </label>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-warm-wood/50">
                    <Users className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    暂无班级，将发布给所有学生
                  </div>
                )}
              </div>

              {/* 发布信息确认 */}
              <div className="bg-warm-wood/5 rounded-lg p-4 mb-6">
                <div className="text-sm space-y-1">
                  <div className="flex justify-between">
                    <span className="text-warm-wood/60">类型</span>
                    <span className="text-warm-wood font-medium">
                      {assignmentType === 'homework' ? '作业' : assignmentType === 'exam' ? '考试' : '测验'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-warm-wood/60">题目</span>
                    <span className="text-warm-wood font-medium">{questions.length} 题</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-warm-wood/60">总分</span>
                    <span className="text-warm-wood font-medium">{totalPoints} 分</span>
                  </div>
                  {endTime && (
                    <div className="flex justify-between">
                      <span className="text-warm-wood/60">截止时间</span>
                      <span className="text-warm-wood font-medium">
                        {new Date(endTime).toLocaleString('zh-CN')}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setShowPublishModal(false)}
                  className="flex-1 py-2.5 text-sm font-bold text-warm-wood/60 bg-warm-wood/10 rounded-xl hover:bg-warm-wood/15 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={() => handleSubmit('published')}
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-morning-orange to-morning-orange/80 rounded-xl hover:shadow-lg disabled:opacity-50 transition-all"
                >
                  {isSubmitting ? '发布中...' : '确认发布'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
