'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  ArrowLeft, 
  TrendingUp, 
  Target, 
  AlertTriangle, 
  CheckCircle, 
  BookOpen, 
  GraduationCap,
  BarChart3,
  PieChart
} from 'lucide-react';

// OBE 10维毕业要求
const OBE_DIMENSIONS = [
  { code: 'GR-1', name: '工程知识', icon: '📚' },
  { code: 'GR-2', name: '问题分析', icon: '🔍' },
  { code: 'GR-3', name: '设计/开发', icon: '🎨' },
  { code: 'GR-4', name: '研究能力', icon: '🔬' },
  { code: 'GR-5', name: '现代工具', icon: '🛠️' },
  { code: 'GR-6', name: '工程与社会', icon: '🏗️' },
  { code: 'GR-7', name: '环境可持续', icon: '🌱' },
  { code: 'GR-8', name: '职业规范', icon: '⚖️' },
  { code: 'GR-9', name: '团队协作', icon: '👥' },
  { code: 'GR-10', name: '沟通学习', icon: '💬' },
];

// 模块类型映射
const MODULE_CONFIG = {
  classroom: { name: '课堂互动', weight: 25, color: '#FF8C42', icon: '👨‍🏫' },
  homework: { name: '作业', weight: 15, color: '#3CB371', icon: '📝' },
  quiz: { name: '测验', weight: 20, color: '#87CEEB', icon: '📋' },
  exam: { name: '期末考试', weight: 25, color: '#9370DB', icon: '📖' },
  training: { name: '实训', weight: 15, color: '#FF6B6B', icon: '🔧' },
};

interface Score {
  id: string;
  course_id: string;
  module_type: string;
  module_name: string;
  score: number;
  max_score: number;
  grade_level: string;
}

interface Achievement {
  dimension: string;
  name: string;
  value: number;
  grade: string;
}

interface GradeData {
  scores: Score[];
  courses: Record<string, any>;
  totalScore: {
    total: number;
    breakdown: Record<string, number>;
    grade_level: string;
  };
  achievementData: Achievement[];
}

