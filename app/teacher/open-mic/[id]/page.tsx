'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Play,
  FileText,
  BarChart2,
  Users,
  MessageSquare,
  CheckCircle,
  Clock,
  Tag,
  AlertCircle,
  Sparkles,
  ChevronRight,
  Loader2,
  ClipboardList,
} from 'lucide-react';
import type { OpenMicSessionWithDetails } from '@/lib/modules/open-mic/types';
import ReactECharts from 'echarts-for-react';
import Link from 'next/link';
import { authFetch } from '@/lib/utils/auth-fetch';

export default function OpenMicDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params);
  const router = useRouter();
  const [session, setSession] = useState<OpenMicSessionWithDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'dialogues' | 'summary' | 'report'>('dialogues');
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    loadSession(id);
  }, [id]);

  const loadSession = async (sessionId: string) => {
    try {
      const response = await authFetch(`/api/open-mic/sessions/${sessionId}`);
      const data = await response.json();
      if (data.success) {
        setSession(data.session);
      }
    } catch (error) {
      console.error('Failed to load session:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateDialogues = async () => {
    if (!confirm('确定要生成对话吗？这将创建AI角色的多角色讨论。')) {
      return;
    }

    setGenerating(true);
    try {
      const response = await authFetch(`/api/open-mic/sessions/${id}/generate-dialogues`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ turnCount: 10 }),
      });

      const data = await response.json();

      if (data.success) {
        alert('对话生成成功！');
        loadSession(id);
      } else {
        alert(data.error || '生成失败');
      }
    } catch (error) {
      console.error('Generate dialogues failed:', error);
      alert('生成失败，请重试');
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateSummary = async () => {
    if (!session?.dialogues || session.dialogues.length === 0) {
      alert('请先生成对话');
      return;
    }

    setGenerating(true);
    try {
      const response = await authFetch(`/api/open-mic/sessions/${id}/generate-summary`, {
        method: 'POST',
      });

      const data = await response.json();

      if (data.success) {
        alert('纪要生成成功！');
        setActiveTab('summary');
        loadSession(id);
      } else {
        alert(data.error || '生成失败');
      }
    } catch (error) {
      console.error('Generate summary failed:', error);
      alert('生成失败，请重试');
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateReport = async (chartType: 'wordcloud' | 'sankey' | 'timeline' | 'radar') => {
    if (!session?.summary) {
      alert('请先生成纪要');
      return;
    }

    setGenerating(true);
    try {
      const response = await authFetch(`/api/open-mic/sessions/${id}/generate-report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chartType }),
      });

      const data = await response.json();

      if (data.success) {
        alert('报告生成成功！');
        setActiveTab('report');
        loadSession(id);
      } else {
        alert(data.error || '生成失败');
      }
    } catch (error) {
      console.error('Generate report failed:', error);
      alert('生成失败，请重试');
    } finally {
      setGenerating(false);
    }
  };

  const handleCompleteSession = async () => {
    if (!confirm('确定要完成会话吗？')) {
      return;
    }

    try {
      const response = await authFetch(`/api/open-mic/sessions/${id}/complete`, {
        method: 'POST',
      });

      const data = await response.json();

      if (data.success) {
        alert('会话已完成！');
        loadSession(id);
      } else {
        alert(data.error || '操作失败');
      }
    } catch (error) {
      console.error('Complete session failed:', error);
      alert('操作失败，请重试');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-secondary/10 via-card to-accent/5 flex items-center justify-center">
        <div className="flex items-center gap-3 text-muted-foreground">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>加载中...</span>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-secondary/10 via-card to-accent/5 flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-foreground mb-2">会话不存在</h3>
          <Link href="/teacher/open-mic" className="text-primary font-bold hover:underline">
            返回列表
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-secondary/10 via-card to-accent/5">
      {/* Header */}
      <header className="h-16 px-6 flex items-center justify-between bg-card/80 backdrop-blur-md border-b border-border/50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-primary/80 flex items-center justify-center shadow-lg shadow-primary/20">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-bold text-foreground font-serif truncate">{session.title}</h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {session.status !== 'completed' && (
            <button
              onClick={handleCompleteSession}
              className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-accent-foreground bg-accent/50 rounded-full border border-accent/60 hover:bg-accent/70 transition-all"
            >
              <CheckCircle className="w-4 h-4" />
              完成会话
            </button>
          )}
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
      <main className="max-w-6xl mx-auto px-6 py-8">
        {/* 会话信息卡片 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-card rounded-2xl border border-border/50 p-6 mb-6 shadow-sm"
        >
          <div className="flex items-start justify-between mb-4">
            <div className="flex-1">
              <h2 className="text-2xl font-bold text-foreground mb-3 font-serif">{session.title}</h2>
              {session.description && (
                <p className="text-muted-foreground/60 mb-4">{session.description}</p>
              )}
              <span className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary/10 text-primary-foreground rounded-full text-xs font-bold">
                {session.topic}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-6 text-sm text-muted-foreground/40">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4" />
              <span>{new Date(session.created_at).toLocaleDateString('zh-CN')}</span>
            </div>
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4" />
              <span>{session.participants.length} 位参与者</span>
            </div>
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4" />
              <span>{session.dialogues.length} 条对话</span>
            </div>
          </div>
        </motion.div>

        {/* 操作按钮 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="bg-card rounded-2xl border border-border/50 p-6 mb-6 shadow-sm"
        >
          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleGenerateDialogues}
              disabled={generating || session.status === 'completed'}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-morning-orange to-morning-orange/80 rounded-full hover:shadow-lg hover:shadow-morning-orange/25 transition-all disabled:bg-secondary/20 disabled:cursor-not-allowed"
            >
              <Play className="w-4 h-4" />
              生成对话
            </button>
            <button
              onClick={handleGenerateSummary}
              disabled={generating || session.dialogues.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-accent-foreground bg-accent/50 rounded-full border border-accent/60 hover:bg-accent/70 transition-all disabled:bg-secondary/20 disabled:cursor-not-allowed"
            >
              <FileText className="w-4 h-4" />
              生成纪要
            </button>
            <button
              onClick={() => handleGenerateReport('wordcloud')}
              disabled={generating || !session.summary}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-primary-foreground bg-primary/50 rounded-full border border-primary/60 hover:bg-primary/70 transition-all disabled:bg-secondary/20 disabled:cursor-not-allowed"
            >
              <BarChart2 className="w-4 h-4" />
              生成报告
            </button>
          </div>
          {generating && (
            <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground/60">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>生成中，请稍候...</span>
            </div>
          )}
        </motion.div>

        {/* 标签页 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-card rounded-2xl border border-border/50"
        >
          <div className="border-b border-border/30 px-6">
            <nav className="flex -mb-px">
              <button
                onClick={() => setActiveTab('dialogues')}
                className={`px-6 py-4 font-semibold text-sm transition-colors relative ${
                  activeTab === 'dialogues'
                    ? 'text-foreground'
                    : 'text-muted-foreground/50 hover:text-muted-foreground/80'
                }`}
              >
                讨论对话
                <span className="ml-2 px-2 py-0.5 bg-secondary/30 rounded-full text-[10px]">
                  {session.dialogues.length}
                </span>
                {activeTab === 'dialogues' && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-full" />
                )}
              </button>
              <button
                onClick={() => setActiveTab('summary')}
                className={`px-6 py-4 font-semibold text-sm transition-colors relative ${
                  activeTab === 'summary'
                    ? 'text-foreground'
                    : 'text-muted-foreground/50 hover:text-muted-foreground/80'
                }`}
                disabled={!session.summary}
              >
                会议纪要
                {session.summary && <CheckCircle className="w-4 h-4 inline ml-2 text-accent" />}
                {activeTab === 'summary' && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-full" />
                )}
              </button>
              <button
                onClick={() => setActiveTab('report')}
                className={`px-6 py-4 font-semibold text-sm transition-colors relative ${
                  activeTab === 'report'
                    ? 'text-foreground'
                    : 'text-muted-foreground/50 hover:text-muted-foreground/80'
                }`}
                disabled={!session.report}
              >
                可视化报告
                {session.report && <CheckCircle className="w-4 h-4 inline ml-2 text-accent" />}
                {activeTab === 'report' && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-full" />
                )}
              </button>
            </nav>
          </div>

          <div className="p-6">
            {activeTab === 'dialogues' && (
              <DialoguesTab session={session} />
            )}
            {activeTab === 'summary' && session.summary && (
              <SummaryTab summary={session.summary} />
            )}
            {activeTab === 'report' && session.report && (
              <ReportTab report={session.report} />
            )}
          </div>
        </motion.div>
      </main>
    </div>
  );
}

// 讨论对话标签页
function DialoguesTab({ session }: { session: OpenMicSessionWithDetails }) {
  if (session.dialogues.length === 0) {
    return (
      <div className="text-center py-16">
        <div className="w-20 h-20 mx-auto mb-4 rounded-3xl bg-primary/10 flex items-center justify-center">
          <MessageSquare className="w-10 h-10 text-primary/40" />
        </div>
        <p className="text-muted-foreground/50 mb-2">还没有对话内容</p>
        <p className="text-sm text-muted-foreground/40">点击"生成对话"开始多角色讨论</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {session.dialogues.map((dialogue, index) => {
        const participant = session.participants.find(p => p.id === dialogue.participant_id);
        return (
          <motion.div
            key={dialogue.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            className="flex gap-4"
          >
            <div className="flex-shrink-0">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center border border-border/30">
                <span className="text-lg font-bold text-primary">
                  {participant?.name.charAt(0) || '?'}
                </span>
              </div>
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-2">
                <span className="font-bold text-foreground">{participant?.name || '未知'}</span>
                <span className="text-[10px] font-bold px-2 py-0.5 bg-secondary/30 text-muted-foreground rounded-full">
                  {participant?.role}
                </span>
              </div>
              <div className="bg-secondary/20 rounded-2xl p-4 border border-border/30">
                <p className="text-foreground/80 leading-relaxed">{dialogue.content}</p>
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

// 会议纪要标签页
function SummaryTab({ summary }: any) {
  return (
    <div className="space-y-8">
      <div>
        <h3 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2 font-serif">
          <FileText className="w-5 h-5" />
          主要观点
        </h3>
        <div className="bg-secondary/20 rounded-2xl p-6 border border-border/30">
          <p className="text-foreground/80 whitespace-pre-line leading-relaxed">{summary.main_points}</p>
        </div>
      </div>

      {summary.conclusions && (
        <div>
          <h3 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2 font-serif">
            <CheckCircle className="w-5 h-5" />
            结论
          </h3>
          <div className="bg-secondary/20 rounded-2xl p-6 border border-border/30">
            <p className="text-foreground/80 whitespace-pre-line leading-relaxed">{summary.conclusions}</p>
          </div>
        </div>
      )}

      {summary.action_items && summary.action_items.length > 0 && (
        <div>
          <h3 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2 font-serif">
            <ClipboardList className="w-5 h-5" />
            行动项
          </h3>
          <div className="space-y-3">
            {summary.action_items.map((item: any, index: number) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.05 }}
                className="flex items-start gap-3 bg-secondary/20 rounded-xl p-4 border border-border/30"
              >
                <CheckCircle className="w-5 h-5 text-accent flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-foreground/80 mb-2">{item.text}</p>
                  <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold ${
                    item.priority === 'high' ? 'bg-destructive/10 text-destructive' :
                    item.priority === 'medium' ? 'bg-morning-orange/10 text-morning-orange' :
                    'bg-secondary/30 text-muted-foreground'
                  }`}>
                    {item.priority === 'high' ? '高优先级' :
                     item.priority === 'medium' ? '中优先级' : '低优先级'}
                  </span>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {summary.key_takeaways && summary.key_takeaways.length > 0 && (
        <div>
          <h3 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2 font-serif">
            <Sparkles className="w-5 h-5" />
            关键要点
          </h3>
          <ul className="space-y-2">
            {summary.key_takeaways.map((point: string, index: number) => (
              <li key={index} className="flex items-start gap-2 text-foreground/80">
                <ChevronRight className="w-4 h-4 text-primary flex-shrink-0 mt-1" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {summary.tags && summary.tags.length > 0 && (
        <div>
          <h3 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2 font-serif">
            <Tag className="w-5 h-5" />
            标签
          </h3>
          <div className="flex flex-wrap gap-2">
            {summary.tags.map((tag: string, index: number) => (
              <span
                key={index}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary/10 text-primary-foreground rounded-full text-xs font-bold border border-primary/20"
              >
                <Tag className="w-3 h-3" />
                {tag}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// 可视化报告标签页
function ReportTab({ report }: any) {
  return (
    <div>
      {report.visual_data && (
        <div className="bg-card rounded-2xl border border-border/30 p-6">
          <ReactECharts
            option={report.visual_data}
            style={{ height: '500px' }}
            opts={{ renderer: 'canvas' }}
          />
        </div>
      )}

      {report.insights && report.insights.length > 0 && (
        <div className="mt-8">
          <h3 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2 font-serif">
            <Sparkles className="w-5 h-5" />
            洞察分析
          </h3>
          <div className="grid gap-4">
            {report.insights.map((insight: any, index: number) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className={`p-5 rounded-xl border ${
                  insight.importance === 'high' ? 'bg-destructive/10 border-destructive/30' :
                  insight.importance === 'medium' ? 'bg-accent/10 border-accent/30' :
                  'bg-secondary/10 border-border/30'
                }`}
              >
                <h4 className="font-bold text-foreground mb-2">{insight.title}</h4>
                <p className="text-sm text-muted-foreground/80 leading-relaxed">{insight.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
