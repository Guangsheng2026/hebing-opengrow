'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Edit, Eye, Sparkles, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import dynamic from 'next/dynamic';
import { ContentPlaceholder } from './content-placeholder';

const MarkdownRenderer = dynamic(
  () => import('@/components/markdown-renderer').then((mod) => mod.MarkdownRenderer),
  { ssr: false, loading: () => <div className="animate-pulse bg-gray-100 h-32 rounded" /> }
);

const InlineExercise = dynamic(
  () => import('@/components/inline-exercise').then((mod) => mod.InlineExercise),
  { ssr: false, loading: () => <div className="animate-pulse bg-indigo-100 h-32 rounded-xl" /> }
);

interface ContentPageViewerProps {
  content: string;
  mode: 'preview' | 'edit';
  onModeChange: (mode: 'preview' | 'edit') => void;
  onContentChange: (content: string) => void;
  onGenerate?: () => void;
  isGenerating?: boolean;
  // 编辑工具栏
  showEditToolbar?: boolean;
  onInsertImage?: (url: string, alt: string) => void;
  onOpenResourcePanel?: () => void;
  onOpenExercisePanel?: () => void;
  onOpenImageDialog?: () => void;
  // 全屏
  showFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  // 是否为教师预览模式（显示习题答案）
  isTeacherPreview?: boolean;
  // 章节ID（用于加载习题）
  chapterId?: string;
  // 章节配图
  images?: string[];
  // 图片生成状态
  isGeneratingImages?: boolean;
  // 习题生成状态
  isGeneratingExercises?: boolean;
}

/**
 * 将内容按段落分割，并按屏幕高度分页
 */
function paginateContent(content: string, charsPerScreen: number): string[] {
  if (!content) return [''];
  
  // 按段落分割（保留空行）
  const paragraphs = content.split(/\n\n+/);
  const pages: string[] = [];
  let currentPage = '';
  let currentLength = 0;
  
  for (const paragraph of paragraphs) {
    const paragraphLength = paragraph.length;
    
    // 如果当前页为空，直接添加（即使段落很长也要显示）
    if (currentPage === '') {
      currentPage = paragraph;
      currentLength = paragraphLength;
    }
    // 如果添加这个段落不会超出限制，则添加
    else if (currentLength + paragraphLength + 2 <= charsPerScreen) {
      currentPage += '\n\n' + paragraph;
      currentLength += paragraphLength + 2;
    }
    // 否则，开始新的一页
    else {
      pages.push(currentPage);
      currentPage = paragraph;
      currentLength = paragraphLength;
    }
  }
  
  // 添加最后一页
  if (currentPage) {
    pages.push(currentPage);
  }
  
  return pages.length > 0 ? pages : [''];
}