export default function StudentGradesPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [gradeData, setGradeData] = useState<GradeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [semester, setSemester] = useState('2024-2');

  useEffect(() => {
    fetchGradeData();
  }, [semester]);

  const fetchGradeData = async () => {
    setLoading(true);
    setError(null);
    
    try {
      // 获取成绩数据
      const scoresRes = await fetch(`/api/grades?semester=${semester}&include_achievement=true`);
      const scoresData = await scoresRes.json();
      
      // 获取OBE达成度数据
      const achievementRes = await fetch(`/api/grades/achievement?type=graduate&semester=${semester}`);
      const achievementData = await achievementRes.json();

      if (scoresData.success && scoresData.data) {
        setGradeData({
          ...scoresData.data,
          achievementData: achievementData.data?.graduateAchievement?.radarData || [],
        });
      } else {
        setError(scoresData.error || '获取成绩失败');
      }
    } catch (err) {
      setError('网络错误，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const getGradeColor = (grade: string) => {
    switch (grade) {
      case 'A': return 'text-green-600 bg-green-50';
      case 'B': return 'text-blue-600 bg-blue-50';
      case 'C': return 'text-yellow-600 bg-yellow-50';
      case 'D': return 'text-orange-600 bg-orange-50';
      case 'F': return 'text-red-600 bg-red-50';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  const getProgressColor = (value: number) => {
    if (value >= 85) return 'bg-green-500';
    if (value >= 70) return 'bg-blue-500';
    if (value >= 60) return 'bg-yellow-500';
    return 'bg-red-500';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#FDF8F0] to-[#F5EDE0] flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#FF8C42] mx-auto mb-4"></div>
          <p className="text-[#8B6914]">加载中...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#FDF8F0] to-[#F5EDE0] flex items-center justify-center">
        <Card className="max-w-md w-full mx-4">
          <CardContent className="pt-6 text-center">
            <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-4" />
            <p className="text-red-600 mb-4">{error}</p>
            <Button onClick={fetchGradeData}>重试</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { totalScore, scores, achievementData, courses } = gradeData || {
    totalScore: { total: 0, breakdown: {}, grade_level: '-' },
    scores: [],
    achievementData: [],
    courses: {},
  };

  // 按课程分组成绩
  const scoresByCourse = scores.reduce((acc, score) => {
    if (!acc[score.course_id]) {
      acc[score.course_id] = [];
    }
    acc[score.course_id].push(score);
    return acc;
  }, {} as Record<string, Score[]>);

  // 找出薄弱维度
  const weakDimensions = achievementData.filter(d => d.value < 70);
  const strongDimensions = achievementData.filter(d => d.value >= 85);

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FDF8F0] to-[#F5EDE0]">
      {/* 顶部导航 */}
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-[#E8DCC8]">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center gap-4">
          <Button 
            variant="ghost" 
            size="icon"
            onClick={() => router.push('/student')}
            className="hover:bg-[#FDF8F0]"
          >
            <ArrowLeft className="w-5 h-5 text-[#8B6914]" />
          </Button>
          <div>
            <h1 className="text-xl font-bold text-[#8B6914]">我的成绩</h1>
            <p className="text-sm text-[#8B6914]/60">OBE学习成果报告</p>
          </div>
          <div className="ml-auto">
            <select 
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#E8DCC8] bg-white text-[#8B6914] text-sm"
            >
              <option value="2024-2">2024-2025学年 第二学期</option>
              <option value="2024-1">2024-2025学年 第一学期</option>
              <option value="2023-2">2023-2024学年 第二学期</option>
              <option value="2023-1">2023-2024学年 第一学期</option>
            </select>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {/* 总评成绩概览 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* 总评分 */}
          <Card className="md:col-span-1 border-[#E8DCC8] bg-gradient-to-br from-[#FF8C42]/10 to-[#FF8C42]/5">
            <CardHeader className="pb-2">
              <CardTitle className="text-[#8B6914] flex items-center gap-2">
                <GraduationCap className="w-5 h-5" />
                总评成绩
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-center py-4">
                <div className="text-6xl font-bold text-[#FF8C42] mb-2">
                  {totalScore.total || '--'}
                </div>
                <Badge className={`${getGradeColor(totalScore.grade_level)} text-lg px-4 py-1`}>
                  {totalScore.grade_level || '-'}
                </Badge>
              </div>
              <div className="mt-4 space-y-2">
                {Object.entries(MODULE_CONFIG).map(([key, config]) => (
                  <div key={key} className="flex items-center justify-between text-sm">
                    <span className="text-[#8B6914]/70">
                      {config.icon} {config.name} ({config.weight}%)
                    </span>
                    <span className="font-semibold text-[#8B6914]">
                      {totalScore.breakdown?.[key] || 0}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* OBE雷达图 */}
          <Card className="md:col-span-2 border-[#E8DCC8]">
            <CardHeader className="pb-2">
              <CardTitle className="text-[#8B6914] flex items-center gap-2">
                <Target className="w-5 h-5" />
                OBE十维达成度
              </CardTitle>
              <CardDescription>毕业要求达成情况</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {achievementData.map((item) => (
                  <div 
                    key={item.dimension}
                    className="bg-[#FDF8F0] rounded-lg p-3 text-center"
                  >
                    <div className="text-2xl mb-1">
                      {OBE_DIMENSIONS.find(d => d.code === item.dimension)?.icon}
                    </div>
                    <div className="text-xs text-[#8B6914]/60 mb-1">
                      {item.name}
                    </div>
                    <div className="text-xl font-bold text-[#8B6914]">
                      {item.value}
                    </div>
                    <Progress 
                      value={item.value} 
                      className="h-1.5 mt-1"
                      indicatorClassName={getProgressColor(item.value)}
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 薄弱点和强项 */}
        {(weakDimensions.length > 0 || strongDimensions.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 薄弱维度 */}
            {weakDimensions.length > 0 && (
              <Card className="border-[#E8DCC8] bg-gradient-to-br from-red-50/50 to-[#FDF8F0]">
                <CardHeader className="pb-2">
                  <CardTitle className="text-red-600 flex items-center gap-2 text-lg">
                    <AlertTriangle className="w-5 h-5" />
                    薄弱维度预警
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {weakDimensions.map((dim) => (
                      <div 
                        key={dim.dimension}
                        className="flex items-center justify-between p-3 bg-white rounded-lg border border-red-100"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-2xl">
                            {OBE_DIMENSIONS.find(d => d.code === dim.dimension)?.icon}
                          </span>
                          <div>
                            <div className="font-medium text-[#8B6914]">{dim.name}</div>
                            <div className="text-xs text-[#8B6914]/60">{dim.dimension}</div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xl font-bold text-red-500">{dim.value}</div>
                          <div className="text-xs text-red-400">需提升</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 强项 */}
            {strongDimensions.length > 0 && (
              <Card className="border-[#E8DCC8] bg-gradient-to-br from-green-50/50 to-[#FDF8F0]">
                <CardHeader className="pb-2">
                  <CardTitle className="text-green-600 flex items-center gap-2 text-lg">
                    <CheckCircle className="w-5 h-5" />
                    强项维度
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {strongDimensions.map((dim) => (
                      <div 
                        key={dim.dimension}
                        className="flex items-center justify-between p-3 bg-white rounded-lg border border-green-100"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-2xl">
                            {OBE_DIMENSIONS.find(d => d.code === dim.dimension)?.icon}
                          </span>
                          <div>
                            <div className="font-medium text-[#8B6914]">{dim.name}</div>
                            <div className="text-xs text-[#8B6914]/60">{dim.dimension}</div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xl font-bold text-green-600">{dim.value}</div>
                          <div className="text-xs text-green-500">优秀</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {/* 课程成绩明细 */}
        <Card className="border-[#E8DCC8]">
          <CardHeader>
            <CardTitle className="text-[#8B6914] flex items-center gap-2">
              <BookOpen className="w-5 h-5" />
              课程成绩明细
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="list" className="w-full">
              <TabsList className="mb-4">
                <TabsTrigger value="list">列表视图</TabsTrigger>
                <TabsTrigger value="weight">权重分布</TabsTrigger>
              </TabsList>

              <TabsContent value="list">
                <div className="space-y-4">
                  {Object.entries(scoresByCourse).map(([courseId, courseScores]) => (
                    <div 
                      key={courseId}
                      className="bg-[#FDF8F0] rounded-lg p-4 border border-[#E8DCC8]"
                    >
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="font-semibold text-[#8B6914]">
                          {courses[courseId]?.name || '未知课程'}
                        </h3>
                        <Badge className={getGradeColor(
                          Math.round(
                            courseScores.reduce((sum, s) => sum + s.score, 0) / courseScores.length / 100 * 25 +
                            courseScores.reduce((sum, s) => sum + s.score, 0) / courseScores.length
                          ) >= 90 ? 'A' : 
                          Math.round(courseScores.reduce((sum, s) => sum + s.score, 0) / courseScores.length) >= 80 ? 'B' :
                          Math.round(courseScores.reduce((sum, s) => sum + s.score, 0) / courseScores.length) >= 70 ? 'C' :
                          Math.round(courseScores.reduce((sum, s) => sum + s.score, 0) / courseScores.length) >= 60 ? 'D' : 'F'
                        )}>
                          {Math.round(courseScores.reduce((sum, s) => sum + s.score, 0) / courseScores.length)}
                        </Badge>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {courseScores.map((score) => (
                          <div 
                            key={score.id}
                            className="bg-white rounded-lg p-3 text-center"
                          >
                            <div className="text-sm text-[#8B6914]/60 mb-1">
                              {MODULE_CONFIG[score.module_type as keyof typeof MODULE_CONFIG]?.name || score.module_type}
                            </div>
                            <div className="text-2xl font-bold text-[#FF8C42]">
                              {score.score}
                            </div>
                            <Badge 
                              className={`mt-1 text-xs ${getGradeColor(score.grade_level)}`}
                            >
                              {score.grade_level}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  
                  {Object.keys(scoresByCourse).length === 0 && (
                    <div className="text-center py-8 text-[#8B6914]/60">
                      <BookOpen className="w-12 h-12 mx-auto mb-2 opacity-50" />
                      <p>暂无成绩数据</p>
                    </div>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="weight">
                <div className="space-y-4">
                  {Object.entries(MODULE_CONFIG).map(([key, config]) => {
                    const moduleScores = scores.filter(s => s.module_type === key);
                    const avgScore = moduleScores.length > 0 
                      ? Math.round(moduleScores.reduce((sum, s) => sum + s.score, 0) / moduleScores.length)
                      : 0;
                    
                    return (
                      <div key={key} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-xl">{config.icon}</span>
                            <span className="font-medium text-[#8B6914]">{config.name}</span>
                            <Badge variant="outline" className="text-[#8B6914]/60">
                              权重 {config.weight}%
                            </Badge>
                          </div>
                          <span className="text-2xl font-bold text-[#FF8C42]">{avgScore}</span>
                        </div>
                        <Progress 
                          value={avgScore} 
                          className="h-3"
                          indicatorClassName={getProgressColor(avgScore)}
                        />
                      </div>
                    );
                  })}
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
