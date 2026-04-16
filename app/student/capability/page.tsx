'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, 
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, 
  Tooltip, Legend, BarChart, Bar, Cell
} from 'recharts';
import { TrendingUp, TrendingDown, Minus, BookOpen, Award, Target, Clock, Star } from 'lucide-react';

/**
 * 能力追踪页面
 * 展示学生能力雷达图、趋势变化、学习过程记录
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

// 等级名称
const LEVEL_NAMES = ['', '入门', '基础', '熟练', '精通', '专家'];

// 趋势图标
const TrendIcon = ({ trend }: { trend: string }) => {
  if (trend === 'improving') return <TrendingUp className="w-4 h-4 text-green-500" />;
  if (trend === 'declining') return <TrendingDown className="w-4 h-4 text-red-500" />;
  return <Minus className="w-4 h-4 text-gray-400" />;
};

export default function CapabilityTrackingPage() {
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [semester, setSemester] = useState('');
  
  // 能力数据
  const [radarData, setRadarData] = useState<any[]>([]);
  const [overallScore, setOverallScore] = useState(0);
  const [gradeLevel, setGradeLevel] = useState('D');
  const [strengths, setStrengths] = useState<string[]>([]);
  const [weaknesses, setWeaknesses] = useState<string[]>([]);
  const [analysisSummary, setAnalysisSummary] = useState('');
  
  // 趋势数据
  const [trendData, setTrendData] = useState<any[]>([]);
  
  // 过程记录
  const [processData, setProcessData] = useState<any[]>([]);

  // 加载数据
  useEffect(() => {
    loadData();
  }, [semester]);

  const loadData = async () => {
    setLoading(true);
    try {
      // 并行加载所有数据
      const [radarRes, trendRes, processRes] = await Promise.all([
        fetch(`/api/grades/tracking?type=radar&semester=${semester}`),
        fetch(`/api/grades/tracking?type=trend`),
        fetch(`/api/grades/tracking?type=process&semester=${semester}`),
      ]);

      const radarJson = await radarRes.json();
      const trendJson = await trendRes.json();
      const processJson = await processRes.json();

      if (radarJson.success) {
        setRadarData(radarJson.radarData || []);
        setOverallScore(radarJson.overallScore || 0);
        setGradeLevel(radarJson.gradeLevel || 'D');
        setStrengths(radarJson.strengths || []);
        setWeaknesses(radarJson.weaknesses || []);
        setAnalysisSummary(radarJson.analysisSummary || '');
      }

      if (trendJson.success) {
        setTrendData(trendJson.trendData || []);
      }

      if (processJson.success) {
        setProcessData(processJson.processes || []);
      }
    } catch (error) {
      console.error('加载数据失败', error);
    } finally {
      setLoading(false);
    }
  };

  // 渲染雷达图
  const renderRadarChart = () => {
    if (!radarData.length) return null;
    
    const chartData = radarData.map(d => ({
      dimension: d.dimensionName,
      score: d.score,
      fullMark: 100,
    }));

    return (
      <ResponsiveContainer width="100%" height={400}>
        <RadarChart cx="50%" cy="50%" outerRadius="70%" data={chartData}>
          <PolarGrid stroke="var(--border)" />
          <PolarAngleAxis 
            dataKey="dimension" 
            tick={{ fill: 'var(--foreground)', fontSize: 12 }}
          />
          <PolarRadiusAxis 
            angle={30} 
            domain={[0, 100]} 
            tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }}
          />
          <Radar
            name="能力得分"
            dataKey="score"
            stroke="#FF8C42"
            fill="#FF8C42"
            fillOpacity={0.5}
          />
        </RadarChart>
      </ResponsiveContainer>
    );
  };

  // 渲染能力详情卡片
  const renderCapabilityCards = () => {
    return (
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {radarData.map((item) => {
          const config = DIMENSION_CONFIG.find(d => d.id === item.dimensionId);
          const levelName = LEVEL_NAMES[item.level] || '入门';
          
          return (
            <Card key={item.dimensionId} className="overflow-hidden">
              <CardHeader className="pb-2 px-4 py-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium truncate">{item.dimensionName}</span>
                  <TrendIcon trend={item.trend} />
                </div>
              </CardHeader>
              <CardContent className="px-4 pb-4 pt-0">
                <div className="text-2xl font-bold" style={{ color: config?.color }}>
                  {item.score}
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <Progress value={item.score} className="h-1.5 flex-1" />
                  <Badge variant="outline" className="text-xs">
                    {levelName}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    );
  };

  // 渲染趋势图
  const renderTrendChart = () => {
    if (!trendData.length) {
      return (
        <div className="text-center py-12 text-muted-foreground">
          暂无趋势数据
        </div>
      );
    }

    // 准备趋势图数据
    const chartData = trendData.map(t => {
      const dataPoint: any = {
        semester: t.semester,
        overall: t.overallScore,
      };
      // 添加各维度
      Object.entries(t.dimensionScores || {}).forEach(([key, value]) => {
        const config = DIMENSION_CONFIG.find(d => d.id === key);
        if (config) {
          dataPoint[config.shortName] = value;
        }
      });
      return dataPoint;
    });

    return (
      <div className="space-y-6">
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="semester" tick={{ fill: 'var(--foreground)' }} />
              <YAxis domain={[0, 100]} tick={{ fill: 'var(--foreground)' }} />
              <Tooltip 
                contentStyle={{ 
                  background: 'var(--card)', 
                  border: '1px solid var(--border)',
                  borderRadius: '8px'
                }}
              />
              <Legend />
              <Line 
                type="monotone" 
                dataKey="overall" 
                name="综合得分" 
                stroke="#FF8C42" 
                strokeWidth={2}
                dot={{ fill: '#FF8C42' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData.length ? [chartData[chartData.length - 1]] : []}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="semester" tick={{ fill: 'var(--foreground)' }} />
              <YAxis domain={[0, 100]} tick={{ fill: 'var(--foreground)' }} />
              <Tooltip 
                contentStyle={{ 
                  background: 'var(--card)', 
                  border: '1px solid var(--border)',
                  borderRadius: '8px'
                }}
              />
              {DIMENSION_CONFIG.slice(0, 5).map(config => (
                <Bar 
                  key={config.id} 
                  dataKey={config.shortName} 
                  fill={config.color}
                  radius={[4, 4, 0, 0]}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  };

  // 渲染学习过程记录
  const renderProcessRecords = () => {
    if (!processData.length) {
      return (
        <div className="text-center py-12 text-muted-foreground">
          暂无学习记录
        </div>
      );
    }

    return (
      <div className="space-y-6">
        {processData.map((group) => (
          <Card key={group.type}>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {getActivityIcon(group.type)}
                  <CardTitle className="text-lg">{group.typeName}</CardTitle>
                </div>
                <div className="flex items-center gap-4">
                  <Badge variant="outline">{group.count} 次</Badge>
                  <div className="text-right">
                    <div className="text-lg font-bold">平均 {group.avgScore} 分</div>
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {group.records.slice(0, 5).map((record: any, idx: number) => (
                  <div 
                    key={idx}
                    className="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors"
                  >
                    <div className="flex-1">
                      <div className="font-medium text-sm">{record.activityName}</div>
                      <div className="text-xs text-muted-foreground mt-1">
                        {new Date(record.activityDate).toLocaleDateString('zh-CN')}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="font-bold">{record.score}/{record.maxScore}</div>
                        <div className="text-xs text-muted-foreground">
                          {record.percentage.toFixed(0)}%
                        </div>
                      </div>
                      <Badge 
                        variant={record.gradeLevel === 'A' ? 'default' : 
                                 record.gradeLevel === 'B' ? 'secondary' : 
                                 record.gradeLevel === 'C' ? 'outline' : 'destructive'}
                      >
                        {record.gradeLevel}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  };

  // 获取活动图标
  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'training':
        return <Target className="w-5 h-5 text-orange-500" />;
      case 'homework':
        return <BookOpen className="w-5 h-5 text-green-500" />;
      case 'quiz':
      case 'exam':
        return <Award className="w-5 h-5 text-blue-500" />;
      case 'classroom':
        return <Clock className="w-5 h-5 text-purple-500" />;
      default:
        return <Star className="w-5 h-5 text-gray-500" />;
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto py-8 px-4">
        <Skeleton className="h-8 w-64 mb-6" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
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
      <div className="mb-6">
        <h1 className="text-2xl font-bold">能力追踪</h1>
        <p className="text-muted-foreground mt-1">
          追踪你的能力发展，查看学习过程记录
        </p>
      </div>

      {/* 综合概览卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card className="col-span-1">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">综合得分</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-primary">{overallScore}</div>
            <p className="text-xs text-muted-foreground mt-1">满分 100</p>
          </CardContent>
        </Card>
        
        <Card className="col-span-1">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">能力等级</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-orange-500">{gradeLevel}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {gradeLevel === 'A' ? '优秀' : gradeLevel === 'B' ? '良好' : 
               gradeLevel === 'C' ? '中等' : '需提升'}
            </p>
          </CardContent>
        </Card>
        
        <Card className="col-span-1">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">学习记录</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-500">
              {processData.reduce((sum, g) => sum + g.count, 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">次学习活动</p>
          </CardContent>
        </Card>
        
        <Card className="col-span-1">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">学期</CardTitle>
          </CardHeader>
          <CardContent>
            <select 
              className="w-full p-2 border rounded-md bg-background"
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
            >
              <option value="">当前学期</option>
              <option value="2024-1">2024-1</option>
              <option value="2024-2">2024-2</option>
            </select>
          </CardContent>
        </Card>
      </div>

      {/* 标签页 */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-6">
          <TabsTrigger value="overview">能力概览</TabsTrigger>
          <TabsTrigger value="trend">能力趋势</TabsTrigger>
          <TabsTrigger value="process">学习记录</TabsTrigger>
        </TabsList>

        {/* 能力概览 */}
        <TabsContent value="overview" className="space-y-6">
          {/* 雷达图 */}
          <Card>
            <CardHeader>
              <CardTitle>能力雷达图</CardTitle>
              <CardDescription>
                各维度能力得分分布
              </CardDescription>
            </CardHeader>
            <CardContent>
              {renderRadarChart()}
            </CardContent>
          </Card>

          {/* 能力详情 */}
          {renderCapabilityCards()}

          {/* 优劣势分析 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-green-600 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5" />
                  优势领域
                </CardTitle>
              </CardHeader>
              <CardContent>
                {strengths.length > 0 ? (
                  <ul className="space-y-2">
                    {strengths.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-green-500">✓</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">暂无优势数据</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-orange-600 flex items-center gap-2">
                  <Target className="w-5 h-5" />
                  待提升领域
                </CardTitle>
              </CardHeader>
              <CardContent>
                {weaknesses.length > 0 ? (
                  <ul className="space-y-2">
                    {weaknesses.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-orange-500">→</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">暂无待提升数据</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* 分析总结 */}
          {analysisSummary && (
            <Card>
              <CardHeader>
                <CardTitle>学习分析</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">{analysisSummary}</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* 能力趋势 */}
        <TabsContent value="trend">
          <Card>
            <CardHeader>
              <CardTitle>能力发展趋势</CardTitle>
              <CardDescription>
                查看各维度能力在不同时间的变化
              </CardDescription>
            </CardHeader>
            <CardContent>
              {renderTrendChart()}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 学习记录 */}
        <TabsContent value="process">
          <Card>
            <CardHeader>
              <CardTitle>学习过程记录</CardTitle>
              <CardDescription>
                查看每次学习活动的详细分析
              </CardDescription>
            </CardHeader>
            <CardContent>
              {renderProcessRecords()}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
