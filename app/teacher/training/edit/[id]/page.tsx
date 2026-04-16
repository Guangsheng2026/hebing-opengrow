'use client';

import { useEffect, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/lib/textbook/UserContext';

interface TrainingData {
  id: string;
  title: string;
  description: string;
  difficulty: string;
  status: string;
  config: any;
  created_at: string;
}

export default function EditTrainingPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const router = useRouter();
  const { user } = useUser();
  const [training, setTraining] = useState<TrainingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchTraining();
  }, [resolvedParams.id]);

  const fetchTraining = async () => {
    if (!user?.id) return;

    try {
      // 从我的创作列表获取（同一API）
      const res = await fetch('/api/training/my', {
        headers: { 'x-user-id': user.id },
      });
      const data = await res.json();
      const found = (data.data || []).find((t: any) => t.id === resolvedParams.id);
      
      if (found) {
        setTraining(found);
        setTitle(found.title || '');
        setDescription(found.description || '');
      }
    } catch (error) {
      console.error('获取实训失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!training) return;
    setSaving(true);

    try {
      // 调用更新API
      const res = await fetch(`/api/training/${training.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': user?.id || '',
        },
        body: JSON.stringify({ title, description }),
      });

      if (res.ok) {
        alert('保存成功');
        router.push('/student/training/my');
      } else {
        alert('保存失败');
      }
    } catch (error) {
      console.error('保存失败:', error);
      alert('保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!training) return;
    setSaving(true);

    try {
      const res = await fetch(`/api/training/publish-to-plaza`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': user?.id || '',
        },
        body: JSON.stringify({ scenarioId: training.id, level: 'platform' }),
      });

      if (res.ok) {
        alert('发布成功');
        router.push('/student/training/my');
      } else {
        const data = await res.json();
        alert(data.error || '发布失败');
      }
    } catch (error) {
      console.error('发布失败:', error);
      alert('发布失败');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-muted-foreground">加载中...</div>
      </div>
    );
  }

  if (!training) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-serif text-foreground mb-4">实训不存在</h2>
          <button
            onClick={() => router.push('/student/training/my')}
            className="px-4 py-2 bg-morning-orange text-white rounded-lg"
          >
            返回我的创作
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* 头部 */}
      <div className="bg-card border-b border-border px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push('/student/training/my')}
              className="text-muted-foreground hover:text-foreground"
            >
              ← 返回
            </button>
            <h1 className="text-xl font-serif font-bold text-foreground">编辑实训</h1>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 bg-slate-600 text-white rounded-lg hover:bg-slate-700 disabled:opacity-50"
            >
              {saving ? '保存中...' : '保存'}
            </button>
            {training.status === 'draft' && (
              <button
                onClick={handlePublish}
                disabled={saving}
                className="px-4 py-2 bg-mint-green text-white rounded-lg hover:bg-mint-green/90 disabled:opacity-50"
              >
                发布到广场
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 表单 */}
      <div className="p-6 max-w-2xl mx-auto">
        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              实训标题
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-4 py-2 bg-card border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="输入实训标题"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              实训描述
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={6}
              className="w-full px-4 py-2 bg-card border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary resize-none"
              placeholder="输入实训描述"
            />
          </div>

          <div className="bg-card border border-border rounded-lg p-4">
            <h3 className="font-medium text-foreground mb-2">当前状态</h3>
            <div className="flex items-center gap-2">
              <span className={`px-2 py-1 rounded text-xs font-medium ${
                training.status === 'published' 
                  ? 'bg-mint-green/20 text-mint-green' 
                  : 'bg-morning-orange/20 text-morning-orange'
              }`}>
                {training.status === 'published' ? '已发布' : '草稿'}
              </span>
              <span className="text-sm text-muted-foreground">
                创建于 {new Date(training.created_at).toLocaleDateString('zh-CN')}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
