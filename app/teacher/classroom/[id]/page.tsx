'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuth } from '@/lib/hooks/use-auth';
import { motion, AnimatePresence } from 'motion/react';
import {
  Users,
  ArrowLeft,
  Loader2,
  CheckSquare,
  Vote,
  FileQuestion,
  HelpCircle,
  Users2,
  MessageSquare,
  BarChart3,
  Settings,
  StopCircle,
  Clock,
  MapPin,
  ChevronRight,
  UserCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';
import { Button, Card, Tag } from '@/components/ui-library';
import type { ClassSession } from '@/lib/modules/class/types';

type FeatureTab = 'checkin' | 'vote' | 'survey' | 'quiz' | 'group' | 'discussion' | 'analytics' | 'settings';

export default function ClassroomPage() {
  const { user, loading: userLoading, logout } = useAuth({
    allowedUserTypes: ['teacher', 'major_admin', 'platform_admin', 'tenant_admin', 'college_admin'],
  });
  
  const [session, setSession] = useState<ClassSession & { students?: any[]; classes?: any[]; teacher?: any } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FeatureTab>('checkin');
  const [isEnding, setIsEnding] = useState(false);
  
  const router = useRouter();
  const params = useParams();
  const sessionId = params.id as string;

  useEffect(() => {
    if (user && sessionId) {
      fetchSession();
    }
  }, [user, sessionId]);

  const fetchSession = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/teacher/sessions/${sessionId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      
      if (res.ok) {
        const data = await res.json();
        setSession(data.session);
      } else {
        router.push('/teacher/classes');
      }
    } catch (error) {
      console.error('加载授课会话失败:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleEndSession = async () => {
    if (!confirm('确定要结束本次授课吗？')) return;
    
    setIsEnding(true);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/teacher/sessions/${sessionId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ status: 'ended' }),
      });
      
      if (res.ok) {
        router.push('/teacher/classes');
      }
    } catch (error) {
      console.error('结束授课失败:', error);
    } finally {
      setIsEnding(false);
    }
  };

  // 格式化时长
  const formatDuration = (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h > 0) {
      return `${h}小时${m}分钟`;
    }
    return `${m}分钟`;
  };

  // 计算当前时长
  const getCurrentDuration = () => {
    if (!session?.started_at) return 0;
    const start = new Date(session.started_at).getTime();
    const now = Date.now();
    return Math.floor((now - start) / 60000);
  };

  if (userLoading || isLoading) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="flex items-center gap-3 text-warm-wood/50">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>加载中...</span>
        </div>
      </div>
    );
  }

  if (!session) {
    return null;
  }

  const presentCount = session.students?.filter(s => s.checkin_status === 'present' || s.checkin_status === 'late').length || 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-cream-white via-white to-warm-wood/5">
      {/* Header */}
      <header className="h-16 px-6 flex items-center justify-between bg-cream-white/60 backdrop-blur-md border-b border-warm-wood/10 sticky top-0 z-40">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.push('/teacher/classes')}
            className="p-2 rounded-lg text-warm-wood/40 hover:bg-warm-wood/5 hover:text-warm-wood transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-mint-green to-mint-green/80 flex items-center justify-center animate-pulse">
              <Users className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-warm-wood">
                  {session.title || '线下授课'}
                </h1>
                <Tag variant="success">授课中</Tag>
              </div>
              <div className="flex items-center gap-3 text-xs text-warm-wood/50">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  已授课 {formatDuration(getCurrentDuration())}
                </span>
                <span className="flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  {session.classes?.map(c => c.name).join('、') || '多个班级'}
                </span>
                {session.location && (
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    {session.location}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="text-right mr-4">
            <p className="text-2xl font-bold text-warm-wood">{presentCount}/{session.total_students}</p>
            <p className="text-xs text-warm-wood/50">已签到</p>
          </div>
          
          <Button 
            variant="danger" 
            size="sm" 
            onClick={handleEndSession}
            disabled={isEnding}
          >
            {isEnding ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <StopCircle className="w-4 h-4" />
            )}
            结束授课
          </Button>
          
          <UserAvatarDropdown
            user={user ? {
              id: user.id,
              nickname: user.nickname,
              avatar: user.avatar,
              real_name: user.real_name,
              email: user.email,
            } : null}
            onLogout={logout}
            settingsPath={`/teacher/settings/${user?.id}`}
          />
        </div>
      </header>

      {/* Main Layout */}
      <div className="flex h-[calc(100vh-64px)]">
        {/* Sidebar - 功能菜单 */}
        <aside className="w-64 bg-white border-r border-warm-wood/10 p-4 overflow-y-auto">
          <nav className="space-y-2">
            {[
              { id: 'checkin', icon: CheckSquare, label: '签到管理', color: 'mint-green' },
              { id: 'vote', icon: Vote, label: '投票互动', color: 'morning-orange' },
              { id: 'survey', icon: FileQuestion, label: '问卷调查', color: 'sky-blue' },
              { id: 'quiz', icon: HelpCircle, label: '习题作答', color: 'coral-red' },
              { id: 'group', icon: Users2, label: '分组任务', color: 'warm-wood' },
              { id: 'discussion', icon: MessageSquare, label: '课堂讨论', color: 'mint-green' },
              { id: 'analytics', icon: BarChart3, label: '活跃度统计', color: 'morning-orange' },
              { id: 'settings', icon: Settings, label: '课堂设置', color: 'warm-wood' },
            ].map((item) => {
              const isDisabled = !session.features?.[item.id as keyof typeof session.features];
              return (
                <button
                  key={item.id}
                  onClick={() => !isDisabled && setActiveTab(item.id as FeatureTab)}
                  disabled={isDisabled}
                  className={cn(
                    'w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all',
                    activeTab === item.id
                      ? `bg-${item.color}/10 text-${item.color}`
                      : 'text-warm-wood/60 hover:bg-warm-wood/5',
                    isDisabled && 'opacity-50 cursor-not-allowed'
                  )}
                >
                  <item.icon className="w-5 h-5" />
                  <span className="font-medium">{item.label}</span>
                  {isDisabled && (
                    <span className="ml-auto text-xs text-warm-wood/40">未开启</span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content */}
        <main className="flex-1 p-6 overflow-y-auto">
          {/* 签到管理 */}
          {activeTab === 'checkin' && (
            <FeaturePlaceholder
              title="签到管理"
              icon={CheckSquare}
              description="支持多种签到方式：扫码签到、定位签到、手动签到"
              features={[
                '生成签到二维码，学生扫码签到',
                '设置签到有效期和地理围栏',
                '实时查看签到进度和统计',
                '支持补签和签到记录导出',
              ]}
              status="开发中"
            />
          )}

          {/* 投票互动 */}
          {activeTab === 'vote' && (
            <FeaturePlaceholder
              title="投票互动"
              icon={Vote}
              description="快速发起投票，实时展示结果"
              features={[
                '创建单选/多选投票',
                '匿名或实名投票',
                '实时统计和可视化展示',
                '投票结果导出',
              ]}
              status="开发中"
            />
          )}

          {/* 问卷调查 */}
          {activeTab === 'survey' && (
            <FeaturePlaceholder
              title="问卷调查"
              icon={FileQuestion}
              description="课堂快速调研和反馈收集"
              features={[
                '创建多类型问卷（单选、多选、简答）',
                '实时收集学生反馈',
                '统计分析和图表展示',
                '问卷模板库',
              ]}
              status="开发中"
            />
          )}

          {/* 习题作答 */}
          {activeTab === 'quiz' && (
            <FeaturePlaceholder
              title="习题作答"
              icon={HelpCircle}
              description="课堂练习和即时测验"
              features={[
                '选择题、填空题、简答题',
                '限时作答模式',
                '自动批改和评分',
                '答题统计和错题分析',
                '投屏展示学生答案',
              ]}
              status="开发中"
            />
          )}

          {/* 分组任务 */}
          {activeTab === 'group' && (
            <FeaturePlaceholder
              title="分组任务"
              icon={Users2}
              description="学生分组协作学习"
              features={[
                '随机分组/手动分组',
                '设置小组任务和目标',
                '小组实时协作空间',
                '组间互评和打分',
              ]}
              status="开发中"
            />
          )}

          {/* 课堂讨论 */}
          {activeTab === 'discussion' && (
            <FeaturePlaceholder
              title="课堂讨论"
              icon={MessageSquare}
              description="实时弹幕和讨论区"
              features={[
                '文字/图片消息',
                '消息点赞和回复',
                '敏感词过滤',
                '热门话题置顶',
                '投屏展示讨论内容',
              ]}
              status="开发中"
            />
          )}

          {/* 活跃度统计 */}
          {activeTab === 'analytics' && (
            <FeaturePlaceholder
              title="活跃度统计"
              icon={BarChart3}
              description="课堂参与度和学习效果分析"
              features={[
                '实时参与人数统计',
                '学生活跃度排行',
                '互动次数趋势图',
                '课堂报告生成',
              ]}
              status="开发中"
            />
          )}

          {/* 课堂设置 */}
          {activeTab === 'settings' && (
            <Card variant="elevated" className="p-6">
              <h2 className="text-lg font-bold text-warm-wood mb-6">课堂设置</h2>
              
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">授课主题</label>
                  <input
                    type="text"
                    defaultValue={session.title || ''}
                    placeholder="输入授课主题"
                    className="w-full px-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">授课地点</label>
                  <input
                    type="text"
                    defaultValue={session.location || ''}
                    placeholder="输入授课地点"
                    className="w-full px-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-3">互动功能开关</label>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { key: 'checkin', label: '签到管理' },
                      { key: 'vote', label: '投票互动' },
                      { key: 'survey', label: '问卷调查' },
                      { key: 'quiz', label: '习题作答' },
                      { key: 'group', label: '分组任务' },
                      { key: 'discussion', label: '课堂讨论' },
                    ].map((feature) => (
                      <label
                        key={feature.key}
                        className="flex items-center gap-3 p-3 bg-cream-white rounded-lg cursor-pointer hover:bg-warm-wood/5 transition-colors"
                      >
                        <input
                          type="checkbox"
                          defaultChecked={session.features?.[feature.key as keyof typeof session.features]}
                          className="w-5 h-5 rounded border-warm-wood/20 text-morning-orange focus:ring-morning-orange/20"
                        />
                        <span className="text-warm-wood">{feature.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                
                <Button variant="primary" className="w-full">
                  保存设置
                </Button>
              </div>
            </Card>
          )}
        </main>
      </div>
    </div>
  );
}

// 功能占位组件
function FeaturePlaceholder({
  title,
  icon: Icon,
  description,
  features,
  status,
}: {
  title: string;
  icon: React.ElementType;
  description: string;
  features: string[];
  status: string;
}) {
  return (
    <Card variant="elevated" className="p-8 text-center">
      <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-morning-orange/10 to-morning-orange/5 flex items-center justify-center">
        <Icon className="w-10 h-10 text-morning-orange/60" />
      </div>
      
      <h2 className="text-xl font-bold text-warm-wood mb-2">{title}</h2>
      <p className="text-warm-wood/60 mb-6">{description}</p>
      
      <Tag variant="warning" className="mb-6">{status}</Tag>
      
      <div className="max-w-md mx-auto text-left">
        <h3 className="text-sm font-medium text-warm-wood/80 mb-3">计划功能：</h3>
        <ul className="space-y-2">
          {features.map((feature, index) => (
            <li key={index} className="flex items-start gap-2 text-sm text-warm-wood/60">
              <ChevronRight className="w-4 h-4 text-morning-orange/40 mt-0.5 flex-shrink-0" />
              {feature}
            </li>
          ))}
        </ul>
      </div>
      
      <div className="mt-8 p-4 bg-warm-wood/5 rounded-xl">
        <p className="text-sm text-warm-wood/50">
          该功能正在紧张开发中，敬请期待...
        </p>
      </div>
    </Card>
  );
}
