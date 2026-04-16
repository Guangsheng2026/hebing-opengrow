'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Loader2,
  BookOpen,
  Users,
  GraduationCap,
  Lightbulb,
  MessageCircle,
  Sparkles,
  HelpCircle,
  Library,
  Search,
  Check,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// 教学风格选项
const TEACHING_STYLES = [
  { value: 'traditional', label: '传统教学', desc: '系统讲解知识点，循序渐进' },
  { value: 'project_based', label: '项目化教学', desc: '以项目驱动学习，实践为主' },
  { value: 'inquiry_based', label: '探究式教学', desc: '引导思考，主动发现知识' },
  { value: 'flipped', label: '翻转课堂', desc: '先学后教，课堂讨论为主' },
];

// 语言风格选项
const LANGUAGE_STYLES = [
  { value: 'formal', label: '正式严谨', desc: '学术化表达，严谨专业', icon: GraduationCap },
  { value: 'friendly', label: '亲切友好', desc: '像朋友一样交流，轻松易懂', icon: MessageCircle },
  { value: 'humorous', label: '幽默风趣', desc: '加入有趣的比喻和调侃', icon: Sparkles },
  { value: 'storytelling', label: '故事化', desc: '用故事串联知识点', icon: Lightbulb },
];

// 适用对象选项
const TARGET_AUDIENCES = [
  '小学低年级（1-3年级）',
  '小学高年级（4-6年级）',
  '初中生',
  '高中生',
  '中职生',
  '高职生',
  '大学本科生',
  '研究生',
  '职场人士',
  '自学者',
];

// 写作要求选项
const WRITING_REQUIREMENTS = [
  { key: 'use_examples', label: '多举例子', desc: '每个概念至少配一个实例' },
  { key: 'use_stories', label: '使用故事', desc: '用故事引入和串联知识点' },
  { key: 'use_analogies', label: '使用类比', desc: '用生活类比解释抽象概念' },
  { key: 'avoid_jargon', label: '避免术语堆砌', desc: '用通俗语言替代专业术语' },
  { key: 'interactive_questions', label: '加入互动问题', desc: '在关键处设置思考题' },
  { key: 'real_world_connections', label: '联系实际应用', desc: '展示知识在现实中的用途' },
];

// 书架书籍接口
interface BookshelfBook {
  id: string;
  title: string;
  author?: string;
  file_type: string;
  book_type?: 'document' | 'obe_config' | 'course_config';
  typeLabel?: string;
  typeIcon?: string;
}

interface CreateTextbookDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: TextbookFormData) => Promise<void>;
  isCreating?: boolean;
  creatingMessage?: string; // 创建过程中的提示信息
  userId?: string; // 当前用户ID，用于获取书架列表
  defaultTitle?: string; // 默认标题（从课程跳转时使用）
  defaultSubject?: string; // 默认学科（专业名称）
  defaultGrade?: string; // 默认年级（学期）
  defaultChapterCount?: number; // 默认章节数量
  courseId?: string; // 关联课程ID
}

export interface TextbookFormData {
  title: string;
  subject: string;
  grade: string;
  target_audience: string;
  chapter_count: number;
  teaching_style: 'traditional' | 'project_based' | 'inquiry_based' | 'flipped';
  language_style: 'formal' | 'friendly' | 'humorous' | 'storytelling';
  writing_requirements: {
    use_examples: boolean;
    use_stories: boolean;
    use_analogies: boolean;
    avoid_jargon: boolean;
    interactive_questions: boolean;
    real_world_connections: boolean;
  };
  // 知识库相关
  use_knowledge_base: boolean;
  selected_books: string[]; // 选中的书籍ID列表
}

const defaultFormData: TextbookFormData = {
  title: '',
  subject: '',
  grade: '',
  target_audience: '大学本科生',
  chapter_count: 8,
  teaching_style: 'traditional',
  language_style: 'friendly',
  writing_requirements: {
    use_examples: true,
    use_stories: false,
    use_analogies: true,
    avoid_jargon: true,
    interactive_questions: true,
    real_world_connections: true,
  },
  use_knowledge_base: false,
  selected_books: [],
};

