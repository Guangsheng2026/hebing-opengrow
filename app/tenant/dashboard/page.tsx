'use client';

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Users,
  UserCheck,
  UserX,
  Building2,
  TrendingUp,
  ArrowUpRight,
} from 'lucide-react';
import { Card, Tag, Button } from '@/components/ui-library';
import { useTenantAdmin } from '../layout';

interface Stats {
  users: {
    total: number;
    pending: number;
    teachers: number;
    students: number;
  };
  organizations: {
    total: number;
    colleges: number;
    majors: number;
    classes: number;
  };
}

interface PendingUser {
  id: string;
  nickname: string;
  email: string;
  identity_type: string;
  created_at: string;
}

export default function TenantDashboard() {
  const { user, tenantId } = useTenantAdmin();
  const [stats, setStats] = useState<Stats | null>(null);
  const [pendingUsers, setPendingUsers] = useState<PendingUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      if (!tenantId) return;

      try {
        const token = localStorage.getItem('accessToken');
        
        // 获取统计数据
        const statsRes = await fetch(`/api/tenant/stats?tenantId=${tenantId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (statsRes.ok) {
          const data = await statsRes.json();
          setStats(data);
        }

        // 获取待审核用户
        const usersRes = await fetch(`/api/tenant/users/pending?tenantId=${tenantId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (usersRes.ok) {
          const data = await usersRes.json();
          setPendingUsers(data.users || []);
        }
      } catch (err) {
        console.error('获取数据失败:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [tenantId]);

  const handleAudit = async (userId: string, action: 'approve' | 'reject') => {
    if (!tenantId) return;

    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/users/audit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tenantId,
          userId,
          action,
        }),
      });

      if (res.ok) {
        // 刷新列表
        setPendingUsers(prev => prev.filter(u => u.id !== userId));
      }
    } catch (err) {
      console.error('审核失败:', err);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin w-8 h-8 border-4 border-morning-orange/20 border-t-morning-orange rounded-full" />
      </div>
    );
  }

  const statCards = [
    {
      title: '用户总数',
      value: stats?.users.total || 0,
      icon: Users,
      color: 'morning-orange',
    },
    {
      title: '待审核',
      value: stats?.users.pending || 0,
      icon: UserX,
      color: 'coral-red',
    },
    {
      title: '教师',
      value: stats?.users.teachers || 0,
      icon: UserCheck,
      color: 'mint-green',
    },
    {
      title: '学生',
      value: stats?.users.students || 0,
      icon: Users,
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
        <h1 className="text-2xl font-bold mb-2">欢迎，{user?.nickname}！</h1>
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
                  <p className="text-3xl font-bold text-warm-wood mt-2">{stat.value}</p>
                </div>
                <div className={`p-3 rounded-xl bg-${stat.color}/10`}>
                  <stat.icon className={`w-6 h-6 text-${stat.color}`} />
                </div>
              </div>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* 待审核用户 */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
      >
        <Card variant="default" padding="none">
          <div className="p-5 border-b border-warm-wood/10 flex items-center justify-between">
            <h3 className="font-bold text-warm-wood">待审核用户</h3>
            {pendingUsers.length > 0 && (
              <Tag variant="warning">{pendingUsers.length} 条待处理</Tag>
            )}
          </div>
          
          {pendingUsers.length > 0 ? (
            <div className="divide-y divide-warm-wood/5">
              {pendingUsers.map((u) => (
                <div key={u.id} className="p-5 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-warm-wood/10 flex items-center justify-center text-warm-wood font-bold">
                      {u.nickname.charAt(0)}
                    </div>
                    <div>
                      <p className="font-medium text-warm-wood">{u.nickname}</p>
                      <p className="text-sm text-warm-wood/50">{u.email}</p>
                    </div>
                    <Tag variant={u.identity_type === 'teacher' ? 'info' : 'default'}>
                      {u.identity_type === 'teacher' ? '教师' : '学生'}
                    </Tag>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleAudit(u.id, 'approve')}
                    >
                      通过
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleAudit(u.id, 'reject')}
                    >
                      拒绝
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-12 text-center text-warm-wood/40">
              <UserCheck className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>暂无待审核用户</p>
            </div>
          )}
        </Card>
      </motion.div>
    </div>
  );
}
