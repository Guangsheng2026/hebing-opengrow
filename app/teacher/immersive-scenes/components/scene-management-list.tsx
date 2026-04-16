'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  Search, 
  Filter, 
  MoreVertical, 
  Edit3, 
  Trash2, 
  Eye, 
  Copy, 
  Share2,
  BookOpen,
  Users,
  Clock,
  CheckCircle,
  XCircle,
  Loader2,
  Sparkles
} from 'lucide-react';

interface Scene {
  id: string;
  title: string;
  description: string;
  status: 'draft' | 'published' | 'archived';
  difficulty: string;
  estimatedTime: number;
  characterCount: number;
  challengeCount: number;
  accessCode?: string;
  createdAt: string;
  updatedAt: string;
}

interface Props {
  teacherId: string;
}

export function SceneManagementList({ teacherId }: Props) {
  const router = useRouter();
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);

  // 加载场景列表
  const loadScenes = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        teacherId,
        page: page.toString(),
        pageSize: '10',
      });

      if (statusFilter !== 'all') {
        params.append('status', statusFilter);
      }

      const response = await fetch(`/api/teacher/immersive-scenes?${params}`);
      const result = await response.json();

      if (result.success) {
        setScenes(result.data);
        setTotalPages(result.pagination.totalPages);
      }
    } catch (error) {
      console.error('[加载场景失败]', error);
    } finally {
      setLoading(false);
    }
  }, [teacherId, statusFilter, page]);

  useEffect(() => {
    loadScenes();
  }, [loadScenes]);

  // 复制访问码
  const copyAccessCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setMenuOpenId(null);
  };

  // 删除场景
  const deleteScene = async (id: string) => {
    if (!confirm('确定要删除这个场景吗？')) return;

    try {
      await fetch(`/api/teacher/immersive-scenes/${id}`, {
        method: 'DELETE',
      });
      loadScenes();
    } catch (error) {
      console.error('[删除场景失败]', error);
    }
    setMenuOpenId(null);
  };

  // 筛选后的场景
  const filteredScenes = scenes.filter(scene =>
    scene.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    scene.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // 状态颜色
  const statusColors = {
    draft: 'bg-yellow-100 text-yellow-700',
    published: 'bg-green-100 text-green-700',
    archived: 'bg-gray-100 text-gray-700',
  };

  const statusLabels = {
    draft: '草稿',
    published: '已发布',
    archived: '已归档',
  };

  return (
    <div className="space-y-6">
      {/* 头部工具栏 */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="搜索场景..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-gray-200 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 outline-none transition-all"
          />
        </div>

        <div className="flex items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2 rounded-xl border border-gray-200 focus:border-orange-500 outline-none"
          >
            <option value="all">全部状态</option>
            <option value="draft">草稿</option>
            <option value="published">已发布</option>
            <option value="archived">已归档</option>
          </select>

          <Link
            href="/teacher/immersive-scenes/create"
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-medium hover:from-orange-600 hover:to-amber-600 transition-all shadow-lg shadow-orange-500/25"
          >
            <Plus className="w-5 h-5" />
            创建场景
          </Link>
        </div>
      </div>

      {/* 场景列表 */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
        </div>
      ) : filteredScenes.length === 0 ? (
        <div className="text-center py-12 bg-gray-50 rounded-2xl">
          <Sparkles className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">暂无场景</h3>
          <p className="text-gray-500 mb-4">开始创建你的第一个沉浸式实训场景吧</p>
          <Link
            href="/teacher/immersive-scenes/create"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-500 text-white font-medium hover:bg-orange-600 transition-all"
          >
            <Plus className="w-4 h-4" />
            创建场景
          </Link>
        </div>
      ) : (
        <div className="grid gap-4">
          {filteredScenes.map((scene) => (
            <motion.div
              key={scene.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition-shadow"
            >
              <div className="p-5">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-lg font-bold text-gray-900">{scene.title}</h3>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[scene.status]}`}>
                        {statusLabels[scene.status]}
                      </span>
                    </div>
                    <p className="text-sm text-gray-500 line-clamp-2">{scene.description}</p>
                  </div>

                  {/* 操作菜单 */}
                  <div className="relative ml-4">
                    <button
                      onClick={() => setMenuOpenId(menuOpenId === scene.id ? null : scene.id)}
                      className="p-2 rounded-lg hover:bg-gray-100 text-gray-400"
                    >
                      <MoreVertical className="w-5 h-5" />
                    </button>

                    <AnimatePresence>
                      {menuOpenId === scene.id && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.95 }}
                          className="absolute right-0 top-full mt-1 w-48 bg-white rounded-xl shadow-xl border border-gray-100 py-2 z-10"
                        >
                          <Link
                            href={`/teacher/immersive-scenes/${scene.id}`}
                            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                          >
                            <Edit3 className="w-4 h-4" />
                            编辑场景
                          </Link>
                          <Link
                            href={`/teacher/immersive-scenes/${scene.id}/preview`}
                            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                          >
                            <Eye className="w-4 h-4" />
                            预览
                          </Link>
                          {scene.accessCode && (
                            <>
                              <button
                                onClick={() => copyAccessCode(scene.accessCode!)}
                                className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                              >
                                <Copy className="w-4 h-4" />
                                复制访问码
                              </button>
                              <button
                                onClick={() => {/* 分享功能 */}}
                                className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                              >
                                <Share2 className="w-4 h-4" />
                                分享
                              </button>
                            </>
                          )}
                          <div className="border-t border-gray-100 my-1" />
                          <button
                            onClick={() => deleteScene(scene.id)}
                            className="w-full flex items-center gap-3 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
                            删除
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                {/* 统计信息 */}
                <div className="flex items-center gap-6 mt-4 text-sm text-gray-500">
                  <div className="flex items-center gap-1.5">
                    <Users className="w-4 h-4" />
                    {scene.characterCount} 个角色
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4" />
                    {scene.challengeCount} 个挑战
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4" />
                    约 {scene.estimatedTime} 分钟
                  </div>
                  {scene.accessCode && (
                    <div className="flex items-center gap-1.5 text-orange-600 font-medium">
                      <BookOpen className="w-4 h-4" />
                      {scene.accessCode}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* 分页 */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-4 py-2 rounded-lg border border-gray-200 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
          >
            上一页
          </button>
          <span className="px-4 py-2 text-sm text-gray-600">
            第 {page} / {totalPages} 页
          </span>
          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="px-4 py-2 rounded-lg border border-gray-200 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
          >
            下一页
          </button>
        </div>
      )}
    </div>
  );
}

export default SceneManagementList;
