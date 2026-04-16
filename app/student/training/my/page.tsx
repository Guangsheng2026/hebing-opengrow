'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useUser } from '@/lib/textbook/UserContext';

interface MyTraining {
  id: string;
  title: string;
  description: string;
  difficulty: string;
  status: string;
  created_at: string;
}

interface PublishRecord {
  plaza_type: string;
  plaza_name: string;
  status: string;
}

export default function MyTrainingPage() {
  const { user } = useUser();
  const [trainings, setTrainings] = useState<MyTraining[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  
  // 发布相关
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [selectedTraining, setSelectedTraining] = useState<MyTraining | null>(null);
  const [publishRecords, setPublishRecords] = useState<Record<string, PublishRecord[]>>({});

  // 获取认证 headers
  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    return {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    };
  };

  useEffect(() => {
    if (!user?.id) return;
    fetchTrainings();
  }, [user?.id, statusFilter]);

  const fetchTrainings = async () => {
    if (!user?.id) return;
    
    setLoading(true);
    try {
      const res = await fetch(`/api/training/my?status=${statusFilter}`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      setTrainings(data.data || []);
      
      // 获取每个实训的发布状态
      const records: Record<string, PublishRecord[]> = {};
      for (const t of data.data || []) {
        const pubRes = await fetch(`/api/training/publish-to-plaza?training_id=${t.id}`, {
          headers: getAuthHeaders(),
        });
        if (pubRes.ok) {
          const pubData = await pubRes.json();
          records[t.id] = pubData.publishes || [];
        }
      }
      setPublishRecords(records);
    } catch (error) {
      console.error('获取我的实训失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string, title: string) => {
    if (!confirm(`确定要删除"${title}"吗？此操作不可恢复。`)) {
      return;
    }

    setDeletingId(id);
    try {
      const res = await fetch(`/api/training/${id}/delete`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      if (res.ok) {
        setTrainings(prev => prev.filter(t => t.id !== id));
      } else {
        const data = await res.json();
        alert(data.error || '删除失败');
      }
    } catch (error) {
      console.error('删除失败:', error);
      alert('删除失败');
    } finally {
      setDeletingId(null);
    }
  };

  const handlePublish = async (training: MyTraining) => {
    setSelectedTraining(training);
    setShowPublishModal(true);
  };

  const doPublish = async (plazaType: string) => {
    if (!selectedTraining) return;

    setPublishingId(selectedTraining.id);
    setShowPublishModal(false);

    try {
      const res = await fetch('/api/training/publish-to-plaza', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('accessToken') || ''}`,
        },
        body: JSON.stringify({
          training_id: selectedTraining.id,
          plaza_type: plazaType,
        }),
      });

      if (res.ok) {
        alert('发布成功！');
        // 更新发布状态
        const pubRes = await fetch(`/api/training/publish-to-plaza?training_id=${selectedTraining.id}`, {
          headers: getAuthHeaders(),
        });
        if (pubRes.ok) {
          const pubData = await pubRes.json();
          setPublishRecords(prev => ({
            ...prev,
            [selectedTraining.id]: pubData.publishes || [],
          }));
        }
      } else {
        const data = await res.json();
        alert(data.error || '发布失败');
      }
    } catch (error) {
      console.error('发布失败:', error);
      alert('发布失败');
    } finally {
      setPublishingId(null);
      setSelectedTraining(null);
    }
  };

  const statusLabels: Record<string, { label: string; color: string }> = {
    published: { label: '已发布', color: 'bg-mint-green/20 text-mint-green' },
    draft: { label: '草稿', color: 'bg-morning-orange/20 text-morning-orange' },
    archived: { label: '已归档', color: 'bg-slate-500/20 text-slate-500' },
  };

  return (
    <div className="min-h-screen bg-background">
      {/* 头部 */}
      <div className="bg-card border-b border-border px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-serif font-bold text-foreground">我的创作</h1>
            <p className="text-sm text-muted-foreground mt-1">管理你创建和发布的实训</p>
          </div>
          <Link
            href="/teacher/training/create"
            className="px-4 py-2 bg-morning-orange text-white rounded-lg hover:bg-morning-orange/90 transition-colors"
          >
            创建新实训
          </Link>
        </div>
      </div>

      {/* 筛选 */}
      <div className="px-6 py-4 border-b border-border">
        <div className="flex gap-2">
          {(['all', 'published', 'draft'] as const).map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-4 py-2 rounded-lg transition-colors ${
                statusFilter === status
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-card text-muted-foreground hover:bg-card/80'
              }`}
            >
              {status === 'all' ? '全部' : status === 'published' ? '已发布' : '草稿'}
            </button>
          ))}
        </div>
      </div>

      {/* 列表 */}
      <div className="p-6">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="text-muted-foreground">加载中...</div>
          </div>
        ) : trainings.length === 0 ? (
          <div className="text-center py-20">
            <div className="text-6xl mb-4">📚</div>
            <h3 className="text-lg font-serif text-foreground mb-2">暂无创作</h3>
            <p className="text-muted-foreground mb-6">开始创建你的第一个实训吧</p>
            <Link
              href="/teacher/training/create"
              className="inline-block px-6 py-3 bg-morning-orange text-white rounded-lg hover:bg-morning-orange/90 transition-colors"
            >
              创建实训
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {trainings.map((training) => (
              <div
                key={training.id}
                className="bg-card border border-border rounded-xl p-4 hover:border-primary/50 transition-colors"
              >
                <div className="flex items-start justify-between mb-3">
                  <span className={`px-2 py-1 rounded text-xs font-medium ${statusLabels[training.status]?.color || 'bg-slate-500/20 text-slate-500'}`}>
                    {statusLabels[training.status]?.label || training.status}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(training.created_at).toLocaleDateString('zh-CN')}
                  </span>
                </div>
                
                <h3 className="font-serif font-semibold text-foreground mb-2 line-clamp-2">
                  {training.title}
                </h3>
                
                <p className="text-sm text-muted-foreground line-clamp-2 mb-3">
                  {training.description || '暂无描述'}
                </p>
                
                {/* 已发布到的广场 */}
                {publishRecords[training.id]?.length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-1">
                    {publishRecords[training.id].map((record, idx) => (
                      <span key={idx} className="px-2 py-0.5 bg-mint-green/10 text-mint-green text-xs rounded">
                        {record.plaza_name}
                      </span>
                    ))}
                  </div>
                )}
                
                <div className="flex items-center gap-2">
                  {training.status === 'published' ? (
                    <Link
                      href={`/student/training/${training.id}`}
                      className="flex-1 px-3 py-2 bg-mint-green text-white text-center rounded-lg hover:bg-mint-green/90 transition-colors text-sm"
                    >
                      开始学习
                    </Link>
                  ) : (
                    <button
                      onClick={() => handlePublish(training)}
                      disabled={publishingId === training.id}
                      className="flex-1 px-3 py-2 bg-mint-green text-white text-center rounded-lg hover:bg-mint-green/90 transition-colors text-sm disabled:opacity-50"
                    >
                      {publishingId === training.id ? '发布中...' : '发布'}
                    </button>
                  )}
                  <button
                    onClick={() => handleDelete(training.id, training.title)}
                    disabled={deletingId === training.id}
                    className="px-3 py-2 text-coral-red hover:bg-coral-red/10 rounded-lg transition-colors text-sm disabled:opacity-50"
                  >
                    {deletingId === training.id ? '...' : '删除'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 发布弹窗 */}
      {showPublishModal && selectedTraining && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-card border border-border rounded-xl p-6 w-96 max-w-[90vw]">
            <h2 className="text-lg font-serif font-bold text-foreground mb-4">
              发布 "{selectedTraining.title}"
            </h2>
            <p className="text-sm text-muted-foreground mb-4">
              选择要发布的广场：
            </p>
            <div className="space-y-2">
              <button
                onClick={() => doPublish('platform')}
                className="w-full px-4 py-3 bg-mint-green text-white rounded-lg hover:bg-mint-green/90 transition-colors text-left"
              >
                <div className="font-medium">平台广场</div>
                <div className="text-xs opacity-80">所有用户都能看到</div>
              </button>
              <button
                onClick={() => doPublish('campus')}
                className="w-full px-4 py-3 bg-sky-blue text-white rounded-lg hover:bg-sky-blue/90 transition-colors text-left"
              >
                <div className="font-medium">校园广场</div>
                <div className="text-xs opacity-80">本校用户可见</div>
              </button>
              <button
                onClick={() => doPublish('college')}
                className="w-full px-4 py-3 bg-morning-orange text-white rounded-lg hover:bg-morning-orange/90 transition-colors text-left"
              >
                <div className="font-medium">学院广场</div>
                <div className="text-xs opacity-80">本学院用户可见</div>
              </button>
              <button
                onClick={() => doPublish('personal')}
                className="w-full px-4 py-3 bg-slate-600 text-white rounded-lg hover:bg-slate-700 transition-colors text-left"
              >
                <div className="font-medium">我的创作</div>
                <div className="text-xs opacity-80">仅自己可见，可编辑</div>
              </button>
            </div>
            <button
              onClick={() => setShowPublishModal(false)}
              className="w-full mt-3 px-4 py-2 text-muted-foreground hover:text-foreground transition-colors"
            >
              取消
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
