'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  ArrowLeft, 
  Users, 
  BookOpen, 
  BarChart3,
  Plus,
  Save,
  Calculator,
  AlertTriangle,
  CheckCircle,
  Search,
  Download
} from 'lucide-react';

// 模块配置
const MODULE_CONFIG = {
  classroom: { name: '课堂互动', weight: 25, color: '#FF8C42' },
  homework: { name: '作业', weight: 15, color: '#3CB371' },
  quiz: { name: '测验', weight: 20, color: '#87CEEB' },
  exam: { name: '期末考试', weight: 25, color: '#9370DB' },
  training: { name: '实训', weight: 15, color: '#FF6B6B' },
};

interface StudentScore {
  student_id: string;
  student_name: string;
  scores: Record<string, number>;
  total: number;
  grade_level: string;
}

interface CourseGrade {
  course_id: string;
  course_name: string;
  students: StudentScore[];
  stats: {
    avg: number;
    pass_rate: number;
    distribution: Record<string, number>;
  };
}

export default function TeacherGradesPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState<CourseGrade[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<string | null>(null);
  const [semester, setSemester] = useState('2024-2');
  const [saving, setSaving] = useState(false);
  const [editScores, setEditScores] = useState<Record<string, Record<string, number>>>({});

  useEffect(() => {
    fetchTeacherCourses();
  }, [semester]);

  const fetchTeacherCourses = async () => {
    setLoading(true);
    try {
      // 获取教师所教课程
      const res = await fetch(`/api/teacher/courses?semester=${semester}`);
      const data = await res.json();
      
      if (data.success && data.data) {
        // 获取每个课程的成绩
        const coursesWithGrades = await Promise.all(
          (data.data.courses || []).map(async (course: any) => {
            const gradesRes = await fetch(`/api/teacher/grades?course_id=${course.id}&semester=${semester}`);
            const gradesData = await gradesRes.json();
            return {
              course_id: course.id,
              course_name: course.name,
              students: gradesData.data?.students || [],
              stats: gradesData.data?.stats || { avg: 0, pass_rate: 0, distribution: {} },
            };
          })
        );
        setCourses(coursesWithGrades);
        if (coursesWithGrades.length > 0 && !selectedCourse) {
          setSelectedCourse(coursesWithGrades[0].course_id);
        }
      }
    } catch (err) {
      console.error('获取课程失败:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleScoreChange = (studentId: string, moduleType: string, value: string) => {
    const numValue = parseFloat(value) || 0;
    setEditScores(prev => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        [moduleType]: Math.min(100, Math.max(0, numValue)),
      },
    }));
  };

  const saveScores = async () => {
    setSaving(true);
    try {
      const selectedCourseData = courses.find(c => c.course_id === selectedCourse);
      if (!selectedCourseData) return;

      const scoresToSave: any[] = [];
      Object.entries(editScores).forEach(([studentId, modules]) => {
        Object.entries(modules).forEach(([moduleType, score]) => {
          if (score !== undefined) {
            scoresToSave.push({
              student_id: studentId,
              course_id: selectedCourse,
              module_type: moduleType,
              score,
            });
          }
        });
      });

      const res = await fetch('/api/grades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scores: scoresToSave }),
      });

      const result = await res.json();
      if (result.success) {
        alert('成绩保存成功！');
        setEditScores({});
        fetchTeacherCourses();
      } else {
        alert('保存失败: ' + result.error);
      }
    } catch (err) {
      alert('保存失败');
    } finally {
      setSaving(false);
    }
  };

  const calculateTotal = (studentScores: Record<string, number>) => {
    let total = 0;
    Object.entries(MODULE_CONFIG).forEach(([key, config]) => {
      if (studentScores[key] !== undefined) {
        total += (studentScores[key] / 100) * config.weight;
      }
    });
    return Math.round(total * 100) / 100;
  };

  const getGradeLevel = (score: number) => {
    if (score >= 90) return 'A';
    if (score >= 80) return 'B';
    if (score >= 70) return 'C';
    if (score >= 60) return 'D';
    return 'F';
  };

  const selectedCourseData = courses.find(c => c.course_id === selectedCourse);

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FDF8F0] to-[#F5EDE0]">
      {/* 顶部导航 */}
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-[#E8DCC8]">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center gap-4">
          <Button 
            variant="ghost" 
            size="icon"
            onClick={() => router.push('/teacher')}
            className="hover:bg-[#FDF8F0]"
          >
            <ArrowLeft className="w-5 h-5 text-[#8B6914]" />
          </Button>
          <div>
            <h1 className="text-xl font-bold text-[#8B6914]">成绩管理</h1>
            <p className="text-sm text-[#8B6914]/60">录入学生成绩 / 查看达成度</p>
          </div>
          <div className="ml-auto flex items-center gap-4">
            <select 
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#E8DCC8] bg-white text-[#8B6914] text-sm"
            >
              <option value="2024-2">2024-2025学年 第二学期</option>
              <option value="2024-1">2024-2025学年 第一学期</option>
            </select>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        <Tabs defaultValue="grade-entry" className="space-y-6">
          <TabsList className="bg-white border border-[#E8DCC8]">
            <TabsTrigger value="grade-entry" className="data-[state=active]:bg-[#FF8C42] data-[state=active]:text-white">
              <BookOpen className="w-4 h-4 mr-2" />
              成绩录入
            </TabsTrigger>
            <TabsTrigger value="analysis" className="data-[state=active]:bg-[#FF8C42] data-[state=active]:text-white">
              <BarChart3 className="w-4 h-4 mr-2" />
              达成度分析
            </TabsTrigger>
            <TabsTrigger value="class-overview" className="data-[state=active]:bg-[#FF8C42] data-[state=active]:text-white">
              <Users className="w-4 h-4 mr-2" />
              班级概览
            </TabsTrigger>
          </TabsList>

          {/* 成绩录入 */}
          <TabsContent value="grade-entry">
            <Card className="border-[#E8DCC8]">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-[#8B6914]">录入学生成绩</CardTitle>
                    <CardDescription>选择课程后录入各模块成绩</CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <select 
                      value={selectedCourse || ''}
                      onChange={(e) => setSelectedCourse(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-[#E8DCC8] bg-white text-[#8B6914]"
                    >
                      <option value="">选择课程</option>
                      {courses.map(course => (
                        <option key={course.course_id} value={course.course_id}>
                          {course.course_name}
                        </option>
                      ))}
                    </select>
                    <Button 
                      onClick={saveScores}
                      disabled={saving || Object.keys(editScores).length === 0}
                      className="bg-[#FF8C42] hover:bg-[#FF8C42]/90 text-white"
                    >
                      <Save className="w-4 h-4 mr-2" />
                      {saving ? '保存中...' : '保存成绩'}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {selectedCourseData ? (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-[#E8DCC8]">
                          <th className="text-left py-3 px-4 font-medium text-[#8B6914]">学生</th>
                          {Object.entries(MODULE_CONFIG).map(([key, config]) => (
                            <th key={key} className="text-center py-3 px-2 font-medium text-[#8B6914]">
                              <div>{config.name}</div>
                              <div className="text-xs font-normal opacity-60">({config.weight}%)</div>
                            </th>
                          ))}
                          <th className="text-center py-3 px-4 font-medium text-[#8B6914]">总评</th>
                          <th className="text-center py-3 px-4 font-medium text-[#8B6914]">等级</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedCourseData.students.map((student) => {
                          const studentEdit = editScores[student.student_id] || {};
                          const studentScores = { ...student.scores, ...studentEdit };
                          const total = calculateTotal(studentScores);
                          
                          return (
                            <tr key={student.student_id} className="border-b border-[#E8DCC8]/50 hover:bg-[#FDF8F0]/50">
                              <td className="py-3 px-4 font-medium text-[#8B6914]">
                                {student.student_name}
                              </td>
                              {Object.entries(MODULE_CONFIG).map(([key, config]) => (
                                <td key={key} className="py-2 px-2">
                                  <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    value={studentEdit[key] ?? student.scores[key] ?? ''}
                                    onChange={(e) => handleScoreChange(student.student_id, key, e.target.value)}
                                    className="w-full text-center px-2 py-1.5 rounded border border-[#E8DCC8] focus:border-[#FF8C42] focus:ring-1 focus:ring-[#FF8C42]"
                                    placeholder="--"
                                  />
                                </td>
                              ))}
                              <td className="py-3 px-4 text-center">
                                <span className="text-xl font-bold text-[#FF8C42]">
                                  {total || '--'}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-center">
                                <Badge className={
                                  total >= 90 ? 'bg-green-100 text-green-700' :
                                  total >= 80 ? 'bg-blue-100 text-blue-700' :
                                  total >= 70 ? 'bg-yellow-100 text-yellow-700' :
                                  total >= 60 ? 'bg-orange-100 text-orange-700' :
                                  'bg-red-100 text-red-700'
                                }>
                                  {getGradeLevel(total)}
                                </Badge>
                              </td>
                            </tr>
                          );
                        })}
                        {selectedCourseData.students.length === 0 && (
                          <tr>
                            <td colSpan={8} className="py-8 text-center text-[#8B6914]/60">
                              暂无学生数据
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-12 text-[#8B6914]/60">
                    <BookOpen className="w-12 h-12 mx-auto mb-2 opacity-50" />
                    <p>请选择一门课程开始录入成绩</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* 达成度分析 */}
          <TabsContent value="analysis">
            <Card className="border-[#E8DCC8]">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-[#8B6914]">课程目标达成度分析</CardTitle>
                    <CardDescription>查看学生对课程目标的达成情况</CardDescription>
                  </div>
                  <Button className="bg-[#FF8C42] hover:bg-[#FF8C42]/90 text-white">
                    <Calculator className="w-4 h-4 mr-2" />
                    重新计算达成度
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  <div className="bg-[#FDF8F0] rounded-lg p-4 text-center">
                    <div className="text-3xl font-bold text-[#FF8C42]">
                      {selectedCourseData?.stats.avg || 0}
                    </div>
                    <div className="text-sm text-[#8B6914]/60">班级平均分</div>
                  </div>
                  <div className="bg-[#FDF8F0] rounded-lg p-4 text-center">
                    <div className="text-3xl font-bold text-green-600">
                      {selectedCourseData?.stats.pass_rate || 0}%
                    </div>
                    <div className="text-sm text-[#8B6914]/60">及格率</div>
                  </div>
                  <div className="bg-[#FDF8F0] rounded-lg p-4 text-center">
                    <div className="text-3xl font-bold text-blue-600">
                      {selectedCourseData?.students.length || 0}
                    </div>
                    <div className="text-sm text-[#8B6914]/60">学生人数</div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h4 className="font-medium text-[#8B6914]">各模块成绩分布</h4>
                  {Object.entries(MODULE_CONFIG).map(([key, config]) => {
                    const moduleScores = selectedCourseData?.students
                      .map(s => s.scores[key])
                      .filter(s => s !== undefined) || [];
                    const avg = moduleScores.length > 0 
                      ? Math.round(moduleScores.reduce((a, b) => a + b, 0) / moduleScores.length)
                      : 0;
                    
                    return (
                      <div key={key} className="space-y-1">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-[#8B6914]">{config.name}</span>
                          <span className="font-medium text-[#8B6914]">平均: {avg}</span>
                        </div>
                        <Progress 
                          value={avg} 
                          className="h-2"
                          indicatorStyle={{ backgroundColor: config.color }}
                        />
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* 班级概览 */}
          <TabsContent value="class-overview">
            <Card className="border-[#E8DCC8]">
              <CardHeader>
                <CardTitle className="text-[#8B6914]">班级成绩概览</CardTitle>
                <CardDescription>查看所教班级的整体成绩情况</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {courses.map((course) => (
                    <div 
                      key={course.course_id}
                      className="bg-[#FDF8F0] rounded-lg p-4 border border-[#E8DCC8] cursor-pointer hover:border-[#FF8C42] transition-colors"
                      onClick={() => setSelectedCourse(course.course_id)}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="font-medium text-[#8B6914]">{course.course_name}</h4>
                        <Badge className="bg-[#FF8C42]/10 text-[#FF8C42]">
                          {course.students.length}人
                        </Badge>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="flex-1">
                          <div className="text-xs text-[#8B6914]/60 mb-1">班级均分</div>
                          <div className="text-xl font-bold text-[#FF8C42]">
                            {course.stats.avg || '--'}
                          </div>
                        </div>
                        <div className="flex-1">
                          <div className="text-xs text-[#8B6914]/60 mb-1">及格率</div>
                          <div className="text-xl font-bold text-green-600">
                            {course.stats.pass_rate || 0}%
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                  
                  {courses.length === 0 && (
                    <div className="col-span-full text-center py-12 text-[#8B6914]/60">
                      <Users className="w-12 h-12 mx-auto mb-2 opacity-50" />
                      <p>暂无授课班级</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
