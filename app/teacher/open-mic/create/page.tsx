'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'motion/react';
import { ArrowLeft, Save, Users, Clock, Settings, Loader2, Sparkles } from 'lucide-react';
import { authFetch } from '@/lib/utils/auth-fetch';
import { isLoggedIn } from '@/lib/hooks/use-auth-check';

export default function CreateOpenMicPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    topic: '',
    participantCount: 3,
    discussionDuration: 30,
    enableModerator: true,
    includeExpert: false,
  });

  useEffect(() => {
    // 检查登录状态
    if (!isLoggedIn()) {
      console.warn('[CreateOpenMicPage] User not logged in, redirecting to login...');
      router.replace('/auth?from=/teacher/open-mic/create');
    }
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await authFetch('/api/open-mic/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: formData.title,
          description: formData.description,
          topic: formData.topic,
          settings: {
            participantCount: formData.participantCount,
            discussionDuration: formData.discussionDuration,
            enableModerator: formData.enableModerator,
            includeExpert: formData.includeExpert,
            language: 'zh-CN',
          },
        }),
      });

      const data = await response.json();

      if (data.success) {
        router.push(`/teacher/open-mic/${data.session.id}`);
      } else if (response.status === 401) {
        alert('请先登录后再使用此功能');
        router.push('/auth');
      } else {
        alert(data.error || '创建失败');
      }
    } catch (error) {
      console.error('Create session failed:', error);
      alert('创建失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-secondary/10 via-card to-accent/5">
      {/* Header */}
      <header className="h-16 px-6 flex items-center justify-between bg-card/80 backdrop-blur-md border-b border-border/50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-primary/80 flex items-center justify-center shadow-lg shadow-primary/20">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-foreground font-serif">创建开放麦</h1>
            <p className="hidden md:inline text-muted-foreground/60 text-xs ml-1">AI多角色讨论</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/teacher/open-mic"
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-secondary-foreground bg-secondary/50 rounded-full border border-secondary/60 hover:bg-secondary/70 transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
            返回列表
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-6 py-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-card rounded-2xl border border-border/50 p-8 shadow-sm"
        >
          <form onSubmit={handleSubmit}>
            {/* 基本信息 */}
            <div className="mb-8">
              <h2 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2 font-serif">
                <Users className="w-5 h-5" />
                基本信息
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-foreground mb-2">
                    主题标题 <span className="text-destructive">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="例如：人工智能在教育中的应用"
                    className="w-full px-4 py-3 bg-secondary/30 border border-border/50 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-foreground mb-2">
                    详细描述
                  </label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="描述讨论的背景和目的..."
                    rows={3}
                    className="w-full px-4 py-3 bg-secondary/30 border border-border/50 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent transition-all resize-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-foreground mb-2">
                    核心议题 <span className="text-destructive">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.topic}
                    onChange={(e) => setFormData({ ...formData, topic: e.target.value })}
                    placeholder="例如：AI如何改变教学方式"
                    className="w-full px-4 py-3 bg-secondary/30 border border-border/50 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    required
                  />
                </div>
              </div>
            </div>

            {/* 参与者设置 */}
            <div className="mb-8">
              <h2 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2 font-serif">
                <Users className="w-5 h-5" />
                参与者设置
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-foreground mb-2">
                    参与者数量
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      value={formData.participantCount}
                      onChange={(e) => setFormData({ ...formData, participantCount: parseInt(e.target.value) })}
                      min={2}
                      max={8}
                      className="w-24 px-4 py-3 bg-secondary/30 border border-border/50 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-center font-bold"
                    />
                    <div className="flex items-center gap-2 text-sm text-muted-foreground/60">
                      <Users className="w-4 h-4" />
                      <span>位AI角色参与讨论</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 bg-secondary/20 rounded-xl p-4 border border-border/30">
                  <input
                    type="checkbox"
                    id="enableModerator"
                    checked={formData.enableModerator}
                    onChange={(e) => setFormData({ ...formData, enableModerator: e.target.checked })}
                    className="w-5 h-5 text-primary border-border/50 rounded focus:ring-primary focus:ring-offset-0"
                  />
                  <label htmlFor="enableModerator" className="text-sm font-semibold text-foreground">
                    启用主持人角色
                  </label>
                </div>

                <div className="flex items-center gap-3 bg-secondary/20 rounded-xl p-4 border border-border/30">
                  <input
                    type="checkbox"
                    id="includeExpert"
                    checked={formData.includeExpert}
                    onChange={(e) => setFormData({ ...formData, includeExpert: e.target.checked })}
                    className="w-5 h-5 text-primary border-border/50 rounded focus:ring-primary focus:ring-offset-0"
                  />
                  <label htmlFor="includeExpert" className="text-sm font-semibold text-foreground">
                    包含专家角色
                  </label>
                </div>
              </div>
            </div>

            {/* 高级设置 */}
            <div className="mb-8">
              <h2 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2 font-serif">
                <Settings className="w-5 h-5" />
                高级设置
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-foreground mb-2">
                    讨论时长（分钟）
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      value={formData.discussionDuration}
                      onChange={(e) => setFormData({ ...formData, discussionDuration: parseInt(e.target.value) })}
                      min={10}
                      max={120}
                      className="w-24 px-4 py-3 bg-secondary/30 border border-border/50 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-center font-bold"
                    />
                    <div className="flex items-center gap-2 text-sm text-muted-foreground/60">
                      <Clock className="w-4 h-4" />
                      <span>预计讨论时长</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 提交按钮 */}
            <div className="flex items-center justify-end gap-3 pt-6 border-t border-border/30">
              <Link
                href="/teacher/open-mic"
                className="px-6 py-3 text-sm font-bold text-foreground bg-secondary/50 rounded-full border border-secondary/60 hover:bg-secondary/70 transition-all"
              >
                取消
              </Link>
              <button
                type="submit"
                disabled={loading}
                className="flex items-center gap-2 px-8 py-3 bg-primary text-primary-foreground text-sm font-bold rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all disabled:bg-secondary/20 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    创建中...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    创建并开始
                  </>
                )}
              </button>
            </div>
          </form>
        </motion.div>
      </main>
    </div>
  );
}
