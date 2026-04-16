'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Maximize,
  Minimize,
  BookOpen,
  MessageCircle,
  Loader2,
  Headphones,
  FileText,
  AlertCircle,
  Settings,
  Moon,
  Sun,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useBookwormContext } from '@/lib/bookworm-context';
import { AudiobookPlayer, createSegmentsFromText } from '@/components/audiobook-player';
import { toast } from 'sonner';

interface BookInfo {
  id: string;
  book_title: string;
  book_author: string;
  book_format: string;
  readUrl: string;
  total_pages?: number;
  status?: string;
  parsed_content?: string;
  parsed_pages?: number;
  progress?: {
    current_page: number;
    last_read_at: string;
  };
}

interface WordContent {
  html: string;
  title: string;
  author: string;
  totalPages: number;
}

export default function ReadBookPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const bookId = params.id as string;
  const userId = searchParams.get('userId') || '';

  const { setContext } = useBookwormContext();

  const [book, setBook] = useState<BookInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(0);
  const [scale, setScale] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(false);

  // Word 文档内容
  const [wordContent, setWordContent] = useState<WordContent | null>(null);
  const [loadingWord, setLoadingWord] = useState(false);
  const [wordError, setWordError] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // 听书状态
  const [showAudiobook, setShowAudiobook] = useState(false);
  const [audiobookSegments, setAudiobookSegments] = useState<{ id: string; text: string }[]>([]);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);

  // 判断格式类型
  const isPdf = book?.book_format === 'pdf';
  const isWord = book?.book_format === 'doc' || book?.book_format === 'docx';
  const isTxt = book?.book_format === 'txt';
  const isEpub = book?.book_format === 'epub';

  // 加载 Word 文档内容
  const loadWordContent = useCallback(async () => {
    if (!bookId || !userId) {
      console.log('[ReadBook] 缺少 bookId 或 userId');
      return;
    }

    // 如果书籍正在处理中，显示等待提示
    if (book?.status === 'processing') {
      setWordError('文档正在处理中，请稍后再试...');
      setLoadingWord(false);
      return;
    }

    // 如果已有内容，不重复加载
    if (wordContent) {
      console.log('[ReadBook] 已有内容，跳过加载');
      return;
    }

    console.log('[ReadBook] 开始加载 Word 内容...');
    setLoadingWord(true);
    setWordError(null);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/bookshelf/book/word-content?bookId=${bookId}&userId=${userId}`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
      });
      const data = await res.json();

      console.log('[ReadBook] API 返回:', { success: data.success, cached: data.cached, htmlLength: data.html?.length });

      if (data.success) {
        setWordContent(data);
        setBook(prev => prev ? { ...prev, total_pages: data.totalPages } : null);
      } else {
        setWordError(data.error || '加载文档失败');
      }
    } catch (error) {
      console.error('[ReadBook] 加载 Word 内容失败:', error);
      setWordError('加载文档失败，请重试');
    } finally {
      setLoadingWord(false);
    }
  }, [bookId, userId, book?.status, wordContent]);

  // 开始听书
  const startAudiobook = useCallback(async () => {
    // PDF 格式暂不支持直接朗读
    if (isPdf) {
      toast.info('PDF 书籍暂不支持朗读，敬请期待后续版本');
      return;
    }

    setIsLoadingAudio(true);
    try {
      // 尝试获取书籍文本内容
      const res = await fetch(`/api/bookshelf/book/text?bookId=${bookId}&userId=${userId}`);
      const data = await res.json();

      if (data.success && data.text) {
        setAudiobookSegments(createSegmentsFromText(data.text));
        setShowAudiobook(true);
      } else {
        toast.error('该书籍暂不支持朗读');
      }
    } catch (error) {
      console.error('获取书籍文本失败:', error);
      toast.error('该书籍暂不支持朗读');
    } finally {
      setIsLoadingAudio(false);
    }
  }, [isPdf, bookId, userId]);

  // 加载书籍
  useEffect(() => {
    const loadBook = async () => {
      try {
        const res = await fetch(`/api/bookshelf/book?bookId=${bookId}&userId=${userId}`);
        const data = await res.json();
        if (data.success) {
          setBook(data.book);
          setCurrentPage(data.book.progress?.current_page || 0);

          // 更新书虫上下文
          setContext({
            textbookId: bookId,
            textbookTitle: data.book.book_title,
          });
        }
      } catch (error) {
        console.error('加载书籍失败:', error);
      } finally {
        setLoading(false);
      }
    };
    loadBook();
  }, [bookId, userId, setContext]);

  // 加载 Word 内容 - 只在 book 加载完成后触发一次
  useEffect(() => {
    if (isWord && book && book.status !== 'processing' && !wordContent && !loadingWord) {
      loadWordContent();
    }
  }, [isWord, book?.status, wordContent, loadingWord]);

  // 保存阅读进度
  const saveProgress = useCallback(async (page: number) => {
    try {
      await fetch('/api/bookshelf/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookId,
          userId,
          currentPage: page,
        }),
      });
    } catch (error) {
      console.error('保存进度失败:', error);
    }
  }, [bookId, userId]);

  // 翻页
  const handlePageChange = (delta: number) => {
    if (!book?.total_pages) return;
    const newPage = Math.max(0, Math.min(book.total_pages - 1, currentPage + delta));
    setCurrentPage(newPage);
    saveProgress(newPage);

    // 对于 Word 文档，滚动到对应位置
    if (isWord && contentRef.current) {
      const scrollHeight = contentRef.current.scrollHeight;
      const pageHeight = scrollHeight / (book.total_pages || 1);
      contentRef.current.scrollTop = newPage * pageHeight;
    }
  };

  // 缩放
  const handleZoom = (delta: number) => {
    setScale(Math.max(0.5, Math.min(3, scale + delta)));
  };

  // 全屏
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  // 切换深色模式
  const toggleDarkMode = () => {
    setIsDarkMode(!isDarkMode);
  };

  // 自动隐藏控制栏
  useEffect(() => {
    let timer: NodeJS.Timeout;
    const handleMouseMove = () => {
      setShowControls(true);
      clearTimeout(timer);
      timer = setTimeout(() => setShowControls(false), 3000);
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      clearTimeout(timer);
    };
  }, []);

  // 键盘快捷键
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        handlePageChange(-1);
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        handlePageChange(1);
      } else if (e.key === '+' || e.key === '=') {
        handleZoom(0.1);
      } else if (e.key === '-') {
        handleZoom(-0.1);
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentPage, scale, book?.total_pages]);

  // 渲染阅读区域
  const renderContent = () => {
    // Word 文档
    if (isWord) {
      // 书籍正在处理中
      if (book?.status === 'processing') {
        return (
          <div className="w-full h-full bg-white dark:bg-gray-900 flex items-center justify-center">
            <div className="text-center p-8">
              <Loader2 className="w-10 h-10 animate-spin text-amber-500 mx-auto mb-4" />
              <p className="text-gray-600 dark:text-gray-400 mb-2">文档正在处理中</p>
              <p className="text-sm text-gray-400">正在解析文档内容，请稍后再试...</p>
              <button
                onClick={() => router.back()}
                className="mt-4 px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600"
              >
                返回书架
              </button>
            </div>
          </div>
        );
      }

      if (loadingWord) {
        return (
          <div className="w-full h-full bg-white dark:bg-gray-900 flex items-center justify-center">
            <div className="text-center">
              <Loader2 className="w-8 h-8 animate-spin text-amber-500 mx-auto mb-4" />
              <p className="text-gray-600 dark:text-gray-400">正在加载文档...</p>
            </div>
          </div>
        );
      }

      if (wordError) {
        return (
          <div className="w-full h-full bg-white dark:bg-gray-900 flex items-center justify-center">
            <div className="text-center p-8">
              <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
              <p className="text-gray-600 dark:text-gray-400 mb-4">{wordError}</p>
              <div className="flex gap-2 justify-center">
                <button
                  onClick={loadWordContent}
                  className="px-4 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600"
                >
                  重试
                </button>
                <button
                  onClick={() => router.back()}
                  className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600"
                >
                  返回
                </button>
              </div>
            </div>
          </div>
        );
      }

      if (wordContent) {
        return (
          <div
            ref={contentRef}
            className={cn(
              "w-full h-full overflow-auto",
              isDarkMode ? "bg-gray-900 text-gray-100" : "bg-white text-gray-900"
            )}
            style={{ fontSize: `${scale * 16}px` }}
          >
            <div
              className={cn(
                "prose prose-lg max-w-4xl mx-auto p-8",
                isDarkMode && "prose-invert"
              )}
              dangerouslySetInnerHTML={{ __html: wordContent.html }}
            />
          </div>
        );
      }
    }

    // PDF 文档 - 全屏显示，移除控制栏干扰
    if (isPdf) {
      return (
        <iframe
          ref={iframeRef}
          src={`${book!.readUrl}#toolbar=1&navpanes=0&scrollbar=1&view=FitH&page=${currentPage + 1}&zoom=${Math.round(scale * 100)}`}
          className="w-full h-full border-0"
          title={book!.book_title}
          style={{ background: '#525659' }}
        />
      );
    }

    // EPUB 和 TXT（暂时使用 iframe）
    return (
      <div
        className={cn(
          "w-full h-full overflow-auto",
          isDarkMode ? "bg-gray-900" : "bg-white"
        )}
        style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }}
      >
        <iframe
          src={book!.readUrl}
          className="w-full h-full border-0"
          title={book!.book_title}
        />
      </div>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
      </div>
    );
  }

  if (!book) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-center text-white">
          <BookOpen className="w-12 h-12 mx-auto mb-4 text-gray-400" />
          <p>书籍不存在或无权访问</p>
          <button
            onClick={() => router.back()}
            className="mt-4 px-4 py-2 bg-amber-500 rounded-lg"
          >
            返回
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-gray-900 flex flex-col overflow-hidden">
      {/* 顶部控制栏 */}
      <motion.div
        initial={{ y: 0 }}
        animate={{ y: showControls ? 0 : -70 }}
        className="fixed top-0 left-0 right-0 z-20 bg-gray-800/95 backdrop-blur-md border-b border-gray-700 transition-transform"
      >
        <div className="px-4 py-2 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.back()}
              className="p-2 hover:bg-gray-700 rounded-lg transition-colors"
              title="返回"
            >
              <ArrowLeft className="w-5 h-5 text-gray-300" />
            </button>
            <div className="flex items-center gap-2">
              {isWord && <FileText className="w-4 h-4 text-blue-400" />}
              {isPdf && <FileText className="w-4 h-4 text-red-400" />}
              {isEpub && <BookOpen className="w-4 h-4 text-green-400" />}
              <div>
                <h1 className="text-white font-medium text-sm truncate max-w-[200px] md:max-w-[400px]">
                  {book.book_title}
                </h1>
                <p className="text-xs text-gray-400">{book.book_author}</p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 md:gap-2">
            {/* 格式标签 */}
            <span className="hidden md:inline text-xs text-gray-400 bg-gray-700 px-2 py-1 rounded uppercase">
              {book.book_format}
            </span>

            {/* 页码 */}
            {book.total_pages && (
              <div className="text-gray-300 text-sm mr-2">
                {currentPage + 1} / {book.total_pages}
              </div>
            )}

            {/* 缩放控制 */}
            <button
              onClick={() => handleZoom(-0.1)}
              className="p-1.5 hover:bg-gray-700 rounded-lg transition-colors"
              title="缩小 (-)"
            >
              <ZoomOut className="w-4 h-4 text-gray-300" />
            </button>
            <span className="text-gray-300 text-xs min-w-[2.5rem] text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              onClick={() => handleZoom(0.1)}
              className="p-1.5 hover:bg-gray-700 rounded-lg transition-colors"
              title="放大 (+)"
            >
              <ZoomIn className="w-4 h-4 text-gray-300" />
            </button>

            {/* 深色模式 - 非 PDF */}
            {!isPdf && (
              <button
                onClick={toggleDarkMode}
                className="p-1.5 hover:bg-gray-700 rounded-lg transition-colors"
                title={isDarkMode ? '浅色模式' : '深色模式'}
              >
                {isDarkMode ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-gray-300" />
                )}
              </button>
            )}

            {/* 全屏 */}
            <button
              onClick={toggleFullscreen}
              className="p-1.5 hover:bg-gray-700 rounded-lg transition-colors"
              title={isFullscreen ? '退出全屏' : '全屏 (F)'}
            >
              {isFullscreen ? (
                <Minimize className="w-4 h-4 text-gray-300" />
              ) : (
                <Maximize className="w-4 h-4 text-gray-300" />
              )}
            </button>

            {/* 听书 */}
            <button
              onClick={startAudiobook}
              disabled={isLoadingAudio}
              className={cn(
                "p-1.5 hover:bg-gray-700 rounded-lg transition-colors",
                showAudiobook && "bg-amber-500/20"
              )}
              title="听书"
            >
              {isLoadingAudio ? (
                <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
              ) : (
                <Headphones className={cn("w-4 h-4", showAudiobook ? "text-amber-400" : "text-gray-300")} />
              )}
            </button>
          </div>
        </div>
      </motion.div>

      {/* 阅读区域 - 全屏显示 */}
      <div className="absolute inset-0 pt-12 pb-14">
        {renderContent()}
      </div>

      {/* 底部翻页控制 */}
      <motion.div
        initial={{ y: 0 }}
        animate={{ y: showControls ? 0 : 70 }}
        className="fixed bottom-0 left-0 right-0 z-20 bg-gray-800/95 backdrop-blur-md border-t border-gray-700 transition-transform"
      >
        <div className="px-4 py-2 flex items-center justify-between gap-4">
          <button
            onClick={() => handlePageChange(-1)}
            disabled={currentPage <= 0}
            className={cn(
              "flex items-center gap-1 px-3 py-1.5 rounded-lg transition-colors text-sm",
              currentPage > 0
                ? "bg-amber-500 hover:bg-amber-600 text-white"
                : "bg-gray-700 text-gray-500 cursor-not-allowed"
            )}
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden md:inline">上一页</span>
          </button>

          {/* 进度条 */}
          {book.total_pages && (
            <div className="flex-1 max-w-md">
              <input
                type="range"
                min={0}
                max={book.total_pages - 1}
                value={currentPage}
                onChange={(e) => {
                  const page = parseInt(e.target.value);
                  setCurrentPage(page);
                  saveProgress(page);

                  // 对于 Word 文档，滚动到对应位置
                  if (isWord && contentRef.current) {
                    const scrollHeight = contentRef.current.scrollHeight;
                    const pageHeight = scrollHeight / (book.total_pages || 1);
                    contentRef.current.scrollTop = page * pageHeight;
                  }
                }}
                className="w-full h-1.5 bg-gray-600 rounded-lg appearance-none cursor-pointer accent-amber-500"
              />
            </div>
          )}

          <button
            onClick={() => handlePageChange(1)}
            disabled={book.total_pages ? currentPage >= book.total_pages - 1 : true}
            className={cn(
              "flex items-center gap-1 px-3 py-1.5 rounded-lg transition-colors text-sm",
              book.total_pages && currentPage < book.total_pages - 1
                ? "bg-amber-500 hover:bg-amber-600 text-white"
                : "bg-gray-700 text-gray-500 cursor-not-allowed"
            )}
          >
            <span className="hidden md:inline">下一页</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </motion.div>

      {/* 快速问书虫按钮 */}
      <motion.button
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        whileHover={{ scale: 1.1 }}
        className="fixed bottom-20 right-4 z-30 w-12 h-12 bg-gradient-to-br from-amber-400 to-orange-500 rounded-full shadow-lg flex items-center justify-center"
        title="问书虫"
      >
        <MessageCircle className="w-5 h-5 text-white" />
      </motion.button>

      {/* 听书播放器 */}
      <AnimatePresence>
        {showAudiobook && audiobookSegments.length > 0 && (
          <AudiobookPlayer
            title={book?.book_title || '听书'}
            segments={audiobookSegments}
            onClose={() => setShowAudiobook(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
