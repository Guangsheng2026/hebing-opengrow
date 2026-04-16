'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { BookOpen, Search, Loader2, AlertCircle, Check, Info } from 'lucide-react';
import { cn } from '@/lib/utils';

interface KnowledgeBook {
  id: string;
  book_title: string;
  book_author: string;
  book_format: string;
  status: string;
}

interface KnowledgeOptionProps {
  userId: string;
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  selectedBooks?: string[];
  onBookSelect?: (bookIds: string[]) => void;
  className?: string;
}

/**
 * 知识库选项组件
 * 
 * 用于教材创作和实训生成时，让教师选择是否优先依托知识库内容
 */
export function KnowledgeOption({
  userId,
  enabled,
  onToggle,
  selectedBooks = [],
  onBookSelect,
  className,
}: KnowledgeOptionProps) {
  const [books, setBooks] = useState<KnowledgeBook[]>([]);
  const [loading, setLoading] = useState(false);
  const [showBookList, setShowBookList] = useState(false);

  // 加载用户的书籍
  useEffect(() => {
    if (enabled && userId) {
      loadBooks();
    }
  }, [enabled, userId]);

  const loadBooks = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/bookshelf/list?userId=${userId}`);
      const data = await res.json();
      if (data.success) {
        // 只显示已就绪的书籍
        setBooks(data.books.filter((b: KnowledgeBook) => b.status === 'ready'));
      }
    } catch (error) {
      console.error('加载书架失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleBook = (bookId: string) => {
    if (!onBookSelect) return;
    
    if (selectedBooks.includes(bookId)) {
      onBookSelect(selectedBooks.filter(id => id !== bookId));
    } else {
      onBookSelect([...selectedBooks, bookId]);
    }
  };

  const selectAll = () => {
    if (!onBookSelect) return;
    onBookSelect(books.map(b => b.id));
  };

  const clearSelection = () => {
    if (!onBookSelect) return;
    onBookSelect([]);
  };

  return (
    <div className={cn("bg-amber-50/50 rounded-xl border border-amber-200 p-4", className)}>
      {/* 主开关 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center">
            <BookOpen className="w-5 h-5 text-amber-600" />
          </div>
          <div>
            <h3 className="font-medium text-gray-800">依托知识库创作</h3>
            <p className="text-sm text-gray-500">优先使用您书架上的书籍内容作为参考</p>
          </div>
        </div>
        
        {/* 开关按钮 */}
        <button
          onClick={() => onToggle(!enabled)}
          className={cn(
            "relative w-12 h-6 rounded-full transition-colors",
            enabled ? "bg-amber-500" : "bg-gray-300"
          )}
        >
          <motion.div
            className="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow"
            animate={{ x: enabled ? 24 : 0 }}
            transition={{ type: "spring", stiffness: 500, damping: 30 }}
          />
        </button>
      </div>

      {/* 展开的书籍选择 */}
      <AnimatePresence>
        {enabled && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mt-4 pt-4 border-t border-amber-200">
              {/* 提示信息 */}
              <div className="flex items-start gap-2 mb-3 p-2 bg-blue-50 rounded-lg text-sm text-blue-700">
                <Info className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <p>开启后，AI 将搜索您书架上的书籍，参考相关内容进行创作，生成更贴合您知识体系的教材。</p>
              </div>

              {/* 加载状态 */}
              {loading && (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="w-5 h-5 animate-spin text-amber-500 mr-2" />
                  <span className="text-gray-500">加载书架...</span>
                </div>
              )}

              {/* 书籍列表 */}
              {!loading && books.length > 0 && (
                <>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-gray-600">选择参考书籍（可多选）</span>
                    <div className="flex gap-2">
                      <button
                        onClick={selectAll}
                        className="text-xs text-amber-600 hover:text-amber-700"
                      >
                        全选
                      </button>
                      <span className="text-gray-300">|</span>
                      <button
                        onClick={clearSelection}
                        className="text-xs text-gray-500 hover:text-gray-600"
                      >
                        清空
                      </button>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                    {books.map(book => (
                      <button
                        key={book.id}
                        onClick={() => toggleBook(book.id)}
                        className={cn(
                          "flex items-center gap-2 p-2 rounded-lg border text-left transition-all",
                          selectedBooks.includes(book.id)
                            ? "border-amber-400 bg-amber-100"
                            : "border-gray-200 bg-white hover:border-amber-300"
                        )}
                      >
                        <div className={cn(
                          "w-5 h-5 rounded flex items-center justify-center flex-shrink-0",
                          selectedBooks.includes(book.id)
                            ? "bg-amber-500 text-white"
                            : "border border-gray-300"
                        )}>
                          {selectedBooks.includes(book.id) && <Check className="w-3 h-3" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-800 truncate">{book.book_title}</p>
                          <p className="text-xs text-gray-500 truncate">{book.book_author}</p>
                        </div>
                      </button>
                    ))}
                  </div>

                  {/* 已选数量 */}
                  {selectedBooks.length > 0 && (
                    <p className="mt-2 text-sm text-amber-600">
                      已选择 {selectedBooks.length} 本书作为参考
                    </p>
                  )}
                </>
              )}

              {/* 空状态 */}
              {!loading && books.length === 0 && (
                <div className="text-center py-4">
                  <AlertCircle className="w-8 h-8 mx-auto text-gray-300 mb-2" />
                  <p className="text-sm text-gray-500">书架暂无书籍</p>
                  <a
                    href={`/teacher/bookshelf/${userId}`}
                    className="text-sm text-amber-600 hover:text-amber-700 mt-1 inline-block"
                  >
                    去上传书籍 →
                  </a>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * 搜索知识库内容
 * 用于在生成时获取相关内容
 */
export async function searchKnowledgeForGeneration(
  userId: string,
  query: string,
  bookIds?: string[],
  topK: number = 5
): Promise<string> {
  try {
    const res = await fetch('/api/knowledge/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        query,
        bookIds,
        topK,
      }),
    });
    
    const data = await res.json();
    if (data.success && data.context) {
      return data.context;
    }
    return '';
  } catch (error) {
    console.error('知识库搜索失败:', error);
    return '';
  }
}
