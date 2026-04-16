'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, 
  ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line
} from 'recharts';
import { 
  Users, TrendingUp, AlertTriangle, Award, Download,
  Search, ChevronDown, ChevronRight, Eye, Filter
} from 'lucide-react';

/**
 * 教师端统计分析页面
 * 展示班级学生能力概览、成绩分布、预警分析
 */

// 能力维度配置
const DIMENSION_CONFIG = [
  { id: 'practical_operation', name: '实践操作', shortName: '实践', color: '#FF8C42' },
  { id: 'innovation_design', name: '创新设计', shortName: '创新', color: '#3CB371' },
  { id: 'teamwork', name: '团队协作', shortName: '协作', color: '#87CEEB' },
  { id: 'project_management', name: '项目管理', shortName: '管理', color: '#9370DB' },
  { id: 'communication', name: '沟通表达', shortName: '沟通', color: '#FFB6C1' },
  { id: 'engineering_cognition', name: '工程认知', shortName: '认知', color: '#98D8C8' },
  { id: 'problem_solving', name: '问题解决', shortName: '解决', color: '#F7DC6F' },
  { id: 'engineering_ethics', name: '工程伦理', shortName: '伦理', color: '#BB8FCE' },
  { id: 'sustainability', name: '社会可持续', shortName: '可持续', color: '#82E0AA' },
  { id: 'lifelong_learning', name: '终身学习', shortName: '学习', color: '#F1948A' },
];

// 预警阈值配置
const WARNING_THRESHOLD = 60;
const ATTENTION_THRESHOLD = 70;

