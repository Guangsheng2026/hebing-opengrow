'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import * as echarts from 'echarts';
import {
  ArrowLeft,
  Network,
  GitBranch,
  BookOpen,
  Target,
  Layers,
  RefreshCw,
  Download,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Loader2,
  Table,
  LayoutGrid,
  TreePine,
  Grid3x3,
} from 'lucide-react';
import { Card, Button, Tag } from '@/components/ui-library';
import { authFetch } from '@/lib/utils/auth-fetch';
import { useAuth } from '@/lib/hooks/use-auth';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';
import { TreeGraph } from '@/components/knowledge-graph/tree-graph';
import { HeatmapMatrix } from '@/components/knowledge-graph/heatmap-matrix';
import { PrerequisiteFlow } from '@/components/knowledge-graph/prerequisite-flow';

type GraphType = 'full' | 'goal-gr' | 'course-indicator' | 'prerequisite';

type VisualizationMode = 'force' | 'tree-matrix';

interface GraphStatistics {
  nodesCount?: number;
  edgesCount?: number;
  goalsCount?: number;
  grsCount?: number;
  coursesCount?: number;
  indicatorsCount?: number;
  coverage?: number;
  byType?: {
    goals: number;
    grs: number;
    indicators: number;
    courses: number;
    objectives: number;
  };
}

