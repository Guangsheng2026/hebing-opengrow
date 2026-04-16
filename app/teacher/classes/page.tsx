'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/use-auth';
import { motion, AnimatePresence } from 'motion/react';
import {
  Users,
  Plus,
  Search,
  ArrowLeft,
  Loader2,
  Copy,
  Check,
  Settings,
  UserPlus,
  BookOpen,
  ClipboardList,
  MoreVertical,
  Trash2,
  Edit,
  PlayCircle,
  StopCircle,
  CheckSquare,
  Square,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';
import { Button, Card, Tag } from '@/components/ui-library';
import type { ClassCard, ClassTeacherRole } from '@/lib/modules/class/types';

// 班级数据类型
interface ClassInfo extends ClassCard {
  teachers?: { id: string; nickname: string; role: ClassTeacherRole }[];
}

export default function TeacherClassesPage() {
  const { user, loading: userLoading, logout } = useAuth({
    allowedUserTypes: ['teacher', 'major_admin', 'platform_admin', 'tenant_admin', 'college_admin'],
  });
  
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  
  // 多选班级
  const [selectedClassIds, setSelectedClassIds] = useState<Set<string>>(new Set());
  const [isStartSession, setIsStartSession] = useState(false);
  
  // 创建班级表单
  const [createForm, setCreateForm] = useState({
    name: '',
    semester: '',
    academic_year: '',
    max_students: '',
  });
  const [isCreating, setIsCreating] = useState(false);
  
  // 加入班级表单
  const [joinCode, setJoinCode] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  
  const router = useRouter();

  // 加载班级列表
  useEffect(() => {
    if (user) {
      fetchClasses();
    }
  }, [user]);

  const fetchClasses = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      console.log('[班级管理] 获取班级列表, token:', token ? '存在' : '不存在');
      
      const res = await fetch('/api/teacher/classes', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include', // 确保发送 cookies
      });
      
      console.log('[班级管理] API 响应状态:', res.status);
      
      if (res.ok) {
        const data = await res.json();
        console.log('[班级管理] API 返回数据:', data);
        setClasses(data.classes || []);
      } else {
        const errorData = await res.json().catch(() => ({}));
        console.error('[班级管理] API 错误:', errorData);
      }
    } catch (error) {
      console.error('加载班级列表失败:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // 创建班级
  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.name || !createForm.semester) return;
    
    setIsCreating(true);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/teacher/classes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include', // 确保发送 cookies
        body: JSON.stringify({
          name: createForm.name,
          semester: createForm.semester,
          academic_year: createForm.academic_year,
          max_students: createForm.max_students ? parseInt(createForm.max_students) : undefined,
        }),
      });
      
      const data = await res.json();
      
      if (data.success) {
        console.log('[班级管理] 创建成功:', data.class);
        // 刷新列表以获取最新数据
        fetchClasses();
        setShowCreateModal(false);
        setCreateForm({ name: '', semester: '', academic_year: '', max_students: '' });
      } else {
        alert(data.error || '创建失败');
      }
    } catch (error) {
      console.error('创建班级失败:', error);
      alert('创建失败');
    } finally {
      setIsCreating(false);
    }
  };

  // 加入班级
  const handleJoinClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode) return;
    
    setIsJoining(true);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/teacher/classes/join', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ join_code: joinCode }),
      });
      
      const data = await res.json();
      
      if (data.success) {
        setShowJoinModal(false);
        setJoinCode('');
        fetchClasses(); // 刷新列表
      } else {
        alert(data.error || '加入失败');
      }
    } catch (error) {
      console.error('加入班级失败:', error);
      alert('加入失败');
    } finally {
      setIsJoining(false);
    }
  };

  // 复制加入码
  const copyJoinCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  // 过滤班级
  const filteredClasses = classes.filter(c => 
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.semester.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // 获取当前学期
  const getCurrentSemester = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const semester = month >= 2 && month <= 7 ? '春季学期' : '秋季学期';
    return { semester, academic_year: `${year}-${year + 1}` };
  };

  // 切换班级选择
  const toggleClassSelection = (classId: string) => {
    const newSelected = new Set(selectedClassIds);
    if (newSelected.has(classId)) {
      newSelected.delete(classId);
    } else {
      newSelected.add(classId);
    }
    setSelectedClassIds(newSelected);
  };

  // 全选/取消全选
  const toggleSelectAll = () => {
    if (selectedClassIds.size === filteredClasses.length) {
      setSelectedClassIds(new Set());
    } else {
      setSelectedClassIds(new Set(filteredClasses.map(c => c.id)));
    }
  };

  // 开始授课
  const handleStartSession = async () => {
    if (selectedClassIds.size === 0) {
      alert('请至少选择一个班级');
      return;
    }

    setIsStartSession(true);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/teacher/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          class_ids: Array.from(selectedClassIds),
          session_type: 'offline',
        }),
      });

      const data = await res.json();

      if (data.success && data.session) {
        router.push(`/teacher/classroom/${data.session.id}`);
      } else {
        alert(data.error || '创建授课失败');
      }
    } catch (error) {
      console.error('创建授课失败:', error);
      alert('创建授课失败');
    } finally {
      setIsStartSession(false);
    }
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

  return (
    <div className="min-h-screen bg-gradient-to-br from-cream-white via-white to-warm-wood/5">
      {/* Header */}
      <header className="h-20 px-8 flex items-center justify-between bg-cream-white/60 backdrop-blur-md border-b border-warm-wood/10">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.push('/teacher')}
            className="p-2 rounded-lg text-warm-wood/40 hover:bg-warm-wood/5 hover:text-warm-wood transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center">
              <Users className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-warm-wood">班级管理</h1>
              <p className="text-xs text-warm-wood/50">创建和管理您的教学班级</p>
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          {selectedClassIds.size > 0 && (
            <Button 
              variant="primary" 
              size="sm" 
              onClick={handleStartSession}
              disabled={isStartSession}
            >
              {isStartSession ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <PlayCircle className="w-4 h-4" />
              )}
              开始授课 ({selectedClassIds.size})
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => setShowJoinModal(true)}>
            <UserPlus className="w-4 h-4" />
            加入班级
          </Button>
          <Button variant="primary" size="sm" onClick={() => setShowCreateModal(true)}>
            <Plus className="w-4 h-4" />
            创建班级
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

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-8 py-8">
        {/* 搜索栏和工具栏 */}
        <div className="mb-6 flex items-center gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-warm-wood/30" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索班级名称或学期..."
              className="w-full pl-12 pr-4 py-3 bg-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
            />
          </div>
          
          {filteredClasses.length > 0 && (
            <button
              onClick={toggleSelectAll}
              className="flex items-center gap-2 px-4 py-3 bg-white border border-warm-wood/10 rounded-xl text-warm-wood/60 hover:bg-warm-wood/5 transition-colors"
            >
              {selectedClassIds.size === filteredClasses.length ? (
                <>
                  <CheckSquare className="w-5 h-5 text-morning-orange" />
                  <span>取消全选</span>
                </>
              ) : (
                <>
                  <Square className="w-5 h-5" />
                  <span>全选</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* 班级列表 */}
        {filteredClasses.length === 0 ? (
          <div className="text-center py-16">
            <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-warm-wood/5 flex items-center justify-center">
              <Users className="w-10 h-10 text-warm-wood/20" />
            </div>
            <h3 className="text-lg font-medium text-warm-wood mb-2">
              {searchQuery ? '没有找到匹配的班级' : '还没有班级'}
            </h3>
            <p className="text-warm-wood/50 mb-6">
              {searchQuery ? '试试其他搜索词' : '创建一个班级开始您的教学之旅'}
            </p>
            {!searchQuery && (
              <Button variant="primary" onClick={() => setShowCreateModal(true)}>
                <Plus className="w-4 h-4" />
                创建第一个班级
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredClasses.map((classItem) => (
              <motion.div
                key={classItem.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ y: -4 }}
                className="group"
              >
                <Card
                  variant="interactive"
                  padding="none"
                  className={cn(
                    "overflow-hidden cursor-pointer relative",
                    selectedClassIds.has(classItem.id) && "ring-2 ring-morning-orange"
                  )}
                >
                  {/* 选择框 */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleClassSelection(classItem.id);
                    }}
                    className="absolute top-3 left-3 z-10 w-6 h-6 rounded-lg flex items-center justify-center transition-all"
                    style={{
                      backgroundColor: selectedClassIds.has(classItem.id) ? '#FF8C42' : 'rgba(255,255,255,0.9)',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                    }}
                  >
                    {selectedClassIds.has(classItem.id) ? (
                      <Check className="w-4 h-4 text-white" />
                    ) : (
                      <Square className="w-4 h-4 text-warm-wood/40" />
                    )}
                  </button>
                  
                  <div onClick={() => router.push(`/teacher/classes/${classItem.id}`)}>
                    {/* 卡片头部 */}
                    <div className="px-5 py-4 border-b border-warm-wood/5 pl-12">
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-bold text-warm-wood truncate group-hover:text-morning-orange transition-colors">
                            {classItem.name}
                          </h3>
                          <p className="text-sm text-warm-wood/50 mt-1">
                            {classItem.semester}
                            {classItem.academic_year && ` · ${classItem.academic_year}`}
                          </p>
                        </div>
                        <Tag variant={classItem.my_role === 'head_teacher' ? 'success' : 'info'}>
                          {classItem.my_role === 'head_teacher' ? '班主任' : '助教'}
                        </Tag>
                      </div>
                    </div>
                  
                  {/* 卡片内容 */}
                  <div className="px-5 py-4">
                    <div className="flex items-center gap-6 text-sm text-warm-wood/60">
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4" />
                        <span>{classItem.student_count} 名学生</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <BookOpen className="w-4 h-4" />
                        <span>{classItem.teacher_count} 名教师</span>
                      </div>
                    </div>
                    
                    {/* 加入码 */}
                    <div className="mt-4 flex items-center gap-2">
                      <span className="text-xs text-warm-wood/40">加入码:</span>
                      <code className="px-2 py-1 bg-warm-wood/5 rounded text-sm font-mono text-warm-wood">
                        {classItem.join_code}
                      </code>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          copyJoinCode(classItem.join_code);
                        }}
                        className="p-1 hover:bg-warm-wood/5 rounded transition-colors"
                      >
                        {copiedCode === classItem.join_code ? (
                          <Check className="w-4 h-4 text-mint-green" />
                        ) : (
                          <Copy className="w-4 h-4 text-warm-wood/40" />
                        )}
                      </button>
                    </div>
                  </div>
                  </div>
                </Card>
              </motion.div>
            ))}
          </div>
        )}
      </main>

      {/* 创建班级弹窗 */}
      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
            onClick={() => setShowCreateModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl p-6 w-full max-w-md shadow-xl"
            >
              <h2 className="text-xl font-bold text-warm-wood mb-6">创建班级</h2>
              
              <form onSubmit={handleCreateClass} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-warm-wood/60 mb-2">
                    班级名称 <span className="text-coral-red">*</span>
                  </label>
                  <input
                    type="text"
                    value={createForm.name}
                    onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                    placeholder="如：2024级计算机科学与技术1班"
                    className="w-full px-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                    required
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-warm-wood/60 mb-2">
                      学期 <span className="text-coral-red">*</span>
                    </label>
                    <select
                      value={createForm.semester}
                      onChange={(e) => setCreateForm({ ...createForm, semester: e.target.value })}
                      className="w-full px-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                      required
                    >
                      <option value="">选择学期</option>
                      <option value="春季学期">春季学期</option>
                      <option value="秋季学期">秋季学期</option>
                      <option value="暑期学期">暑期学期</option>
                      <option value="寒假学期">寒假学期</option>
                    </select>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-warm-wood/60 mb-2">
                      学年
                    </label>
                    <input
                      type="text"
                      value={createForm.academic_year}
                      onChange={(e) => setCreateForm({ ...createForm, academic_year: e.target.value })}
                      placeholder="如：2024-2025"
                      className="w-full px-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                    />
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-warm-wood/60 mb-2">
                    最大人数
                  </label>
                  <input
                    type="number"
                    value={createForm.max_students}
                    onChange={(e) => setCreateForm({ ...createForm, max_students: e.target.value })}
                    placeholder="不限制请留空"
                    className="w-full px-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  />
                </div>
                
                <div className="flex gap-3 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={() => setShowCreateModal(false)}
                  >
                    取消
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    className="flex-1"
                    disabled={isCreating || !createForm.name || !createForm.semester}
                  >
                    {isCreating ? <><Loader2 className="w-4 h-4 animate-spin" />创建中...</> : '创建'}
                  </Button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 加入班级弹窗 */}
      <AnimatePresence>
        {showJoinModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
            onClick={() => setShowJoinModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl p-6 w-full max-w-md shadow-xl"
            >
              <h2 className="text-xl font-bold text-warm-wood mb-6">加入班级</h2>
              
              <form onSubmit={handleJoinClass} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-warm-wood/60 mb-2">
                    班级加入码
                  </label>
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="请输入8位班级加入码"
                    className="w-full px-4 py-3 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all text-center text-lg font-mono tracking-widest"
                    maxLength={8}
                    required
                  />
                </div>
                
                <p className="text-sm text-warm-wood/50">
                  请向班主任或助教索取班级加入码
                </p>
                
                <div className="flex gap-3 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={() => setShowJoinModal(false)}
                  >
                    取消
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    className="flex-1"
                    disabled={isJoining || joinCode.length < 8}
                  >
                    {isJoining ? <><Loader2 className="w-4 h-4 animate-spin" />加入中...</> : '加入'}
                  </Button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
