/**
 * 学院管理员工作台首页
 * 
 * 显示学院概览、专业列表、教师学生统计等
 */

'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { Card, Tag, Button } from '@/components/ui-library';
import { useCollegeAdmin } from './layout';
import {
  Building2,
  GraduationCap,
  Users,
  BookOpen,
  Target,
  BarChart3,
  Settings,
  Plus,
  ArrowRight,
  CheckCircle,
  AlertTriangle,
  Clock,
  TrendingUp,
} from 'lucide-react';

// 专业类型
interface Major {
  id: string;
  name: string;
  code: string;
  status: string;
  studentCount: number;
  teacherCount: number;
  courseCount: number;
  achievementScore: number;
}

// 统计数据
interface CollegeStats {
  majorCount: number;
  teacherCount: number;
  studentCount: number;
  courseCount: number;
}

export default function CollegeAdminPage() {
  const { user, tenantId, organizationId } = useCollegeAdmin();
  const router = useRouter();
  const [majors, setMajors] = useState<Major[]>([]);
  const [stats, setStats] = useState<CollegeStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (tenantId) {
      fetchData();
    }
  }, [tenantId, organizationId]);

  const fetchData = async () => {
    try {
      setLoading(true);
      
      // 获取专业列表
      const majorsRes = await fetch(`/api/majors?tenantId=${tenantId}${organizationId ? `&organizationId=${organizationId}` : ''}`);
      const majorsData = await majorsRes.json();
      
      if (majorsData.majors) {
        setMajors(majorsData.majors);
        
        // 计算统计数据
        const teacherCount = majorsData.majors.reduce((sum: number, m: Major) => sum + (m.teacherCount || 0), 0);
        const studentCount = majorsData.majors.reduce((sum: number, m: Major) => sum + (m.studentCount || 0), 0);
        const courseCount = majorsData.majors.reduce((sum: number, m: Major) => sum + (m.courseCount || 0), 0);
        
        setStats({
          majorCount: majorsData.majors.length,
          teacherCount,
          studentCount,
          courseCount,
        });
      }
    } catch (error) {
      console.error('获取数据失败:', error);
    } finally {
      setLoading(false);
    }
  };

  // 状态颜色映射
  const statusColors: Record<string, 'success' | 'warning' | 'default'> = {
    active: 'success',
    draft: 'warning',
    archived: 'default',
  };

  const statusLabels: Record<string, string> = {
    active: '运行中',
    draft: '草稿',
    archived: '已归档',
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin w-8 h-8 border-4 border-sky-blue/20 border-t-sky-blue rounded-full" />
      </div>
    );
  }

  const statCards = stats ? [
    {
      title: '学院专业',
      value: stats.majorCount,
      icon: GraduationCap,
      color: 'morning-orange',
    },
    {
      title: '教师人数',
      value: stats.teacherCount,
      icon: Users,
      color: 'sky-blue',
    },
    {
      title: '在校学生',
      value: stats.studentCount,
      icon: Target,
      color: 'mint-green',
    },
    {
      title: '课程总数',
      value: stats.courseCount,
      icon: BookOpen,
      color: 'warm-wood',
    },
  ] : [];

  return (
    <div className="space-y-6 p-6">
      {/* 欢迎横幅 */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-r from-sky-blue to-sky-blue/80 rounded-2xl p-6 text-white"
      >
        <h1 className="text-2xl font-bold mb-2">欢迎回来，{user?.nickname}！</h1>
        <p className="text-white/80">今天是 {new Date().toLocaleDateString('zh-CN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
      </motion.div>

      {/* 统计卡片 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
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
                  <p className="text-sm text-warm-wood/60 font-medium mb-1">{stat.title}</p>
                  <p className="text-3xl font-bold text-warm-wood">{stat.value}</p>
                </div>
                <div className={`p-3 rounded-xl bg-${stat.color}/10`}>
                  <stat.icon className={`w-6 h-6 text-${stat.color}`} />
                </div>
              </div>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* 快捷入口 */}
      <div>
        <h2 className="text-lg font-bold text-warm-wood mb-4">快捷入口</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: GraduationCap,
              title: '专业管理',
              desc: '管理学院各专业',
              path: '/college/majors',
              color: 'morning-orange',
            },
            {
              icon: Users,
              title: '教师管理',
              desc: '教师信息与权限',
              path: '/college/teachers',
              color: 'sky-blue',
            },
            {
              icon: Target,
              title: '学生管理',
              desc: '学生信息与成绩',
              path: '/college/students',
              color: 'mint-green',
            },
            {
              icon: Settings,
              title: '学院设置',
              desc: '学院基础信息',
              path: '/college/settings',
              color: 'warm-wood',
            },
          ].map((item, index) => (
            <motion.div
              key={item.path}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 + index * 0.1 }}
            >
              <Card
                variant="interactive"
                padding="lg"
                className="cursor-pointer h-full"
                onClick={() => router.push(item.path)}
              >
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-${item.color}/10`}>
                  <item.icon className={`w-6 h-6 text-${item.color}`} />
                </div>
                <h3 className="font-bold text-warm-wood mb-1">{item.title}</h3>
                <p className="text-sm text-warm-wood/60">{item.desc}</p>
              </Card>
            </motion.div>
          ))}
        </div>
      </div>

      {/* 专业列表 */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-warm-wood">学院专业</h2>
          <Button
            variant="ghost"
            size="sm"
            className="text-sky-blue"
            onClick={() => router.push('/college/majors')}
          >
            查看全部
            <ArrowRight className="w-4 h-4 ml-1" />
          </Button>
        </div>

        {majors.length === 0 ? (
          <Card padding="lg" className="text-center">
            <GraduationCap className="w-16 h-16 text-warm-wood/20 mx-auto mb-4" />
            <h3 className="text-lg font-bold text-warm-wood mb-2">暂无专业数据</h3>
            <p className="text-warm-wood/60 mb-4">请联系学校管理员为您分配管理权限</p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {majors.map((major, index) => (
              <motion.div
                key={major.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
              >
                <Card
                  variant="interactive"
                  padding="md"
                  className="cursor-pointer"
                  onClick={() => router.push(`/major/${major.id}`)}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="font-bold text-warm-wood">{major.name}</h3>
                      <p className="text-sm text-warm-wood/60">{major.code}</p>
                    </div>
                    <Tag variant={statusColors[major.status]}>
                      {statusLabels[major.status]}
                    </Tag>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mb-3">
                    <div className="text-center py-2 bg-cream-white rounded-lg">
                      <p className="text-lg font-bold text-warm-wood">{major.teacherCount || 0}</p>
                      <p className="text-xs text-warm-wood/60">教师</p>
                    </div>
                    <div className="text-center py-2 bg-cream-white rounded-lg">
                      <p className="text-lg font-bold text-warm-wood">{major.studentCount || 0}</p>
                      <p className="text-xs text-warm-wood/60">学生</p>
                    </div>
                    <div className="text-center py-2 bg-cream-white rounded-lg">
                      <p className="text-lg font-bold text-warm-wood">{major.courseCount || 0}</p>
                      <p className="text-xs text-warm-wood/60">课程</p>
                    </div>
                  </div>

                  {/* 达成度进度条 */}
                  <div>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="text-warm-wood/60">达成度</span>
                      <span className="font-medium text-warm-wood">{major.achievementScore || 0}%</span>
                    </div>
                    <div className="h-1.5 bg-warm-wood/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-sky-blue to-mint-green rounded-full transition-all duration-500"
                        style={{ width: `${major.achievementScore || 0}%` }}
                      />
                    </div>
                  </div>
                </Card>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
