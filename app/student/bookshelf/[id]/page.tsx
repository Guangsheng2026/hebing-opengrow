'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Upload,
  Book,
  Clock,
  Trash2,
  MoreVertical,
  FileText,
  Loader2,
  CheckCircle,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/lib/hooks/use-auth';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';

interface BookItem {
  id: string;
  book_title: string;
  book_author: string;
  book_format: string;
  cover_url?: string;
  file_size: number;
  total_pages?: number;
  description?: string;
  status: string;
  created_at: string;
  progress?: {
    current_page: number;
    last_read_at: string;
    total_time: number;
  };
}

const FORMAT_ICONS: Record<string, string> = {
  pdf: '📄',
  epub: '📚',
  mobi: '📖',
  txt: '📝',
  doc: '📃',
  docx: '📃',
};

const ACCEPTED_TYPES = [
  'application/pdf',
  'application/epub+zip',
  'application/x-mobipocket-ebook',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
].join(',');

export default function BookshelfPage() {
  const router = useRouter();
  const params = useParams();
  const studentId = params.id as string;
  const { user, logout } = useAuth();

  const [books, setBooks] = useState<BookItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [showUpload, setShowUpload] = useState(false);
  const [selectedBook, setSelectedBook] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<HTMLDivElement>(null);

  // 加载书架
  const loadBooks = useCallback(async () => {
    try {
      const res = await fetch(`/api/bookshelf/list?userId=${studentId}`);
      const data = await res.json();
      if (data.success) {
        setBooks(data.books);
      }
    } catch (error) {
      console.error('加载书架失败:', error);
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    loadBooks();
  }, [loadBooks]);

  // 上传书籍
  const handleUpload = async (file: File) => {
    if (!file) return;

    setUploading(true);
    setUploadProgress(0);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('userId', studentId);
      formData.append('title', file.name.replace(/\.[^/.]+$/, ''));

      const xhr = new XMLHttpRequest();
      
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          setUploadProgress(Math.round((e.loaded / e.total) * 100));
        }
      };

      const promise = new Promise((resolve, reject) => {
        xhr.onload = () => {
          console.log('[Bookshelf] 上传响应:', xhr.status, xhr.responseText);
          if (xhr.status === 200) {
            try {
              resolve(JSON.parse(xhr.responseText));
            } catch (e) {
              reject(new Error('服务器响应格式错误'));
            }
          } else {
            // 尝试解析错误信息
            try {
              const errorData = JSON.parse(xhr.responseText);
              reject(new Error(errorData.error || errorData.details || '上传失败'));
            } catch {
              reject(new Error(`上传失败 (${xhr.status})`));
            }
          }
        };
        xhr.onerror = () => reject(new Error('网络错误，请检查网络连接'));
        xhr.ontimeout = () => reject(new Error('上传超时，请重试'));
      });

      xhr.open('POST', '/api/bookshelf/upload');
      
      // 添加认证 header
      const token = localStorage.getItem('accessToken');
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
      
      xhr.timeout = 60000; // 60秒超时
      xhr.send(formData);

      const result = await promise as { success?: boolean; message?: string };
      
      if (result.success) {
        // 等待一下让后端处理
        setTimeout(() => loadBooks(), 2000);
        setShowUpload(false);
      }
    } catch (error) {
      console.error('上传失败:', error);
      const errorMsg = error instanceof Error ? error.message : '上传失败，请重试';
      alert(errorMsg);
    } finally {
      setUploading(false);
      setUploadProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // 删除书籍
  const handleDelete = async (bookId: string) => {
    if (!confirm('确定要删除这本书吗？')) return;

    try {
      const res = await fetch(`/api/bookshelf/book?bookId=${bookId}&userId=${studentId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        setBooks(books.filter(b => b.id !== bookId));
      }
    } catch (error) {
      console.error('删除失败:', error);
      alert('删除失败');
    }
  };

  // 打开阅读
  const handleRead = (bookId: string) => {
    router.push(`/student/read-book/${bookId}?userId=${studentId}`);
  };

  // 拖拽上传
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const file = e.dataTransfer.files[0];
    if (file) handleUpload(file);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'ready':
        return <span className="flex items-center gap-1 text-xs text-green-600"><CheckCircle className="w-3 h-3" />已就绪</span>;
      case 'processing':
        return <span className="flex items-center gap-1 text-xs text-amber-600"><Loader2 className="w-3 h-3 animate-spin" />处理中</span>;
      case 'error':
        return <span className="flex items-center gap-1 text-xs text-red-600"><AlertCircle className="w-3 h-3" />处理失败</span>;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50/50 to-orange-50/50">
      {/* 头部 */}
      <header className="sticky top-0 z-10 bg-white/80 backdrop-blur-sm border-b border-amber-100">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push('/student')}
              className="p-2 hover:bg-amber-50 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5 text-gray-600" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-gray-800">我的书架</h1>
              <p className="text-sm text-gray-500">上传你喜欢的电子书，让书虫陪你读</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowUpload(true)}
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-lg hover:from-amber-600 hover:to-orange-600 transition-colors shadow-md"
            >
              <Upload className="w-4 h-4" />
              上传书籍
            </button>

            {/* 用户头像下拉菜单 */}
            <div className="h-6 w-px bg-gray-200" />
            <UserAvatarDropdown
              user={user ? {
                id: user.id,
                nickname: user.nickname,
                avatar: user.avatar,
                real_name: user.real_name,
                email: user.email,
              } : null}
              onLogout={logout}
              showName={false}
            />
          </div>
        </div>
      </header>

      {/* 主内容 */}
      <main className="max-w-5xl mx-auto px-4 py-6">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
          </div>
        ) : books.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-20"
          >
            <div className="w-24 h-24 mx-auto mb-6 bg-amber-50 rounded-full flex items-center justify-center">
              <Book className="w-12 h-12 text-amber-300" />
            </div>
            <h3 className="text-lg font-medium text-gray-700 mb-2">书架空空如也</h3>
            <p className="text-gray-500 mb-6">上传你的第一本书，开始阅读之旅</p>
            <button
              onClick={() => setShowUpload(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors"
            >
              <Upload className="w-4 h-4" />
              上传书籍
            </button>
          </motion.div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {books.map((book, index) => (
              <motion.div
                key={book.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="group relative bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-lg transition-all cursor-pointer"
                onClick={() => book.status === 'ready' && handleRead(book.id)}
              >
                {/* 封面 */}
                <div className="aspect-[3/4] bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center relative">
                  <span className="text-4xl">{FORMAT_ICONS[book.book_format] || '📖'}</span>
                  
                  {/* 状态标签 */}
                  <div className="absolute top-2 right-2">
                    {getStatusBadge(book.status)}
                  </div>

                  {/* 格式标签 */}
                  <div className="absolute bottom-2 left-2 px-2 py-0.5 bg-black/50 text-white text-xs rounded">
                    {book.book_format.toUpperCase()}
                  </div>

                  {/* 进度条 */}
                  {book.progress && book.total_pages && book.total_pages > 0 && (
                    <div className="absolute bottom-0 left-0 right-0 h-1 bg-gray-200">
                      <div
                        className="h-full bg-amber-500"
                        style={{ width: `${Math.min(100, (book.progress.current_page / book.total_pages) * 100)}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* 信息 */}
                <div className="p-3">
                  <h3 className="font-medium text-gray-800 truncate">{book.book_title}</h3>
                  <p className="text-sm text-gray-500 truncate">{book.book_author}</p>
                  <div className="flex items-center justify-between mt-2 text-xs text-gray-400">
                    <span>{formatFileSize(book.file_size)}</span>
                    {book.total_pages && <span>{book.total_pages}页</span>}
                  </div>
                </div>

                {/* 操作菜单 */}
                <div className="absolute top-2 left-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <div className="relative">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedBook(selectedBook === book.id ? null : book.id);
                      }}
                      className="p-1.5 bg-white/90 hover:bg-white rounded-lg shadow-sm"
                    >
                      <MoreVertical className="w-4 h-4 text-gray-600" />
                    </button>
                    
                    <AnimatePresence>
                      {selectedBook === book.id && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.9 }}
                          className="absolute top-full left-0 mt-1 bg-white rounded-lg shadow-lg border border-gray-100 py-1 z-10 min-w-[120px]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {book.status === 'ready' && (
                            <button
                              onClick={() => handleRead(book.id)}
                              className="w-full px-4 py-2 text-left text-sm hover:bg-amber-50 flex items-center gap-2"
                            >
                              <FileText className="w-4 h-4" />
                              开始阅读
                            </button>
                          )}
                          <button
                            onClick={() => {
                              handleDelete(book.id);
                              setSelectedBook(null);
                            }}
                            className="w-full px-4 py-2 text-left text-sm hover:bg-red-50 text-red-600 flex items-center gap-2"
                          >
                            <Trash2 className="w-4 h-4" />
                            删除
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </main>

      {/* 上传弹窗 */}
      <AnimatePresence>
        {showUpload && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
            onClick={() => !uploading && setShowUpload(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-2xl p-6 w-full max-w-md mx-4"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-lg font-bold text-gray-800 mb-4">上传电子书</h3>
              
              <div
                ref={dragRef}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                className={cn(
                  "border-2 border-dashed rounded-xl p-8 text-center transition-colors",
                  uploading ? "border-gray-200 bg-gray-50" : "border-amber-200 hover:border-amber-400 hover:bg-amber-50/50 cursor-pointer"
                )}
                onClick={() => !uploading && fileInputRef.current?.click()}
              >
                {uploading ? (
                  <div className="space-y-3">
                    <Loader2 className="w-10 h-10 mx-auto animate-spin text-amber-500" />
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-amber-500 h-2 rounded-full transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                    <p className="text-sm text-gray-500">正在上传... {uploadProgress}%</p>
                  </div>
                ) : (
                  <>
                    <Upload className="w-10 h-10 mx-auto text-amber-400 mb-3" />
                    <p className="text-gray-600 mb-1">点击或拖拽上传</p>
                    <p className="text-sm text-gray-400">支持 PDF、EPUB、MOBI、TXT、DOC/DOCX</p>
                    <p className="text-xs text-gray-400 mt-2">最大 50MB</p>
                  </>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPTED_TYPES}
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])}
                  disabled={uploading}
                />
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  onClick={() => setShowUpload(false)}
                  disabled={uploading}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
                >
                  取消
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 点击其他地方关闭菜单 */}
      {selectedBook && (
        <div
          className="fixed inset-0 z-5"
          onClick={() => setSelectedBook(null)}
        />
      )}
    </div>
  );
}
