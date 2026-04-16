'use client';

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Building2,
  Users,
  UserCheck,
  UserX,
  TrendingUp,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import { Card, Tag, Button } from '@/components/ui-library';
import { useAdmin } from '../layout';

// 统计数据类型
interface Stats {
  tenants: {
    total: number;
    active: number;
    growth: number;
  };
  users: {
    total: number;
    pending: number;
    growth: number;
  };
  teachers: {
    total: number;
    growth: number;
  };
  students: {
    total: number;
    growth: number;
  };
}

// 最近租户
interface RecentTenant {
  id: string;
  name: string;
  code: string;
  status: string;
  userCount: number;
  createdAt: string;
}

export default function PlatformDashboard() {
  const { user } = useAdmin();
  const [stats, setStats] = useState<Stats | null>(null);
  const [recentTenants, setRecentTenants] = useState<RecentTenant[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const token = localStorage.getItem('accessToken');
        
        // 获取统计数据
        const statsRes = await fetch('/api/platform/stats', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (statsRes.ok) {
          const data = await statsRes.json();
          setStats(data);
        }

        // 获取最近租户
        const tenantsRes = await fetch('/api/tenants?limit=5', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (tenantsRes.ok) {
          const data = await tenantsRes.json();
          setRecentTenants(data.tenants || []);
        }
      } catch (err) {
        console.error('获取数据失败:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin w-8 h-8 border-4 border-morning-orange/20 border-t-morning-orange rounded-full" />
      </div>
    );
  }

  const statCards = [
    {
      title: '租户总数',
      value: stats?.tenants.total || 0,
      growth: stats?.tenants.growth || 0,
      icon: Building2,
      color: 'morning-orange',
    },
    {
      title: '用户总数',
      value: stats?.users.total || 0,
      growth: stats?.users.growth || 0,
      icon: Users,
      color: 'mint-green',
    },
    {
      title: '待审核用户',
      value: stats?.users.pending || 0,
      icon: UserX,
      color: 'coral-red',
    },
    {
      title: '教师数量',
      value: stats?.teachers.total || 0,
      growth: stats?.teachers.growth || 0,
      icon: UserCheck,
      color: 'sky-blue',
    },
  ];

  return (
    <div className="space-y-6">
      {/* 欢迎横幅 */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-r from-morning-orange to-morning-orange/80 rounded-2xl p-6 text-white"
      >
        <h1 className="text-2xl font-bold mb-2">欢迎回来，{user?.nickname}！</h1>
        <p className="text-white/80">今天是 {new Date().toLocaleDateString('zh-CN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
      </motion.div>

      {/* 统计卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((stat, index) => (
          <motion.div
            key={stat.title}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
          >
            <Card variant="elevated" padding="lg" className="h-full">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-warm-wood/60 font-medium">{stat.title}</p>
                  <p className="text-3xl font-bold text-warm-wood mt-2">{stat.value.toLocaleString()}</p>
                  {stat.growth !== undefined && (
                    <div className={`flex items-center gap-1 mt-2 text-sm ${stat.growth >= 0 ? 'text-mint-green' : 'text-coral-red'}`}>
                      {stat.growth >= 0 ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
                      <span>{Math.abs(stat.growth)}%</span>
                      <span className="text-warm-wood/40">较上月</span>
                    </div>
                  )}
                </div>
                <div className={`p-3 rounded-xl bg-${stat.color}/10`}>
                  <stat.icon className={`w-6 h-6 text-${stat.color}`} />
                </div>
              </div>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* 最近租户 */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
      >
        <Card variant="default" padding="none">
          <div className="p-5 border-b border-warm-wood/10 flex items-center justify-between">
            <h3 className="font-bold text-warm-wood">最近租户</h3>
            <Button variant="ghost" size="sm">
              查看全部
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-warm-wood/5">
                  <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">学校名称</th>
                  <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">编码</th>
                  <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">状态</th>
                  <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">用户数</th>
                  <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">创建时间</th>
                </tr>
              </thead>
              <tbody>
                {recentTenants.map((tenant) => (
                  <tr key={tenant.id} className="border-b border-warm-wood/5 hover:bg-warm-wood/5 transition-colors">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-morning-orange/10 flex items-center justify-center">
                          <Building2 className="w-5 h-5 text-morning-orange" />
                        </div>
                        <span className="font-medium text-warm-wood">{tenant.name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-warm-wood/60 font-mono text-sm">{tenant.code}</td>
                    <td className="px-5 py-4">
                      <Tag variant={tenant.status === 'active' ? 'success' : 'error'}>
                        {tenant.status === 'active' ? '正常' : '停用'}
                      </Tag>
                    </td>
                    <td className="px-5 py-4 text-warm-wood">{tenant.userCount || 0}</td>
                    <td className="px-5 py-4 text-warm-wood/60 text-sm">
                      {new Date(tenant.createdAt).toLocaleDateString('zh-CN')}
                    </td>
                  </tr>
                ))}
                {recentTenants.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-warm-wood/40">
                      暂无租户数据
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </motion.div>

      {/* 快捷操作 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
        >
          <Card variant="interactive" padding="lg" className="cursor-pointer" onClick={() => window.location.href = '/platform/tenants'}>
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-xl bg-morning-orange/10">
                <Building2 className="w-6 h-6 text-morning-orange" />
              </div>
              <div>
                <h4 className="font-bold text-warm-wood">创建新租户</h4>
                <p className="text-sm text-warm-wood/60">为新的学校创建独立租户</p>
              </div>
            </div>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
        >
          <Card variant="interactive" padding="lg" className="cursor-pointer" onClick={() => window.location.href = '/platform/users'}>
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-xl bg-mint-green/10">
                <Users className="w-6 h-6 text-mint-green" />
              </div>
              <div>
                <h4 className="font-bold text-warm-wood">用户管理</h4>
                <p className="text-sm text-warm-wood/60">查看和管理所有用户</p>
              </div>
            </div>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7 }}
        >
          <Card variant="interactive" padding="lg" className="cursor-pointer" onClick={() => window.location.href = '/platform/permissions'}>
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-xl bg-sky-blue/10">
                <Activity className="w-6 h-6 text-sky-blue" />
              </div>
              <div>
                <h4 className="font-bold text-warm-wood">权限管理</h4>
                <p className="text-sm text-warm-wood/60">配置角色和权限</p>
              </div>
            </div>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
