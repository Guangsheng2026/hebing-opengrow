'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuth } from '@/lib/hooks/use-auth';
import { motion, AnimatePresence } from 'motion/react';
import {
  Users,
  ArrowLeft,
  Loader2,
  Copy,
  Check,
  CheckCircle,
  Settings,
  UserPlus,
  UserMinus,
  Mail,
  Search,
  MoreVertical,
  Crown,
  GraduationCap,
  Megaphone,
  BookOpen,
  BarChart3,
  Plus,
  Trash2,
  Clock,
  TrendingUp,
  Award,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';
import { Button, Card, Tag } from '@/components/ui-library';
import type { ClassDetail, ClassTeacher, ClassStudent, ClassTeacherRole, ClassAnnouncement, ClassContent, ClassLearningStatistics } from '@/lib/modules/class/types';

type TabType = 'teachers' | 'students' | 'announcements' | 'contents' | 'analytics';

export default function ClassDetailPage() {
  const { user, loading: userLoading, logout } = useAuth({
    allowedUserTypes: ['teacher', 'major_admin', 'platform_admin', 'tenant_admin', 'college_admin'],
  });
  
  const [classDetail, setClassDetail] = useState<ClassDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>('teachers');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  
  // 学生列表分页
  const [students, setStudents] = useState<ClassStudent[]>([]);
  const [studentsTotal, setStudentsTotal] = useState(0);
  const [studentsPage, setStudentsPage] = useState(1);
  
  // 公告数据
  const [announcements, setAnnouncements] = useState<ClassAnnouncement[]>([]);
  const [announcementsTotal, setAnnouncementsTotal] = useState(0);
  
  // 内容数据
  const [contents, setContents] = useState<ClassContent[]>([]);
  
  // 数据分析
  const [analytics, setAnalytics] = useState<ClassLearningStatistics | null>(null);
  
  // 弹窗状态
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [showAnnouncementModal, setShowAnnouncementModal] = useState(false);
  const [showContentModal, setShowContentModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<ClassTeacherRole>('assistant_teacher');
  const [isInviting, setIsInviting] = useState(false);
  
  // 新公告表单
  const [newAnnouncement, setNewAnnouncement] = useState({
    title: '',
    content: '',
    type: 'notice' as 'notice' | 'homework' | 'exam' | 'activity',
    priority: 'normal' as 'top' | 'normal',
  });
  
  // 搜索学生
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  
  const router = useRouter();
  const params = useParams();
  const classId = params.id as string;

  // 加载班级详情
  useEffect(() => {
    if (user && classId) {
      fetchClassDetail();
    }
  }, [user, classId]);

  const fetchClassDetail = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/teacher/classes/${classId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      
      if (res.ok) {
        const data = await res.json();
        setClassDetail(data.class);
      } else {
        router.push('/teacher/classes');
      }
    } catch (error) {
      console.error('加载班级详情失败:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // 加载学生列表
  const fetchStudents = async (page: number = 1) => {
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/teacher/classes/${classId}/students?page=${page}&pageSize=20`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      
      if (res.ok) {
        const data = await res.json();
        // 确保 items 是数组
        const items = Array.isArray(data.items) ? data.items : [];
        setStudents(items);
        setStudentsTotal(data.total || 0);
        setStudentsPage(page);
      }
    } catch (error) {
      console.error('加载学生列表失败:', error);
    }
  };

  // 切换到学生标签时加载学生
  useEffect(() => {
    if (activeTab === 'students' && classDetail) {
      fetchStudents(1);
    } else if (activeTab === 'announcements' && classDetail) {
      fetchAnnouncements();
    } else if (activeTab === 'contents' && classDetail) {
      fetchContents();
    } else if (activeTab === 'analytics' && classDetail) {
      fetchAnalytics();
    }
  }, [activeTab, classDetail]);

  // 加载公告列表
  const fetchAnnouncements = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/teacher/classes/${classId}/announcements`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      
      if (res.ok) {
        const data = await res.json();
        // 确保 items 是数组
        const items = Array.isArray(data.items) ? data.items : [];
        setAnnouncements(items);
        setAnnouncementsTotal(data.total || 0);
      }
    } catch (error) {
      console.error('加载公告列表失败:', error);
    }
  };

  // 加载班级内容
  const fetchContents = async () => {
    console.log('[fetchContents] 开始加载班级内容, classId:', classId);
    try {
      const token = localStorage.getItem('accessToken');
      console.log('[fetchContents] token存在:', !!token);
      
      const url = `/api/teacher/classes/${classId}/contents`;
      console.log('[fetchContents] 请求URL:', url);
      
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      
      console.log('[fetchContents] 响应状态:', res.status);
      const responseText = await res.text();
      console.log('[fetchContents] 响应文本:', responseText);
      
      if (res.ok) {
        const data = JSON.parse(responseText);
        console.log('[fetchContents] 解析后数据:', data);
        // 确保 items 是数组
        const items = Array.isArray(data.items) ? data.items : [];
        console.log('[fetchContents] items数量:', items.length);
        setContents(items);
      } else {
        console.error('[fetchContents] 请求失败, 状态:', res.status);
      }
    } catch (error) {
      console.error('加载班级内容失败:', error);
    }
  };

  // 加载班级数据分析
  const fetchAnalytics = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/teacher/classes/${classId}/analytics`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      
      if (res.ok) {
        const data = await res.json();
        setAnalytics(data);
      }
    } catch (error) {
      console.error('加载班级数据失败:', error);
    }
  };

  // 创建公告
  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAnnouncement.title || !newAnnouncement.content) return;
    
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/teacher/classes/${classId}/announcements`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(newAnnouncement),
      });
      
      const data = await res.json();
      
      if (data.success) {
        setShowAnnouncementModal(false);
        setNewAnnouncement({ title: '', content: '', type: 'notice', priority: 'normal' });
        fetchAnnouncements();
      } else {
        alert(data.error || '创建失败');
      }
    } catch (error) {
      console.error('创建公告失败:', error);
      alert('创建失败');
    }
  };

  // 删除公告
  const handleDeleteAnnouncement = async (annId: string) => {
    if (!confirm('确定要删除这条公告吗？')) return;
    
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/teacher/classes/${classId}/announcements/${annId}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      
      if (res.ok) {
        fetchAnnouncements();
      }
    } catch (error) {
      console.error('删除公告失败:', error);
    }
  };

  // 邀请教师
  const [inviteLink, setInviteLink] = useState<string>('');
  const [showInviteLinkModal, setShowInviteLinkModal] = useState(false);

  const handleInviteTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail) return;
    
    setIsInviting(true);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/teacher/classes/${classId}/teachers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          email: inviteEmail,
          role: inviteRole,
        }),
      });
      
      const data = await res.json();
      
      if (data.success) {
        setShowInviteModal(false);
        setInviteEmail('');
        // 显示邀请链接
        if (data.invite_link) {
          setInviteLink(data.invite_link);
          setShowInviteLinkModal(true);
        }
        fetchClassDetail();
      } else {
        alert(data.error || '邀请失败');
      }
    } catch (error) {
      console.error('邀请教师失败:', error);
      alert('邀请失败');
    } finally {
      setIsInviting(false);
    }
  };

  // 移除教师
  const handleRemoveTeacher = async (teacherId: string) => {
    if (!confirm('确定要移除该教师吗？')) return;
    
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/teacher/classes/${classId}/teachers?teacher_id=${teacherId}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      
      const data = await res.json();
      
      if (data.success) {
        fetchClassDetail();
      } else {
        alert(data.error || '移除失败');
      }
    } catch (error) {
      console.error('移除教师失败:', error);
      alert('移除失败');
    }
  };

  // 移除学生
  const handleRemoveStudent = async (studentId: string) => {
    if (!confirm('确定要移除该学生吗？')) return;
    
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/teacher/classes/${classId}/students?student_id=${studentId}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      
      const data = await res.json();
      
      if (data.success) {
        fetchStudents(studentsPage);
        fetchClassDetail();
      } else {
        alert(data.error || '移除失败');
      }
    } catch (error) {
      console.error('移除学生失败:', error);
      alert('移除失败');
    }
  };

  // 复制加入码
  const copyJoinCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  // 检查权限
  const isHeadTeacher = classDetail?.my_role === 'head_teacher';
  const canManageMembers = isHeadTeacher;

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

  if (!classDetail) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="text-center">
          <p className="text-warm-wood/50">班级不存在或无权访问</p>
          <Button variant="outline" className="mt-4" onClick={() => router.push('/teacher/classes')}>
            返回班级列表
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-cream-white via-white to-warm-wood/5">
      {/* Header */}
      <header className="h-20 px-8 flex items-center justify-between bg-cream-white/60 backdrop-blur-md border-b border-warm-wood/10">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.push('/teacher/classes')}
            className="p-2 rounded-lg text-warm-wood/40 hover:bg-warm-wood/5 hover:text-warm-wood transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center">
              <Users className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-warm-wood">{classDetail.name}</h1>
              <p className="text-xs text-warm-wood/50">
                {classDetail.semester}
                {classDetail.academic_year && ` · ${classDetail.academic_year}`}
              </p>
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <Tag variant={isHeadTeacher ? 'success' : 'info'}>
            {isHeadTeacher ? '班主任' : '助教'}
          </Tag>
          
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

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-8 py-8">
        {/* 班级信息卡片 */}
        <Card variant="elevated" className="mb-8 p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-warm-wood/40" />
                  <span className="text-warm-wood">{classDetail.student_count} 名学生</span>
                </div>
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-warm-wood/40" />
                  <span className="text-warm-wood">{classDetail.teachers?.length || 0} 名教师</span>
                </div>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-xs text-warm-wood/40">班级加入码</p>
                <code className="text-lg font-mono font-bold text-warm-wood">{classDetail.join_code}</code>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => copyJoinCode(classDetail.join_code || '')}
              >
                {copiedCode === classDetail.join_code ? (
                  <Check className="w-4 h-4 text-mint-green" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </Button>
            </div>
          </div>
        </Card>

        {/* 标签切换 */}
        <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
          <button
            onClick={() => setActiveTab('teachers')}
            className={cn(
              'px-5 py-2.5 rounded-xl font-medium transition-all whitespace-nowrap',
              activeTab === 'teachers'
                ? 'bg-morning-orange text-white'
                : 'bg-warm-wood/5 text-warm-wood/60 hover:bg-warm-wood/10'
            )}
          >
            <GraduationCap className="w-4 h-4 inline-block mr-2" />
            教师管理
          </button>
          <button
            onClick={() => setActiveTab('students')}
            className={cn(
              'px-5 py-2.5 rounded-xl font-medium transition-all whitespace-nowrap',
              activeTab === 'students'
                ? 'bg-morning-orange text-white'
                : 'bg-warm-wood/5 text-warm-wood/60 hover:bg-warm-wood/10'
            )}
          >
            <Users className="w-4 h-4 inline-block mr-2" />
            学生管理
          </button>
          <button
            onClick={() => setActiveTab('announcements')}
            className={cn(
              'px-5 py-2.5 rounded-xl font-medium transition-all whitespace-nowrap',
              activeTab === 'announcements'
                ? 'bg-morning-orange text-white'
                : 'bg-warm-wood/5 text-warm-wood/60 hover:bg-warm-wood/10'
            )}
          >
            <Megaphone className="w-4 h-4 inline-block mr-2" />
            公告管理
          </button>
          <button
            onClick={() => setActiveTab('contents')}
            className={cn(
              'px-5 py-2.5 rounded-xl font-medium transition-all whitespace-nowrap',
              activeTab === 'contents'
                ? 'bg-morning-orange text-white'
                : 'bg-warm-wood/5 text-warm-wood/60 hover:bg-warm-wood/10'
            )}
          >
            <BookOpen className="w-4 h-4 inline-block mr-2" />
            内容管理
          </button>
          <button
            onClick={() => setActiveTab('analytics')}
            className={cn(
              'px-5 py-2.5 rounded-xl font-medium transition-all whitespace-nowrap',
              activeTab === 'analytics'
                ? 'bg-morning-orange text-white'
                : 'bg-warm-wood/5 text-warm-wood/60 hover:bg-warm-wood/10'
            )}
          >
            <BarChart3 className="w-4 h-4 inline-block mr-2" />
            数据分析
          </button>
        </div>

        {/* 教师列表 */}
        {activeTab === 'teachers' && (
          <Card variant="elevated" className="p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold text-warm-wood">教师列表</h2>
              {canManageMembers && (
                <Button variant="primary" size="sm" onClick={() => setShowInviteModal(true)}>
                  <UserPlus className="w-4 h-4" />
                  邀请教师
                </Button>
              )}
            </div>
            
            <div className="space-y-3">
              {classDetail.teachers?.map((ct) => (
                <div
                  key={ct.id}
                  className="flex items-center justify-between p-4 bg-cream-white rounded-xl border border-warm-wood/5"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center">
                      <span className="text-white font-bold">
                        {ct.teacher?.nickname?.charAt(0) || '?'}
                      </span>
                    </div>
                    <div>
                      <p className="font-medium text-warm-wood">
                        {ct.teacher?.real_name || ct.teacher?.nickname}
                      </p>
                      <p className="text-sm text-warm-wood/50">{ct.teacher?.email}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-3">
                    <Tag variant={ct.role === 'head_teacher' ? 'success' : 'info'}>
                      {ct.role === 'head_teacher' ? (
                        <><Crown className="w-3 h-3 mr-1" />班主任</>
                      ) : (
                        '助教'
                      )}
                    </Tag>
                    
                    {canManageMembers && ct.teacher_id !== user?.id && (
                      <button
                        onClick={() => handleRemoveTeacher(ct.teacher_id)}
                        className="p-2 text-coral-red/60 hover:bg-coral-red/10 rounded-lg transition-colors"
                        title="移除"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* 学生列表 */}
        {activeTab === 'students' && (
          <Card variant="elevated" className="p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-lg font-bold text-warm-wood">学生列表</h2>
                <p className="text-sm text-warm-wood/50">共 {studentsTotal} 名学生</p>
              </div>
              {canManageMembers && (
                <Button variant="primary" size="sm" onClick={() => setShowAddStudentModal(true)}>
                  <UserPlus className="w-4 h-4" />
                  添加学生
                </Button>
              )}
            </div>
            
            {/* 搜索 */}
            <div className="mb-4">
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-warm-wood/30" />
                <input
                  type="text"
                  value={studentSearchQuery}
                  onChange={(e) => setStudentSearchQuery(e.target.value)}
                  placeholder="搜索学生姓名或学号..."
                  className="w-full pl-12 pr-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                />
              </div>
            </div>
            
            {students.length === 0 ? (
              <div className="text-center py-12">
                <Users className="w-12 h-12 mx-auto text-warm-wood/20 mb-4" />
                <p className="text-warm-wood/50">暂无学生</p>
                {canManageMembers && (
                  <p className="text-sm text-warm-wood/40 mt-2">
                    学生可以通过班级加入码 {classDetail.join_code} 加入班级
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {students.map((cs) => (
                  <div
                    key={cs.id}
                    className="flex items-center justify-between p-4 bg-cream-white rounded-xl border border-warm-wood/5"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-mint-green to-mint-green/80 flex items-center justify-center">
                        <span className="text-white font-bold">
                          {cs.student?.nickname?.charAt(0) || '?'}
                        </span>
                      </div>
                      <div>
                        <p className="font-medium text-warm-wood">
                          {cs.student?.real_name || cs.student?.nickname}
                        </p>
                        <p className="text-sm text-warm-wood/50">
                          {cs.student?.identity_number && `${cs.student?.identity_number} · `}
                          {cs.student?.email}
                        </p>
                      </div>
                    </div>
                    
                    {canManageMembers && (
                      <button
                        onClick={() => handleRemoveStudent(cs.student_id)}
                        className="p-2 text-coral-red/60 hover:bg-coral-red/10 rounded-lg transition-colors"
                        title="移除"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            
            {/* 分页 */}
            {studentsTotal > 20 && (
              <div className="mt-6 flex justify-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={studentsPage === 1}
                  onClick={() => fetchStudents(studentsPage - 1)}
                >
                  上一页
                </Button>
                <span className="px-4 py-2 text-warm-wood/60">
                  第 {studentsPage} 页
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={studentsPage * 20 >= studentsTotal}
                  onClick={() => fetchStudents(studentsPage + 1)}
                >
                  下一页
                </Button>
              </div>
            )}
          </Card>
        )}

        {/* 公告管理 */}
        {activeTab === 'announcements' && (
          <Card variant="elevated" className="p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-lg font-bold text-warm-wood">班级公告</h2>
                <p className="text-sm text-warm-wood/50">共 {announcementsTotal} 条公告</p>
              </div>
              <Button variant="primary" size="sm" onClick={() => setShowAnnouncementModal(true)}>
                <Plus className="w-4 h-4" />
                发布公告
              </Button>
            </div>
            
            {announcements.length === 0 ? (
              <div className="text-center py-12">
                <Megaphone className="w-12 h-12 mx-auto text-warm-wood/20 mb-4" />
                <p className="text-warm-wood/50">暂无公告</p>
              </div>
            ) : (
              <div className="space-y-4">
                {announcements.map((ann) => (
                  <div
                    key={ann.id}
                    className={cn(
                      'p-5 rounded-xl border',
                      ann.priority === 'top'
                        ? 'bg-morning-orange/5 border-morning-orange/20'
                        : 'bg-cream-white border-warm-wood/5'
                    )}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        {ann.priority === 'top' && (
                          <Tag variant="warning">置顶</Tag>
                        )}
                        <Tag variant={
                          ann.type === 'notice' ? 'default' :
                          ann.type === 'homework' ? 'warning' :
                          ann.type === 'exam' ? 'error' : 'info'
                        }>
                          {ann.type === 'notice' ? '通知' :
                           ann.type === 'homework' ? '作业' :
                           ann.type === 'exam' ? '考试' : '活动'}
                        </Tag>
                        <h3 className="font-bold text-warm-wood">{ann.title}</h3>
                      </div>
                      <button
                        onClick={() => handleDeleteAnnouncement(ann.id)}
                        className="p-1.5 text-coral-red/60 hover:bg-coral-red/10 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-warm-wood/70 whitespace-pre-wrap mb-3">{ann.content}</p>
                    <div className="flex items-center gap-4 text-sm text-warm-wood/40">
                      <span>发布者：{ann.author?.nickname || '未知'}</span>
                      <span>·</span>
                      <span>{new Date(ann.created_at).toLocaleString('zh-CN')}</span>
                      <span>·</span>
                      <span>{ann.read_count} 人已读</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {/* 内容管理 */}
        {activeTab === 'contents' && (
          <Card variant="elevated" className="p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-lg font-bold text-warm-wood">班级内容</h2>
                <p className="text-sm text-warm-wood/50">管理班级关联的教材、作业、实训等</p>
              </div>
              <Button variant="primary" size="sm" onClick={() => setShowContentModal(true)}>
                <Plus className="w-4 h-4" />
                添加内容
              </Button>
            </div>
            
            {contents.length === 0 ? (
              <div className="text-center py-12">
                <BookOpen className="w-12 h-12 mx-auto text-warm-wood/20 mb-4" />
                <p className="text-warm-wood/50">暂无内容</p>
                <p className="text-sm text-warm-wood/40 mt-2">可以添加教材、作业等内容供学生学习</p>
              </div>
            ) : (
              <div className="space-y-3">
                {contents.map((content) => (
                  <div
                    key={content.id}
                    className="flex items-center justify-between p-4 bg-cream-white rounded-xl border border-warm-wood/5"
                  >
                    <div className="flex items-center gap-4">
                      <div className={cn(
                        'w-10 h-10 rounded-xl flex items-center justify-center',
                        content.content_type === 'textbook' ? 'bg-mint-green/10' :
                        content.content_type === 'training' ? 'bg-sky-blue/10' :
                        content.content_type === 'classroom' ? 'bg-morning-orange/10' :
                        content.content_type === 'assignment' ? 'bg-morning-orange/10' :
                        content.content_type === 'exam' ? 'bg-coral-red/10' : 'bg-warm-wood/10'
                      )}>
                        {content.content_type === 'textbook' ? (
                          <BookOpen className="w-5 h-5 text-mint-green" />
                        ) : content.content_type === 'training' ? (
                          <Award className="w-5 h-5 text-sky-blue" />
                        ) : content.content_type === 'classroom' ? (
                          <BookOpen className="w-5 h-5 text-morning-orange" />
                        ) : content.content_type === 'assignment' ? (
                          <Clock className="w-5 h-5 text-morning-orange" />
                        ) : (
                          <Award className="w-5 h-5 text-coral-red" />
                        )}
                      </div>
                      <div>
                        <p className="font-medium text-warm-wood">
                          {content.title || content.content_detail?.title || '未知内容'}
                        </p>
                        <p className="text-sm text-warm-wood/50">
                          {content.content_type === 'textbook' ? '教材' :
                           content.content_type === 'training' ? '实训' :
                           content.content_type === 'classroom' ? '互动课堂' :
                           content.content_type === 'assignment' ? '作业' :
                           content.content_type === 'exam' ? '考试' : '资源'}
                          {content.deadline && ` · 截止：${new Date(content.deadline).toLocaleString('zh-CN')}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {content.is_required && (
                        <Tag variant="warning">必做</Tag>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {/* 数据分析 */}
        {activeTab === 'analytics' && analytics && (
          <div className="space-y-6">
            {/* 概览卡片 */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Card variant="elevated" className="p-5">
                <div className="flex items-center gap-3 mb-2">
                  <Users className="w-5 h-5 text-mint-green" />
                  <span className="text-sm text-warm-wood/60">学生总数</span>
                </div>
                <p className="text-3xl font-bold text-warm-wood">{analytics.total_students}</p>
              </Card>
              
              <Card variant="elevated" className="p-5">
                <div className="flex items-center gap-3 mb-2">
                  <TrendingUp className="w-5 h-5 text-morning-orange" />
                  <span className="text-sm text-warm-wood/60">今日活跃</span>
                </div>
                <p className="text-3xl font-bold text-warm-wood">{analytics.active_students_today}</p>
              </Card>
              
              <Card variant="elevated" className="p-5">
                <div className="flex items-center gap-3 mb-2">
                  <Clock className="w-5 h-5 text-sky-blue" />
                  <span className="text-sm text-warm-wood/60">平均学习时长</span>
                </div>
                <p className="text-3xl font-bold text-warm-wood">
                  {Math.round(analytics.average_study_duration)}
                  <span className="text-sm font-normal text-warm-wood/60">分钟</span>
                </p>
              </Card>
              
              <Card variant="elevated" className="p-5">
                <div className="flex items-center gap-3 mb-2">
                  <BookOpen className="w-5 h-5 text-warm-wood" />
                  <span className="text-sm text-warm-wood/60">教材数量</span>
                </div>
                <p className="text-3xl font-bold text-warm-wood">
                  {analytics.textbook_statistics?.total || 0}
                </p>
              </Card>
            </div>

            {/* 学习趋势 */}
            <Card variant="elevated" className="p-6">
              <h3 className="text-lg font-bold text-warm-wood mb-4">学习趋势（最近7天）</h3>
              {analytics.learning_trend?.length > 0 ? (
                <div className="h-40 flex items-end gap-2">
                  {analytics.learning_trend.map((day, index) => (
                    <div key={index} className="flex-1 flex flex-col items-center gap-1">
                      <div
                        className="w-full bg-morning-orange/20 rounded-t-lg transition-all hover:bg-morning-orange/40"
                        style={{
                          height: `${Math.max(10, (day.study_duration / Math.max(...analytics.learning_trend.map(d => d.study_duration), 1)) * 100)}%`,
                        }}
                      />
                      <span className="text-xs text-warm-wood/40">
                        {new Date(day.date).toLocaleDateString('zh-CN', { weekday: 'short' })}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-center text-warm-wood/50 py-8">暂无学习数据</p>
              )}
            </Card>

            {/* 学生排行 */}
            <Card variant="elevated" className="p-6">
              <h3 className="text-lg font-bold text-warm-wood mb-4">学习时长排行</h3>
              {analytics.top_students?.length > 0 ? (
                <div className="space-y-3">
                  {analytics.top_students.map((student, index) => (
                    <div
                      key={student.student_id}
                      className="flex items-center justify-between p-3 bg-cream-white rounded-lg"
                    >
                      <div className="flex items-center gap-3">
                        <span className={cn(
                          'w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold',
                          index === 0 ? 'bg-yellow-400 text-white' :
                          index === 1 ? 'bg-gray-300 text-white' :
                          index === 2 ? 'bg-amber-600 text-white' : 'bg-warm-wood/10 text-warm-wood/60'
                        )}>
                          {index + 1}
                        </span>
                        <span className="font-medium text-warm-wood">
                          {student.student?.real_name || student.student?.nickname || '未知'}
                        </span>
                      </div>
                      <span className="text-warm-wood/60">
                        {student.total_study_duration} 分钟
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-center text-warm-wood/50 py-8">暂无数据</p>
              )}
            </Card>
          </div>
        )}
      </main>

      {/* 创建公告弹窗 */}
      <AnimatePresence>
        {showAnnouncementModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
            onClick={() => setShowAnnouncementModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-xl"
            >
              <h2 className="text-xl font-bold text-warm-wood mb-6">发布公告</h2>
              
              <form onSubmit={handleCreateAnnouncement} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-1">公告标题</label>
                  <input
                    type="text"
                    value={newAnnouncement.title}
                    onChange={(e) => setNewAnnouncement({ ...newAnnouncement, title: e.target.value })}
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none"
                    placeholder="输入公告标题"
                    required
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">类型</label>
                    <select
                      value={newAnnouncement.type}
                      onChange={(e) => setNewAnnouncement({ ...newAnnouncement, type: e.target.value as typeof newAnnouncement.type })}
                      className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none"
                    >
                      <option value="notice">通知</option>
                      <option value="homework">作业</option>
                      <option value="exam">考试</option>
                      <option value="activity">活动</option>
                    </select>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">优先级</label>
                    <select
                      value={newAnnouncement.priority}
                      onChange={(e) => setNewAnnouncement({ ...newAnnouncement, priority: e.target.value as 'top' | 'normal' })}
                      className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none"
                    >
                      <option value="normal">普通</option>
                      <option value="top">置顶</option>
                    </select>
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-1">公告内容</label>
                  <textarea
                    value={newAnnouncement.content}
                    onChange={(e) => setNewAnnouncement({ ...newAnnouncement, content: e.target.value })}
                    className="w-full px-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none min-h-[120px] resize-none"
                    placeholder="输入公告内容..."
                    required
                  />
                </div>
                
                <div className="flex gap-3 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={() => setShowAnnouncementModal(false)}
                  >
                    取消
                  </Button>
                  <Button type="submit" variant="primary" className="flex-1">
                    发布
                  </Button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 邀请教师弹窗 */}
      <AnimatePresence>
        {showInviteModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
            onClick={() => setShowInviteModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl p-6 w-full max-w-md shadow-xl"
            >
              <h2 className="text-xl font-bold text-warm-wood mb-6">邀请教师</h2>
              
              <form onSubmit={handleInviteTeacher} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-warm-wood/60 mb-2">
                    教师邮箱
                  </label>
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="请输入教师的邮箱地址"
                    className="w-full px-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                    required
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-warm-wood/60 mb-2">
                    邀请角色
                  </label>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setInviteRole('assistant_teacher')}
                      className={cn(
                        'flex-1 py-3 rounded-xl font-medium transition-all',
                        inviteRole === 'assistant_teacher'
                          ? 'bg-morning-orange text-white'
                          : 'bg-warm-wood/5 text-warm-wood/60 hover:bg-warm-wood/10'
                      )}
                    >
                      助教
                    </button>
                    <button
                      type="button"
                      onClick={() => setInviteRole('head_teacher')}
                      className={cn(
                        'flex-1 py-3 rounded-xl font-medium transition-all',
                        inviteRole === 'head_teacher'
                          ? 'bg-morning-orange text-white'
                          : 'bg-warm-wood/5 text-warm-wood/60 hover:bg-warm-wood/10'
                      )}
                    >
                      班主任
                    </button>
                  </div>
                </div>
                
                <div className="flex gap-3 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={() => setShowInviteModal(false)}
                  >
                    取消
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    className="flex-1"
                    disabled={isInviting || !inviteEmail}
                  >
                    {isInviting ? <><Loader2 className="w-4 h-4 animate-spin" />发送中...</> : '发送邀请'}
                  </Button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 邀请链接弹窗 */}
      <AnimatePresence>
        {showInviteLinkModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
            onClick={() => setShowInviteLinkModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-cream-white rounded-2xl p-6 w-full max-w-md shadow-xl"
              onClick={e => e.stopPropagation()}
            >
              <div className="text-center mb-4">
                <div className="w-16 h-16 bg-mint-green/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle className="w-8 h-8 text-mint-green" />
                </div>
                <h3 className="text-xl font-bold text-warm-wood mb-2">邀请已创建</h3>
                <p className="text-sm text-warm-wood/60">
                  请复制以下链接发送给被邀请人
                </p>
              </div>
              
              <div className="bg-warm-wood/5 rounded-xl p-4 mb-4">
                <p className="text-sm text-warm-wood/60 mb-2">邀请链接</p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={inviteLink}
                    readOnly
                    className="flex-1 bg-transparent text-warm-wood text-sm outline-none truncate"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(inviteLink);
                      alert('链接已复制到剪贴板');
                    }}
                  >
                    复制
                  </Button>
                </div>
              </div>
              
              <p className="text-xs text-warm-wood/40 text-center mb-4">
                被邀请人需要使用邀请邮箱对应的账号登录后访问链接
              </p>
              
              <Button
                variant="primary"
                className="w-full"
                onClick={() => setShowInviteLinkModal(false)}
              >
                完成
              </Button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 添加学生弹窗（简化版） */}
      <AnimatePresence>
        {showAddStudentModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
            onClick={() => setShowAddStudentModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl p-6 w-full max-w-md shadow-xl"
            >
              <h2 className="text-xl font-bold text-warm-wood mb-6">添加学生</h2>
              
              <div className="text-center py-8">
                <p className="text-warm-wood/60 mb-4">
                  学生可以通过以下加入码自助加入班级：
                </p>
                <div className="flex items-center justify-center gap-3">
                  <code className="text-3xl font-mono font-bold text-warm-wood tracking-widest">
                    {classDetail.join_code}
                  </code>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => copyJoinCode(classDetail.join_code || '')}
                  >
                    {copiedCode === classDetail.join_code ? (
                      <Check className="w-4 h-4 text-mint-green" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </Button>
                </div>
                <p className="text-sm text-warm-wood/40 mt-4">
                  将此加入码分享给学生，他们即可在学生端加入班级
                </p>
              </div>
              
              <div className="flex justify-end pt-4">
                <Button variant="primary" onClick={() => setShowAddStudentModal(false)}>
                  知道了
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