export default function KnowledgeGraphPage() {
  const router = useRouter();
  const params = useParams();
  const majorId = params.id as string;
  const { user, logout } = useAuth();

  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<echarts.ECharts | null>(null);

  const [graphType, setGraphType] = useState<GraphType>('full');
  const [visualizationMode, setVisualizationMode] = useState<VisualizationMode>('force');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statistics, setStatistics] = useState<GraphStatistics>({});

  // 新可视化模式数据
  const [treeMatrixData, setTreeMatrixData] = useState<{
    goals: Array<{ id: string; content: string }>;
    grs: Array<{ id: string; code: string; name: string }>;
    indicators: Array<{ id: string; code: string; name: string; grId: string }>;
    courses: Array<{ id: string; name: string; type: string; semester: string }>;
    mappings: Array<{ goalId: string; grId: string; level: string }>;
    supports: Array<{ courseId: string; indicatorId: string; level: string }>;
    prerequisites: Array<{ courseId: string; preCourseId: string; type: string }>;
  } | null>(null);

  const [selectedNode, setSelectedNode] = useState<{ id: string; type: string } | null>(null);

  // 获取知识图谱数据
  const fetchGraphData = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      // 如果是新可视化模式，获取详细数据
      if (visualizationMode === 'tree-matrix') {
        const res = await authFetch(
          `/api/majors/${majorId}/knowledge-graph?type=${graphType}`
        );

        const data = await res.json();

        if (!data.success) {
          throw new Error(data.error || '获取数据失败');
        }

        // 更新统计信息
        setStatistics(data.data.statistics || {});

        // 保存原始数据用于新可视化
        setTreeMatrixData({
          goals: data.data.goals || [],
          grs: data.data.grs || [],
          indicators: data.data.indicators || [],
          courses: data.data.courses || [],
          mappings: data.data.mappings || [],
          supports: data.data.supports || [],
          prerequisites: data.data.prerequisites || [],
        });
      } else {
        // 力导向图模式
        const res = await authFetch(
          `/api/majors/${majorId}/knowledge-graph?type=${graphType}`
        );

        const data = await res.json();

        if (!data.success) {
          throw new Error(data.error || '获取数据失败');
        }

        // 更新统计信息
        setStatistics(data.data.statistics || {});

        // 渲染图表
        if (chartRef.current && chartInstance.current && data.data.echartsConfig) {
          // 检查是否有节点数据
          const series = data.data.echartsConfig.series as Array<{ data?: unknown[] }>;
          const hasData = series?.[0]?.data && series[0].data.length > 0;

          if (!hasData) {
            // 显示空状态提示
            setError('暂无数据，请先完成相关内容生成');
            return;
          }

          chartInstance.current.setOption(data.data.echartsConfig, true);
        } else if (!data.data.echartsConfig) {
          setError('图表配置不存在');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取失败');
    } finally {
      setLoading(false);
    }
  }, [majorId, graphType, visualizationMode]);

  // 初始化图表
  useEffect(() => {
    if (chartRef.current) {
      chartInstance.current = echarts.init(chartRef.current, undefined, {
        renderer: 'canvas',
      });

      // 响应窗口大小变化
      const handleResize = () => {
        chartInstance.current?.resize();
      };
      window.addEventListener('resize', handleResize);

      // 点击节点事件
      chartInstance.current.on('click', (params: unknown) => {
        const clickParams = params as { dataType?: string; data?: Record<string, unknown> };
        if (clickParams.dataType === 'node') {
          console.log('Clicked node:', clickParams.data);
          // 可以在这里实现节点详情弹窗
        }
      });

      fetchGraphData();

      return () => {
        window.removeEventListener('resize', handleResize);
        chartInstance.current?.dispose();
      };
    }
  }, [fetchGraphData]);

  // 图谱类型变化时重新获取数据
  useEffect(() => {
    fetchGraphData();
  }, [fetchGraphData]);

  // 缩放控制
  const handleZoom = (action: 'in' | 'out' | 'reset') => {
    if (chartInstance.current) {
      const option = chartInstance.current.getOption() as Record<string, unknown>;
      const series = option?.series as Array<{ zoom?: number }> | undefined;
      const currentZoom = series?.[0]?.zoom || 1;
      
      if (action === 'in') {
        chartInstance.current.setOption({
          series: [{ zoom: Math.min(currentZoom * 1.2, 3) }],
        });
      } else if (action === 'out') {
        chartInstance.current.setOption({
          series: [{ zoom: Math.max(currentZoom / 1.2, 0.3) }],
        });
      } else {
        chartInstance.current.setOption({
          series: [{ zoom: 1, center: undefined }],
        });
      }
    }
  };

  // 导出图片
  const handleExport = () => {
    if (chartInstance.current) {
      const url = chartInstance.current.getDataURL({
        type: 'png',
        pixelRatio: 2,
        backgroundColor: '#FDF8F0',
      });
      const link = document.createElement('a');
      link.href = url;
      link.download = `知识图谱_${graphType}_${new Date().toISOString().split('T')[0]}.png`;
      link.click();
    }
  };

  const graphTypeOptions: Array<{ value: GraphType; label: string; icon: React.ElementType }> = [
    { value: 'full', label: '完整图谱', icon: Network },
    { value: 'goal-gr', label: '目标-毕业要求映射', icon: Target },
    { value: 'course-indicator', label: '课程-指标点支撑', icon: BookOpen },
    { value: 'prerequisite', label: '先修课关系', icon: GitBranch },
  ];

  // 当前图谱类型是否支持新可视化模式
  const supportsAlternativeMode =
    graphType === 'full' || graphType === 'course-indicator' || graphType === 'prerequisite';

  const visualizationModeOptions: Array<{ value: VisualizationMode; label: string; icon: React.ElementType }> = supportsAlternativeMode
    ? [
        { value: 'force', label: '力导向图（传统）', icon: LayoutGrid },
        { value: 'tree-matrix', label: '树状图+矩阵（专业）', icon: TreePine },
      ]
    : [
        { value: 'force', label: '桑基图', icon: Grid3x3 },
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
            <Layers className="w-7 h-7 text-morning-orange" />
            知识图谱可视化
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchGraphData()}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
          >
            <Download className="w-4 h-4 mr-2" />
            导出图片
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

      <div className="flex gap-6">
        {/* 左侧控制面板 */}
        <div className="w-64 flex-shrink-0 space-y-4">
          {/* 图谱类型选择 */}
          <Card variant="elevated" padding="md">
            <h3 className="font-bold text-warm-wood mb-3">图谱类型</h3>
            <div className="space-y-2">
              {graphTypeOptions.map((option) => {
                const Icon = option.icon;
                const isActive = graphType === option.value;
                return (
                  <button
                    key={option.value}
                    onClick={() => setGraphType(option.value)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${
                      isActive
                        ? 'bg-morning-orange/10 text-morning-orange'
                        : 'text-warm-wood/60 hover:bg-warm-wood/5 hover:text-warm-wood'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-sm font-medium">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* 可视化模式选择 */}
          <Card variant="elevated" padding="md">
            <h3 className="font-bold text-warm-wood mb-3">可视化模式</h3>
            <div className="space-y-2">
              {visualizationModeOptions.map((option) => {
                const Icon = option.icon;
                const isActive = visualizationMode === option.value;
                return (
                  <button
                    key={option.value}
                    onClick={() => setVisualizationMode(option.value)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${
                      isActive
                        ? 'bg-morning-orange/10 text-morning-orange'
                        : 'text-warm-wood/60 hover:bg-warm-wood/5 hover:text-warm-wood'
                    }`}
                    disabled={visualizationModeOptions.length === 1}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-sm font-medium">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* 缩放控制 */}
          <Card variant="elevated" padding="md">
            <h3 className="font-bold text-warm-wood mb-3">视图控制</h3>
            <div className="flex gap-2">
              <button
                onClick={() => handleZoom('out')}
                className="flex-1 flex items-center justify-center gap-1 py-2 bg-warm-wood/5 rounded-lg text-warm-wood hover:bg-warm-wood/10 transition-colors"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                onClick={() => handleZoom('reset')}
                className="flex-1 flex items-center justify-center gap-1 py-2 bg-warm-wood/5 rounded-lg text-warm-wood hover:bg-warm-wood/10 transition-colors"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
              <button
                onClick={() => handleZoom('in')}
                className="flex-1 flex items-center justify-center gap-1 py-2 bg-warm-wood/5 rounded-lg text-warm-wood hover:bg-warm-wood/10 transition-colors"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          </Card>

          {/* 统计信息 */}
          <Card variant="elevated" padding="md">
            <h3 className="font-bold text-warm-wood mb-3">统计信息</h3>
            <div className="space-y-3 text-sm">
              {statistics.nodesCount && (
                <div className="flex justify-between">
                  <span className="text-warm-wood/60">节点数</span>
                  <span className="font-bold text-warm-wood">{statistics.nodesCount}</span>
                </div>
              )}
              {statistics.edgesCount && (
                <div className="flex justify-between">
                  <span className="text-warm-wood/60">关系数</span>
                  <span className="font-bold text-warm-wood">{statistics.edgesCount}</span>
                </div>
              )}
              {statistics.coverage !== undefined && (
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-warm-wood/60">覆盖率</span>
                    <span className="font-bold text-mint-green">{statistics.coverage.toFixed(1)}%</span>
                  </div>
                  <div className="w-full h-2 bg-warm-wood/10 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-mint-green transition-all"
                      style={{ width: `${Math.min(100, statistics.coverage)}%` }}
                    />
                  </div>
                  <p className="text-xs text-warm-wood/40 mt-1">
                    已建立映射关系的毕业要求占比
                  </p>
                </div>
              )}
              {statistics.byType && (
                <>
                  <div className="border-t border-warm-wood/10 pt-3 mt-3">
                    <p className="text-warm-wood/40 text-xs mb-2">按类型统计</p>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-warm-wood/60">培养目标</span>
                    <Tag variant="success">{statistics.byType.goals}</Tag>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-warm-wood/60">毕业要求</span>
                    <Tag variant="default">{statistics.byType.grs}</Tag>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-warm-wood/60">指标点</span>
                    <Tag variant="info">{statistics.byType.indicators}</Tag>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-warm-wood/60">课程</span>
                    <Tag variant="warning">{statistics.byType.courses}</Tag>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-warm-wood/60">课程目标</span>
                    <Tag variant="error">{statistics.byType.objectives}</Tag>
                  </div>
                </>
              )}
            </div>
          </Card>

          {/* 使用说明 */}
          <Card variant="elevated" padding="md">
            <h3 className="font-bold text-warm-wood mb-3">使用说明</h3>
            <div className="space-y-2 text-xs text-warm-wood/60">
              <p>• <strong>悬停</strong>节点查看详细信息</p>
              <p>• <strong>拖拽</strong>节点调整位置</p>
              <p>• <strong>滚轮</strong>缩放视图</p>
              <p>• <strong>拖拽空白</strong>平移视图</p>
              <p>• 点击节点<strong>高亮关联</strong></p>
            </div>
          </Card>

          {/* 图例 */}
          <Card variant="elevated" padding="md">
            <h3 className="font-bold text-warm-wood mb-3">图例</h3>
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded-full bg-morning-orange" />
                <span className="text-warm-wood/60">专业</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded-full bg-mint-green" />
                <span className="text-warm-wood/60">培养目标</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded-full bg-warm-wood" />
                <span className="text-warm-wood/60">毕业要求</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded-full bg-sky-blue" />
                <span className="text-warm-wood/60">指标点</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded border-2 border-warm-wood bg-cream-white" />
                <span className="text-warm-wood/60">课程</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded-full bg-coral-red" />
                <span className="text-warm-wood/60">课程目标</span>
              </div>
            </div>
          </Card>

          {/* 快速入口 */}
          <Link href={`/major/${majorId}/support-matrix`}>
            <Button variant="outline" className="w-full mt-4">
              <Table className="w-4 h-4 mr-2" />
              查看支撑矩阵
            </Button>
          </Link>
        </div>

        {/* 右侧图表区域 */}
        <div className="flex-1">
          <Card variant="elevated" padding="none" className="h-[calc(100vh-150px)]">
            {loading ? (
              <div className="h-full flex items-center justify-center">
                <div className="text-center">
                  <Loader2 className="w-10 h-10 text-morning-orange animate-spin mx-auto mb-4" />
                  <p className="text-warm-wood/60">加载知识图谱...</p>
                </div>
              </div>
            ) : error ? (
              <div className="h-full flex items-center justify-center">
                <div className="text-center">
                  <p className="text-coral-red mb-4">{error}</p>
                  <Button variant="primary" onClick={fetchGraphData}>
                    重试
                  </Button>
                </div>
              </div>
            ) : (
              <div className="w-full h-full">
                {/* 力导向图模式 */}
                {visualizationMode === 'force' && (
                  <div ref={chartRef} className="w-full h-full" />
                )}

                {/* 树状图+矩阵模式 */}
                {visualizationMode === 'tree-matrix' && treeMatrixData && (
                  <div className="w-full h-full p-4">
                    {/* 完整图谱：树状图 + 热力矩阵 */}
                    {graphType === 'full' && (
                      <div className="flex gap-4 h-full">
                        <div className="w-1/3">
                          <h4 className="text-sm font-bold text-warm-wood mb-2">目标-GR-指标点层级</h4>
                          <TreeGraph
                            data={{
                              goals: treeMatrixData.goals,
                              grs: treeMatrixData.grs,
                              indicators: treeMatrixData.indicators,
                              mappings: treeMatrixData.mappings,
                            }}
                            onNodeClick={(nodeId, nodeType) => {
                              setSelectedNode({ id: nodeId, type: nodeType });
                            }}
                            selectedNode={selectedNode}
                          />
                        </div>
                        <div className="w-2/3">
                          <h4 className="text-sm font-bold text-warm-wood mb-2">课程-指标点支撑关系</h4>
                          <HeatmapMatrix
                            data={{
                              courses: treeMatrixData.courses,
                              indicators: treeMatrixData.indicators,
                              supports: treeMatrixData.supports,
                            }}
                            highlightedIndicatorId={selectedNode?.type === 'indicator' ? selectedNode.id : null}
                          />
                        </div>
                      </div>
                    )}

                    {/* 课程-指标点：热力矩阵 */}
                    {graphType === 'course-indicator' && (
                      <div className="w-full h-full">
                        <h4 className="text-sm font-bold text-warm-wood mb-2">课程-指标点支撑关系</h4>
                        <HeatmapMatrix
                          data={{
                            courses: treeMatrixData.courses,
                            indicators: treeMatrixData.indicators,
                            supports: treeMatrixData.supports,
                          }}
                        />
                      </div>
                    )}

                    {/* 先修关系：流程图 */}
                    {graphType === 'prerequisite' && (
                      <div className="w-full h-full">
                        <h4 className="text-sm font-bold text-warm-wood mb-2">课程先修关系流程图</h4>
                        <PrerequisiteFlow
                          data={{
                            courses: treeMatrixData.courses,
                            prerequisites: treeMatrixData.prerequisites,
                          }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
