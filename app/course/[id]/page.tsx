/**
 * 课程详情页
 * 包含：OBE对齐、教学大纲、教材建设、实训设计、教师团队
 */

'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Target,
  FileText,
  BookOpen,
  FlaskConical,
  Plus,
  Edit3,
  Trash2,
  CheckCircle,
  AlertTriangle,
  Loader2,
  ChevronRight,
  ChevronDown,
  GripVertical,
  Sparkles,
  Save,
  X,
  Users,
  UserPlus,
} from 'lucide-react';
import { Card, Button, Tag } from '@/components/ui-library';
import { authFetch } from '@/lib/utils/auth-fetch';
import { useCourse } from '../layout';

type TabType = 'obe' | 'syllabus' | 'textbook' | 'training' | 'teachers';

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
    grCode: string;
    grName: string;
    level: string;
    weight: number;
  }>;
}

interface ChapterObjective {
  id: number;
  content: string;
  weight: number;
  orderIndex: number;
  supports: Array<{
    id: number;
    courseObjectiveId: number;
    courseObjectiveContent: string;
    weight: number;
  }>;
}

interface Chapter {
  id: number;
  title: string;
  order_index: number;
  description: string;
  hours: number;
  objectives: ChapterObjective[];
}

interface GraduateRequirement {
  id: number;
  code: string;
  name: string;
  indicators: Array<{
    id: number;
    code: string;
    name: string;
  }>;
}

interface Textbook {
  id: string;
  title: string;
  status: string;
  created_at: string;
}

interface Training {
  id: string;
  title: string;
  status: string;
  created_at: string;
}

interface CourseDetail {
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
}

