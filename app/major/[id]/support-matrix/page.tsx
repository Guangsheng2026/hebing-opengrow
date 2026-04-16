'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
  ArrowLeft,
  Table,
  RefreshCw,
  Download,
  Search,
  Filter,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  Loader2,
} from 'lucide-react';
import { Card, Button, Tag } from '@/components/ui-library';
import { authFetch } from '@/lib/utils/auth-fetch';
import { useAuth } from '@/lib/hooks/use-auth';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';

interface CourseWithObjectives {
  id: string;
  name: string;
  code: string;
  type: string;
  objectives: {
    id: number;
    content: string;
    orderIndex: number;
    supports: {
      indicatorId: number;
      indicatorCode: string;
      indicatorName: string;
      level: string;
      weight: number;
    }[];
  }[];
}

interface Indicator {
  id: number;
  code: string;
  name: string;
  grCode: string;
  grName: string;
}

export default function SupportMatrixPage() {
  const router = useRouter();
  const params = useParams();
  const majorId = params.id as string;
  const { user, logout } = useAuth();

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState({
    current: 0,
    total: 0,
    courseName: '',
    message: '',
  });
  const [courses, setCourses] = useState<CourseWithObjectives[]>([]);
  const [indicators, setIndicators] = useState<Indicator[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedCourses, setExpandedCourses] = useState<Set<string>>(new Set());
  const [filterType, setFilterType] = useState<string>('all');
  const [stats, setStats] = useState({
    totalObjectives: 0,
    totalSupports: 0,
    coverageRate: 0,
  });

  // 获取支撑矩阵数据
  const fetchData = async () => {
    setLoading(true);
    try {
      // 获取课程及其目标
      const coursesRes = await authFetch(`/api/majors/${majorId}/courses`);
      const coursesData = await coursesRes.json();
      
      // 获取指标点
      const indicatorsRes = await authFetch(`/api/majors/${majorId}/indicators`);
      const indicatorsData = await indicatorsRes.json();
      
      // 获取支撑关系
      const supportsRes = await authFetch(`/api/majors/${majorId}/supports`);
      const supportsData = await supportsRes.json();

      if (coursesData.courses && indicatorsData.indicators && supportsData.supports) {
        // 构建课程-目标-支撑关系
        const coursesWithObjectives: CourseWithObjectives[] = coursesData.courses.map((course: any) => {
          const objectives = course.objectives || [];
          return {
            ...course,
            objectives: objectives.map((obj: any) => {
              const supports = supportsData.supports
                .filter((s: any) => s.objectiveId === obj.id)
                .map((s: any) => {
                  const indicator = indicatorsData.indicators.find((i: any) => i.id === s.indicatorId);
                  return {
                    indicatorId: s.indicatorId,
                    indicatorCode: indicator?.code || '',
                    indicatorName: indicator?.name || '',
                    level: s.level || 'M',
                    weight: s.weight || 0.2,
                  };
                });
              return { ...obj, supports };
            }),
          };
        });

        setCourses(coursesWithObjectives);
        setIndicators(indicatorsData.indicators);

        // 计算统计信息
        const totalObjectives = coursesWithObjectives.reduce(
          (sum: number, c: CourseWithObjectives) => sum + c.objectives.length,
          0
        );
        const totalSupports = supportsData.supports.length;
        const coveredObjectives = new Set(
          supportsData.supports.map((s: any) => s.objectiveId)
        ).size;
        const coverageRate = totalObjectives > 0 
          ? Math.round((coveredObjectives / totalObjectives) * 100) 
          : 0;

        setStats({ totalObjectives, totalSupports, coverageRate });
      }
    } catch (err) {
      console.error('获取数据失败:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [majorId]);

  // 生成支撑关系
  const handleGenerateSupports = async () => {
    if (!confirm('确定要生成支撑关系吗？\n\n注意：已有支撑关系的课程将被跳过。')) {
      return;
    }

    setGenerating(true);
    setGenerationProgress({ current: 0, total: 0, courseName: '', message: '正在初始化...' });

    try {
      const response = await fetch(`/api/majors/${majorId}/supports/generate-stream`, {
        method: 'POST',
      });

      if (!response.ok) {
        throw new Error('请求失败');
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let done = false;
      let hasError = false;

      while (!done) {
        const { value, done: readerDone } = await reader!.read();
        done = readerDone;

        if (value) {
          const chunk = decoder.decode(value);
          const lines = chunk.split('\n\n');

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6));
                console.log('[generate-supports] 收到事件:', data);

                switch (data.type) {
                  case 'start':
                    setGenerationProgress({
                      current: 0,
                      total: data.totalCourses || 0,
                      courseName: '',
                      message: data.message || '开始生成...',
                    });
                    break;

                  case 'progress':
                    setGenerationProgress({
                      current: data.current || 0,
                      total: data.total || 0,
                      courseName: data.courseName || '',
                      message: data.message || '',
                    });
                    break;

                  case 'error':
                    hasError = true;
                    alert(`错误：${data.message}`);
                    done = true;
                    break;

                  case 'complete':
                    alert(`生成完成！\n\n${data.message}\n${data.errors ? `\n警告：\n${data.errors.join('\n')}` : ''}`);
                    done = true;
                    break;
                }
              } catch (err) {
                console.error('[generate-supports] 解析事件失败:', err);
              }
            }
          }
        }
      }

      if (!hasError) {
        // 刷新数据
        await fetchData();
      }
    } catch (err) {
      console.error('[generate-supports] 生成失败:', err);
      alert(`生成失败：${err instanceof Error ? err.message : '未知错误'}`);
    } finally {
      setGenerating(false);
    }
  };

  // 切换课程展开状态
  const toggleCourse = (courseId: string) => {
    const newExpanded = new Set(expandedCourses);
    if (newExpanded.has(courseId)) {
      newExpanded.delete(courseId);
    } else {
      newExpanded.add(courseId);
    }
    setExpandedCourses(newExpanded);
  };

  // 展开所有课程
  const expandAll = () => {
    setExpandedCourses(new Set(courses.map(c => c.id)));
  };

  // 折叠所有课程
  const collapseAll = () => {
    setExpandedCourses(new Set());
  };

  // 获取支撑强度颜色
  const getLevelColor = (level: string) => {
    switch (level) {
      case 'H': return 'bg-morning-orange text-white';
      case 'M': return 'bg-mint-green text-white';
      case 'L': return 'bg-sky-blue text-warm-wood';
      default: return 'bg-warm-wood/20 text-warm-wood';
    }
  };

  // 获取支撑强度文字
  const getLevelText = (level: string) => {
    switch (level) {
      case 'H': return '强支撑';
      case 'M': return '中等支撑';
      case 'L': return '弱支撑';
      default: return level;
    }
  };

  // 过滤课程
  const filteredCourses = courses.filter(course => {
    if (filterType !== 'all' && course.type !== filterType) return false;
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      return (
        course.name.toLowerCase().includes(searchLower) ||
        course.code.toLowerCase().includes(searchLower) ||
        course.objectives.some(obj => 
          obj.content.toLowerCase().includes(searchLower) ||
          obj.supports.some(s => 
            s.indicatorCode.toLowerCase().includes(searchLower) ||
            s.indicatorName.toLowerCase().includes(searchLower)
          )
        )
      );
    }
    return true;
  });

  // 导出 CSV
  const handleExport = () => {
    const rows = [['课程代码', '课程名称', '课程目标', '支撑指标点', '支撑强度', '权重']];
    
    filteredCourses.forEach(course => {
      course.objectives.forEach(obj => {
        if (obj.supports.length === 0) {
          rows.push([course.code, course.name, obj.content, '-', '-', '-']);
        } else {
          obj.supports.forEach(s => {
            rows.push([
              course.code,
              course.name,
              obj.content.substring(0, 50) + '...',
              `${s.indicatorCode} ${s.indicatorName}`,
              s.level,
              (s.weight * 100).toFixed(0) + '%',
            ]);
          });
        }
      });
    });

    const csvContent = rows.map(r => r.map(cell => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `支撑矩阵_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // 课程类型选项
  const courseTypes = [
    { value: 'all', label: '全部类型' },
    { value: '通识教育', label: '通识教育' },
    { value: '学科基础', label: '学科基础' },
    { value: '专业核心', label: '专业核心' },
    { value: '专业选修', label: '专业选修' },
    { value: '实践教学', label: '实践教学' },
  ];

  return (
    <div className="min-h-screen bg-cream-white p-6">
      {/* 顶部导航 */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-warm-wood/60 hover:text-warm-wood transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="font-medium">返回</span>
          </button>
          <h1 className="text-2xl font-bold text-warm-wood flex items-center gap-3">
            <Table className="w-7 h-7 text-morning-orange" />
            课程目标支撑矩阵
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {!generating && stats.totalSupports === 0 && (
            <Button variant="primary" size="sm" onClick={handleGenerateSupports}>
              <RefreshCw className="w-4 h-4 mr-2" />
              生成支撑关系
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={fetchData} disabled={loading || generating}>
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </Button>
          <Button variant="primary" size="sm" onClick={handleExport} disabled={generating}>
            <Download className="w-4 h-4 mr-2" />
            导出CSV
          </Button>

          {/* 用户头像下拉菜单 */}
          <div className="h-8 w-px bg-warm-wood/20" />
          <UserAvatarDropdown
            user={user ? {
              id: user.id,
              nickname: user.nickname,
              avatar: user.avatar,
              real_name: user.real_name,
              email: user.email,
            } : null}
            onLogout={logout}
            showName={false}
          />
        </div>
      </div>

      {/* 统计卡片 */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <Card variant="elevated" padding="md">
          <div className="text-warm-wood/60 text-sm mb-1">课程总数</div>
          <div className="text-2xl font-bold text-warm-wood">{filteredCourses.length}</div>
        </Card>
        <Card variant="elevated" padding="md">
          <div className="text-warm-wood/60 text-sm mb-1">课程目标数</div>
          <div className="text-2xl font-bold text-warm-wood">{stats.totalObjectives}</div>
        </Card>
        <Card variant="elevated" padding="md">
          <div className="text-warm-wood/60 text-sm mb-1">支撑关系数</div>
          <div className="text-2xl font-bold text-mint-green">{stats.totalSupports}</div>
        </Card>
        <Card variant="elevated" padding="md">
          <div className="text-warm-wood/60 text-sm mb-1">目标覆盖率</div>
          <div className="text-2xl font-bold text-morning-orange">{stats.coverageRate}%</div>
          <div className="text-xs text-warm-wood/40 mt-1">
            已建立支撑关系的目标占比
          </div>
        </Card>
      </div>

      {/* 生成进度 */}
      {generating && (
        <Card variant="elevated" padding="md" className="mb-4">
          <div className="flex items-center gap-4">
            <Loader2 className="w-6 h-6 text-morning-orange animate-spin" />
            <div className="flex-1">
              <div className="flex items-center justify-between mb-2">
                <span className="text-warm-wood font-medium">
                  正在生成支撑关系 ({generationProgress.current}/{generationProgress.total})
                </span>
                {generationProgress.courseName && (
                  <span className="text-sm text-warm-wood/60">{generationProgress.courseName}</span>
                )}
              </div>
              <div className="w-full h-2 bg-warm-wood/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-morning-orange transition-all duration-300"
                  style={{
                    width: `${generationProgress.total > 0 ? (generationProgress.current / generationProgress.total) * 100 : 0}%`
                  }}
                />
              </div>
              <div className="text-sm text-warm-wood/60 mt-2">{generationProgress.message}</div>
            </div>
          </div>
        </Card>
      )}

      {/* 搜索和筛选 */}
      <Card variant="elevated" padding="md" className="mb-4">
        <div className="flex items-center gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-warm-wood/40" />
            <input
              type="text"
              placeholder="搜索课程名称、目标内容或指标点..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-warm-wood/20 rounded-lg focus:outline-none focus:border-morning-orange text-warm-wood bg-cream-white"
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-warm-wood/40" />
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="px-3 py-2 border border-warm-wood/20 rounded-lg focus:outline-none focus:border-morning-orange text-warm-wood bg-cream-white"
            >
              {courseTypes.map(type => (
                <option key={type.value} value={type.value}>{type.label}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={expandAll}>展开全部</Button>
            <Button variant="ghost" size="sm" onClick={collapseAll}>折叠全部</Button>
          </div>
        </div>
      </Card>

      {/* 图例说明 */}
      <Card variant="elevated" padding="md" className="mb-4">
        <div className="flex items-center gap-6 text-sm">
          <span className="text-warm-wood/60">支撑强度说明：</span>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-xs font-bold bg-morning-orange text-white">H</span>
            <span className="text-warm-wood">强支撑</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-xs font-bold bg-mint-green text-white">M</span>
            <span className="text-warm-wood">中等支撑</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-xs font-bold bg-sky-blue text-warm-wood">L</span>
            <span className="text-warm-wood">弱支撑</span>
          </div>
          <div className="flex items-center gap-2 ml-4">
            <HelpCircle className="w-4 h-4 text-warm-wood/40" />
            <span className="text-warm-wood/60">
              覆盖率 = 已建立支撑关系的目标数 ÷ 总目标数 × 100%
            </span>
          </div>
        </div>
      </Card>

      {/* 提示：没有支撑关系 */}
      {!generating && stats.totalSupports === 0 && stats.totalObjectives > 0 && (
        <Card variant="elevated" padding="md" className="mb-4 bg-morning-orange/5 border-morning-orange/20">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <HelpCircle className="w-5 h-5 text-morning-orange" />
              <div>
                <div className="font-medium text-warm-wood mb-1">尚未生成支撑关系</div>
                <div className="text-sm text-warm-wood/60">
                  当前已有 {stats.totalObjectives} 个课程目标，但还未建立与毕业要求指标点的支撑关系
                </div>
              </div>
            </div>
            <Button variant="primary" size="sm" onClick={handleGenerateSupports}>
              <RefreshCw className="w-4 h-4 mr-2" />
              立即生成
            </Button>
          </div>
        </Card>
      )}

      {/* 课程列表 */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 text-morning-orange animate-spin" />
        </div>
      ) : (
        <div className="space-y-2">
          {filteredCourses.map(course => {
            const isExpanded = expandedCourses.has(course.id);
            const objectivesWithSupport = course.objectives.filter(o => o.supports.length > 0).length;
            const coveragePercent = course.objectives.length > 0 
              ? Math.round((objectivesWithSupport / course.objectives.length) * 100)
              : 0;

            return (
              <Card key={course.id} variant="elevated" padding="none">
                {/* 课程头部 */}
                <button
                  onClick={() => toggleCourse(course.id)}
                  className="w-full flex items-center justify-between px-4 py-3 hover:bg-warm-wood/5 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    {isExpanded ? (
                      <ChevronDown className="w-5 h-5 text-warm-wood/40" />
                    ) : (
                      <ChevronRight className="w-5 h-5 text-warm-wood/40" />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-warm-wood">{course.name}</span>
                        <span className="text-sm text-warm-wood/40">({course.code})</span>
                        <Tag variant={course.type === '专业核心' ? 'warning' : 'default'}>
                          {course.type}
                        </Tag>
                      </div>
                      <div className="text-sm text-warm-wood/60 mt-1">
                        {course.objectives.length} 个目标 · {objectivesWithSupport} 个已建立支撑 ({coveragePercent}%)
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {/* 小型进度条 */}
                    <div className="w-24 h-2 bg-warm-wood/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-mint-green transition-all"
                        style={{ width: `${coveragePercent}%` }}
                      />
                    </div>
                  </div>
                </button>

                {/* 课程目标详情 */}
                {isExpanded && (
                  <div className="border-t border-warm-wood/10 px-4 py-3">
                    <table className="w-full">
                      <thead>
                        <tr className="text-sm text-warm-wood/60 border-b border-warm-wood/10">
                          <th className="text-left py-2 font-medium w-16">序号</th>
                          <th className="text-left py-2 font-medium">课程目标内容</th>
                          <th className="text-left py-2 font-medium w-48">支撑指标点</th>
                          <th className="text-center py-2 font-medium w-20">强度</th>
                          <th className="text-right py-2 font-medium w-16">权重</th>
                        </tr>
                      </thead>
                      <tbody>
                        {course.objectives.map((obj, idx) => (
                          <tr key={obj.id} className="border-b border-warm-wood/5">
                            <td className="py-3 text-warm-wood/60">
                              目标{obj.orderIndex || idx + 1}
                            </td>
                            <td className="py-3 text-warm-wood">
                              <div className="line-clamp-2">
                                {obj.content}
                              </div>
                            </td>
                            <td className="py-3">
                              {obj.supports.length === 0 ? (
                                <span className="text-coral-red text-sm">未设置支撑</span>
                              ) : (
                                <div className="flex flex-wrap gap-1">
                                  {obj.supports.map(s => (
                                    <span
                                      key={s.indicatorId}
                                      className="text-xs px-2 py-0.5 rounded bg-sky-blue/20 text-warm-wood"
                                      title={s.indicatorName}
                                    >
                                      {s.indicatorCode}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="py-3 text-center">
                              {obj.supports.length > 0 ? (
                                <div className="flex justify-center gap-1">
                                  {[...new Set(obj.supports.map(s => s.level))].map(level => (
                                    <span
                                      key={level}
                                      className={`px-2 py-0.5 rounded text-xs font-bold ${getLevelColor(level)}`}
                                      title={getLevelText(level)}
                                    >
                                      {level}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-warm-wood/30">-</span>
                              )}
                            </td>
                            <td className="py-3 text-right text-warm-wood/60">
                              {obj.supports.length > 0 
                                ? `${Math.round(obj.supports.reduce((sum, s) => sum + s.weight, 0) / obj.supports.length * 100)}%`
                                : '-'
                              }
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* 空状态 */}
      {!loading && filteredCourses.length === 0 && (
        <div className="text-center py-20">
          <Table className="w-16 h-16 text-warm-wood/20 mx-auto mb-4" />
          <p className="text-warm-wood/60 mb-2">暂无数据</p>
          <p className="text-sm text-warm-wood/40 mb-4">
            请先完成课程体系和课程目标的生成
          </p>
          {filteredCourses.length === 0 && stats.totalSupports === 0 && !generating && (
            <Button variant="primary" onClick={handleGenerateSupports}>
              <RefreshCw className="w-4 h-4 mr-2" />
              生成支撑关系
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
