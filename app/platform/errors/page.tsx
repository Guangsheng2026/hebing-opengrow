'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  AlertCircle,
  Info,
  XCircle,
  HelpCircle,
  RefreshCw,
  Search,
  Filter,
  Eye,
  Trash2,
  Sparkles,
  CheckCircle,
  Clock,
  X,
  ChevronDown,
  ChevronUp,
  BarChart3,
  MessageSquare,
} from 'lucide-react';
import { Card, Button, Tag } from '@/components/ui-library';
import { useUser } from '@/lib/textbook/UserContext';
import { FixAssistantChat } from '@/components/fix-assistant-chat';

// 错误类型映射
const CATEGORY_MAP = {
  frontend: { label: '前端错误', color: 'warning', icon: AlertCircle },
  backend: { label: '后端错误', color: 'error', icon: XCircle },
  network: { label: '网络错误', color: 'info', icon: AlertTriangle },
  auth: { label: '认证错误', color: 'error', icon: AlertCircle },
  data: { label: '数据错误', color: 'warning', icon: Info },
  ui: { label: 'UI 错误', color: 'info', icon: AlertCircle },
  unknown: { label: '未知错误', color: 'default', icon: HelpCircle },
};

const SEVERITY_MAP = {
  low: { label: '低', color: 'info' },
  medium: { label: '中', color: 'warning' },
  high: { label: '高', color: 'error' },
  critical: { label: '严重', color: 'error' },
};

const STATUS_MAP = {
  new: { label: '新', color: 'warning', icon: Clock },
  analyzing: { label: '分析中', color: 'info', icon: Sparkles },
  resolved: { label: '已解决', color: 'success', icon: CheckCircle },
  ignored: { label: '已忽略', color: 'default', icon: X },
};

interface ErrorReport {
  id: string;
  message: string;
  name: string;
  stack?: string;
  category: string;
  severity: string;
  user_id?: string;
  user_role?: string;
  tenant_id?: string;
  page_url: string;
  user_agent: string;
  metadata?: Record<string, unknown>;
  ai_analysis?: {
    category: string;
    rootCause: string;
    suggestion: string;
    confidence: number;
    analyzedAt: string;
  };
  status: string;
  created_at: string;
}

interface Stats {
  byCategory: Record<string, number>;
  bySeverity: Record<string, number>;
  byStatus: Record<string, number>;
}