export function CreateTextbookDialog({
  open,
  onClose,
  onSubmit,
  isCreating = false,
  creatingMessage = '创建中...',
  userId,
  defaultTitle,
  defaultSubject,
  defaultGrade,
  defaultChapterCount,
  courseId,
}: CreateTextbookDialogProps) {
  const [formData, setFormData] = useState<TextbookFormData>(defaultFormData);
  const [step, setStep] = useState(1);
  const totalSteps = 4; // 增加一步用于知识库选择
  const [bookshelfBooks, setBookshelfBooks] = useState<BookshelfBook[]>([]);
  const [loadingBooks, setLoadingBooks] = useState(false);

  // 重置表单
  useEffect(() => {
    if (!open) {
      setTimeout(() => {
        setFormData(defaultFormData);
        setStep(1);
        setBookshelfBooks([]);
      }, 200);
    }
  }, [open]);

  // 单独处理默认值（从课程跳转时自动填充）
  useEffect(() => {
    if (open) {
      setFormData(prev => ({
        ...prev,
        title: defaultTitle || prev.title,
        subject: defaultSubject || prev.subject,
        grade: defaultGrade || prev.grade,
        chapter_count: defaultChapterCount || prev.chapter_count,
      }));
    }
  }, [open, defaultTitle, defaultSubject, defaultGrade, defaultChapterCount]);

  // 当开启知识库时，获取书架书籍列表
  useEffect(() => {
    if (formData.use_knowledge_base && bookshelfBooks.length === 0 && userId) {
      fetchBookshelfBooks();
    }
  }, [formData.use_knowledge_base, userId]);

  const fetchBookshelfBooks = async () => {
    if (!userId) return;
    setLoadingBooks(true);
    try {
      const response = await fetch(`/api/bookshelf/list?userId=${userId}`);
      if (response.ok) {
        const data = await response.json();
        // 处理所有书籍，添加类型信息
        const allBooks = (data.books || []).map((book: any) => ({
          id: book.id,
          title: book.book_title,
          author: book.book_author,
          file_type: book.book_format,
          book_type: book.book_type || 'document',
          typeLabel: book.typeLabel || '文档',
          typeIcon: book.typeIcon || '📚',
        }));
        setBookshelfBooks(allBooks);
      }
    } catch (error) {
      console.error('获取书架列表失败:', error);
    } finally {
      setLoadingBooks(false);
    }
  };

  const toggleBookSelection = (bookId: string) => {
    setFormData(prev => ({
      ...prev,
      selected_books: prev.selected_books.includes(bookId)
        ? prev.selected_books.filter(id => id !== bookId)
        : [...prev.selected_books, bookId],
    }));
  };

  const handleSubmit = async () => {
    await onSubmit(formData);
  };

  const toggleRequirement = (key: keyof TextbookFormData['writing_requirements']) => {
    setFormData(prev => ({
      ...prev,
      writing_requirements: {
        ...prev.writing_requirements,
        [key]: !prev.writing_requirements[key],
      },
    }));
  };

  const canProceed = () => {
    if (step === 1) {
      return formData.title.trim().length >= 2;
    }
    if (step === 2) {
      return formData.target_audience.trim().length > 0;
    }
    if (step === 4) {
      // 如果启用了知识库，必须至少选择一本书
      if (formData.use_knowledge_base) {
        return formData.selected_books.length > 0;
      }
    }
    return true;
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/50 dark:bg-black/70 flex items-center justify-center z-50 p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            onClick={e => e.stopPropagation()}
            className="bg-white dark:bg-gray-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden shadow-2xl"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-chart-3 flex items-center justify-center">
                  <BookOpen className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">创建新教学资源</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    步骤 {step} / {totalSteps}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                disabled={isCreating}
                className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Progress Bar */}
            <div className="px-6 pt-4">
              <div className="flex gap-2">
                {[1, 2, 3, 4].map(s => (
                  <div
                    key={s}
                    className={cn(
                      'flex-1 h-1.5 rounded-full transition-colors',
                      s <= step ? 'bg-primary' : 'bg-gray-200 dark:bg-gray-700'
                    )}
                  />
                ))}
              </div>
            </div>

            {/* Content */}
            <div className="p-6 overflow-y-auto max-h-[60vh]">
              {/* Step 1: 基本信息 */}
              {step === 1 && (
                <div className="space-y-5">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                      教学资源名称 <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.title}
                      onChange={e => setFormData(prev => ({ ...prev, title: e.target.value }))}
                      placeholder="例如：《Python 编程基础》"
                      className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                      autoFocus
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                        学科
                      </label>
                      <input
                        type="text"
                        value={formData.subject}
                        onChange={e => setFormData(prev => ({ ...prev, subject: e.target.value }))}
                        placeholder="例如：计算机科学"
                        className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                        年级/级别
                      </label>
                      <input
                        type="text"
                        value={formData.grade}
                        onChange={e => setFormData(prev => ({ ...prev, grade: e.target.value }))}
                        placeholder="例如：大一"
                        className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                      章节数量
                    </label>
                    <div className="flex items-center gap-4">
                      <input
                        type="range"
                        min={3}
                        max={20}
                        value={formData.chapter_count}
                        onChange={e => setFormData(prev => ({ ...prev, chapter_count: parseInt(e.target.value) }))}
                        className="flex-1 h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer accent-primary"
                      />
                      <span className="w-12 text-center font-bold text-primary text-lg">
                        {formData.chapter_count}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">建议 6-12 章，便于学习和记忆</p>
                  </div>
                </div>
              )}

              {/* Step 2: 教学对象与风格 */}
              {step === 2 && (
                <div className="space-y-5">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                      适用对象 <span className="text-red-500">*</span>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {TARGET_AUDIENCES.map(audience => (
                        <button
                          key={audience}
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, target_audience: audience }))}
                          className={cn(
                            'px-4 py-2.5 rounded-xl border-2 text-sm text-left transition-all',
                            formData.target_audience === audience
                              ? 'border-primary bg-primary/10 text-primary font-medium'
                              : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                          )}
                        >
                          {audience}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                      <GraduationCap className="w-4 h-4 inline mr-1" />
                      教学风格
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      {TEACHING_STYLES.map(style => (
                        <button
                          key={style.value}
                          type="button"
                          onClick={() => setFormData(prev => ({ 
                            ...prev, 
                            teaching_style: style.value as TextbookFormData['teaching_style']
                          }))}
                          className={cn(
                            'p-4 rounded-xl border-2 text-left transition-all',
                            formData.teaching_style === style.value
                              ? 'border-primary bg-primary/10'
                              : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                          )}
                        >
                          <div className="font-semibold text-gray-900 dark:text-gray-100 text-sm">
                            {style.label}
                          </div>
                          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            {style.desc}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Step 3: 语言风格与写作要求 */}
              {step === 3 && (
                <div className="space-y-5">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                      <MessageCircle className="w-4 h-4 inline mr-1" />
                      语言风格
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      {LANGUAGE_STYLES.map(style => {
                        const Icon = style.icon;
                        return (
                          <button
                            key={style.value}
                            type="button"
                            onClick={() => setFormData(prev => ({ 
                              ...prev, 
                              language_style: style.value as TextbookFormData['language_style']
                            }))}
                            className={cn(
                              'p-4 rounded-xl border-2 text-left transition-all',
                              formData.language_style === style.value
                                ? 'border-primary bg-primary/10'
                                : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                            )}
                          >
                            <div className="flex items-center gap-2">
                              <Icon className={cn(
                                'w-4 h-4',
                                formData.language_style === style.value 
                                  ? 'text-primary' 
                                  : 'text-gray-400'
                              )} />
                              <span className="font-semibold text-gray-900 dark:text-gray-100 text-sm">
                                {style.label}
                              </span>
                            </div>
                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                              {style.desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                      <HelpCircle className="w-4 h-4 inline mr-1" />
                      写作要求
                    </label>
                    <p className="text-xs text-gray-500 mb-3">
                      选择希望在教学资源中强调的写作特点（可多选）
                    </p>
                    <div className="space-y-2">
                      {WRITING_REQUIREMENTS.map(req => (
                        <button
                          key={req.key}
                          type="button"
                          onClick={() => toggleRequirement(req.key as keyof TextbookFormData['writing_requirements'])}
                          className={cn(
                            'w-full p-3 rounded-xl border-2 text-left transition-all flex items-center gap-3',
                            formData.writing_requirements[req.key as keyof TextbookFormData['writing_requirements']]
                              ? 'border-primary bg-primary/10'
                              : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                          )}
                        >
                          <div className={cn(
                            'w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors',
                            formData.writing_requirements[req.key as keyof TextbookFormData['writing_requirements']]
                              ? 'border-primary bg-primary'
                              : 'border-gray-300 dark:border-gray-600'
                          )}>
                            {formData.writing_requirements[req.key as keyof TextbookFormData['writing_requirements']] && (
                              <svg className="w-3 h-3 text-white" viewBox="0 0 12 12" fill="none">
                                <path d="M2 6L5 9L10 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                              </svg>
                            )}
                          </div>
                          <div>
                            <div className="font-medium text-gray-900 dark:text-gray-100 text-sm">
                              {req.label}
                            </div>
                            <div className="text-xs text-gray-500 dark:text-gray-400">
                              {req.desc}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Step 4: 知识库设置 */}
              {step === 4 && (
                <div className="space-y-5">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                      <Library className="w-4 h-4 inline mr-1" />
                      知识库模式
                    </label>
                    <p className="text-xs text-gray-500 mb-3">
                      开启后，AI 将基于您书架中的书籍生成教学资源内容，确保内容更加准确和专业
                    </p>
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ 
                        ...prev, 
                        use_knowledge_base: !prev.use_knowledge_base,
                        selected_books: prev.use_knowledge_base ? [] : prev.selected_books,
                      }))}
                      className={cn(
                        'w-full p-4 rounded-xl border-2 text-left transition-all',
                        formData.use_knowledge_base
                          ? 'border-primary bg-primary/10'
                          : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-gray-900 dark:text-gray-100 text-sm">
                            启用知识库
                          </div>
                          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            基于书架书籍生成教学资源内容
                          </div>
                        </div>
                        <div className={cn(
                          'w-12 h-7 rounded-full transition-colors relative',
                          formData.use_knowledge_base ? 'bg-primary' : 'bg-gray-300 dark:bg-gray-600'
                        )}>
                          <div className={cn(
                            'w-5 h-5 rounded-full bg-white shadow-sm absolute top-1 transition-all',
                            formData.use_knowledge_base ? 'left-6' : 'left-1'
                          )} />
                        </div>
                      </div>
                    </button>
                  </div>

                  {formData.use_knowledge_base && (
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                        <Search className="w-4 h-4 inline mr-1" />
                        选择参考内容
                      </label>
                      <p className="text-xs text-gray-500 mb-3">
                        选择希望作为参考的内容（可多选）
                      </p>
                      
                      {loadingBooks ? (
                        <div className="flex items-center justify-center py-8">
                          <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
                          <span className="ml-2 text-sm text-gray-500">加载书架...</span>
                        </div>
                      ) : bookshelfBooks.length === 0 ? (
                        <div className="text-center py-8 bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-gray-200 dark:border-gray-700">
                          <Library className="w-10 h-10 mx-auto text-gray-300 dark:text-gray-600 mb-2" />
                          <p className="text-sm text-gray-500">书架中暂无内容</p>
                          <p className="text-xs text-gray-400 mt-1">请先上传电子书或导入OBE配置</p>
                        </div>
                      ) : (
                        <div className="space-y-4 max-h-[320px] overflow-y-auto">
                          {/* 分类展示 */}
                          {(() => {
                            // 按类型分组
                            const documents = bookshelfBooks.filter(b => b.book_type === 'document' || !b.book_type);
                            const obeConfigs = bookshelfBooks.filter(b => b.book_type === 'obe_config');
                            const courseConfigs = bookshelfBooks.filter(b => b.book_type === 'course_config');
                            
                            return (
                              <>
                                {/* OBE 专业配置 */}
                                {obeConfigs.length > 0 && (
                                  <div>
                                    <div className="flex items-center gap-2 mb-2 px-1">
                                      <span className="text-base">🎓</span>
                                      <span className="text-xs font-semibold text-gray-600 dark:text-gray-400">专业配置（来自OBE系统）</span>
                                    </div>
                                    <div className="space-y-2">
                                      {obeConfigs.map(book => (
                                        <button
                                          key={book.id}
                                          type="button"
                                          onClick={() => toggleBookSelection(book.id)}
                                          className={cn(
                                            'w-full p-3 rounded-xl border-2 text-left transition-all flex items-center gap-3',
                                            formData.selected_books.includes(book.id)
                                              ? 'border-primary bg-primary/10'
                                              : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                                          )}
                                        >
                                          <div className={cn(
                                            'w-5 h-5 rounded border-2 flex items-center justify-center transition-colors',
                                            formData.selected_books.includes(book.id)
                                              ? 'border-primary bg-primary'
                                              : 'border-gray-300 dark:border-gray-600'
                                          )}>
                                            {formData.selected_books.includes(book.id) && (
                                              <Check className="w-3 h-3 text-white" />
                                            )}
                                          </div>
                                          <div className="flex-1 min-w-0">
                                            <div className="font-medium text-gray-900 dark:text-gray-100 text-sm truncate">
                                              {book.title}
                                            </div>
                                            <div className="text-xs text-gray-500 dark:text-gray-400">
                                              包含培养目标、毕业要求、课程体系等
                                            </div>
                                          </div>
                                          <span className="px-2 py-0.5 text-xs bg-chart-4/10 text-chart-4 rounded">
                                            OBE
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                                
                                {/* 课程大纲 */}
                                {courseConfigs.length > 0 && (
                                  <div>
                                    <div className="flex items-center gap-2 mb-2 px-1">
                                      <span className="text-base">📖</span>
                                      <span className="text-xs font-semibold text-gray-600 dark:text-gray-400">课程大纲</span>
                                    </div>
                                    <div className="space-y-2">
                                      {courseConfigs.map(book => (
                                        <button
                                          key={book.id}
                                          type="button"
                                          onClick={() => toggleBookSelection(book.id)}
                                          className={cn(
                                            'w-full p-3 rounded-xl border-2 text-left transition-all flex items-center gap-3',
                                            formData.selected_books.includes(book.id)
                                              ? 'border-primary bg-primary/10'
                                              : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                                          )}
                                        >
                                          <div className={cn(
                                            'w-5 h-5 rounded border-2 flex items-center justify-center transition-colors',
                                            formData.selected_books.includes(book.id)
                                              ? 'border-primary bg-primary'
                                              : 'border-gray-300 dark:border-gray-600'
                                          )}>
                                            {formData.selected_books.includes(book.id) && (
                                              <Check className="w-3 h-3 text-white" />
                                            )}
                                          </div>
                                          <div className="flex-1 min-w-0">
                                            <div className="font-medium text-gray-900 dark:text-gray-100 text-sm truncate">
                                              {book.title}
                                            </div>
                                            {book.author && (
                                              <div className="text-xs text-gray-500 dark:text-gray-400">
                                                {book.author}
                                              </div>
                                            )}
                                          </div>
                                          <span className="px-2 py-0.5 text-xs bg-chart-1/10 text-chart-1 rounded">
                                            大纲
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                                
                                {/* 我的书籍 */}
                                {documents.length > 0 && (
                                  <div>
                                    <div className="flex items-center gap-2 mb-2 px-1">
                                      <span className="text-base">📚</span>
                                      <span className="text-xs font-semibold text-gray-600 dark:text-gray-400">我的书籍</span>
                                    </div>
                                    <div className="space-y-2">
                                      {documents.map(book => (
                                        <button
                                          key={book.id}
                                          type="button"
                                          onClick={() => toggleBookSelection(book.id)}
                                          className={cn(
                                            'w-full p-3 rounded-xl border-2 text-left transition-all flex items-center gap-3',
                                            formData.selected_books.includes(book.id)
                                              ? 'border-primary bg-primary/10'
                                              : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                                          )}
                                        >
                                          <div className={cn(
                                            'w-5 h-5 rounded border-2 flex items-center justify-center transition-colors',
                                            formData.selected_books.includes(book.id)
                                              ? 'border-primary bg-primary'
                                              : 'border-gray-300 dark:border-gray-600'
                                          )}>
                                            {formData.selected_books.includes(book.id) && (
                                              <Check className="w-3 h-3 text-white" />
                                            )}
                                          </div>
                                          <div className="flex-1 min-w-0">
                                            <div className="font-medium text-gray-900 dark:text-gray-100 text-sm truncate">
                                              {book.title}
                                            </div>
                                            {book.author && (
                                              <div className="text-xs text-gray-500 dark:text-gray-400">
                                                {book.author}
                                              </div>
                                            )}
                                          </div>
                                          <span className="text-xs text-gray-400 uppercase">
                                            {book.file_type}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-700 flex justify-between items-center">
              <button
                onClick={() => setStep(prev => prev - 1)}
                disabled={step === 1 || isCreating}
                className={cn(
                  'px-4 py-2 text-sm font-medium rounded-lg transition-colors',
                  step === 1 ? 'invisible' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
                )}
              >
                上一步
              </button>
              
              <div className="flex gap-3">
                <button
                  onClick={onClose}
                  disabled={isCreating}
                  className="px-5 py-2.5 text-sm font-bold text-gray-600 dark:text-gray-400 bg-gray-100 dark:bg-gray-700 rounded-xl hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors disabled:opacity-50"
                >
                  取消
                </button>
                
                {step < totalSteps ? (
                  <button
                    onClick={() => setStep(prev => prev + 1)}
                    disabled={!canProceed()}
                    className="px-6 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-primary to-chart-3 rounded-xl hover:shadow-lg hover:shadow-primary/25 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                  >
                    下一步
                  </button>
                ) : (
                  <button
                    onClick={handleSubmit}
                    disabled={!canProceed() || isCreating}
                    className="px-6 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-primary to-chart-3 rounded-xl hover:shadow-lg hover:shadow-primary/25 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
                  >
                    {isCreating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {creatingMessage}
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        创建并生成大纲
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
