'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'motion/react';
import { ArrowLeft, Save, Users, Clock, Settings, Loader2, Sparkles } from 'lucide-react';
import { authFetch } from '@/lib/utils/auth-fetch';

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
        router.push(`/student/open-mic/${data.session.id}`);
      } else if (response.status === 401) {
        router.push('/auth?from=/student/open-mic/create');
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
    <div className="min-h-screen bg-gradient-to-br from-cream-white via-white to-warm-wood/5">
      {/* Header */}
      <header className="h-16 px-6 flex items-center justify-between bg-cream-white/80 backdrop-blur-md border-b border-warm-wood/10">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-primary/80 flex items-center justify-center shadow-md shadow-primary/20">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-warm-wood">创建开放麦</h1>
            <p className="hidden md:inline text-warm-wood/40 text-xs ml-1">AI多角色讨论</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/student/open-mic"
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-warm-wood bg-warm-wood/10 rounded-full border border-warm-wood/20 hover:bg-warm-wood/15 transition-all"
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
          className="bg-cream-white rounded-2xl border border-warm-wood/10 p-8"
        >
          <form onSubmit={handleSubmit}>
            {/* 基本信息 */}
            <div className="mb-8">
              <h2 className="text-lg font-bold text-warm-wood mb-4 flex items-center gap-2">
                <Users className="w-5 h-5" />
                基本信息
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-warm-wood mb-2">
                    主题标题 <span className="text-coral-red">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="例如：人工智能在教育中的应用"
                    className="w-full px-4 py-3 bg-cream-white/50 border border-warm-wood/20 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-warm-wood mb-2">
                    详细描述
                  </label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="描述讨论的背景和目的..."
                    rows={3}
                    className="w-full px-4 py-3 bg-cream-white/50 border border-warm-wood/20 rounded-xl focus:ring-2 focus:ring-morning-orange focus:border-transparent transition-all resize-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-warm-wood mb-2">
                    核心议题 <span className="text-coral-red">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.topic}
                    onChange={(e) => setFormData({ ...formData, topic: e.target.value })}
                    placeholder="例如：AI如何改变教学方式"
                    className="w-full px-4 py-3 bg-cream-white/50 border border-warm-wood/20 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    required
                  />
                </div>
              </div>
            </div>

            {/* 参与者设置 */}
            <div className="mb-8">
              <h2 className="text-lg font-bold text-warm-wood mb-4 flex items-center gap-2">
                <Users className="w-5 h-5" />
                参与者设置
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-warm-wood mb-2">
                    参与者数量
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      value={formData.participantCount}
                      onChange={(e) => setFormData({ ...formData, participantCount: parseInt(e.target.value) })}
                      min={2}
                      max={8}
                      className="w-24 px-4 py-3 bg-cream-white/50 border border-warm-wood/20 rounded-xl focus:ring-2 focus:ring-morning-orange focus:border-transparent transition-all text-center font-bold"
                    />
                    <div className="flex items-center gap-2 text-sm text-warm-wood/40">
                      <Users className="w-4 h-4" />
                      <span>位AI角色参与讨论</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 bg-cream-white/30 rounded-xl p-4 border border-warm-wood/10">
                  <input
                    type="checkbox"
                    id="enableModerator"
                    checked={formData.enableModerator}
                    onChange={(e) => setFormData({ ...formData, enableModerator: e.target.checked })}
                    className="w-5 h-5 text-primary border-warm-wood/30 rounded focus:ring-primary focus:ring-offset-0"
                  />
                  <label htmlFor="enableModerator" className="text-sm font-semibold text-warm-wood">
                    启用主持人角色
                  </label>
                </div>

                <div className="flex items-center gap-3 bg-cream-white/30 rounded-xl p-4 border border-warm-wood/10">
                  <input
                    type="checkbox"
                    id="includeExpert"
                    checked={formData.includeExpert}
                    onChange={(e) => setFormData({ ...formData, includeExpert: e.target.checked })}
                    className="w-5 h-5 text-primary border-warm-wood/30 rounded focus:ring-primary focus:ring-offset-0"
                  />
                  <label htmlFor="includeExpert" className="text-sm font-semibold text-warm-wood">
                    包含专家角色
                  </label>
                </div>
              </div>
            </div>

            {/* 高级设置 */}
            <div className="mb-8">
              <h2 className="text-lg font-bold text-warm-wood mb-4 flex items-center gap-2">
                <Settings className="w-5 h-5" />
                高级设置
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-warm-wood mb-2">
                    讨论时长（分钟）
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      value={formData.discussionDuration}
                      onChange={(e) => setFormData({ ...formData, discussionDuration: parseInt(e.target.value) })}
                      min={10}
                      max={120}
                      className="w-24 px-4 py-3 bg-cream-white/50 border border-warm-wood/20 rounded-xl focus:ring-2 focus:ring-morning-orange focus:border-transparent transition-all text-center font-bold"
                    />
                    <div className="flex items-center gap-2 text-sm text-warm-wood/40">
                      <Clock className="w-4 h-4" />
                      <span>预计讨论时长</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 提交按钮 */}
            <div className="flex items-center justify-end gap-3 pt-6 border-t border-warm-wood/10">
              <Link
                href="/student/open-mic"
                className="px-6 py-3 text-sm font-bold text-warm-wood bg-warm-wood/10 rounded-full border border-warm-wood/20 hover:bg-warm-wood/15 transition-all"
              >
                取消
              </Link>
              <button
                type="submit"
                disabled={loading}
                className="flex items-center gap-2 px-8 py-3 bg-gradient-to-r from-primary to-primary/80 text-primary-foreground text-sm font-bold rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all disabled:bg-warm-wood/20 disabled:cursor-not-allowed"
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