export default function TeacherAnalyticsPage() {
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedCourse, setSelectedCourse] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedStudent, setExpandedStudent] = useState<string | null>(null);

  // 班级数据
  const [classData, setClassData] = useState<any>({
    studentCount: 0,
    avgScore: 0,
    passRate: 0,
    excellentRate: 0,
  });

  // 学生列表
  const [students, setStudents] = useState<any[]>([]);

  // 维度数据
  const [dimensionAvg, setDimensionAvg] = useState<any[]>([]);

  // 活动类型分布
  const [activityDistribution, setActivityDistribution] = useState<any[]>([]);

  // 预警学生
  const [warningStudents, setWarningStudents] = useState<any[]>([]);

  useEffect(() => {
    loadData();
  }, [selectedCourse]);

  const loadData = async () => {
    setLoading(true);
    try {
      // 加载教师课程列表
      const coursesRes = await fetch('/api/teacher/courses');
      const coursesJson = await coursesRes.json();
      const courses = coursesJson.courses || [];
      
      if (courses.length > 0 && !selectedCourse) {
        setSelectedCourse(courses[0].id);
      }

      // 加载班级统计数据
      const statsRes = await fetch(`/api/teacher/analytics/class?courseId=${selectedCourse}`);
      const statsJson = await statsRes.json();
      
      if (statsJson.success) {
        setClassData(statsJson.classData || {
          studentCount: 0,
          avgScore: 0,
          passRate: 0,
          excellentRate: 0,
        });
        setDimensionAvg(statsJson.dimensionAvg || []);
        setActivityDistribution(statsJson.activityDistribution || []);
        setWarningStudents(statsJson.warningStudents || []);
        
        // 加载学生列表
        const studentsRes = await fetch(`/api/teacher/analytics/students?courseId=${selectedCourse}`);
        const studentsJson = await studentsRes.json();
        setStudents(studentsJson.students || []);
      }
    } catch (error) {
      console.error('加载数据失败', error);
    } finally {
      setLoading(false);
    }
  };

  // 筛选学生
  const filteredStudents = students.filter(s => 
    s.name?.includes(searchTerm) || s.id?.includes(searchTerm)
  );

  // 获取预警状态
  const getWarningStatus = (score: number) => {
    if (score < WARNING_THRESHOLD) return { level: 'danger', label: '需关注', color: 'text-red-500' };
    if (score < ATTENTION_THRESHOLD) return { level: 'warning', label: '待提升', color: 'text-yellow-500' };
    return { level: 'normal', label: '正常', color: 'text-green-500' };
  };

  // 渲染班级概览
  const renderClassOverview = () => (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Users className="w-4 h-4" />
            学生人数
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold">{classData.studentCount}</div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">班级平均分</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold text-primary">{classData.avgScore}</div>
          <Progress value={classData.avgScore} className="h-2 mt-2" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">及格率</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold text-green-500">{classData.passRate}%</div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">优秀率</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold text-orange-500">{classData.excellentRate}%</div>
        </CardContent>
      </Card>
    </div>
  );

  // 渲染能力维度柱状图
  const renderDimensionChart = () => (
    <Card>
      <CardHeader>
        <CardTitle>各维度班级平均分</CardTitle>
        <CardDescription>帮助识别班级整体薄弱环节</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="h-[350px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dimensionAvg} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis type="number" domain={[0, 100]} tick={{ fill: 'var(--foreground)' }} />
              <YAxis 
                dataKey="name" 
                type="category" 
                width={80}
                tick={{ fill: 'var(--foreground)', fontSize: 12 }}
              />
              <Tooltip 
                contentStyle={{ 
                  background: 'var(--card)', 
                  border: '1px solid var(--border)',
                  borderRadius: '8px'
                }}
              />
              <Bar 
                dataKey="avgScore" 
                name="平均分" 
                radius={[0, 4, 4, 0]}
              >
                {dimensionAvg.map((entry, index) => (
                  <Cell 
                    key={`cell-${index}`} 
                    fill={entry.avgScore >= ATTENTION_THRESHOLD ? '#3CB371' : 
                          entry.avgScore >= WARNING_THRESHOLD ? '#F7DC6F' : '#FF6B6B'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );

  // 渲染活动类型分布
  const renderActivityDistribution = () => {
    const COLORS = ['#FF8C42', '#3CB371', '#87CEEB', '#9370DB', '#FFB6C1', '#F7DC6F'];
    
    return (
      <Card>
        <CardHeader>
          <CardTitle>活动类型成绩分布</CardTitle>
          <CardDescription>各类型活动的平均成绩</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={activityDistribution}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={2}
                    dataKey="count"
                    nameKey="typeName"
                    label={({ typeName, percent }) => `${typeName} ${(percent * 100).toFixed(0)}%`}
                  >
                    {activityDistribution.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            
            <div className="space-y-4">
              {activityDistribution.map((item, index) => (
                <div key={item.type} className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div 
                      className="w-4 h-4 rounded" 
                      style={{ backgroundColor: COLORS[index % COLORS.length] }}
                    />
                    <span className="font-medium">{item.typeName}</span>
                    <Badge variant="outline">{item.count} 次</Badge>
                  </div>
                  <div className="text-right">
                    <div className="font-bold">{item.avgScore} 分</div>
                    <div className="text-xs text-muted-foreground">
                      {item.maxScore} / {item.maxScore}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  // 渲染预警学生
  const renderWarningStudents = () => (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-orange-600">
          <AlertTriangle className="w-5 h-5" />
          需要关注的学生
        </CardTitle>
        <CardDescription>综合能力得分低于70分的学生</CardDescription>
      </CardHeader>
      <CardContent>
        {warningStudents.length > 0 ? (
          <div className="space-y-3">
            {warningStudents.map((student) => (
              <div 
                key={student.id}
                className="flex items-center justify-between p-4 rounded-lg bg-orange-50 border border-orange-200"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-orange-200 flex items-center justify-center font-bold">
                    {student.name?.charAt(0) || 'S'}
                  </div>
                  <div>
                    <div className="font-medium">{student.name}</div>
                    <div className="text-sm text-muted-foreground">
                      能力等级: {student.gradeLevel}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-bold text-orange-600">
                    {student.overallScore}
                  </div>
                  <Badge variant="destructive">需关注</Badge>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8 text-green-600">
            <Award className="w-12 h-12 mx-auto mb-2" />
            <p>所有学生表现良好，暂无预警</p>
          </div>
        )}
      </CardContent>
    </Card>
  );

  // 渲染学生列表
  const renderStudentList = () => (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>学生能力列表</CardTitle>
            <CardDescription>查看每个学生的详细能力数据</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="搜索学生..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 w-[200px]"
              />
            </div>
            <Button variant="outline" size="sm">
              <Download className="w-4 h-4 mr-2" />
              导出
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {filteredStudents.map((student) => (
            <div key={student.id} className="border rounded-lg">
              <div 
                className="flex items-center justify-between p-4 cursor-pointer hover:bg-muted/50 transition-colors"
                onClick={() => setExpandedStudent(
                  expandedStudent === student.id ? null : student.id
                )}
              >
                <div className="flex items-center gap-4">
                  {expandedStudent === student.id ? (
                    <ChevronDown className="w-5 h-5" />
                  ) : (
                    <ChevronRight className="w-5 h-5" />
                  )}
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center font-bold">
                    {student.name?.charAt(0) || 'S'}
                  </div>
                  <div>
                    <div className="font-medium">{student.name}</div>
                    <div className="text-sm text-muted-foreground">
                      {student.activityCount} 次学习记录
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center gap-6">
                  <div className="text-center">
                    <div className="text-xl font-bold">{student.overallScore}</div>
                    <div className="text-xs text-muted-foreground">综合得分</div>
                  </div>
                  <Badge 
                    variant={student.gradeLevel === 'A' ? 'default' : 
                             student.gradeLevel === 'B' ? 'secondary' : 
                             student.gradeLevel === 'C' ? 'outline' : 'destructive'}
                  >
                    {student.gradeLevel} 级
                  </Badge>
                  <Button variant="ghost" size="sm">
                    <Eye className="w-4 h-4 mr-1" />
                    查看详情
                  </Button>
                </div>
              </div>
              
              {expandedStudent === student.id && (
                <div className="px-4 pb-4 border-t pt-4">
                  <div className="grid grid-cols-5 gap-4 mb-4">
                    {Object.entries(student.capabilityScores || {}).slice(0, 5).map(([key, value]) => {
                      const config = DIMENSION_CONFIG.find(d => d.id === key);
                      const status = getWarningStatus(value as number);
                      return (
                        <div key={key} className="text-center">
                          <div className={`text-lg font-bold ${status.color}`}>
                            {value}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {config?.shortName || key}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <Progress 
                    value={student.overallScore} 
                    className="h-2"
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );

  if (loading) {
    return (
      <div className="container mx-auto py-8 px-4">
        <Skeleton className="h-8 w-64 mb-6" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
        <Skeleton className="h-[400px]" />
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4">
      {/* 页面标题 */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">学生能力分析</h1>
          <p className="text-muted-foreground mt-1">
            了解班级学生能力分布，识别需要关注的学生
          </p>
        </div>
        
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-muted-foreground" />
          <select 
            className="p-2 border rounded-md bg-background"
            value={selectedCourse}
            onChange={(e) => setSelectedCourse(e.target.value)}
          >
            <option value="">全部课程</option>
            <option value="course-1">课程1</option>
            <option value="course-2">课程2</option>
          </select>
        </div>
      </div>

      {/* 班级概览 */}
      {renderClassOverview()}

      {/* 标签页 */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-6">
        <TabsList>
          <TabsTrigger value="overview">班级概览</TabsTrigger>
          <TabsTrigger value="dimension">维度分析</TabsTrigger>
          <TabsTrigger value="students">学生列表</TabsTrigger>
          <TabsTrigger value="warning">预警管理</TabsTrigger>
        </TabsList>

        {/* 班级概览 */}
        <TabsContent value="overview" className="space-y-6 mt-6">
          {renderDimensionChart()}
          {renderActivityDistribution()}
        </TabsContent>

        {/* 维度分析 */}
        <TabsContent value="dimension" className="mt-6">
          {renderDimensionChart()}
          
          <Card className="mt-6">
            <CardHeader>
              <CardTitle>维度详细数据</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                {dimensionAvg.map((dim) => {
                  const config = DIMENSION_CONFIG.find(d => d.id === dim.id);
                  const status = getWarningStatus(dim.avgScore);
                  
                  return (
                    <div key={dim.id} className="p-4 border rounded-lg">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium">{dim.name}</span>
                        <Badge variant={status.level === 'danger' ? 'destructive' : 
                                        status.level === 'warning' ? 'secondary' : 'default'}>
                          {dim.rank}名
                        </Badge>
                      </div>
                      <div className={`text-2xl font-bold ${status.color}`}>
                        {dim.avgScore}
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        班级排名 {dim.rank}/{dimensionAvg.length}
                      </div>
                      <Progress value={dim.avgScore} className="h-1 mt-2" />
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 学生列表 */}
        <TabsContent value="students" className="mt-6">
          {renderStudentList()}
        </TabsContent>

        {/* 预警管理 */}
        <TabsContent value="warning" className="mt-6">
          {renderWarningStudents()}
        </TabsContent>
      </Tabs>
    </div>
  );
}
