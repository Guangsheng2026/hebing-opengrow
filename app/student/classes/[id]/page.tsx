'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { 
  ChevronRight, 
  Users, 
  BookOpen, 
  FlaskConical, 
  FileText, 
  Calendar,
  Loader2,
  User,
  Clock,
  Crown,
  GraduationCap,
  Video
} from 'lucide-react';

interface ClassInfo {
  id: string;
  name: string;
  semester: string;
  academic_year: string;
  classroom: string;
  join_code: string;
  status: string;
  student_count: number;
  teacher_count?: number;
}

interface Teacher {
  id: string;
  nickname: string;
  real_name?: string;
  avatar?: string;
  is_primary?: boolean;
}

interface ClassContent {
  id: string;
  type: 'textbook' | 'training' | 'assignment' | 'exam' | 'classroom';
  title: string;
  description?: string;
  status: string;
  created_at: string;
  content_id?: string;
}

interface Announcement {
  id: string;
  title: string;
  content: string;
  created_at: string;
  is_important: boolean;
}

export default function StudentClassDetailPage() {
  const params = useParams();
  const router = useRouter();
  const classId = params.id as string;

  const [classInfo, setClassInfo] = useState<ClassInfo | null>(null);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [contents, setContents] = useState<ClassContent[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'contents' | 'announcements'>('overview');

  const fetchClassData = useCallback(async () => {
    if (!classId) return;

    try {
      setLoading(true);
      const token = localStorage.getItem('accessToken');
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};

      // 获取班级信息
      const classRes = await fetch(`/api/student/classes/${classId}`, { headers });
      const classData = await classRes.json();

      if (classData.success) {
        setClassInfo(classData.class);
        setTeachers(classData.teachers || []);
        setContents(classData.contents || []);
        setAnnouncements(classData.announcements || []);
      } else {
        setError(classData.error || '获取班级信息失败');
      }
    } catch (err) {
      console.error('获取班级数据失败:', err);
      setError('网络错误，请重试');
    } finally {
      setLoading(false);
    }
  }, [classId]);

  useEffect(() => {
    fetchClassData();
  }, [fetchClassData]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-cream-white via-white to-warm-wood/5 flex items-center justify-center">
        <div className="flex items-center gap-3 text-warm-wood/50">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>加载中...</span>
        </div>
      </div>
    );
  }

  if (error || !classInfo) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-cream-white via-white to-warm-wood/5 flex items-center justify-center">
        <div className="text-center">
          <p className="text-warm-wood/70 mb-4">{error || '班级不存在'}</p>
          <button
            onClick={() => router.push('/student/classes')}
            className="px-4 py-2 bg-morning-orange text-white rounded-lg hover:bg-morning-orange/80"
          >
            返回班级列表
          </button>
        </div>
      </div>
    );
  }

  const getContentIcon = (type: string) => {
    switch (type) {
      case 'textbook': return <BookOpen className="w-4 h-4" />;
      case 'training': return <FlaskConical className="w-4 h-4" />;
      case 'assignment': return <FileText className="w-4 h-4" />;
      case 'classroom': return <Video className="w-4 h-4" />;
      default: return <FileText className="w-4 h-4" />;
    }
  };

  const getContentColor = (type: string) => {
    switch (type) {
      case 'textbook': return 'bg-mint-green/10 text-mint-green';
      case 'training': return 'bg-morning-orange/10 text-morning-orange';
      case 'assignment': return 'bg-sky-blue/10 text-sky-blue';
      case 'classroom': return 'bg-coral-red/10 text-coral-red';
      default: return 'bg-warm-wood/10 text-warm-wood';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-cream-white via-white to-warm-wood/5">
      {/* Header */}
      <header className="h-16 px-6 flex items-center justify-between bg-cream-white/80 backdrop-blur-md border-b border-warm-wood/10">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push('/student/classes')}
            className="p-2 hover:bg-warm-wood/5 rounded-lg transition-colors"
          >
            <ChevronRight className="w-5 h-5 text-warm-wood rotate-180" />
          </button>
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-mint-green to-mint-green/80 flex items-center justify-center shadow-md shadow-mint-green/20">
            <Users className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-warm-wood">{classInfo.name}</h1>
            <p className="text-xs text-warm-wood/50">{classInfo.academic_year} {classInfo.semester}</p>
          </div>
        </div>
        <span className={`
          text-xs font-bold px-3 py-1 rounded-full
          ${classInfo.status === 'active' ? 'bg-mint-green/15 text-mint-green' : 'bg-warm-wood/10 text-warm-wood/50'}
        `}>
          {classInfo.status === 'active' ? '进行中' : '已结束'}
        </span>
      </header>

      {/* Tab Navigation */}
      <div className="px-6 pt-4">
        <div className="flex gap-2 bg-cream-white/50 p-1 rounded-xl">
          {[
            { key: 'overview', label: '班级概况', icon: Users },
            { key: 'contents', label: '学习内容', icon: BookOpen },
            { key: 'announcements', label: '公告', icon: FileText },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setActiveTab(key as any)}
              className={`
                flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all
                ${activeTab === key 
                  ? 'bg-gradient-to-r from-morning-orange to-morning-orange/80 text-white shadow-md' 
                  : 'text-warm-wood/70 hover:bg-warm-wood/5'}
              `}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-6 py-6">
        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Class Info Card */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-cream-white rounded-2xl border border-warm-wood/10 p-6"
            >
              <h2 className="text-lg font-bold text-warm-wood mb-4">班级信息</h2>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-warm-wood/5 rounded-xl p-4">
                  <p className="text-xs text-warm-wood/50 mb-1">上课地点</p>
                  <p className="text-warm-wood font-medium">{classInfo.classroom || '未设置'}</p>
                </div>
                <div className="bg-warm-wood/5 rounded-xl p-4">
                  <p className="text-xs text-warm-wood/50 mb-1">班级码</p>
                  <p className="text-warm-wood font-medium font-mono">{classInfo.join_code}</p>
                </div>
                <div className="bg-warm-wood/5 rounded-xl p-4">
                  <p className="text-xs text-warm-wood/50 mb-1">学生人数</p>
                  <p className="text-warm-wood font-medium">{classInfo.student_count || 0} 人</p>
                </div>
                <div className="bg-warm-wood/5 rounded-xl p-4">
                  <p className="text-xs text-warm-wood/50 mb-1">教师人数</p>
                  <p className="text-warm-wood font-medium">{teachers.length} 人</p>
                </div>
              </div>
            </motion.div>

            {/* Teachers Card */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="bg-cream-white rounded-2xl border border-warm-wood/10 p-6"
            >
              <h2 className="text-lg font-bold text-warm-wood mb-4">授课教师</h2>
              {teachers.length > 0 ? (
                <div className="space-y-3">
                  {teachers.map((teacher) => (
                    <div key={teacher.id} className="flex items-center gap-4 p-4 bg-warm-wood/5 rounded-xl">
                      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center">
                        {teacher.avatar ? (
                          <img src={teacher.avatar} className="w-full h-full rounded-full object-cover" />
                        ) : (
                          <User className="w-6 h-6 text-white" />
                        )}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-warm-wood">{teacher.real_name || teacher.nickname}</p>
                          {teacher.is_primary && (
                            <span className="text-xs bg-crown/10 text-crown px-2 py-0.5 rounded-full flex items-center gap-1">
                              <Crown className="w-3 h-3" />
                              班主任
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-warm-wood/50">
                          {teacher.is_primary ? '主要授课教师' : '授课教师'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-warm-wood/50 text-center py-8">暂无授课教师信息</p>
              )}
            </motion.div>
          </div>
        )}

        {/* Contents Tab */}
        {activeTab === 'contents' && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            <h2 className="text-lg font-bold text-warm-wood">学习内容</h2>
            {contents.length > 0 ? (
              <div className="space-y-3">
                {contents.map((content) => (
                  <div
                    key={content.id}
                    onClick={() => {
                      if (content.type === 'textbook') {
                        router.push(`/student/read/${content.id}`);
                      } else if (content.type === 'training') {
                        router.push(`/student/training/${content.id}`);
                      } else if (content.type === 'classroom') {
                        router.push(`/classroom/${content.id}`);
                      }
                    }}
                    className="bg-cream-white rounded-2xl border border-warm-wood/10 p-5 hover:shadow-md hover:border-mint-green/30 transition-all cursor-pointer"
                  >
                    <div className="flex items-start gap-4">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${getContentColor(content.type)}`}>
                        {getContentIcon(content.type)}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-medium text-warm-wood">{content.title}</h3>
                          <span className={`
                            text-[10px] px-2 py-0.5 rounded-full
                            ${content.status === 'published' ? 'bg-mint-green/10 text-mint-green' : 'bg-warm-wood/10 text-warm-wood/50'}
                          `}>
                            {content.status === 'published' ? '进行中' : '已结束'}
                          </span>
                        </div>
                        {content.description && (
                          <p className="text-sm text-warm-wood/60">{content.description}</p>
                        )}
                        <p className="text-xs text-warm-wood/40 mt-2">
                          <Clock className="w-3 h-3 inline mr-1" />
                          {new Date(content.created_at).toLocaleDateString('zh-CN')}
                        </p>
                      </div>
                      <ChevronRight className="w-5 h-5 text-warm-wood/30" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-16 bg-cream-white rounded-2xl border border-warm-wood/10">
                <BookOpen className="w-12 h-12 text-warm-wood/20 mx-auto mb-4" />
                <p className="text-warm-wood/50">暂无学习内容</p>
                <p className="text-sm text-warm-wood/30 mt-1">老师发布教材、实训等内容后这里会显示</p>
              </div>
            )}
          </motion.div>
        )}

        {/* Announcements Tab */}
        {activeTab === 'announcements' && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            <h2 className="text-lg font-bold text-warm-wood">班级公告</h2>
            {announcements.length > 0 ? (
              <div className="space-y-3">
                {announcements.map((ann) => (
                  <div
                    key={ann.id}
                    className="bg-cream-white rounded-2xl border border-warm-wood/10 p-5"
                  >
                    <div className="flex items-start gap-3 mb-3">
                      {ann.is_important && (
                        <span className="text-xs bg-coral-red/10 text-coral-red px-2 py-0.5 rounded-full">
                          重要
                        </span>
                      )}
                      <h3 className="font-medium text-warm-wood flex-1">{ann.title}</h3>
                    </div>
                    <p className="text-sm text-warm-wood/70 whitespace-pre-wrap">{ann.content}</p>
                    <p className="text-xs text-warm-wood/40 mt-3">
                      <Calendar className="w-3 h-3 inline mr-1" />
                      {new Date(ann.created_at).toLocaleDateString('zh-CN')}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-16 bg-cream-white rounded-2xl border border-warm-wood/10">
                <FileText className="w-12 h-12 text-warm-wood/20 mx-auto mb-4" />
                <p className="text-warm-wood/50">暂无公告</p>
              </div>
            )}
          </motion.div>
        )}
      </main>
    </div>
  );
}