export default function ErrorReportsPage() {
  const { user, hasRole } = useUser();
  const [reports, setReports] = useState<ErrorReport[]>([]);
  const [stats, setStats] = useState<Stats>({ byCategory: {}, bySeverity: {}, byStatus: {} });
  const [loading, setLoading] = useState(true);
  const [selectedReport, setSelectedReport] = useState<ErrorReport | null>(null);
  const [analyzingIds, setAnalyzingIds] = useState<Set<string>>(new Set());
  const [showFixAssistant, setShowFixAssistant] = useState(false);
  const [assistantErrorInfo, setAssistantErrorInfo] = useState<{
    id?: string;
    message?: string;
    type?: string;
    category?: string;
    stack?: string;
  } | null>(null);
  
  // 筛选状态
  const [filterCategory, setFilterCategory] = useState<string>('');
  const [filterSeverity, setFilterSeverity] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [searchKeyword, setSearchKeyword] = useState('');

  // 加载错误报告
  const loadReports = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('accessToken');
      if (!token) return;

      const params = new URLSearchParams();
      if (filterCategory) params.set('category', filterCategory);
      if (filterSeverity) params.set('severity', filterSeverity);
      if (filterStatus) params.set('status', filterStatus);
      params.set('pageSize', '50');

      const res = await fetch(`/api/errors?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        const data = await res.json();
        setReports(data.reports || []);
        setStats(data.stats || { byCategory: {}, bySeverity: {}, byStatus: {} });
      }
    } catch (error) {
      console.error('Failed to load reports:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadReports();
    }
  }, [user, filterCategory, filterSeverity, filterStatus]);

  // AI 分析单个错误
  const analyzeReport = async (id: string) => {
    setAnalyzingIds(prev => new Set(prev).add(id));
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/errors/${id}/analyze`, {
        method: 'POST',
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (res.ok) {
        // 重新加载列表
        await loadReports();
      }
    } catch (error) {
      console.error('Analysis failed:', error);
    } finally {
      setAnalyzingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  // 批量分析
  const batchAnalyze = async () => {
    const newReports = reports.filter(r => r.status === 'new').slice(0, 5);
    if (newReports.length === 0) return;

    setAnalyzingIds(new Set(newReports.map(r => r.id)));
    try {
      const token = localStorage.getItem('accessToken');
      await fetch('/api/errors/batch-analyze', {
        method: 'POST',
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ errorIds: newReports.map(r => r.id) }),
      });
      await loadReports();
    } catch (error) {
      console.error('Batch analysis failed:', error);
    } finally {
      setAnalyzingIds(new Set());
    }
  };

  // 过滤报告
  const filteredReports = reports.filter(report => {
    if (searchKeyword) {
      const keyword = searchKeyword.toLowerCase();
      return (
        report.message.toLowerCase().includes(keyword) ||
        report.name.toLowerCase().includes(keyword) ||
        report.page_url.toLowerCase().includes(keyword)
      );
    }
    return true;
  });

  const totalCount = filteredReports.length;
  const newCount = stats.byStatus?.new || 0;

  return (
    <div className="min-h-screen bg-cream-white">
      {/* 顶部导航 */}
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-warm-wood/10">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-coral-red to-morning-orange flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-warm-wood">错误监控</h1>
              <p className="text-xs text-warm-wood/60">AI 智能错误分析</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-warm-wood/80">
              {newCount > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-coral-red/10 text-coral-red text-xs font-medium mr-2">
                  {newCount} 新错误
                </span>
              )}
              共 {totalCount} 条
            </span>
            <Button
              variant="primary"
              size="sm"
              onClick={batchAnalyze}
              disabled={newCount === 0 || analyzingIds.size > 0}
            >
              <Sparkles className="w-4 h-4 mr-1" />
              {analyzingIds.size > 0 ? '分析中...' : '批量 AI 分析'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={loadReports}
              disabled={loading}
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setAssistantErrorInfo(null);
                setShowFixAssistant(true);
              }}
            >
              <MessageSquare className="w-4 h-4 mr-1" />
              AI 修复助手
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* 统计卡片 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          {/* 严重错误 */}
          <Card padding="md" className="bg-gradient-to-br from-coral-red/10 to-coral-red/5 border-coral-red/20">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-warm-wood/60 mb-1">严重错误</p>
                <p className="text-3xl font-bold text-coral-red">
                  {stats.bySeverity?.critical || 0}
                </p>
              </div>
              <XCircle className="w-10 h-10 text-coral-red/40" />
            </div>
          </Card>

          {/* 高优先级 */}
          <Card padding="md" className="bg-gradient-to-br from-morning-orange/10 to-morning-orange/5 border-morning-orange/20">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-warm-wood/60 mb-1">高优先级</p>
                <p className="text-3xl font-bold text-morning-orange">
                  {stats.bySeverity?.high || 0}
                </p>
              </div>
              <AlertTriangle className="w-10 h-10 text-morning-orange/40" />
            </div>
          </Card>

          {/* 待处理 */}
          <Card padding="md" className="bg-gradient-to-br from-sky-blue/10 to-sky-blue/5 border-sky-blue/20">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-warm-wood/60 mb-1">待处理</p>
                <p className="text-3xl font-bold text-sky-blue">
                  {stats.byStatus?.new || 0}
                </p>
              </div>
              <Clock className="w-10 h-10 text-sky-blue/40" />
            </div>
          </Card>
        </div>

        {/* 筛选栏 */}
        <Card padding="md" className="mb-6">
          <div className="flex flex-wrap gap-4">
            {/* 搜索 */}
            <div className="flex-1 min-w-[200px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-warm-wood/40" />
                <input
                  type="text"
                  placeholder="搜索错误信息..."
                  value={searchKeyword}
                  onChange={e => setSearchKeyword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-warm-wood/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-morning-orange/30"
                />
              </div>
            </div>

            {/* 类型筛选 */}
            <select
              value={filterCategory}
              onChange={e => setFilterCategory(e.target.value)}
              className="px-3 py-2 border border-warm-wood/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-morning-orange/30"
            >
              <option value="">全部类型</option>
              {Object.entries(CATEGORY_MAP).map(([key, { label }]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>

            {/* 严重程度筛选 */}
            <select
              value={filterSeverity}
              onChange={e => setFilterSeverity(e.target.value)}
              className="px-3 py-2 border border-warm-wood/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-morning-orange/30"
            >
              <option value="">全部严重程度</option>
              {Object.entries(SEVERITY_MAP).map(([key, { label }]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>

            {/* 状态筛选 */}
            <select
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
              className="px-3 py-2 border border-warm-wood/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-morning-orange/30"
            >
              <option value="">全部状态</option>
              {Object.entries(STATUS_MAP).map(([key, { label }]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </div>
        </Card>

        {/* 错误列表 */}
        <div className="space-y-3">
          <AnimatePresence>
            {filteredReports.map(report => {
              const CategoryInfo = CATEGORY_MAP[report.category as keyof typeof CATEGORY_MAP] || CATEGORY_MAP.unknown;
              const SeverityInfo = SEVERITY_MAP[report.severity as keyof typeof SEVERITY_MAP];
              const StatusInfo = STATUS_MAP[report.status as keyof typeof STATUS_MAP];
              const isAnalyzing = analyzingIds.has(report.id);

              return (
                <motion.div
                  key={report.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                >
                  <Card 
                    padding="none" 
                    variant="interactive"
                    onClick={() => setSelectedReport(report)}
                    className="overflow-hidden"
                  >
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-4">
                        {/* 左侧信息 */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-2">
                            <Tag variant={SeverityInfo.color as 'error' | 'warning' | 'info' | 'default'}>
                              {SeverityInfo.label}
                            </Tag>
                            <Tag variant={CategoryInfo.color as 'error' | 'warning' | 'info' | 'default'}>
                              {CategoryInfo.label}
                            </Tag>
                            <Tag variant={StatusInfo.color as 'error' | 'warning' | 'info' | 'success' | 'default'}>
                              {StatusInfo.label}
                            </Tag>
                            {report.ai_analysis && (
                              <Tag variant="success">
                                <Sparkles className="w-3 h-3 mr-1" />
                                AI 已分析
                              </Tag>
                            )}
                          </div>

                          <h3 className="font-medium text-warm-wood mb-1 truncate">
                            {report.name}: {report.message}
                          </h3>

                          <div className="flex items-center gap-4 text-sm text-warm-wood/60">
                            <span className="truncate max-w-[200px]" title={report.page_url}>
                              {report.page_url}
                            </span>
                            <span>{new Date(report.created_at).toLocaleString('zh-CN')}</span>
                          </div>

                          {/* AI 分析结果预览 */}
                          {report.ai_analysis && (
                            <div className="mt-3 p-3 bg-mint-green/10 rounded-lg border border-mint-green/20">
                              <p className="text-sm font-medium text-mint-green mb-1">
                                AI 分析: {report.ai_analysis.rootCause}
                              </p>
                              <p className="text-xs text-warm-wood/60">
                                置信度: {Math.round(report.ai_analysis.confidence * 100)}%
                              </p>
                            </div>
                          )}
                        </div>

                        {/* 右侧操作 */}
                        <div className="flex items-center gap-2">
                          {report.status === 'new' && !isAnalyzing && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={e => {
                                e.stopPropagation();
                                analyzeReport(report.id);
                              }}
                            >
                              <Sparkles className="w-4 h-4 mr-1" />
                              AI 分析
                            </Button>
                          )}
                          {isAnalyzing && (
                            <div className="flex items-center gap-2 text-morning-orange">
                              <RefreshCw className="w-4 h-4 animate-spin" />
                              <span className="text-sm">分析中...</span>
                            </div>
                          )}
                          <Eye className="w-5 h-5 text-warm-wood/40" />
                        </div>
                      </div>
                    </div>
                  </Card>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {filteredReports.length === 0 && !loading && (
            <Card padding="lg" className="text-center">
              <CheckCircle className="w-12 h-12 text-mint-green mx-auto mb-4" />
              <p className="text-warm-wood/60">暂无错误报告</p>
            </Card>
          )}

          {loading && (
            <Card padding="lg" className="text-center">
              <RefreshCw className="w-8 h-8 text-morning-orange mx-auto mb-4 animate-spin" />
              <p className="text-warm-wood/60">加载中...</p>
            </Card>
          )}
        </div>
      </main>

      {/* 错误详情弹窗 */}
      <AnimatePresence>
        {selectedReport && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
            onClick={() => setSelectedReport(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[80vh] overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              {/* 弹窗头部 */}
              <div className="flex items-center justify-between p-6 border-b border-warm-wood/10">
                <h2 className="text-lg font-bold text-warm-wood">错误详情</h2>
                <button
                  onClick={() => setSelectedReport(null)}
                  className="p-2 hover:bg-warm-wood/5 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 弹窗内容 */}
              <div className="p-6 overflow-y-auto max-h-[60vh]">
                {/* 基本信息 */}
                <div className="mb-6">
                  <h3 className="text-sm font-medium text-warm-wood/60 mb-2">错误信息</h3>
                  <p className="font-medium text-warm-wood mb-1">{selectedReport.name}</p>
                  <p className="text-warm-wood/80">{selectedReport.message}</p>
                </div>

                {/* 堆栈信息 */}
                {selectedReport.stack && (
                  <div className="mb-6">
                    <h3 className="text-sm font-medium text-warm-wood/60 mb-2">堆栈信息</h3>
                    <pre className="p-4 bg-warm-wood/5 rounded-lg overflow-x-auto text-xs font-mono">
                      {selectedReport.stack}
                    </pre>
                  </div>
                )}

                {/* 上下文信息 */}
                <div className="mb-6">
                  <h3 className="text-sm font-medium text-warm-wood/60 mb-2">上下文</h3>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-warm-wood/60">页面:</span>
                      <span className="ml-2 text-warm-wood">{selectedReport.page_url}</span>
                    </div>
                    <div>
                      <span className="text-warm-wood/60">用户:</span>
                      <span className="ml-2 text-warm-wood">{selectedReport.user_id || '匿名'}</span>
                    </div>
                    <div>
                      <span className="text-warm-wood/60">时间:</span>
                      <span className="ml-2 text-warm-wood">
                        {new Date(selectedReport.created_at).toLocaleString('zh-CN')}
                      </span>
                    </div>
                    <div>
                      <span className="text-warm-wood/60">类型:</span>
                      <span className="ml-2 text-warm-wood">{selectedReport.category}</span>
                    </div>
                  </div>
                </div>

                {/* AI 分析结果 */}
                {selectedReport.ai_analysis ? (
                  <div className="p-4 bg-mint-green/10 rounded-xl border border-mint-green/20">
                    <div className="flex items-center gap-2 mb-3">
                      <Sparkles className="w-5 h-5 text-mint-green" />
                      <h3 className="font-medium text-mint-green">AI 分析结果</h3>
                      <span className="ml-auto text-sm text-warm-wood/60">
                        置信度: {Math.round(selectedReport.ai_analysis.confidence * 100)}%
                      </span>
                    </div>
                    
                    <div className="space-y-3">
                      <div>
                        <p className="text-sm font-medium text-warm-wood/60 mb-1">分类</p>
                        <p className="text-warm-wood">{selectedReport.ai_analysis.category}</p>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-warm-wood/60 mb-1">根本原因</p>
                        <p className="text-warm-wood">{selectedReport.ai_analysis.rootCause}</p>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-warm-wood/60 mb-1">解决建议</p>
                        <p className="text-warm-wood">{selectedReport.ai_analysis.suggestion}</p>
                      </div>
                    </div>
                  </div>
                ) : selectedReport.status === 'new' ? (
                  <div className="text-center py-6">
                    <p className="text-warm-wood/60 mb-4">此错误尚未分析</p>
                    <Button
                      variant="primary"
                      onClick={() => {
                        analyzeReport(selectedReport.id);
                        setSelectedReport(null);
                      }}
                      disabled={analyzingIds.has(selectedReport.id)}
                    >
                      <Sparkles className="w-4 h-4 mr-2" />
                      {analyzingIds.has(selectedReport.id) ? '分析中...' : 'AI 分析'}
                    </Button>
                  </div>
                ) : null}

                {/* 讨论修复按钮 */}
                <div className="mt-4 pt-4 border-t border-warm-wood/10">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setAssistantErrorInfo({
                        id: selectedReport.id,
                        message: selectedReport.message,
                        type: selectedReport.name,
                        category: selectedReport.category,
                        stack: selectedReport.stack,
                      });
                      setShowFixAssistant(true);
                      setSelectedReport(null);
                    }}
                    className="w-full"
                  >
                    <MessageSquare className="w-4 h-4 mr-2" />
                    与 AI 讨论此错误的修复方案
                  </Button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI 修复助手 */}
      <AnimatePresence>
        {showFixAssistant && (
          <FixAssistantChat
            errorInfo={assistantErrorInfo || undefined}
            onClose={() => setShowFixAssistant(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