export default function CourseDetailPage() {
  const router = useRouter();
  const params = useParams();
  const courseId = params.id as string;
  const { activeTab, setActiveTab } = useCourse();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [objectives, setObjectives] = useState<CourseObjective[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [graduateRequirements, setGraduateRequirements] = useState<GraduateRequirement[]>([]);
  const [textbooks, setTextbooks] = useState<Textbook[]>([]);
  const [trainings, setTrainings] = useState<Training[]>([]);

  // 编辑状态
  const [editingChapter, setEditingChapter] = useState<number | null>(null);
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [addingChapter, setAddingChapter] = useState(false);
  const [editingSyllabus, setEditingSyllabus] = useState(false);
  const [savingSyllabus, setSavingSyllabus] = useState(false);

  // 编辑表单数据
  const [syllabusForm, setSyllabusForm] = useState({
    teachingMethods: '',
    textbook: '',
    references: '',
  });

  // AI生成状态
  const [generating, setGenerating] = useState(false);
  const [generateMessage, setGenerateMessage] = useState('');

  const fetchCourseDetail = async () => {
    setLoading(true);
    setError('');

    try {
      const response = await authFetch(`/api/courses/${courseId}`);
      const data = await response.json();

      if (data.success) {
        setCourse(data.data.course);
        setObjectives(data.data.objectives || []);
        setChapters(data.data.chapters || []);
        setGraduateRequirements(data.data.graduateRequirements || []);
        setTextbooks(data.data.textbooks || []);
        setTrainings(data.data.trainings || []);
      } else {
        setError(data.error || '获取课程详情失败');
      }
    } catch (err) {
      console.error('获取课程详情失败:', err);
      setError('获取课程详情失败');
    } finally {
      setLoading(false);
    }
  };

  // 获取课程大纲完整数据
  const fetchSyllabusDetail = async () => {
    try {
      const response = await authFetch(`/api/majors/courses/${courseId}/syllabus?tenantId=${course?.major_id}`);
      const data = await response.json();

      if (data.success) {
        const syllabus = data.data;
        setSyllabusForm({
          teachingMethods: syllabus.teachingMethods || '',
          textbook: syllabus.textbook || '',
          references: Array.isArray(syllabus.references) ? syllabus.references.join('\n') : syllabus.references || '',
        });
      }
    } catch (err) {
      console.error('获取课程大纲详情失败:', err);
    }
  };

  useEffect(() => {
    fetchCourseDetail();
  }, [courseId]);

  useEffect(() => {
    if (course) {
      fetchSyllabusDetail();
    }
  }, [course]);

  // 添加章节
  const handleAddChapter = async () => {
    if (!newChapterTitle.trim()) return;

    try {
      const response = await authFetch(`/api/courses/${courseId}/chapters`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newChapterTitle,
          orderIndex: chapters.length + 1,
        }),
      });

      const data = await response.json();
      if (data.success) {
        setChapters([...chapters, data.data]);
        setNewChapterTitle('');
        setAddingChapter(false);
      }
    } catch (err) {
      console.error('添加章节失败:', err);
    }
  };

  // 删除章节
  const handleDeleteChapter = async (chapterId: number) => {
    if (!confirm('确定删除此章节？')) return;

    try {
      await authFetch(`/api/courses/${courseId}/chapters/${chapterId}`, {
        method: 'DELETE',
      });
      setChapters(chapters.filter(c => c.id !== chapterId));
    } catch (err) {
      console.error('删除章节失败:', err);
    }
  };

  // AI一键生成大纲
  const handleGenerateSyllabus = async () => {
    if (objectives.length === 0) {
      alert('请先设置课程目标。课程目标由专业负责人在专业建设中设置。');
      return;
    }

    if (!confirm('确定要AI生成课程大纲吗？将在现有基础上添加新章节。')) return;

    setGenerating(true);
    setGenerateMessage('正在分析课程信息和目标...');

    try {
      const response = await authFetch(`/api/courses/${courseId}/generate-syllabus`, {
        method: 'POST',
      });

      const data = await response.json();

      if (data.success) {
        setGenerateMessage(`✅ 成功生成 ${data.data.addedCount} 个章节${data.data.skippedCount > 0 ? `，跳过 ${data.data.skippedCount} 个已存在章节` : ''}`);
        setChapters(data.data.chapters);

        // 刷新课程大纲详情
        await fetchSyllabusDetail();

        // 3秒后清除提示
        setTimeout(() => setGenerateMessage(''), 3000);
      } else {
        alert(data.error || '生成失败');
      }
    } catch (err) {
      console.error('生成大纲失败:', err);
      alert('生成失败，请稍后重试');
    } finally {
      setGenerating(false);
    }
  };

  // 保存教学大纲
  const handleSaveSyllabus = async () => {
    if (!confirm('确定要保存教学大纲吗？这将替换数据库中的内容。')) return;

    setSavingSyllabus(true);

    try {
      const response = await authFetch(`/api/majors/courses/${courseId}/syllabus`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: course?.major_id,
          teachingMethods: syllabusForm.teachingMethods,
          textbook: syllabusForm.textbook,
          references: syllabusForm.references.split('\n').filter(r => r.trim()),
          objectives: objectives.map((obj, index) => ({
            id: obj.id,
            content: obj.content,
            weight: obj.weight,
            orderIndex: index + 1,
          })),
          chapters: chapters.map((chapter, index) => ({
            id: chapter.id,
            title: chapter.title,
            hours: chapter.hours,
            orderIndex: index + 1,
          })),
          assessments: [], // 考核方式暂未在当前页面展示
        }),
      });

      const data = await response.json();

      if (data.success) {
        alert('教学大纲保存成功！');
        setEditingSyllabus(false);
      } else {
        alert(data.error || '保存失败');
      }
    } catch (err) {
      console.error('保存教学大纲失败:', err);
      alert('保存失败，请稍后重试');
    } finally {
      setSavingSyllabus(false);
    }
  };

  const tabs = [
    { key: 'obe' as const, label: 'OBE对齐', icon: Target },
    { key: 'syllabus' as const, label: '教学大纲', icon: FileText },
    { key: 'textbook' as const, label: '教学资源建设', icon: BookOpen },
    { key: 'training' as const, label: '实训设计', icon: FlaskConical },
    { key: 'teachers' as const, label: '教师团队', icon: Users },
  ];

  // 获取当前Tab信息
  const currentTab = tabs.find(t => t.key === activeTab);

  if (loading) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-morning-orange animate-spin" />
      </div>
    );
  }

  if (error || !course) {
    return (
      <div className="min-h-screen bg-cream-white p-6">
        <Card className="p-8 text-center">
          <AlertTriangle className="w-12 h-12 text-coral-red mx-auto mb-4" />
          <p className="text-coral-red">{error || '课程不存在'}</p>
          <Button variant="primary" onClick={() => router.back()} className="mt-4">
            返回
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream-white">
      {/* 顶部导航 */}
      <div className="bg-cream-white border-b border-warm-wood/10 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div>
                <h1 className="text-xl font-bold text-warm-wood">{course.name}</h1>
                <p className="text-sm text-warm-wood/60">
                  {course.code} · {course.credits}学分 · {course.major_name}
                </p>
              </div>
            </div>

            {/* 显示当前Tab标题 */}
            <div className="flex items-center gap-2">
              {currentTab && (
                <Tag variant="info">
                  <currentTab.icon className="w-3 h-3 mr-1" />
                  {currentTab.label}
                </Tag>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 内容区域 */}
      <div className="max-w-7xl mx-auto px-6 py-6">
        {/* OBE对齐 Tab */}
        {activeTab === 'obe' && (
          <div className="space-y-6">
            <Card className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-bold text-warm-wood flex items-center gap-2">
                  <Target className="w-5 h-5 text-morning-orange" />
                  课程目标与毕业要求指标点对齐
                </h2>
                <div className="text-sm text-warm-wood/60">
                  {objectives.length} 个课程目标
                </div>
              </div>

              {objectives.length === 0 ? (
                <div className="text-center py-12">
                  <AlertTriangle className="w-12 h-12 text-warm-wood/40 mx-auto mb-4" />
                  <p className="text-warm-wood/60">暂无课程目标</p>
                  <p className="text-warm-wood/40 text-sm mt-2">
                    请联系专业负责人在专业建设中设置课程目标
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {objectives.map((obj, index) => (
                    <div
                      key={obj.id}
                      className="border border-warm-wood/10 rounded-xl p-4 bg-white"
                    >
                      <div className="flex items-start gap-4">
                        <div className="w-8 h-8 rounded-full bg-morning-orange/10 flex items-center justify-center flex-shrink-0">
                          <span className="text-sm font-bold text-morning-orange">
                            {index + 1}
                          </span>
                        </div>
                        <div className="flex-1">
                          <p className="text-warm-wood font-medium">{obj.content}</p>
                          <div className="text-xs text-warm-wood/40 mt-1">
                            权重: {(obj.weight * 100).toFixed(0)}%
                          </div>

                          {obj.supports && obj.supports.length > 0 ? (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {obj.supports.map((support) => (
                                <div
                                  key={support.id}
                                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-sky-blue/10 text-sky-blue text-sm"
                                >
                                  <span className="font-medium">{support.indicatorCode}</span>
                                  <span className="text-sky-blue/60">{support.indicatorName}</span>
                                  <Tag variant={
                                    support.level === 'H' ? 'error' :
                                    support.level === 'M' ? 'warning' : 'info'
                                  }>
                                    {support.level}
                                  </Tag>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="mt-3 text-sm text-coral-red flex items-center gap-1">
                              <AlertTriangle className="w-4 h-4" />
                              未关联指标点
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* 毕业要求概览 */}
            <Card className="p-6">
              <h3 className="font-bold text-warm-wood mb-4">毕业要求指标点概览</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {graduateRequirements.map((gr) => (
                  <div key={gr.id} className="border border-warm-wood/10 rounded-lg p-3">
                    <div className="font-medium text-warm-wood text-sm">{gr.code}</div>
                    <div className="text-xs text-warm-wood/60 mt-1">{gr.name}</div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {gr.indicators?.map((ind) => (
                        <Tag key={ind.id} variant="info" className="text-xs">
                          {ind.code}
                        </Tag>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {/* 教学大纲 Tab */}
        {activeTab === 'syllabus' && (
          <div className="space-y-6">
            <Card className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-bold text-warm-wood flex items-center gap-2">
                  <FileText className="w-5 h-5 text-morning-orange" />
                  教学大纲
                </h2>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleGenerateSyllabus}
                    disabled={generating || objectives.length === 0}
                    className="flex items-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    {generating ? '生成中...' : 'AI一键生成'}
                  </Button>
                  {editingSyllabus ? (
                    <>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={handleSaveSyllabus}
                        disabled={savingSyllabus}
                        className="flex items-center gap-2"
                      >
                        <Save className="w-4 h-4 mr-1" />
                        {savingSyllabus ? '保存中...' : '保存'}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingSyllabus(false)}
                      >
                        <X className="w-4 h-4" />
                        取消
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setEditingSyllabus(true)}
                        disabled={chapters.length === 0}
                      >
                        <Edit3 className="w-4 h-4 mr-1" />
                        编辑大纲
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setAddingChapter(true)}
                      >
                        <Plus className="w-4 h-4 mr-1" />
                        添加章节
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {/* AI生成状态提示 */}
              {(generating || generateMessage) && (
                <div className={`mb-6 p-4 rounded-lg flex items-center gap-3 ${
                  generateMessage.startsWith('✅')
                    ? 'bg-mint-green/10 text-mint-green'
                    : 'bg-sky-blue/10 text-sky-blue'
                }`}>
                  {generating ? (
                    <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <CheckCircle className="w-5 h-5" />
                  )}
                  <span>{generateMessage || '正在生成...'}</span>
                </div>
              )}

              {/* 教学大纲编辑表单 */}
              {editingSyllabus && (
                <div className="mb-6 space-y-4 p-4 border border-morning-orange/30 rounded-lg bg-morning-orange/5">
                  <h3 className="font-medium text-warm-wood mb-3">编辑教学大纲</h3>

                  {/* 教学方法 */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-2">教学方法</label>
                    <textarea
                      value={syllabusForm.teachingMethods}
                      onChange={(e) => setSyllabusForm(prev => ({ ...prev, teachingMethods: e.target.value }))}
                      placeholder="描述课程采用的教学方法，如：讲授、讨论、案例分析等"
                      className="w-full px-4 py-2 border border-warm-wood/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-morning-orange/50 min-h-[80px]"
                    />
                  </div>

                  {/* 教材 */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-2">教材</label>
                    <input
                      type="text"
                      value={syllabusForm.textbook}
                      onChange={(e) => setSyllabusForm(prev => ({ ...prev, textbook: e.target.value }))}
                      placeholder="课程主要教材"
                      className="w-full px-4 py-2 border border-warm-wood/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-morning-orange/50"
                    />
                  </div>

                  {/* 参考书 */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-2">参考资料（每行一本）</label>
                    <textarea
                      value={syllabusForm.references}
                      onChange={(e) => setSyllabusForm(prev => ({ ...prev, references: e.target.value }))}
                      placeholder="每行填写一本参考书籍"
                      className="w-full px-4 py-2 border border-warm-wood/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-morning-orange/50 min-h-[100px]"
                    />
                  </div>
                </div>
              )}

              {/* 添加章节表单 */}
              {addingChapter && (
                <div className="mb-6 p-4 border border-morning-orange/30 rounded-lg bg-morning-orange/5">
                  <div className="flex gap-3">
                    <input
                      type="text"
                      value={newChapterTitle}
                      onChange={(e) => setNewChapterTitle(e.target.value)}
                      placeholder="输入章节标题"
                      className="flex-1 px-4 py-2 border border-warm-wood/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-morning-orange/50"
                    />
                    <Button variant="primary" onClick={handleAddChapter}>
                      <Save className="w-4 h-4 mr-1" />
                      保存
                    </Button>
                    <Button variant="ghost" onClick={() => {
                      setAddingChapter(false);
                      setNewChapterTitle('');
                    }}>
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}

              {chapters.length === 0 ? (
                <div className="text-center py-12">
                  <FileText className="w-12 h-12 text-warm-wood/40 mx-auto mb-4" />
                  <p className="text-warm-wood/60">暂无教学大纲</p>
                  <div className="text-warm-wood/40 text-sm mt-2 space-y-1">
                    {objectives.length > 0 ? (
                      <>
                        <p>点击「AI一键生成」自动创建符合OBE框架的课程大纲</p>
                        <p>或点击「添加章节」手动创建</p>
                      </>
                    ) : (
                      <p>请联系专业负责人在专业建设中设置课程目标后，才能使用AI生成功能</p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {chapters.map((chapter, index) => (
                    <div
                      key={chapter.id}
                      className="border border-warm-wood/10 rounded-xl overflow-hidden"
                    >
                      {/* 章节头部 */}
                      <div
                        className="flex items-center justify-between p-4 bg-white cursor-pointer hover:bg-warm-wood/5"
                        onClick={() => setEditingChapter(editingChapter === chapter.id ? null : chapter.id)}
                      >
                        <div className="flex items-center gap-3">
                          <GripVertical className="w-4 h-4 text-warm-wood/30" />
                          <div className="w-8 h-8 rounded-full bg-mint-green/10 flex items-center justify-center">
                            <span className="text-sm font-bold text-mint-green">
                              {index + 1}
                            </span>
                          </div>
                          <div>
                            <h4 className="font-medium text-warm-wood">{chapter.title}</h4>
                            {chapter.hours > 0 && (
                              <p className="text-xs text-warm-wood/40">{chapter.hours}学时</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {chapter.objectives && chapter.objectives.length > 0 && (
                            <Tag variant="success">
                              {chapter.objectives.length}个目标
                            </Tag>
                          )}
                          <ChevronDown className={`w-5 h-5 text-warm-wood/40 transition-transform ${
                            editingChapter === chapter.id ? 'rotate-180' : ''
                          }`} />
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteChapter(chapter.id);
                            }}
                            className="p-1 text-coral-red/60 hover:text-coral-red"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* 章节详情 */}
                      {editingChapter === chapter.id && (
                        <div className="border-t border-warm-wood/10 p-4 bg-warm-wood/5">
                          {/* 章节目标 */}
                          <div className="mb-4">
                            <div className="flex items-center justify-between mb-3">
                              <h5 className="text-sm font-medium text-warm-wood">章节学习目标</h5>
                              <Button variant="ghost" size="sm">
                                <Sparkles className="w-4 h-4 mr-1 text-morning-orange" />
                                AI生成目标
                              </Button>
                            </div>

                            {chapter.objectives && chapter.objectives.length > 0 ? (
                              <div className="space-y-2">
                                {chapter.objectives.map((obj, objIndex) => (
                                  <div
                                    key={obj.id}
                                    className="flex items-start gap-3 p-3 bg-white rounded-lg"
                                  >
                                    <div className="w-6 h-6 rounded-full bg-morning-orange/10 flex items-center justify-center flex-shrink-0">
                                      <span className="text-xs font-bold text-morning-orange">
                                        {objIndex + 1}
                                      </span>
                                    </div>
                                    <div className="flex-1">
                                      <p className="text-sm text-warm-wood">{obj.content}</p>
                                      {obj.supports && obj.supports.length > 0 && (
                                        <div className="mt-2 flex flex-wrap gap-1">
                                          {obj.supports.map((sup) => {
                                            const objIndex = objectives.findIndex(o => o.id === sup.courseObjectiveId);
                                            return (
                                              <Tag key={sup.id} variant={objIndex >= 0 ? "info" : "default"} className="text-xs">
                                                {objIndex >= 0 ? `目标${objIndex + 1}` : `目标ID:${sup.courseObjectiveId}`}
                                              </Tag>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-sm text-warm-wood/40 py-2">
                                暂无章节目标，点击"AI生成目标"自动生成
                              </p>
                            )}
                          </div>

                          {/* 关联课程目标 */}
                          <div>
                            <h5 className="text-sm font-medium text-warm-wood mb-3">
                              可关联的课程目标
                            </h5>
                            <div className="flex flex-wrap gap-2">
                              {objectives.map((obj, i) => (
                                <div
                                  key={obj.id}
                                  className="px-3 py-2 border border-warm-wood/10 rounded-lg text-sm text-warm-wood/60 hover:border-morning-orange/30 hover:text-warm-wood cursor-pointer"
                                >
                                  目标{i + 1}: {obj.content.substring(0, 20)}...
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        {/* 教学资源建设 Tab */}
        {activeTab === 'textbook' && (
          <div className="space-y-6">
            <Card className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-bold text-warm-wood flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-morning-orange" />
                  教学资源建设
                </h2>
                <Link href={`/teacher?createTextbook=1&courseId=${courseId}&courseName=${encodeURIComponent(course.name)}&majorId=${course.major_id}&majorName=${encodeURIComponent(course.major_name)}&semester=${course.semester}&chapterCount=${chapters.length}`}>
                  <Button variant="primary" size="sm">
                    <Plus className="w-4 h-4 mr-1" />
                    创建教学资源
                  </Button>
                </Link>
              </div>

              {textbooks.length === 0 ? (
                <div className="text-center py-12">
                  <BookOpen className="w-12 h-12 text-warm-wood/40 mx-auto mb-4" />
                  <p className="text-warm-wood/60">暂无教学资源</p>
                  <p className="text-warm-wood/40 text-sm mt-2">
                    点击上方按钮创建与本课程关联的教学资源
                  </p>
                  <Link href={`/teacher?createTextbook=1&courseId=${courseId}&courseName=${encodeURIComponent(course.name)}&majorId=${course.major_id}&majorName=${encodeURIComponent(course.major_name)}&semester=${course.semester}&chapterCount=${chapters.length}`}>
                    <Button variant="primary" className="mt-4">
                      开始创建
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {textbooks.map((textbook) => (
                    <Link
                      key={textbook.id}
                      href={`/teacher/editor/${textbook.id}`}
                    >
                      <Card variant="interactive" className="p-4">
                        <h4 className="font-medium text-warm-wood">{textbook.title}</h4>
                        <div className="flex items-center gap-2 mt-2">
                          <Tag variant={
                            textbook.status === 'published' ? 'success' :
                            textbook.status === 'draft' ? 'warning' : 'default'
                          }>
                            {textbook.status === 'published' ? '已发布' :
                             textbook.status === 'draft' ? '草稿' : '未知'}
                          </Tag>
                          <span className="text-xs text-warm-wood/40">
                            创建于 {new Date(textbook.created_at).toLocaleDateString()}
                          </span>
                        </div>
                      </Card>
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            {/* 帮助提示 */}
            <Card className="p-4 bg-sky-blue/10 border-sky-blue/20">
              <div className="flex items-start gap-3">
                <BookOpen className="w-5 h-5 text-sky-blue flex-shrink-0" />
                <div className="text-sm text-warm-wood/60">
                  <strong className="text-warm-wood">教学资源建设建议：</strong>
                  <ul className="mt-1 space-y-1">
                    <li>• 章节应与教学大纲章节对应</li>
                    <li>• 每个章节内容应支撑对应的章节学习目标</li>
                    <li>• 可使用AI助手快速生成章节内容</li>
                    <li>• 教学资源创建后将自动关联本课程</li>
                  </ul>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* 实训设计 Tab */}
        {activeTab === 'training' && (
          <div className="space-y-6">
            <Card className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-bold text-warm-wood flex items-center gap-2">
                  <FlaskConical className="w-5 h-5 text-morning-orange" />
                  实训设计
                </h2>
                <div className="flex gap-2">
                  <Link href={`/teacher/training/create?courseId=${courseId}`}>
                    <Button variant="outline" size="sm">
                      快速创建
                    </Button>
                  </Link>
                  <Link href={`/teacher/training/create-ai?courseId=${courseId}`}>
                    <Button variant="primary" size="sm">
                      <Sparkles className="w-4 h-4 mr-1" />
                      AI 引导创建
                    </Button>
                  </Link>
                </div>
              </div>

              {trainings.length === 0 ? (
                <div className="text-center py-12">
                  <FlaskConical className="w-12 h-12 text-warm-wood/40 mx-auto mb-4" />
                  <p className="text-warm-wood/60">暂无实训项目</p>
                  <p className="text-warm-wood/40 text-sm mt-2">
                    点击上方按钮创建实训场景
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {trainings.map((training) => (
                    <Link
                      key={training.id}
                      href={`/student/training/${training.id}`}
                    >
                      <Card variant="interactive" className="p-4">
                        <h4 className="font-medium text-warm-wood">{training.title}</h4>
                        <div className="flex items-center gap-2 mt-2">
                          <Tag variant={
                            training.status === 'active' ? 'success' :
                            training.status === 'draft' ? 'warning' : 'default'
                          }>
                            {training.status === 'active' ? '进行中' :
                             training.status === 'draft' ? '草稿' : '未知'}
                          </Tag>
                        </div>
                      </Card>
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            {/* 帮助提示 */}
            <Card className="p-4 bg-mint-green/10 border-mint-green/20">
              <div className="flex items-start gap-3">
                <FlaskConical className="w-5 h-5 text-mint-green flex-shrink-0" />
                <div className="text-sm text-warm-wood/60">
                  <strong className="text-warm-wood">实训设计建议：</strong>
                  <ul className="mt-1 space-y-1">
                    <li>• 实训场景应模拟真实工作情境</li>
                    <li>• 实训任务应能检验学生的学习成果</li>
                    <li>• 实训评估应与课程目标对应</li>
                  </ul>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* 教师团队 Tab */}
        {activeTab === 'teachers' && (
          <TeachersTab courseId={courseId} />
        )}
      </div>
    </div>
  );
}

// 教师团队组件
function TeachersTab({ courseId }: { courseId: string }) {
  const [teachers, setTeachers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchEmail, setSearchEmail] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);

  useEffect(() => {
    fetchTeachers();
  }, [courseId]);

  const fetchTeachers = async () => {
    setLoading(true);
    try {
      const response = await authFetch(`/api/courses/${courseId}/teachers`);
      const data = await response.json();
      setTeachers(data.data || []);
    } catch (err) {
      console.error('获取教师列表失败:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchUser = async () => {
    if (!searchEmail.trim()) return;
    setSearching(true);
    try {
      const response = await authFetch(`/api/users/search?keyword=${encodeURIComponent(searchEmail)}&role=teacher`);
      const data = await response.json();
      setSearchResults(data.data || []);
    } catch (err) {
      console.error('搜索用户失败:', err);
    } finally {
      setSearching(false);
    }
  };

  const handleAddTeacher = async (teacherId: string, role: 'main_teacher' | 'teacher' = 'teacher') => {
    try {
      const response = await authFetch(`/api/courses/${courseId}/teachers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teacherId, role }),
      });

      const data = await response.json();
      if (data.success) {
        fetchTeachers();
        setSearchEmail('');
        setSearchResults([]);
        setShowAddForm(false);
      } else {
        alert(data.error || '添加失败');
      }
    } catch (err) {
      console.error('添加教师失败:', err);
      alert('添加失败');
    }
  };

  const handleRemoveTeacher = async (teacherId: string) => {
    if (!confirm('确定移除该教师？')) return;
    try {
      const response = await authFetch(`/api/courses/${courseId}/teachers?teacherId=${teacherId}`, {
        method: 'DELETE',
      });
      const data = await response.json();
      if (data.success) {
        fetchTeachers();
      } else {
        alert(data.error || '移除失败');
      }
    } catch (err) {
      console.error('移除教师失败:', err);
    }
  };

  if (loading) {
    return (
      <div className="text-center py-12">
        <Loader2 className="w-8 h-8 text-morning-orange animate-spin mx-auto" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold text-warm-wood flex items-center gap-2">
            <Users className="w-5 h-5 text-morning-orange" />
            教师团队
          </h2>
          <Button onClick={() => setShowAddForm(!showAddForm)}>
            <UserPlus className="w-4 h-4 mr-1" />
            添加教师
          </Button>
        </div>

        {/* 添加教师表单 */}
        {showAddForm && (
          <div className="mb-6 p-4 bg-sky-blue/10 rounded-xl">
            <h3 className="font-bold text-warm-wood mb-3">搜索并添加教师</h3>
            <div className="flex gap-2 mb-3">
              <input
                type="text"
                className="flex-1 px-4 py-2 rounded-lg border border-warm-wood/20 focus:border-morning-orange outline-none"
                placeholder="输入教师姓名或邮箱搜索..."
                value={searchEmail}
                onChange={(e) => setSearchEmail(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSearchUser()}
              />
              <Button onClick={handleSearchUser} disabled={searching}>
                {searching ? '搜索中...' : '搜索'}
              </Button>
            </div>

            {/* 搜索结果 */}
            {searchResults.length > 0 && (
              <div className="space-y-2">
                {searchResults.map((user) => (
                  <div key={user.id} className="flex items-center justify-between p-3 bg-white rounded-lg">
                    <div>
                      <p className="font-medium text-warm-wood">{user.name || user.nickname}</p>
                      <p className="text-sm text-warm-wood/60">{user.email}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleAddTeacher(user.id, 'teacher')}
                      >
                        添加为教师
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handleAddTeacher(user.id, 'main_teacher')}
                      >
                        添加为主讲
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 教师列表 */}
        {teachers.length > 0 ? (
          <div className="space-y-3">
            {teachers.map((teacher) => (
              <div key={teacher.id} className="flex items-center justify-between p-4 bg-warm-wood/5 rounded-xl">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-morning-orange/10 rounded-full flex items-center justify-center">
                    <span className="text-morning-orange font-bold">
                      {teacher.teacher_name?.charAt(0) || 'T'}
                    </span>
                  </div>
                  <div>
                    <p className="font-medium text-warm-wood">{teacher.teacher_name}</p>
                    <p className="text-sm text-warm-wood/60">{teacher.teacher_email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Tag variant={teacher.role === 'main_teacher' ? 'warning' : 'default'}>
                    {teacher.role === 'main_teacher' ? '主讲教师' : '教师'}
                  </Tag>
                  <span className="text-xs text-warm-wood/40">
                    {teacher.assigned_at ? new Date(teacher.assigned_at).toLocaleDateString() : ''}
                  </span>
                  <button
                    onClick={() => handleRemoveTeacher(teacher.teacher_id)}
                    className="p-2 text-warm-wood/40 hover:text-coral-red transition-colors"
                    title="移除"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-12">
            <Users className="w-12 h-12 text-warm-wood/40 mx-auto mb-4" />
            <p className="text-warm-wood/60">暂无授权教师</p>
            <p className="text-warm-wood/40 text-sm mt-2">
              点击上方按钮添加课程教师
            </p>
          </div>
        )}
      </Card>

      {/* 说明 */}
      <Card className="p-4 bg-sky-blue/10 border-sky-blue/20">
        <div className="flex items-start gap-3">
          <Users className="w-5 h-5 text-sky-blue flex-shrink-0" />
          <div className="text-sm text-warm-wood/60">
            <strong className="text-warm-wood">教师权限说明：</strong>
            <ul className="mt-1 space-y-1">
              <li>• <strong>主讲教师</strong>：可以编辑课程内容、管理教材和实训</li>
              <li>• <strong>教师</strong>：可以查看课程内容、参与教学活动</li>
              <li>• 多位教师可以共同建设同一门课程</li>
            </ul>
          </div>
        </div>
      </Card>
    </div>
  );
}
