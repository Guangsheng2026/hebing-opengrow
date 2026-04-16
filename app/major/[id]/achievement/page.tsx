'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  TrendingDown,
  AlertTriangle,
  CheckCircle,
  Target,
  BookOpen,
  BarChart3,
  Download,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import { Card, Button, Tag } from '@/components/ui-library';
import { authFetch } from '@/lib/utils/auth-fetch';
import { useAuth } from '@/lib/hooks/use-auth';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';

interface AchievementReport {
  major: { id: string; name: string; code: string };
  summary: {
    totalGoals: number;
    achievedGoals: number;
    totalGrs: number;
    achievedGrs: number;
    totalIndicators: number;
    achievedIndicators: number;
    overallRate: number;
  };
  goals: Array<{
    id: string;
    content: string;
    achievementRate: number;
    level: string;
  }>;
  warnings: {
    indicators: Array<{
      id: string;
      code: string;
      name: string;
      achievementRate: number;
      gap: number;
    }>;
    grs: Array<{
      id: string;
      code: string;
      name: string;
      achievementRate: number;
      gap: number;
    }>;
    goals: Array<{
      id: string;
      content: string;
      achievementRate: number;
      gap: number;
    }>;
  };
}

export default function AchievementReportPage() {
  const router = useRouter();
  const params = useParams();
  const majorId = params.id as string;
  const { user, logout } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [report, setReport] = useState<AchievementReport | null>(null);
  const [academicYear, setAcademicYear] = useState('');
  const [semester, setSemester] = useState('');

  // 获取达成度报告
  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const tenantId = localStorage.getItem('user')
        ? JSON.parse(localStorage.getItem('user') || '{}').tenantId
        : null;

      if (!tenantId) {
        setError('请先登录');
        setLoading(false);
        return;
      }

      let url = `/api/majors/${majorId}/achievement?tenantId=${tenantId}`;
      if (academicYear) url += `&academicYear=${academicYear}`;
      if (semester) url += `&semester=${semester}`;

      const res = await authFetch(url);
      const data = await res.json();

      if (!data.success) {
        throw new Error(data.error || '获取报告失败');
      }

      setReport(data.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取失败');
    } finally {
      setLoading(false);
    }
  }, [majorId, academicYear, semester]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  // 获取等级颜色
  const getLevelColor = (level: string) => {
    switch (level) {
      case '优秀':
        return 'text-mint-green';
      case '良好':
        return 'text-sky-blue';
      case '合格':
        return 'text-warm-wood';
      case '不合格':
        return 'text-coral-red';
      default:
        return 'text-warm-wood/60';
    }
  };

  // 获取达成率颜色
  const getRateColor = (rate: number) => {
    if (rate >= 1.0) return 'text-mint-green';
    if (rate >= 0.85) return 'text-sky-blue';
    if (rate >= 0.65) return 'text-warm-wood';
    return 'text-coral-red';
  };

  // 导出报告
  const handleExport = () => {
    if (!report) return;

    const content = `
OBE达成度报告
================
专业：${report.major.name}（${report.major.code}）
生成时间：${new Date().toLocaleString()}

【总体达成情况】
培养目标达成：${report.summary.achievedGoals}/${report.summary.totalGoals}
毕业要求达成：${report.summary.achievedGrs}/${report.summary.totalGrs}
指标点达成：${report.summary.achievedIndicators}/${report.summary.totalIndicators}
总体达成率：${(report.summary.overallRate * 100).toFixed(1)}%

【培养目标详情】
${report.goals.map((g, i) => `
${i + 1}. ${g.content.substring(0, 50)}...
   达成率：${(g.achievementRate * 100).toFixed(1)}% (${g.level})
`).join('')}

【预警项目】
指标点预警：${report.warnings.indicators.length} 项
毕业要求预警：${report.warnings.grs.length} 项
培养目标预警：${report.warnings.goals.length} 项

${report.warnings.indicators.length > 0 ? `
【需关注的指标点】
${report.warnings.indicators.map(w => `- ${w.code}: ${w.name} (达成率 ${(w.achievementRate * 100).toFixed(1)}%, 差距 ${(w.gap * 100).toFixed(1)}%)`).join('\n')}
` : ''}
    `.trim();

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `达成度报告_${report.major.name}_${new Date().toISOString().split('T')[0]}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-cream-white p-6">
      {/* 顶部导航 */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-warm-wood/60 hover:text-warm-wood transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="font-medium">返回</span>
          </button>
          <h1 className="text-2xl font-bold text-warm-wood flex items-center gap-3">
            <BarChart3 className="w-7 h-7 text-morning-orange" />
            达成度报告
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="px-3 py-2 bg-white border border-warm-wood/10 rounded-lg text-warm-wood text-sm"
          >
            <option value="">全部学年</option>
            <option value="2024-2025">2024-2025学年</option>
            <option value="2023-2024">2023-2024学年</option>
          </select>
          <select
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
            className="px-3 py-2 bg-white border border-warm-wood/10 rounded-lg text-warm-wood text-sm"
          >
            <option value="">全部学期</option>
            <option value="1">第1学期</option>
            <option value="2">第2学期</option>
          </select>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchReport}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleExport}
            disabled={!report}
          >
            <Download className="w-4 h-4 mr-2" />
            导出报告
          </Button>

          {/* 用户头像下拉菜单 */}
          <div className="h-8 w-px bg-warm-wood/20" />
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

      {loading ? (
        <div className="h-96 flex items-center justify-center">
          <div className="text-center">
            <Loader2 className="w-10 h-10 text-morning-orange animate-spin mx-auto mb-4" />
            <p className="text-warm-wood/60">加载达成度报告...</p>
          </div>
        </div>
      ) : error ? (
        <div className="h-96 flex items-center justify-center">
          <div className="text-center">
            <p className="text-coral-red mb-4">{error}</p>
            <Button variant="primary" onClick={fetchReport}>
              重试
            </Button>
          </div>
        </div>
      ) : report ? (
        <div className="space-y-6">
          {/* 专业信息卡片 */}
          <Card variant="elevated" padding="lg">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-warm-wood">{report.major.name}</h2>
                <p className="text-warm-wood/60 text-sm">专业代码：{report.major.code}</p>
              </div>
              <div className="text-right">
                <p className="text-warm-wood/40 text-sm mb-1">总体达成率</p>
                <p className={`text-3xl font-bold ${getRateColor(report.summary.overallRate)}`}>
                  {(report.summary.overallRate * 100).toFixed(1)}%
                </p>
              </div>
            </div>
          </Card>

          {/* 统计概览 */}
          <div className="grid grid-cols-4 gap-4">
            <Card variant="elevated" padding="md">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-mint-green/10 flex items-center justify-center">
                  <Target className="w-6 h-6 text-mint-green" />
                </div>
                <div>
                  <p className="text-warm-wood/40 text-sm">培养目标达成</p>
                  <p className="text-2xl font-bold text-warm-wood">
                    {report.summary.achievedGoals}/{report.summary.totalGoals}
                  </p>
                </div>
              </div>
            </Card>

            <Card variant="elevated" padding="md">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-warm-wood/10 flex items-center justify-center">
                  <BookOpen className="w-6 h-6 text-warm-wood" />
                </div>
                <div>
                  <p className="text-warm-wood/40 text-sm">毕业要求达成</p>
                  <p className="text-2xl font-bold text-warm-wood">
                    {report.summary.achievedGrs}/{report.summary.totalGrs}
                  </p>
                </div>
              </div>
            </Card>

            <Card variant="elevated" padding="md">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-sky-blue/10 flex items-center justify-center">
                  <CheckCircle className="w-6 h-6 text-sky-blue" />
                </div>
                <div>
                  <p className="text-warm-wood/40 text-sm">指标点达成</p>
                  <p className="text-2xl font-bold text-warm-wood">
                    {report.summary.achievedIndicators}/{report.summary.totalIndicators}
                  </p>
                </div>
              </div>
            </Card>

            <Card variant="elevated" padding="md">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-coral-red/10 flex items-center justify-center">
                  <AlertTriangle className="w-6 h-6 text-coral-red" />
                </div>
                <div>
                  <p className="text-warm-wood/40 text-sm">预警项目</p>
                  <p className="text-2xl font-bold text-coral-red">
                    {report.warnings.indicators.length + report.warnings.grs.length + report.warnings.goals.length}
                  </p>
                </div>
              </div>
            </Card>
          </div>

          {/* 培养目标达成详情 */}
          <Card variant="elevated" padding="lg">
            <h3 className="font-bold text-warm-wood text-lg mb-4">培养目标达成详情</h3>
            <div className="space-y-4">
              {report.goals.map((goal, index) => (
                <motion.div
                  key={goal.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1 }}
                  className="flex items-center justify-between p-4 bg-warm-wood/5 rounded-xl"
                >
                  <div className="flex-1">
                    <p className="text-warm-wood font-medium">
                      目标 {index + 1}：{goal.content.substring(0, 80)}...
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className={`text-lg font-bold ${getRateColor(goal.achievementRate)}`}>
                        {(goal.achievementRate * 100).toFixed(1)}%
                      </p>
                      <p className={`text-sm ${getLevelColor(goal.level)}`}>
                        {goal.level}
                      </p>
                    </div>
                    <div className="w-24 h-2 bg-warm-wood/10 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          goal.achievementRate >= 1 ? 'bg-mint-green' :
                          goal.achievementRate >= 0.85 ? 'bg-sky-blue' :
                          goal.achievementRate >= 0.65 ? 'bg-warm-wood' : 'bg-coral-red'
                        }`}
                        style={{ width: `${Math.min(goal.achievementRate * 100, 100)}%` }}
                      />
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </Card>

          {/* 预警列表 */}
          {(report.warnings.indicators.length > 0 || 
            report.warnings.grs.length > 0 || 
            report.warnings.goals.length > 0) && (
            <Card variant="elevated" padding="lg" className="border-coral-red/20">
              <h3 className="font-bold text-coral-red text-lg mb-4 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" />
                预警项目
              </h3>

              {report.warnings.indicators.length > 0 && (
                <div className="mb-6">
                  <h4 className="font-medium text-warm-wood mb-3">指标点预警</h4>
                  <div className="space-y-2">
                    {report.warnings.indicators.slice(0, 5).map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center justify-between p-3 bg-coral-red/5 rounded-lg"
                      >
                        <div className="flex items-center gap-3">
                          <TrendingDown className="w-4 h-4 text-coral-red" />
                          <span className="text-warm-wood">
                            {w.code}: {w.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-4 text-sm">
                          <span className="text-coral-red">
                            差距 {(w.gap * 100).toFixed(1)}%
                          </span>
                          <Tag variant="error">{(w.achievementRate * 100).toFixed(1)}%</Tag>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {report.warnings.grs.length > 0 && (
                <div className="mb-6">
                  <h4 className="font-medium text-warm-wood mb-3">毕业要求预警</h4>
                  <div className="space-y-2">
                    {report.warnings.grs.slice(0, 5).map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center justify-between p-3 bg-coral-red/5 rounded-lg"
                      >
                        <div className="flex items-center gap-3">
                          <TrendingDown className="w-4 h-4 text-coral-red" />
                          <span className="text-warm-wood">
                            {w.code}: {w.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-4 text-sm">
                          <span className="text-coral-red">
                            差距 {(w.gap * 100).toFixed(1)}%
                          </span>
                          <Tag variant="error">{(w.achievementRate * 100).toFixed(1)}%</Tag>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {report.warnings.goals.length > 0 && (
                <div>
                  <h4 className="font-medium text-warm-wood mb-3">培养目标预警</h4>
                  <div className="space-y-2">
                    {report.warnings.goals.map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center justify-between p-3 bg-coral-red/5 rounded-lg"
                      >
                        <div className="flex items-center gap-3">
                          <TrendingDown className="w-4 h-4 text-coral-red" />
                          <span className="text-warm-wood">
                            {w.content.substring(0, 50)}...
                          </span>
                        </div>
                        <div className="flex items-center gap-4 text-sm">
                          <span className="text-coral-red">
                            差距 {(w.gap * 100).toFixed(1)}%
                          </span>
                          <Tag variant="error">{(w.achievementRate * 100).toFixed(1)}%</Tag>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          )}
        </div>
      ) : null}
    </div>
  );
}