export function ContentPageViewer({
  content,
  mode,
  onModeChange,
  onContentChange,
  onGenerate,
  isGenerating = false,
  showEditToolbar = false,
  onOpenResourcePanel,
  onOpenExercisePanel,
  onOpenImageDialog,
  showFullscreen = false,
  onToggleFullscreen,
  isTeacherPreview = false,
  chapterId,
  images = [],
  isGeneratingImages = false,
  isGeneratingExercises = false,
}: ContentPageViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  
  // 分页状态
  const [currentPage, setCurrentPage] = useState(0);
  
  // 每屏约显示的字符数（可根据实际渲染效果调整）
  const CHARS_PER_SCREEN = 1000;
  
  // 计算分页内容
  const pages = useMemo(() => {
    if (!content || mode === 'edit') return [content || ''];
    return paginateContent(content, CHARS_PER_SCREEN);
  }, [content, mode]);
  
  const totalPages = pages.length;
  const currentPageContent = pages[currentPage] || '';
  
  // 内容变化时重置页码
  useEffect(() => {
    setCurrentPage(0);
  }, [content]);

  // 翻页
  const goToPage = useCallback((page: number) => {
    setCurrentPage(Math.max(0, Math.min(page, totalPages - 1)));
  }, [totalPages]);
  
  const nextPage = useCallback(() => {
    goToPage(currentPage + 1);
  }, [currentPage, goToPage]);
  
  const prevPage = useCallback(() => {
    goToPage(currentPage - 1);
  }, [currentPage, goToPage]);
  
  // 键盘快捷键
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (mode === 'edit') return;
      
      // 忽略在输入框中的按键
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        nextPage();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        prevPage();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, nextPage, prevPage]);

  // 插入Markdown语法
  const insertMarkdown = (syntax: string, placeholder: string = '') => {
    if (!textareaRef.current) return;
    
    const textarea = textareaRef.current;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = content;
    const selectedText = text.substring(start, end);
    
    let newText = '';
    let cursorOffset = 0;
    
    switch (syntax) {
      case 'bold':
        newText = `**${selectedText || placeholder}**`;
        cursorOffset = selectedText ? newText.length : 2;
        break;
      case 'italic':
        newText = `*${selectedText || placeholder}*`;
        cursorOffset = selectedText ? newText.length : 1;
        break;
      case 'heading':
        newText = `## ${selectedText || placeholder}`;
        cursorOffset = 3;
        break;
      case 'formula':
        newText = `$$${selectedText || 'x^2'}$$`;
        cursorOffset = 2;
        break;
      case 'inline-formula':
        newText = `$${selectedText || 'x^2'}$`;
        cursorOffset = 1;
        break;
      default:
        newText = syntax;
    }
    
    const updated = text.substring(0, start) + newText + text.substring(end);
    onContentChange(updated);
    
    setTimeout(() => {
      textarea.focus();
      const newPos = start + cursorOffset;
      textarea.setSelectionRange(newPos, newPos);
    }, 0);
  };

  return (
    <div ref={containerRef} className={cn(
      "h-full flex flex-col bg-white dark:bg-gray-800/50",
      showFullscreen && "fixed inset-0 z-50"
    )}>
      {/* 工具栏 */}
      <div className="h-12 px-4 flex items-center justify-between border-b border-gray-100 dark:border-gray-700 bg-gray-50/80 shrink-0">
        <div className="flex items-center gap-2">
          {/* 模式切换 */}
          <div className="flex items-center bg-gray-100 dark:bg-gray-700 rounded-lg p-0.5">
            <button
              onClick={() => onModeChange('preview')}
              className={cn(
                'px-3 py-1.5 text-xs font-bold rounded-md transition-colors flex items-center gap-1',
                mode === 'preview'
                  ? 'bg-white dark:bg-gray-600 text-gray-800 dark:text-gray-200 shadow-sm'
                  : 'text-gray-500 dark:text-gray-400'
              )}
            >
              <Eye className="w-3 h-3" /> 预览
            </button>
            <button
              onClick={() => onModeChange('edit')}
              className={cn(
                'px-3 py-1.5 text-xs font-bold rounded-md transition-colors flex items-center gap-1',
                mode === 'edit'
                  ? 'bg-white dark:bg-gray-600 text-gray-800 dark:text-gray-200 shadow-sm'
                  : 'text-gray-500 dark:text-gray-400'
              )}
            >
              <Edit className="w-3 h-3" /> 编辑
            </button>
          </div>
          
          {/* 编辑工具栏 */}
          {mode === 'edit' && showEditToolbar && (
            <div className="flex items-center gap-1 ml-2">
              <button onClick={() => insertMarkdown('bold', '粗体')} className="px-2 py-1 text-sm font-bold hover:bg-gray-200 dark:hover:bg-gray-600 rounded">B</button>
              <button onClick={() => insertMarkdown('italic', '斜体')} className="px-2 py-1 text-sm italic hover:bg-gray-200 dark:hover:bg-gray-600 rounded">I</button>
              <button onClick={() => insertMarkdown('heading', '标题')} className="px-2 py-1 text-sm font-bold hover:bg-gray-200 dark:hover:bg-gray-600 rounded">H</button>
              <div className="w-px h-4 bg-gray-300 dark:bg-gray-600 mx-1" />
              <button onClick={() => insertMarkdown('formula', 'x^2')} className="px-2 py-1 text-sm hover:bg-gray-200 dark:hover:bg-gray-600 rounded">$$</button>
              <button onClick={() => insertMarkdown('inline-formula', 'x')} className="px-2 py-1 text-sm hover:bg-gray-200 dark:hover:bg-gray-600 rounded">$</button>
              <div className="w-px h-4 bg-gray-300 dark:bg-gray-600 mx-1" />
              {onOpenImageDialog && (
                <button onClick={onOpenImageDialog} className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-indigo-600 bg-indigo-50 dark:bg-indigo-900/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded transition-colors" title="使用AI生成图片并插入">
                  <Sparkles className="w-3.5 h-3.5" />
                  AI生图
                </button>
              )}
              {onOpenResourcePanel && (
                <button onClick={onOpenResourcePanel} className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-blue-600 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded transition-colors" title="从资源库中选择图片/文件插入">
                  📁 资源库
                </button>
              )}
              {onOpenExercisePanel && (
                <button onClick={onOpenExercisePanel} className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-green-600 bg-green-50 dark:bg-green-900/30 hover:bg-green-100 dark:hover:bg-green-900/50 rounded transition-colors" title="插入互动习题（选择题/填空题等）">
                  📝 插入习题
                </button>
              )}
            </div>
          )}
        </div>
        
        <div className="flex items-center gap-2">
          {/* 页码显示（仅预览模式） */}
          {mode === 'preview' && totalPages > 1 && (
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <button
                onClick={prevPage}
                disabled={currentPage === 0}
                className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded disabled:opacity-30"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="min-w-[60px] text-center">{currentPage + 1} / {totalPages}</span>
              <button
                onClick={nextPage}
                disabled={currentPage >= totalPages - 1}
                className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded disabled:opacity-30"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
          
          {/* 全屏按钮 */}
          {onToggleFullscreen && (
            <button
              onClick={onToggleFullscreen}
              className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg"
              title={showFullscreen ? '退出全屏' : '全屏'}
            >
              {showFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}
          
          {/* AI生成按钮 */}
          {onGenerate && (
            <button
              onClick={onGenerate}
              disabled={isGenerating}
              className="px-3 py-1.5 text-xs font-bold text-indigo-600 bg-indigo-50 dark:bg-indigo-900/30 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/50 disabled:opacity-50 flex items-center gap-1"
            >
              {isGenerating ? (
                <><Loader2 className="w-3 h-3 animate-spin" /> 生成中</>
              ) : (
                <><Sparkles className="w-3 h-3" /> AI 生成</>
              )}
            </button>
          )}
        </div>
      </div>
      
      {/* 内容区域 */}
      <div ref={contentRef} className="flex-1 overflow-hidden">
        {mode === 'preview' ? (
          <div className="h-full overflow-y-auto p-6">
            <div className="max-w-3xl mx-auto">
              {content ? (
                <div className="prose prose-sm dark:prose-invert max-w-none">
                  <MarkdownRenderer content={currentPageContent} isTeacherPreview={isTeacherPreview} images={images} />
                  {isGenerating && <span className="inline-block w-2 h-5 bg-indigo-500 animate-pulse" />}
                  {/* 图片生成状态指示器 */}
                  {isGeneratingImages && (
                    <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-2 text-amber-700">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span className="text-sm">正在生成章节配图...</span>
                    </div>
                  )}
                  {/* 习题生成状态指示器 */}
                  {isGeneratingExercises && (
                    <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg flex items-center gap-2 text-green-700">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span className="text-sm">正在生成本节习题...</span>
                    </div>
                  )}
                  {/* 在最后一页显示章节习题 */}
                  {mode === 'preview' && currentPage === totalPages - 1 && chapterId && !isGeneratingExercises && (
                    <div className="mt-8">
                      <InlineExercise exerciseId={chapterId} isTeacherPreview={isTeacherPreview} />
                    </div>
                  )}
                </div>
              ) : (
                <div className="h-64 flex flex-col items-center justify-center text-gray-400">
                  {isGenerating ? (
                    <ContentPlaceholder 
                      phase={isGeneratingImages ? 'images' : isGeneratingExercises ? 'exercises' : 'content'} 
                      message="正在初始化生成..."
                    />
                  ) : (
                    <>
                      <p className="mb-4">暂无内容</p>
                      {onGenerate && (
                        <button
                          onClick={onGenerate}
                          className="px-4 py-2 text-sm font-bold text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100 flex items-center gap-2"
                        >
                          <Sparkles className="w-4 h-4" /> AI 生成内容
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="h-full p-4">
            <textarea
              ref={textareaRef}
              value={content}
              onChange={(e) => onContentChange(e.target.value)}
              placeholder="在此输入 Markdown 内容，支持 $LaTeX$ 公式..."
              className="w-full h-full bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-gray-200 dark:border-gray-700 p-4 outline-none resize-none text-gray-700 dark:text-gray-300 leading-relaxed font-mono text-sm focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        )}
      </div>
      
      {/* 底部分页控制（仅预览模式且有多页） */}
      {mode === 'preview' && totalPages > 1 && (
        <div className="h-12 px-4 flex items-center justify-center border-t border-gray-100 dark:border-gray-700 bg-gray-50/80 shrink-0">
          <div className="flex items-center gap-4">
            <button
              onClick={prevPage}
              disabled={currentPage === 0}
              className="px-4 py-1.5 text-sm font-medium text-gray-600 dark:text-gray-400 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600 disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" /> 上一页
            </button>
            <div className="flex items-center gap-1">
              {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
                const pageNum = totalPages <= 7 ? i : 
                  currentPage < 3 ? i :
                  currentPage > totalPages - 4 ? totalPages - 7 + i :
                  currentPage - 3 + i;
                return (
                  <button
                    key={pageNum}
                    onClick={() => goToPage(pageNum)}
                    className={cn(
                      'w-7 h-7 text-xs rounded-full transition-colors',
                      pageNum === currentPage
                        ? 'bg-indigo-500 text-white'
                        : 'hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-600 dark:text-gray-400'
                    )}
                  >
                    {pageNum + 1}
                  </button>
                );
              })}
            </div>
            <button
              onClick={nextPage}
              disabled={currentPage >= totalPages - 1}
              className="px-4 py-1.5 text-sm font-medium text-gray-600 dark:text-gray-400 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600 disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-1"
            >
              下一页 <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
