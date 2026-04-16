'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { 
  Users, Plus, Search, Copy, Check, ChevronRight, Clock, MapPin,
  User, Loader2
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/lib/textbook/UserContext';
import { cn } from '@/lib/utils';

interface StudentClass {
  id: string;
  name: string;
  semester: string;
  academic_year?: string;
  classroom?: string;
  join_code: string;
  status: string;
  enrolled_at: string;
  member_status: string;
  student_count: number;
}

export default function StudentClassesPage() {
  const { user, isLoading: userLoading, redirectToAuth } = useUser();
  const router = useRouter();
  
  const [classes, setClasses] = useState<StudentClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    if (!userLoading && !user) {
      redirectToAuth();
      return;
    }
    
    if (user && user.role === 'student') {
      fetchClasses();
    }
  }, [user, userLoading, router]);

  const fetchClasses = useCallback(async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/student/classes', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json();
      if (data.success) {
        setClasses(data.classes || []);
      }
    } catch (error) {
      console.error('获取班级列表失败:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleJoinClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;

    setJoining(true);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/student/classes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ join_code: joinCode.trim().toUpperCase() }),
      });

      const data = await res.json();

      if (data.success) {
        alert(data.message || '加入成功');
        setShowJoinModal(false);
        setJoinCode('');
        fetchClasses();
      } else {
        alert(data.error || '加入失败');
      }
    } catch (error) {
      console.error('加入班级失败:', error);
      alert('加入失败');
    } finally {
      setJoining(false);
    }
  };

  const copyJoinCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  if (userLoading || loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-cream-white via-white to-warm-wood/5 flex items-center justify-center">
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
      <header className="h-16 px-6 flex items-center justify-between bg-cream-white/80 backdrop-blur-md border-b border-warm-wood/10">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push('/student')}
            className="p-2 hover:bg-warm-wood/5 rounded-lg transition-colors"
          >
            <ChevronRight className="w-5 h-5 text-warm-wood rotate-180" />
          </button>
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-mint-green to-mint-green/80 flex items-center justify-center shadow-md shadow-mint-green/20">
            <Users className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-lg font-bold text-warm-wood">我的班级</span>
          </div>
        </div>
        <button
          onClick={() => setShowJoinModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-morning-orange to-morning-orange/80 text-white text-sm font-bold rounded-xl hover:shadow-lg hover:shadow-morning-orange/25 transition-all"
        >
          <Plus className="w-4 h-4" />
          加入班级
        </button>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-6 py-8">
        {classes.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-20 h-20 mx-auto mb-6 rounded-3xl bg-mint-green/10 flex items-center justify-center">
              <Users className="w-10 h-10 text-mint-green/50" />
            </div>
            <h3 className="text-lg font-semibold text-warm-wood/70 mb-3">还没有加入任何班级</h3>
            <p className="text-warm-wood/50 mb-6">输入老师提供的班级码加入班级</p>
            <button
              onClick={() => setShowJoinModal(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-morning-orange to-morning-orange/80 text-white font-bold rounded-xl hover:shadow-lg hover:shadow-morning-orange/25 transition-all"
            >
              <Plus className="w-4 h-4" />
              加入班级
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {classes.map((classItem, index) => (
              <motion.div
                key={classItem.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                onClick={() => router.push(`/student/classes/${classItem.id}`)}
                className="bg-cream-white rounded-2xl border border-warm-wood/10 p-6 hover:shadow-lg hover:border-mint-green/30 transition-all cursor-pointer"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-lg font-bold text-warm-wood">{classItem.name}</h3>
                      <span className={cn(
                        'text-[10px] font-bold px-2 py-0.5 rounded-full',
                        classItem.status === 'active'
                          ? 'bg-mint-green/15 text-mint-green'
                          : 'bg-warm-wood/10 text-warm-wood/50'
                      )}>
                        {classItem.status === 'active' ? '进行中' : '已结束'}
                      </span>
                    </div>
                    
                    <div className="flex items-center gap-4 text-sm text-warm-wood/50 mb-3">
                      <div className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{classItem.semester}</span>
                        {classItem.academic_year && (
                          <span className="ml-1">({classItem.academic_year})</span>
                        )}
                      </div>
                      {classItem.classroom && (
                        <div className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          <span>{classItem.classroom}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-1 text-sm text-warm-wood/50">
                        <User className="w-3.5 h-3.5" />
                        <span>{classItem.student_count || 0} 名同学</span>
                      </div>
                      
                      <div className="flex items-center gap-1 px-3 py-1 bg-warm-wood/5 rounded-lg">
                        <span className="text-xs text-warm-wood/40">班级码</span>
                        <code className="text-sm font-mono font-bold text-warm-wood tracking-wider">
                          {classItem.join_code}
                        </code>
                        <button
                          onClick={() => copyJoinCode(classItem.join_code)}
                          className="p-1 hover:bg-warm-wood/5 rounded transition-colors"
                        >
                          {copiedCode === classItem.join_code ? (
                            <Check className="w-3.5 h-3.5 text-mint-green" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-warm-wood/40" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-warm-wood/40">
                      加入于 {new Date(classItem.enrolled_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </main>

      {/* 加入班级弹窗 */}
      {showJoinModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-cream-white rounded-2xl border border-warm-wood/10 p-6 w-full max-w-md mx-4"
          >
            <h3 className="text-lg font-bold text-warm-wood mb-4">加入班级</h3>
            <form onSubmit={handleJoinClass}>
              <div className="mb-4">
                <label className="block text-sm font-medium text-warm-wood/60 mb-2">
                  班级码
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-warm-wood/30" />
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="请输入老师提供的班级码"
                    className="w-full pl-10 pr-4 py-3 bg-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all uppercase tracking-wider font-mono"
                    maxLength={8}
                  />
                </div>
                <p className="text-xs text-warm-wood/40 mt-2">
                  向老师索取 8 位班级码
                </p>
              </div>
              
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowJoinModal(false)}
                  className="flex-1 px-4 py-2.5 border border-warm-wood/20 text-warm-wood rounded-xl hover:bg-warm-wood/5 transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={joining || !joinCode.trim()}
                  className="flex-1 px-4 py-2.5 bg-gradient-to-r from-morning-orange to-morning-orange/80 text-white font-bold rounded-xl hover:shadow-lg hover:shadow-morning-orange/25 transition-all disabled:opacity-50"
                >
                  {joining ? '加入中...' : '加入班级'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
