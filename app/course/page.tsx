/**
 * 课程主页
 * 显示老师负责的课程列表，以及OBE对齐情况
 */

'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  BookOpen,
  Target,
  FileText,
  FlaskConical,
  ChevronRight,
  CheckCircle,
  AlertTriangle,
  Loader2,
  GraduationCap,
  Network,
  Users,
} from 'lucide-react';
import { Card, Button, Tag } from '@/components/ui-library';
import { authFetch } from '@/lib/utils/auth-fetch';

interface CourseObjective {
  id: number;
  content: string;
  weight: number;
  order_index: number;
  supports: Array<{
    id: number;
    indicatorId: number;
    indicatorCode: string;
    indicatorName: string;
    level: string;
    weight: number;
  }>;
}

interface Course {
  id: string;
  name: string;
  code: string;
  type: string;
  credits: number;
  semester: number;
  description: string;
  major_id: string;
  major_name: string;
  major_code: string;
  objectives_count: number;
  chapters_count: number;
  textbooks_count: number;
  trainings_count: number;
  objectives: CourseObjective[];
  obe_alignment: number;
  teachers?: Array<{
    teacher_id: string;
    teacher_name: string;
    role: string;
  }>;
  my_role?: string;
}

export default function CoursePage() {
  const router = useRouter();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchCourses = async () => {
    setLoading(true);
    setError('');
    
    try {
      const response = await authFetch('/api/courses');
      const data = await response.json();
      
      if (data.success) {
        setCourses(data.data);
      } else {
        setError(data.error || '获取课程失败');
      }
    } catch (err) {
      console.error('获取课程失败:', err);
      setError('获取课程失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCourses();
  }, []);

  // 获取OBE对齐状态
  const getObeStatus = (alignment: number) => {
    if (alignment >= 80) return { color: 'success', text: '已对齐' };
    if (alignment >= 50) return { color: 'warning', text: '部分对齐' };
    return { color: 'error', text: '未对齐' };
  };

  // 获取建设进度
  const getProgress = (course: Course) => {
    const items = [
      { name: '课程目标', done: course.objectives_count > 0 },
      { name: '教学大纲', done: course.chapters_count > 0 },
      { name: '教学资源建设', done: course.textbooks_count > 0 },
      { name: '实训设计', done: course.trainings_count > 0 },
    ];
    const doneCount = items.filter(i => i.done).length;
    return { items, doneCount, total: items.length };
  };

  return (
    <div className="min-h-screen bg-cream-white p-6">
      {/* 页面标题 */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-warm-wood flex items-center gap-3">
          <GraduationCap className="w-8 h-8 text-morning-orange" />
          我的课程
        </h1>
        <p className="text-warm-wood/60 mt-1">基于专业OBE框架，建设课程教学资源</p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-8 h-8 text-morning-orange animate-spin" />
        </div>
      ) : error ? (
        <Card className="p-8 text-center">
          <AlertTriangle className="w-12 h-12 text-coral-red mx-auto mb-4" />
          <p className="text-coral-red">{error}</p>
          <Button variant="primary" onClick={fetchCourses} className="mt-4">
            重试
          </Button>
        </Card>
      ) : courses.length === 0 ? (
        <Card className="p-8 text-center">
          <BookOpen className="w-12 h-12 text-warm-wood/40 mx-auto mb-4" />
          <p className="text-warm-wood/60">暂无课程数据</p>
          <p className="text-warm-wood/40 text-sm mt-2">请联系专业负责人添加课程</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {courses.map((course) => {
            const obeStatus = getObeStatus(course.obe_alignment);
            const progress = getProgress(course);
            
            return (
              <Card 
                key={course.id} 
                variant="interactive" 
                className="overflow-hidden"
                onClick={() => router.push(`/course/${course.id}`)}
              >
                {/* 卡片头部 */}
                <div className="bg-gradient-to-r from-morning-orange/10 to-mint-green/10 p-4 border-b border-warm-wood/10">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-bold text-warm-wood text-lg">{course.name}</h3>
                      <p className="text-warm-wood/60 text-sm mt-1">
                        {course.code} · {course.credits}学分 · 第{course.semester}学期
                      </p>
                    </div>
                    <Tag variant={
                      course.type === '专业核心' ? 'error' :
                      course.type === '专业选修' ? 'warning' :
                      course.type === '学科基础' ? 'info' : 'default'
                    }>
                      {course.type || '课程'}
                    </Tag>
                  </div>
                  
                  {course.major_name && (
                    <div className="mt-2 flex items-center gap-1 text-xs text-warm-wood/50">
                      <Network className="w-3 h-3" />
                      <span>{course.major_name}</span>
                    </div>
                  )}
                </div>
                
                {/* OBE对齐状态 */}
                <div className="p-4 border-b border-warm-wood/10">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-warm-wood/60 flex items-center gap-1">
                      <Target className="w-4 h-4" />
                      OBE对齐
                    </span>
                    <Tag variant={obeStatus.color as any}>{obeStatus.text}</Tag>
                  </div>
                  <div className="h-2 bg-warm-wood/10 rounded-full overflow-hidden">
                    <div 
                      className={`h-full rounded-full transition-all ${
                        course.obe_alignment >= 80 ? 'bg-mint-green' :
                        course.obe_alignment >= 50 ? 'bg-morning-orange' : 'bg-coral-red'
                      }`}
                      style={{ width: `${course.obe_alignment}%` }}
                    />
                  </div>
                  <p className="text-xs text-warm-wood/40 mt-1">
                    {course.objectives_count}个课程目标
                    {course.obe_alignment > 0 && ` · ${course.obe_alignment}%已对齐`}
                  </p>
                </div>
                
                {/* 建设进度 */}
                <div className="p-4">
                  {/* 教师团队 */}
                  {course.teachers && course.teachers.length > 0 && (
                    <div className="mb-3 flex items-center gap-2 flex-wrap">
                      <Users className="w-4 h-4 text-warm-wood/40" />
                      {course.teachers.slice(0, 3).map((t, i) => (
                        <Tag key={i} variant={t.role === 'main_teacher' ? 'warning' : 'default'} size="sm">
                          {t.teacher_name}
                          {t.role === 'main_teacher' && ' (主讲)'}
                        </Tag>
                      ))}
                      {course.teachers.length > 3 && (
                        <span className="text-xs text-warm-wood/40">
                          +{course.teachers.length - 3}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    {progress.items.map((item, i) => (
                      <div key={i} className="flex items-center gap-2 text-sm">
                        {item.done ? (
                          <CheckCircle className="w-4 h-4 text-mint-green" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-warm-wood/30" />
                        )}
                        <span className={item.done ? 'text-warm-wood' : 'text-warm-wood/40'}>
                          {item.name}
                        </span>
                      </div>
                    ))}
                  </div>
                  
                  <div className="mt-4 pt-4 border-t border-warm-wood/10 flex items-center justify-between">
                    <span className="text-sm text-warm-wood/60">
                      进度 {progress.doneCount}/{progress.total}
                    </span>
                    <Button variant="ghost" size="sm">
                      进入课程
                      <ChevronRight className="w-4 h-4 ml-1" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* 帮助提示 */}
      <Card className="mt-8 p-4 bg-sky-blue/10 border-sky-blue/20">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-sky-blue/20 flex items-center justify-center flex-shrink-0">
            <Target className="w-5 h-5 text-sky-blue" />
          </div>
          <div>
            <h4 className="font-bold text-warm-wood">OBE闭环建设指南</h4>
            <ol className="text-sm text-warm-wood/60 mt-2 space-y-1">
              <li>1. 查看<strong>OBE对齐</strong>，了解课程支撑哪些毕业要求指标点</li>
              <li>2. 编写<strong>教学大纲</strong>，设置章节目标并关联课程目标</li>
              <li>3. 建设<strong>教学资源内容</strong>，确保内容支撑章节目标</li>
              <li>4. 设计<strong>实训项目</strong>，强化实践能力培养</li>
            </ol>
          </div>
        </div>
      </Card>
    </div>
  );
}
