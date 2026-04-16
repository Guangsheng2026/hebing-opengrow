'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  Coins,
  ChevronRight,
  TrendingUp,
  Building2,
  AlertTriangle,
  Loader2,
  Calendar,
  Edit,
  BarChart3,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAdmin } from '../layout';
import type { TenantTokenStats, TokenUsageSummary } from '@/lib/ai-management/types';

export default function TokenManagementPage() {
  const { user, loading: userLoading } = useAdmin();
  const [tenantStats, setTenantStats] = useState<TenantTokenStats[]>([]);
  const [usageSummary, setUsageSummary] = useState<TokenUsageSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [editingTenant, setEditingTenant] = useState<TenantTokenStats | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (!userLoading && !user) {
      router.push('/auth');
    }
    if (user) {
      fetchData();
    }
  }, [user, userLoading, selectedYear, router]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const token = localStorage.getItem('accessToken');
      const headers = { Authorization: `Bearer ${token}` };
      
      // 获取租户配额统计
      const quotasRes = await fetch(`/api/platform/token-quotas?year=${selectedYear}`, { headers });
      const quotasData = await quotasRes.json();
      if (quotasData.success) {
        setTenantStats(quotasData.data);
      }
      
      // 获取 Token 使用统计
      const usageRes = await fetch('/api/platform/token-usage?mode=summary', { headers });
      const usageData = await usageRes.json();
      if (usageData.success) {
        setUsageSummary(usageData.data);
      }
    } catch (error) {
      console.error('获取数据失败:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const formatNumber = (num: number) => {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(2) + 'M';
    } else if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num.toLocaleString();
  };

  const getUsageColor = (percentage: number) => {
    if (percentage >= 90) return 'text-coral-red';
    if (percentage >= 70) return 'text-morning-orange';
    return 'text-mint-green';
  };

  const getProgressColor = (percentage: number) => {
    if (percentage >= 90) return 'bg-coral-red';
    if (percentage >= 70) return 'bg-morning-orange';
    return 'bg-mint-green';
  };

  if (userLoading || isLoading) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 text-morning-orange animate-spin mx-auto mb-4" />
          <p className="text-warm-wood/60">加载中...</p>
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-cream-white">
      <header className="sticky top-0 z-50 bg-cream-white/80 backdrop-blur-xl border-b border-warm-wood/10">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center">
                <Coins className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-warm-wood">Token 管理</h1>
                <p className="text-xs text-warm-wood/50">监控租户 Token 消耗，管理配额</p>
              </div>
            </div>
            
            {/* 年份选择 */}
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value))}
              className="px-4 py-2 rounded-lg border border-warm-wood/10 focus:border-morning-orange focus:outline-none bg-white"
            >
              {[2024, 2025, 2026].map(year => (
                <option key={year} value={year}>{year} 年</option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* 全局统计 */}
        {usageSummary && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <div className="bg-white rounded-xl p-5 border border-warm-wood/10">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-lg bg-sky-blue/10 flex items-center justify-center">
                  <TrendingUp className="w-5 h-5 text-sky-blue" />
                </div>
                <span className="text-sm text-warm-wood/60">总调用次数</span>
              </div>
              <div className="text-3xl font-bold text-warm-wood">
                {formatNumber(usageSummary.callCount)}
              </div>
            </div>
            
            <div className="bg-white rounded-xl p-5 border border-warm-wood/10">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-lg bg-morning-orange/10 flex items-center justify-center">
                  <Coins className="w-5 h-5 text-morning-orange" />
                </div>
                <span className="text-sm text-warm-wood/60">总 Token 消耗</span>
              </div>
              <div className="text-3xl font-bold text-warm-wood">
                {formatNumber(usageSummary.totalTokens)}
              </div>
              <div className="text-xs text-warm-wood/50 mt-1">
                输入: {formatNumber(usageSummary.totalInputTokens)} / 输出: {formatNumber(usageSummary.totalOutputTokens)}
              </div>
            </div>
            
            <div className="bg-white rounded-xl p-5 border border-warm-wood/10">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-lg bg-mint-green/10 flex items-center justify-center">
                  <BarChart3 className="w-5 h-5 text-mint-green" />
                </div>
                <span className="text-sm text-warm-wood/60">总成本</span>
              </div>
              <div className="text-3xl font-bold text-warm-wood">
                ¥{usageSummary.totalCost.toFixed(2)}
              </div>
            </div>
            
            <div className="bg-white rounded-xl p-5 border border-warm-wood/10">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center">
                  <Calendar className="w-5 h-5 text-purple-500" />
                </div>
                <span className="text-sm text-warm-wood/60">平均延迟</span>
              </div>
              <div className="text-3xl font-bold text-warm-wood">
                {usageSummary.avgLatencyMs}ms
              </div>
            </div>
          </div>
        )}

        {/* 租户配额列表 */}
        <div className="bg-white rounded-2xl border border-warm-wood/10 overflow-hidden">
          <div className="px-6 py-4 border-b border-warm-wood/5 bg-cream-white/50 flex items-center justify-between">
            <h2 className="font-medium text-warm-wood">租户 Token 配额</h2>
            <span className="text-sm text-warm-wood/60">{tenantStats.length} 个租户</span>
          </div>
          
          {tenantStats.length === 0 ? (
            <div className="p-12 text-center text-warm-wood/50">
              <Building2 className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>暂无租户配额数据</p>
            </div>
          ) : (
            <div className="divide-y divide-warm-wood/5">
              {tenantStats.map((tenant) => (
                <div
                  key={tenant.tenantId}
                  className="px-6 py-4 hover:bg-warm-wood/5 transition-colors"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-warm-wood/10 flex items-center justify-center">
                        <Building2 className="w-5 h-5 text-warm-wood" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-warm-wood">{tenant.tenantName}</span>
                          {!tenant.isEnabled && (
                            <span className="px-2 py-0.5 rounded text-xs bg-coral-red/10 text-coral-red">
                              已禁用
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-warm-wood/50">{tenant.tenantId}</span>
                      </div>
                    </div>
                    
                    <button
                      onClick={() => setEditingTenant(tenant)}
                      className="p-2 rounded-lg text-warm-wood/30 hover:text-sky-blue hover:bg-sky-blue/10 transition-colors"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  </div>
                  
                  {/* 进度条 */}
                  <div className="flex items-center gap-4">
                    <div className="flex-1">
                      <div className="h-2 bg-warm-wood/10 rounded-full overflow-hidden">
                        <div
                          className={cn('h-full transition-all', getProgressColor(tenant.usagePercentage))}
                          style={{ width: `${Math.min(100, tenant.usagePercentage)}%` }}
                        />
                      </div>
                    </div>
                    <div className="text-sm text-warm-wood/60 w-20 text-right">
                      {tenant.usagePercentage.toFixed(1)}%
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between mt-2 text-sm">
                    <div className="flex items-center gap-4 text-warm-wood/60">
                      <span>已用: {formatNumber(tenant.usedQuota)}</span>
                      <span>配额: {formatNumber(tenant.totalQuota)}</span>
                      <span>剩余: {formatNumber(tenant.remainingQuota)}</span>
                    </div>
                    {tenant.usagePercentage >= tenant.alertThreshold && (
                      <div className="flex items-center gap-1 text-morning-orange">
                        <AlertTriangle className="w-4 h-4" />
                        <span>已达预警阈值</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 按模型统计 */}
        {usageSummary && usageSummary.byModel.length > 0 && (
          <div className="mt-8 bg-white rounded-2xl border border-warm-wood/10 overflow-hidden">
            <div className="px-6 py-4 border-b border-warm-wood/5 bg-cream-white/50">
              <h2 className="font-medium text-warm-wood">模型使用排行</h2>
            </div>
            <div className="p-6">
              <div className="space-y-3">
                {usageSummary.byModel.slice(0, 5).map((model, index) => (
                  <div key={model.modelId} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-warm-wood/10 flex items-center justify-center text-sm text-warm-wood/60">
                        {index + 1}
                      </span>
                      <span className="text-warm-wood">{model.modelId}</span>
                    </div>
                    <div className="flex items-center gap-4 text-sm text-warm-wood/60">
                      <span>{formatNumber(model.totalTokens)} tokens</span>
                      <span>{model.callCount} 次</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
