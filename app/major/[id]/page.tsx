/**
 * 专业详情页面
 * 
 * 展示培养目标、毕业要求映射、课程体系、知识图谱等
 */

'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Button, Tag } from '@/src/components/ui-library';
import { authFetch } from '@/lib/utils/auth-fetch';
import { useMajorAdmin } from '../layout';
import { useAuth } from '@/lib/hooks/use-auth';
import { UserAvatarDropdown } from '@/components/user-avatar-dropdown';
import { STANDARD_GRADUATE_REQUIREMENTS, STANDARD_INDICATORS, GR_SHORT_NAMES, getGrCodeById, getGrIdByCode } from '@/lib/major/constants';
import { 
  ArrowLeft, 
  Target, 
  BookOpen, 
  Network, 
  BarChart3, 
  FileText,
  Sparkles,
  CheckCircle,
  AlertTriangle,
  AlertCircle,
  Save,
  Edit3,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Loader2,
  Info,
  Users,
  UserPlus,
  Trash2,
  Zap,
  RefreshCw,
  X,
  Table,
  Library
} from 'lucide-react';

interface Major {
  id: string;
  name: string;
  code: string;
  level: string;
  totalCredit: number;
  totalHour: number;
  status: string;
  description?: string;
}

interface TrainingGoal {
  id: string;
  content: string;
  orderIndex: number;
}

// 毕业要求使用固定的12项，不再从API获取
type GraduateRequirement = typeof STANDARD_GRADUATE_REQUIREMENTS[number];

interface Mapping {
  id?: string;
  goalId: string;
  grId: string;
  level: string;
  reason?: string;
}

interface MappingWithReason extends Mapping {
  grCode?: string;
  grName?: string;
  goalContent?: string;
}

interface CourseStatistics {
  totalCredit: number;
  practiceCredit: number;
  practiceRatio: string;
  creditByType: Record<string, number>;
  totalObjectives?: number;
  coursesWithObjectives?: number;
  totalCourses?: number;
}

export default function MajorDetailPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const majorId = params.id as string;
  const { activeTab, setActiveTab } = useMajorAdmin();
  const { user, logout } = useAuth();

  const [major, setMajor] = useState<Major | null>(null);
  const [goals, setGoals] = useState<TrainingGoal[]>([]);
  // 毕业要求使用固定的12项，不再需要状态
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [courseStats, setCourseStats] = useState<CourseStatistics | null>(null);
  const [managers, setManagers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [exportingToKnowledge, setExportingToKnowledge] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  // 读取URL参数并设置Tab
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam && ['goals', 'mapping', 'courses', 'support-matrix', 'graph', 'achievement', 'managers'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [searchParams, setActiveTab]);

  useEffect(() => {
    // 重置状态，防止显示旧数据
    setLoading(true);
    setMajor(null);
    setGoals([]);
    setMappings([]);
    setCourseStats(null);
    setManagers([]);
    
    fetchMajorData();
  }, [majorId]);

  // 切换 Tab 时刷新数据（特别是切换到映射 Tab 时）
  useEffect(() => {
    if (activeTab === 'mapping' || activeTab === 'graph') {
      // 切换到映射或图谱 Tab 时，重新获取最新数据
      fetchMajorData();
    }
  }, [activeTab]);

  const fetchMajorData = async () => {
    try {
      // 先重置状态，防止显示旧数据
      setMajor(null);
      setGoals([]);
      setMappings([]);
      setCourseStats(null);
      setManagers([]);
      
      // 并行获取所有数据（毕业要求使用固定常量，不再从API获取）
      const [majorRes, goalsRes, mappingRes, coursesRes, managersRes] = await Promise.all([
        authFetch(`/api/majors/${majorId}`),
        authFetch(`/api/majors/${majorId}/goals`),
        authFetch(`/api/majors/${majorId}/mappings`),
        authFetch(`/api/majors/${majorId}/courses`),
        authFetch(`/api/majors/${majorId}/managers`),
      ]);

      const majorData = await majorRes.json();
      const goalsData = await goalsRes.json();
      const mappingData = await mappingRes.json();
      const coursesData = await coursesRes.json();
      const managersData = await managersRes.json();

      setMajor(majorData.major);
      setGoals(goalsData.goals || []);
      setMappings(mappingData.mappings || []);
      setCourseStats(coursesData.statistics);
      setManagers(managersData.managers || []);
    } catch (error) {
      console.error('获取专业数据失败:', error);
    } finally {
      setLoading(false);
    }
  };

  // 导出到知识库
  const handleExportToKnowledge = async () => {
    // 获取当前用户ID
    const userStr = localStorage.getItem('user');
    if (!userStr) {
      alert('请先登录');
      return;
    }
    
    const user = JSON.parse(userStr);
    if (!user.id) {
      alert('无法获取用户信息');
      return;
    }

    setExportingToKnowledge(true);
    setExportMessage(null);

    try {
      const response = await authFetch(`/api/majors/${majorId}/export-to-knowledge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          includeSections: {
            goals: true,
            requirements: true,
            courses: true,
            supports: true,
            syllabus: true,
          },
        }),
      });

      const data = await response.json();

      if (data.success) {
        setExportMessage(`✅ ${data.message}`);
        setTimeout(() => setExportMessage(null), 3000);
      } else {
        setExportMessage(`❌ 导出失败: ${data.error}`);
        setTimeout(() => setExportMessage(null), 5000);
      }
    } catch (error) {
      console.error('导出失败:', error);
      setExportMessage('❌ 导出失败，请重试');
      setTimeout(() => setExportMessage(null), 5000);
    } finally {
      setExportingToKnowledge(false);
    }
  };

  // 检查毕业要求覆盖情况
  const getGrCoverage = () => {
    const coveredGr = new Set(mappings.map(m => m.grId));
    return {
      covered: coveredGr.size,
      total: 12,
      percentage: (coveredGr.size / 12 * 100).toFixed(0)
    };
  };

  // 检查实践学分是否达标
  const getPracticeStatus = () => {
    if (!courseStats) return { isValid: false, ratio: 0 };
    const ratio = parseFloat(courseStats.practiceRatio);
    return {
      isValid: ratio >= 25,
      ratio
    };
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="text-warm-wood">加载中...</div>
      </div>
    );
  }

  if (!major) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <div className="text-center">
          <p className="text-warm-wood mb-4">专业不存在</p>
          <Button onClick={() => router.push('/major')}>返回列表</Button>
        </div>
      </div>
    );
  }

  const coverage = getGrCoverage();
  const practiceStatus = getPracticeStatus();

  return (
    <div className="min-h-screen bg-cream-white">
      {/* 顶部导航 */}
      <header className="bg-white border-b border-warm-wood/10 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="sm" onClick={() => router.push('/major')}>
                <ArrowLeft className="w-4 h-4" />
                返回
              </Button>
              <div className="h-6 w-px bg-warm-wood/20" />
              <div>
                <h1 className="text-xl font-bold text-warm-wood">{major.name}</h1>
                <p className="text-xs text-warm-wood/60">{major.code} · {major.level}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Tag variant={major.status === 'approved' ? 'success' : 'default'}>
                {major.status === 'approved' ? '已通过' : major.status === 'reviewing' ? '审核中' : '草稿'}
              </Tag>
              
              {/* 导出提示信息 */}
              {exportMessage && (
                <span className="text-sm px-3 py-1 bg-warm-wood/10 rounded-lg">
                  {exportMessage}
                </span>
              )}
              
              {/* 导出到知识库按钮 */}
              <Button 
                variant="outline" 
                size="sm"
                onClick={handleExportToKnowledge}
                disabled={exportingToKnowledge}
              >
                {exportingToKnowledge ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Library className="w-4 h-4" />
                )}
                导出到知识库
              </Button>
              
              <Button variant="outline" size="sm">
                <FileText className="w-4 h-4" />
                导出方案
              </Button>

              {/* 用户头像下拉菜单 */}
              <div className="h-6 w-px bg-warm-wood/20" />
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
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* 合规性概览 */}
        <section className="mb-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <ComplianceCard
              title="毕业要求覆盖"
              value={`${coverage.covered}/${coverage.total}`}
              percentage={coverage.percentage}
              isValid={coverage.covered === coverage.total}
              icon={<Target className="w-5 h-5" />}
            />
            <ComplianceCard
              title="实践学分占比"
              value={`${practiceStatus.ratio.toFixed(1)}%`}
              percentage={String(Math.min(practiceStatus.ratio, 100))}
              isValid={practiceStatus.isValid}
              icon={<BookOpen className="w-5 h-5" />}
              threshold="≥25%"
            />
            <ComplianceCard
              title="培养目标"
              value={goals.length}
              icon={<Target className="w-5 h-5" />}
              isValid={goals.length >= 3}
              threshold="≥3条"
            />
            <ComplianceCard
              title="总学分"
              value={major.totalCredit}
              icon={<BarChart3 className="w-5 h-5" />}
              isValid={major.totalCredit >= 140 && major.totalCredit <= 165}
              threshold="140-165"
            />
          </div>
        </section>

        {/* Tab 切换 - 现在由侧边栏控制，此处仅显示当前 Tab 名称 */}
        <div className="flex items-center justify-between mb-6 border-b border-warm-wood/10 pb-4">
          <h2 className="text-lg font-bold text-warm-wood">
            {activeTab === 'goals' && '培养目标'}
            {activeTab === 'mapping' && '毕业要求映射'}
            {activeTab === 'courses' && '课程体系'}
            {activeTab === 'support-matrix' && '支撑关系矩阵'}
            {activeTab === 'graph' && '知识图谱'}
            {activeTab === 'achievement' && '达成度分析'}
            {activeTab === 'managers' && '协作者管理'}
          </h2>
        </div>

        {/* 内容区域 */}
        {activeTab === 'goals' && (
          <GoalsTab 
            majorId={majorId} 
            goals={goals} 
            onRefresh={fetchMajorData}
          />
        )}
        {activeTab === 'mapping' && (
          <MappingTab 
            majorId={majorId}
            goals={goals}
            grs={STANDARD_GRADUATE_REQUIREMENTS}
            mappings={mappings}
            onRefresh={fetchMajorData}
          />
        )}
        {activeTab === 'courses' && (
          <CoursesTab majorId={majorId} />
        )}
        {activeTab === 'graph' && (
          <GraphTab majorId={majorId} onRefresh={fetchMajorData} onSwitchTab={setActiveTab} />
        )}
        {activeTab === 'support-matrix' && (
          <SupportMatrixTab majorId={majorId} onSwitchTab={setActiveTab} />
        )}
        {activeTab === 'achievement' && (
          <AchievementTab majorId={majorId} />
        )}
        {activeTab === 'managers' && (
          <ManagersTab 
            majorId={majorId}
            managers={managers}
            onRefresh={fetchMajorData}
          />
        )}
      </main>
    </div>
  );
}

// 合规性卡片
function ComplianceCard({ 
  title, 
  value, 
  percentage, 
  isValid, 
  icon, 
  threshold 
}: { 
  title: string;
  value: string | number;
  percentage?: string;
  isValid?: boolean;
  icon: React.ReactNode;
  threshold?: string;
}) {
  return (
    <div className="bg-white rounded-xl border border-warm-wood/10 p-4">
      <div className="flex items-start justify-between mb-3">
        <div className="w-10 h-10 rounded-full bg-warm-wood/5 flex items-center justify-center text-warm-wood/40">
          {icon}
        </div>
        {isValid !== undefined && (
          isValid 
            ? <CheckCircle className="w-5 h-5 text-mint-green" />
            : <AlertTriangle className="w-5 h-5 text-morning-orange" />
        )}
      </div>
      <p className="text-xs text-warm-wood/60 mb-1">{title}</p>
      <p className="text-2xl font-bold text-warm-wood">{value}</p>
      {threshold && (
        <p className="text-xs text-warm-wood/40 mt-1">要求: {threshold}</p>
      )}
    </div>
  );
}

// Tab 按钮
function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      className={`
        px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all
        ${active 
          ? 'bg-morning-orange text-white' 
          : 'text-warm-wood/60 hover:bg-warm-wood/5'
        }
      `}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

// 培养目标 Tab
function GoalsTab({ majorId, goals, onRefresh }: { majorId: string; goals: TrainingGoal[]; onRefresh: () => void }) {
  const [showInput, setShowInput] = useState(false);
  const [inputText, setInputText] = useState('');
  const [useAI, setUseAI] = useState(true);
  const [loading, setLoading] = useState(false);
  const [aiThinking, setAiThinking] = useState<string>('');
  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);
  const [editingGoal, setEditingGoal] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [saving, setSaving] = useState(false);
  
  // 异步任务相关状态
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const [jobStatus, setJobStatus] = useState<any>(null);
  const [pollingInterval, setPollingInterval] = useState<NodeJS.Timeout | null>(null);

  // 清理轮询
  useEffect(() => {
    return () => {
      if (pollingInterval) {
        clearInterval(pollingInterval);
      }
    };
  }, [pollingInterval]);

  // 开始轮询任务状态
  const startPolling = (jobId: string) => {
    const poll = async () => {
      try {
        const response = await authFetch(`/api/majors/${majorId}/jobs?jobId=${jobId}`);
        const data = await response.json();
        
        if (response.ok && data.job) {
          setJobStatus(data.job);
          
          // 如果任务完成或失败，停止轮询
          if (data.job.status === 'completed' || data.job.status === 'failed') {
            if (pollingInterval) {
              clearInterval(pollingInterval);
              setPollingInterval(null);
            }
            
            // 如果完成，刷新数据
            if (data.job.status === 'completed') {
              onRefresh();
              setShowInput(false);
              setInputText('');
              
              // 显示AI思考过程
              if (data.job.outputData?.thinking) {
                setAiThinking(data.job.outputData.thinking);
              }
              if (data.job.outputData?.suggestions) {
                setAiSuggestions(data.job.outputData.suggestions);
              }
            }
          }
        }
      } catch (error) {
        console.error('轮询任务状态失败:', error);
      }
    };
    
    // 立即执行一次
    poll();
    
    // 每2秒轮询一次
    const interval = setInterval(poll, 2000);
    setPollingInterval(interval);
  };

  // AI 生成培养目标（异步）
  const handleCreateGoalsAsync = async () => {
    if (!inputText.trim()) return;

    setLoading(true);
    
    try {
      // 创建异步任务
      const response = await authFetch(`/api/majors/${majorId}/jobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          jobType: 'generate_goals',
          inputData: { content: inputText },
        }),
      });

      const data = await response.json();
      
      if (response.ok) {
        setCurrentJobId(data.jobId);
        setJobStatus({
          status: 'pending',
          progress: 0,
          progressMessage: '任务已创建，等待执行...',
        });
        
        // 开始轮询
        startPolling(data.jobId);
        
        // 提示用户
        alert('任务已在后台开始执行，您可以离开此页面。回来后可查看生成结果。');
      } else {
        alert(data.error || '创建任务失败');
        setLoading(false);
      }
    } catch (error) {
      console.error('创建任务失败:', error);
      alert('创建任务失败，请重试');
      setLoading(false);
    }
  };

  // 同步生成（保留旧方式，供用户选择）
  const handleCreateGoalsSync = async () => {
    if (!inputText.trim()) return;

    setLoading(true);
    setAiThinking('');
    setAiSuggestions([]);
    
    try {
      const response = await authFetch(`/api/majors/${majorId}/goals`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: inputText, useAI }),
      });

      const data = await response.json();

      if (response.ok) {
        // 显示 AI 思考过程
        if (data.thinking) {
          setAiThinking(data.thinking);
        }
        if (data.suggestions && data.suggestions.length > 0) {
          setAiSuggestions(data.suggestions);
        }

        // 检查是否成功解析
        if (data.goals && data.goals.length > 0) {
          setInputText('');
          setShowInput(false);
          onRefresh();
        } else {
          // AI解析失败，显示建议
          if (data.suggestions && data.suggestions.length > 0) {
            alert('AI 解析失败，建议：\n\n' + data.suggestions.join('\n') + '\n\n请手动输入培养目标');
          } else {
            alert('AI 未能解析出培养目标，请手动输入');
          }
        }
      } else {
        alert(data.error || '创建失败');
      }
    } catch (error) {
      console.error('创建培养目标失败:', error);
      alert('创建失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  // 编辑目标
  const handleEditGoal = (goalId: string, content: string) => {
    setEditingGoal(goalId);
    setEditContent(content);
  };

  // 保存编辑
  const handleSaveEdit = async (goalId: string) => {
    setSaving(true);
    try {
      const response = await authFetch(`/api/majors/${majorId}/goals/${goalId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: editContent }),
      });

      if (response.ok) {
        setEditingGoal(null);
        onRefresh();
      } else {
        const error = await response.json();
        alert(error.error || '保存失败');
      }
    } catch (error) {
      console.error('保存失败:', error);
      alert('保存失败');
    } finally {
      setSaving(false);
    }
  };

  // 删除目标
  const handleDeleteGoal = async (goalId: string) => {
    if (!confirm('确定要删除此培养目标吗？')) return;
    
    try {
      const response = await authFetch(`/api/majors/${majorId}/goals/${goalId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        onRefresh();
      } else {
        const error = await response.json();
        alert(error.error || '删除失败');
      }
    } catch (error) {
      console.error('删除失败:', error);
      alert('删除失败');
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-warm-wood">培养目标</h2>
        <Button onClick={() => setShowInput(true)}>
          <Sparkles className="w-4 h-4" />
          AI 生成目标
        </Button>
      </div>

      {/* AI 生成输入框 */}
      {showInput && (
        <div className="bg-white rounded-xl border border-warm-wood/10 p-4 mb-4">
          <div className="mb-3">
            <label className="text-sm font-bold text-warm-wood mb-2 block">培养目标描述</label>
            <textarea
              className="w-full px-4 py-3 rounded-lg border border-warm-wood/20 focus:border-morning-orange outline-none resize-none"
              rows={5}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="请描述本专业的培养目标，例如：&#10;本专业培养德智体美劳全面发展，掌握计算机科学与技术的基本理论、基本知识和基本技能，能在科研部门、教育单位、企事业单位从事计算机系统设计、开发与应用的高级专门人才。&#10;&#10;AI 将自动拆分为标准化的培养目标条目..."
            />
          </div>
          
          {/* 任务状态显示 */}
          {jobStatus && (
            <div className="mb-3 p-3 bg-sky-blue/10 rounded-lg">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2 text-sky-blue">
                  {jobStatus.status === 'running' && <Loader2 className="w-4 h-4 animate-spin" />}
                  {jobStatus.status === 'completed' && <CheckCircle className="w-4 h-4 text-mint-green" />}
                  {jobStatus.status === 'failed' && <AlertTriangle className="w-4 h-4 text-coral-red" />}
                  <span className="text-sm font-medium">
                    {jobStatus.status === 'pending' && '任务等待中...'}
                    {jobStatus.status === 'running' && '正在生成...'}
                    {jobStatus.status === 'completed' && '生成完成！'}
                    {jobStatus.status === 'failed' && '生成失败'}
                  </span>
                </div>
                <span className="text-xs text-warm-wood/60">{jobStatus.progress}%</span>
              </div>
              
              {/* 进度条 */}
              <div className="w-full h-2 bg-warm-wood/10 rounded-full overflow-hidden">
                <div 
                  className={`h-full transition-all duration-300 ${
                    jobStatus.status === 'completed' ? 'bg-mint-green' : 
                    jobStatus.status === 'failed' ? 'bg-coral-red' : 'bg-morning-orange'
                  }`}
                  style={{ width: `${jobStatus.progress}%` }}
                />
              </div>
              
              {jobStatus.progressMessage && (
                <p className="text-xs text-warm-wood/60 mt-1">{jobStatus.progressMessage}</p>
              )}
              
              {jobStatus.status === 'completed' && jobStatus.outputData && (
                <p className="text-xs text-mint-green mt-1">
                  ✓ 成功生成 {jobStatus.outputData.goalsCount} 条培养目标
                </p>
              )}
              
              {jobStatus.status === 'failed' && jobStatus.errorMessage && (
                <p className="text-xs text-coral-red mt-1">
                  ✗ {jobStatus.errorMessage}
                </p>
              )}
            </div>
          )}
          
          {!jobStatus && loading && (
            <div className="mb-3 p-3 bg-sky-blue/10 rounded-lg">
              <div className="flex items-center gap-2 text-sky-blue">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-sm">AI 正在分析和生成培养目标...</span>
              </div>
            </div>
          )}
          
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm text-warm-wood/60">
              <input 
                type="checkbox" 
                checked={useAI} 
                onChange={(e) => setUseAI(e.target.checked)}
                className="rounded"
              />
              使用 AI 智能解析
            </label>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => {
                setShowInput(false);
                setJobStatus(null);
                setCurrentJobId(null);
              }}>
                取消
              </Button>
              {/* 异步生成按钮（推荐） */}
              <Button 
                variant="outline"
                onClick={handleCreateGoalsAsync} 
                disabled={loading || !inputText.trim()}
              >
                <Zap className="w-4 h-4" />
                后台生成
              </Button>
              {/* 同步生成按钮 */}
              <Button 
                onClick={handleCreateGoalsSync} 
                disabled={loading || !inputText.trim()}
              >
                {loading ? '生成中...' : '立即生成'}
              </Button>
            </div>
          </div>
          
          <p className="text-xs text-warm-wood/40 mt-2">
            💡 提示：选择"后台生成"可以在AI生成时离开页面，完成后会自动保存结果
          </p>
        </div>
      )}

      {/* AI 思考过程 */}
      {aiThinking && (
        <div className="mb-4 p-4 bg-sky-blue/5 rounded-xl border border-sky-blue/20">
          <h3 className="font-bold text-warm-wood mb-2 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-sky-blue" />
            AI 分析过程
          </h3>
          <p className="text-sm text-warm-wood/80 whitespace-pre-wrap">{aiThinking}</p>
        </div>
      )}

      {/* AI 建议 */}
      {aiSuggestions.length > 0 && (
        <div className="mb-4 p-4 bg-mint-green/5 rounded-xl border border-mint-green/20">
          <h3 className="font-bold text-warm-wood mb-2 flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-mint-green" />
            改进建议
          </h3>
          <ul className="text-sm text-warm-wood/80 space-y-1">
            {aiSuggestions.map((suggestion, index) => (
              <li key={index} className="flex items-start gap-2">
                <span className="text-mint-green">•</span>
                {suggestion}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 培养目标列表 */}
      <div className="space-y-3">
        {goals.map((goal, index) => (
          <div key={goal.id} className="bg-white rounded-xl border border-warm-wood/10 p-4 group hover:border-warm-wood/20 transition-all">
            {editingGoal === goal.id ? (
              // 编辑模式
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 rounded-full bg-morning-orange/10 flex items-center justify-center text-morning-orange font-bold">
                    {index + 1}
                  </div>
                  <span className="text-sm text-warm-wood/60">编辑中</span>
                </div>
                <textarea
                  className="w-full px-3 py-2 rounded-lg border border-warm-wood/20 focus:border-morning-orange outline-none resize-none text-warm-wood"
                  rows={3}
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                />
                <div className="flex gap-2 mt-2">
                  <Button variant="ghost" size="sm" onClick={() => setEditingGoal(null)}>取消</Button>
                  <Button size="sm" onClick={() => handleSaveEdit(goal.id)} disabled={saving}>
                    {saving ? '保存中...' : '保存'}
                  </Button>
                </div>
              </div>
            ) : (
              // 查看模式
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-morning-orange/10 flex items-center justify-center text-morning-orange font-bold shrink-0">
                  {index + 1}
                </div>
                <p className="flex-1 text-warm-wood">{goal.content}</p>
                <div className="opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                  <button
                    className="p-1 text-warm-wood/40 hover:text-warm-wood"
                    onClick={() => handleEditGoal(goal.id, goal.content)}
                    title="编辑"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    className="p-1 text-warm-wood/40 hover:text-coral-red"
                    onClick={() => handleDeleteGoal(goal.id)}
                    title="删除"
                  >
                    <AlertTriangle className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
        {goals.length === 0 && !showInput && (
          <div className="text-center py-12 text-warm-wood/40">
            <Target className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p>暂无培养目标，点击上方按钮创建</p>
          </div>
        )}
      </div>
    </div>
  );
}

// 毕业要求映射 Tab
function MappingTab({ majorId, goals, grs, mappings, onRefresh }: { 
  majorId: string;
  goals: TrainingGoal[];
  grs: typeof STANDARD_GRADUATE_REQUIREMENTS;
  mappings: Mapping[];
  onRefresh: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [aiReasons, setAiReasons] = useState<MappingWithReason[]>([]);
  const [showReasons, setShowReasons] = useState(false);
  const [saving, setSaving] = useState(false);
  const [aiMessage, setAiMessage] = useState<string>('');

  // 本地编辑状态（用于输入框即时显示）
  const [localEdits, setLocalEdits] = useState<Map<string, string>>(new Map()); // key: "goalId-grId", value: level

  // AI 自动映射（简化版：直接调用，无动画）
  const handleAutoGenerate = async () => {
    setLoading(true);
    setAiMessage('');
    
    try {
      const response = await authFetch(`/api/majors/${majorId}/mappings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoGenerate: true }),
      });

      const data = await response.json();
      
      if (response.ok) {
        // 保存 AI 生成的理由
        if (data.explanations && data.explanations.length > 0) {
          const reasons: MappingWithReason[] = [];
          for (const exp of data.explanations) {
            for (const m of exp.mappings) {
              reasons.push({
                goalId: exp.goalId,
                grId: String(grs.find(g => g.code === m.grCode)?.id || ''),
                grCode: m.grCode,
                grName: m.grName,
                goalContent: exp.goalContent,
                level: m.level,
                reason: m.reason,
              });
            }
          }
          setAiReasons(reasons);
          setShowReasons(true);
        }
        setAiMessage(data.message || `AI 成功生成映射矩阵`);
        
        // 刷新数据
        onRefresh();
      } else {
        alert(data.error || '生成失败');
      }
    } catch (error) {
      console.error('自动生成映射失败:', error);
      alert('生成失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  // 输入框保存
  const handleInputBlur = async (goalId: string, grId: string, inputValue: string) => {
    const key = `${goalId}-${grId}`;
    const upperValue = inputValue.toUpperCase().trim();
    
    // 清除本地编辑状态
    setLocalEdits(prev => {
      const newMap = new Map(prev);
      newMap.delete(key);
      return newMap;
    });
    
    // 只允许 H/M/L 或空
    if (upperValue && !['H', 'M', 'L'].includes(upperValue)) {
      return; // 无效输入，不保存
    }
    
    // 获取当前数据库值
    const currentValue = mappings.find(m => m.goalId === goalId && m.grId === grId)?.level || '';
    
    // 值没变化，不保存
    if (upperValue === currentValue) {
      return;
    }
    
    setSaving(true);
    try {
      const response = await authFetch(`/api/majors/${majorId}/mappings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          goalId, 
          grId, 
          level: upperValue,
          reason: upperValue ? '手动设置' : '',
        }),
      });

      if (response.ok) {
        onRefresh();
      } else {
        const error = await response.json();
        alert(error.error || '保存失败');
      }
    } catch (error) {
      console.error('保存映射失败:', error);
      alert('保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  // 获取单元格显示值
  const getCellValue = (goalId: string, grId: string): string => {
    const key = `${goalId}-${grId}`;
    
    // 1. 优先使用本地编辑值（用户正在输入）
    if (localEdits.has(key)) {
      return localEdits.get(key) || '';
    }
    
    // 2. 显示数据库值
    const mapping = mappings.find(m => m.goalId === goalId && m.grId === grId);
    return mapping?.level || '';
  };

  // 获取单元格背景色
  const getCellBgColor = (value: string): string => {
    switch (value) {
      case 'H': return 'bg-morning-orange/20 border-morning-orange';
      case 'M': return 'bg-mint-green/20 border-mint-green';
      case 'L': return 'bg-sky-blue/20 border-sky-blue';
      default: return 'bg-white border-warm-wood/20';
    }
  };

  // 获取 GR 的简称
  const getGrShortName = (gr: { code: string; name: string }): string => {
    return GR_SHORT_NAMES[gr.code] || gr.name.substring(0, 4);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-bold text-warm-wood">培养目标-毕业要求映射矩阵</h2>
          <p className="text-sm text-warm-wood/60 mt-1">直接在单元格输入 H/M/L，回车或失焦保存</p>
        </div>
        <div className="flex gap-2">
          <Button 
            variant="outline" 
            onClick={onRefresh}
            title="刷新数据"
          >
            <RefreshCw className="w-4 h-4" />
            刷新
          </Button>
          {aiReasons.length > 0 && (
            <Button
              variant="outline"
              onClick={() => setShowReasons(!showReasons)}
            >
              {showReasons ? '隐藏' : '查看'} AI 分析理由
            </Button>
          )}
          <Button 
            onClick={handleAutoGenerate} 
            disabled={loading || goals.length === 0}
            title={goals.length === 0 ? '请先添加培养目标' : ''}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {loading ? '生成中...' : 'AI 自动映射'}
          </Button>
        </div>
      </div>

      {/* 数据状态提示 */}
      <div className="mb-4 p-3 bg-sky-blue/5 rounded-lg border border-sky-blue/10 text-sm">
        <div className="flex items-center gap-4 text-warm-wood/70">
          <span>培养目标: <strong className="text-morning-orange">{goals.length}</strong> 项</span>
          <span>毕业要求: <strong className="text-mint-green">{grs.length}</strong> 项（固定）</span>
          <span>映射关系: <strong>{mappings.length}</strong> 条</span>
        </div>
      </div>

      {/* 数据缺失提示 */}
      {goals.length === 0 && (
        <div className="mb-4 p-4 bg-coral-red/10 rounded-lg border border-coral-red/20">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-5 h-5 text-coral-red mt-0.5" />
            <div>
              <p className="font-bold text-coral-red">无法生成映射矩阵</p>
              <ul className="text-sm text-coral-red/80 mt-1 list-disc list-inside">
                <li>请先在「培养目标」Tab 添加培养目标</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* 动画进度提示 */}
      {/* AI 消息 */}
      {aiMessage && (
        <div className="mb-4 p-3 bg-mint-green/10 rounded-lg text-mint-green text-sm flex items-center gap-2">
          <span>✅</span>
          {aiMessage}
        </div>
      )}

      {/* 映射矩阵 */}
      <div className="bg-white rounded-xl border border-warm-wood/10 overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-warm-wood/20">
              <th className="p-3 text-left text-warm-wood font-bold w-40 sticky left-0 bg-white z-10 border-r border-warm-wood/10">培养目标</th>
              {grs.map((gr) => (
                <th key={gr.id} className="p-2 text-center text-warm-wood font-bold min-w-[60px] border-r border-warm-wood/10 last:border-r-0">
                  <div className="text-xs font-bold">{gr.code}</div>
                  <div className="text-[10px] text-warm-wood/60 mt-0.5">{getGrShortName(gr)}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {goals.map((goal, index) => (
              <tr key={goal.id} className="border-b border-warm-wood/10">
                <td className="p-3 text-warm-wood sticky left-0 bg-white z-10 border-r border-warm-wood/10">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-morning-orange">目标{index + 1}</span>
                    <span className="text-xs text-warm-wood/60 truncate max-w-[150px]" title={goal.content}>
                      {goal.content.substring(0, 20)}...
                    </span>
                  </div>
                </td>
                {grs.map((gr) => {
                  const value = getCellValue(String(goal.id), String(gr.id));
                  const key = `${goal.id}-${gr.id}`;
                  
                  return (
                    <td key={gr.id} className="p-1 text-center border-r border-warm-wood/5 last:border-r-0">
                      <input
                        type="text"
                        maxLength={1}
                        value={value}
                        onChange={(e) => {
                          // 本地更新，立即显示用户输入
                          const v = e.target.value.toUpperCase();
                          setLocalEdits(prev => {
                            const newMap = new Map(prev);
                            newMap.set(key, v);
                            return newMap;
                          });
                        }}
                        onBlur={(e) => {
                          handleInputBlur(String(goal.id), String(gr.id), e.target.value);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                        disabled={loading || saving}
                        className={`
                          w-10 h-10 text-center text-sm font-bold rounded border-2
                          focus:outline-none focus:ring-2 focus:ring-morning-orange/50
                          transition-all duration-200
                          ${getCellBgColor(value)}
                          ${loading ? 'bg-gray-100 cursor-wait' : 'cursor-text'}
                        `}
                        placeholder="-"
                        title="输入 H/M/L 或留空"
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
            {goals.length === 0 && (
              <tr>
                <td colSpan={grs.length + 1} className="p-8 text-center text-warm-wood/40">
                  请先添加培养目标
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* 图例 */}
      <div className="flex items-center gap-4 mt-4 text-sm text-warm-wood/60">
        <span>填写说明:</span>
        <span className="flex items-center gap-1">
          <span className="w-6 h-6 rounded border-2 border-morning-orange bg-morning-orange/20 text-center text-xs font-bold">H</span>
          强相关
        </span>
        <span className="flex items-center gap-1">
          <span className="w-6 h-6 rounded border-2 border-mint-green bg-mint-green/20 text-center text-xs font-bold">M</span>
          中相关
        </span>
        <span className="flex items-center gap-1">
          <span className="w-6 h-6 rounded border-2 border-sky-blue bg-sky-blue/20 text-center text-xs font-bold">L</span>
          弱相关
        </span>
        <span className="flex items-center gap-1 ml-4">
          <Info className="w-4 h-4" />
          直接在单元格输入 H/M/L
        </span>
      </div>

      {/* 指标点分解 */}
      <div className="mt-6">
        <h3 className="font-bold text-warm-wood mb-3 flex items-center gap-2">
          <Target className="w-4 h-4 text-mint-green" />
          毕业要求指标点分解（固定36项）
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {grs.map(gr => {
            const indicators = STANDARD_INDICATORS.filter(i => i.grId === gr.id);
            return (
              <div key={gr.id} className="bg-white rounded-lg border border-warm-wood/10 p-3">
                <div className="flex items-center gap-2 mb-2 pb-2 border-b border-warm-wood/10">
                  <span className="font-bold text-sky-blue">{gr.code}</span>
                  <span className="text-sm text-warm-wood">{gr.name}</span>
                </div>
                <div className="space-y-1">
                  {indicators.map(ind => (
                    <div key={ind.id} className="flex items-start gap-2 text-sm">
                      <span className="text-mint-green font-mono text-xs mt-0.5">{ind.code}</span>
                      <div className="flex-1">
                        <div className="text-warm-wood">{ind.name}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* AI 分析理由 */}
      {showReasons && aiReasons.length > 0 && (
        <div className="mt-6 p-4 bg-sky-blue/5 rounded-xl border border-sky-blue/20">
          <h3 className="font-bold text-warm-wood mb-3 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-sky-blue" />
            AI 映射分析理由
          </h3>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {aiReasons.map((reason, index) => {
              const reasonGoalId = String(reason.goalId);
              const reasonGrId = String(reason.grId);
              const goal = goals.find(g => String(g.id) === reasonGoalId);
              const gr = grs.find(g => String(g.id) === reasonGrId);
              
              return (
                <div key={index} className="p-3 bg-white rounded-lg text-sm">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-bold text-morning-orange">
                      目标{goal ? goals.indexOf(goal) + 1 : '?'}
                    </span>
                    <span className="text-warm-wood/60">→</span>
                    <span className="font-bold text-sky-blue">{gr?.code || reason.grId}</span>
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                      reason.level === 'H' ? 'bg-morning-orange text-white' :
                      reason.level === 'M' ? 'bg-mint-green text-white' :
                      'bg-sky-blue text-white'
                    }`}>
                      {reason.level}
                    </span>
                  </div>
                  <p className="text-warm-wood/80">{reason.reason || '无说明'}</p>
                  {reason.goalContent && (
                    <p className="text-warm-wood/60 text-xs mt-1 truncate">
                      目标内容: {reason.goalContent}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 保存状态 */}
      {saving && (
        <div className="fixed bottom-4 right-4 bg-morning-orange text-white px-4 py-2 rounded-lg shadow-lg flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          保存中...
        </div>
      )}
    </div>
  );
}

// 课程体系 Tab
function CoursesTab({ majorId }: { majorId: string }) {
  const [courses, setCourses] = useState<any[]>([]);
  const [stats, setStats] = useState<CourseStatistics | null>(null);
  const [loading, setLoading] = useState(true);
  
  // 流式生成状态
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateProgress, setGenerateProgress] = useState(0);
  const [generateStage, setGenerateStage] = useState('');
  const [generateMessage, setGenerateMessage] = useState('');
  const [generatedCourses, setGeneratedCourses] = useState<any[]>([]);
  
  // 课程目标生成状态
  const [isGeneratingObjectives, setIsGeneratingObjectives] = useState(false);
  const [objectivesProgress, setObjectivesProgress] = useState(0);
  const [objectivesMessage, setObjectivesMessage] = useState('');
  
  // 展开课程目标详情
  const [expandedCourse, setExpandedCourse] = useState<string | null>(null);
  
  // 授权相关状态
  const [authorizingCourse, setAuthorizingCourse] = useState<any | null>(null);
  const [showAuthDialog, setShowAuthDialog] = useState(false);
  const [searchTeacher, setSearchTeacher] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [courseTeachers, setCourseTeachers] = useState<any[]>([]);
  const [allTeachers, setAllTeachers] = useState<any[]>([]); // 同校教师列表
  const [loadingTeachers, setLoadingTeachers] = useState(false);

  useEffect(() => {
    fetchCourses();
  }, [majorId]);

  const fetchCourses = async () => {
    try {
      const response = await authFetch(`/api/majors/${majorId}/courses`);
      const data = await response.json();
      setCourses(data.courses || []);
      setStats(data.statistics);
    } catch (error) {
      console.error('获取课程列表失败:', error);
    } finally {
      setLoading(false);
    }
  };

  // 打开授权对话框
  const handleOpenAuth = async (course: any) => {
    setAuthorizingCourse(course);
    setShowAuthDialog(true);
    setSearchTeacher('');
    setSearchResults([]);
    
    // 获取已授权老师
    try {
      const response = await authFetch(`/api/courses/${course.id}/teachers`);
      const data = await response.json();
      setCourseTeachers(data.data || []);
    } catch (error) {
      console.error('获取授权列表失败:', error);
    }
    
    // 获取同校教师列表
    setLoadingTeachers(true);
    try {
      const response = await authFetch('/api/users/search?keyword=&role=teacher');
      const data = await response.json();
      setAllTeachers(data.data || []);
    } catch (error) {
      console.error('获取同校教师失败:', error);
    } finally {
      setLoadingTeachers(false);
    }
  };

  // 搜索老师
  const handleSearchTeacher = async (keyword: string) => {
    setSearchTeacher(keyword);
    if (!keyword.trim()) {
      setSearchResults([]);
      return;
    }

    try {
      const response = await authFetch(`/api/users/search?keyword=${encodeURIComponent(keyword)}&role=teacher`);
      const data = await response.json();
      setSearchResults(data.data || []);
    } catch (error) {
      console.error('搜索老师失败:', error);
    }
  };

  // 授权老师
  const handleAuthorizeTeacher = async (teacherId: string, role: 'main_teacher' | 'teacher' = 'teacher') => {
    if (!authorizingCourse) return;

    try {
      const response = await authFetch(`/api/courses/${authorizingCourse.id}/teachers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teacherId, role }),
      });

      const data = await response.json();
      if (data.success) {
        // 刷新授权列表
        const listResponse = await authFetch(`/api/courses/${authorizingCourse.id}/teachers`);
        const listData = await listResponse.json();
        setCourseTeachers(listData.data || []);
        setSearchTeacher('');
        setSearchResults([]);
      } else {
        alert(data.error || '授权失败');
      }
    } catch (error) {
      console.error('授权失败:', error);
      alert('授权失败');
    }
  };

  // 取消授权
  const handleRemoveTeacher = async (teacherId: string) => {
    if (!authorizingCourse) return;
    if (!confirm('确定取消该老师的课程授权？')) return;

    try {
      const response = await authFetch(`/api/courses/${authorizingCourse.id}/teachers?teacherId=${teacherId}`, {
        method: 'DELETE',
      });

      const data = await response.json();
      if (data.success) {
        setCourseTeachers(courseTeachers.filter((t: any) => t.teacher_id !== teacherId));
      } else {
        alert(data.error || '取消授权失败');
      }
    } catch (error) {
      console.error('取消授权失败:', error);
      alert('取消授权失败');
    }
  };

  // 流式生成课程
  const handleAutoGenerate = async () => {
    setIsGenerating(true);
    setGenerateProgress(0);
    setGenerateStage('初始化');
    setGenerateMessage('准备生成课程体系...');
    setGeneratedCourses([]);

    try {
      // 使用正确的 localStorage key (accessToken)
      const token = localStorage.getItem('accessToken');

      if (!token) {
        throw new Error('未登录，请先登录');
      }

      console.log('[handleAutoGenerate] 开始生成课程，majorId:', majorId);

      const response = await fetch(`/api/majors/${majorId}/courses/generate-stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
      });

      console.log('[handleAutoGenerate] API 响应状态:', response.status);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[handleAutoGenerate] API 错误:', response.status, errorText);
        throw new Error(`请求失败 (${response.status}): ${errorText || '未知错误'}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('无法读取响应流');
      }

      const decoder = new TextDecoder();
      let buffer = '';
      let hasError = false;
      let isComplete = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              console.log('[handleAutoGenerate] 收到事件:', data.type, data);

              switch (data.type) {
                case 'progress':
                  setGenerateProgress(data.progress);
                  setGenerateStage(data.stage);
                  setGenerateMessage(data.message);
                  break;

                case 'plan':
                  console.log('[handleAutoGenerate] 课程规划完成');
                  setGenerateMessage('课程规划完成，开始生成详细课程...');
                  break;

                case 'course':
                  // 新课程生成，添加到列表
                  console.log('[handleAutoGenerate] 新课程:', data.course?.name);
                  setGeneratedCourses(prev => [...prev, data.course]);
                  break;

                case 'warning':
                  console.warn('[handleAutoGenerate] 生成警告:', data.message);
                  // 可以选择显示警告但不停止生成
                  break;

                case 'complete':
                  console.log('[handleAutoGenerate] 生成完成:', data.stats);
                  setGenerateProgress(100);
                  setGenerateStage('完成');
                  setGenerateMessage(data.message);
                  isComplete = true;
                  // 延迟关闭，让用户看到完成状态
                  setTimeout(() => {
                    setIsGenerating(false);
                    fetchCourses();
                  }, 1500);
                  break;

                case 'error':
                  console.error('[handleAutoGenerate] 错误事件:', data.message);
                  alert(`生成失败：${data.message}`);
                  hasError = true;
                  setIsGenerating(false);
                  break;
              }
            } catch (parseError) {
              console.error('[handleAutoGenerate] 解析 SSE 数据失败:', parseError);
              console.error('[handleAutoGenerate] 问题数据:', line);
            }
          }
        }

        // 如果没有错误也没有完成，可能是连接中断
        if (!hasError && !isComplete && generatedCourses.length > 0 && done) {
          console.warn('[handleAutoGenerate] 连接可能意外中断');
          alert(`生成过程中断，但已保存 ${generatedCourses.length} 门课程。请检查课程列表。`);
          setIsGenerating(false);
        }
      }

      if (!hasError && !isComplete) {
        console.error('[handleAutoGenerate] 生成未正常完成');
        alert('生成失败，未收到完成信号，请重试');
        setIsGenerating(false);
      }

    } catch (error) {
      console.error('[handleAutoGenerate] 流式生成课程失败:', error);
      alert(`生成失败：${error instanceof Error ? error.message : '未知错误'}，请重试`);
      setIsGenerating(false);
    }
  };
  
  // 流式生成课程目标
  const handleGenerateObjectives = async () => {
    console.log('[handleGenerateObjectives] 开始, courses.length:', courses.length);
    
    if (courses.length === 0) {
      alert('请先生成课程体系');
      return;
    }
    
    setIsGeneratingObjectives(true);
    setObjectivesProgress(0);
    setObjectivesMessage('准备生成课程目标...');
    
    try {
      const token = localStorage.getItem('accessToken');
      if (!token) {
        throw new Error('未登录，请先登录');
      }
      
      console.log('[handleGenerateObjectives] 发送请求...');
      const response = await fetch(`/api/majors/${majorId}/objectives/generate-stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
      });
      
      console.log('[handleGenerateObjectives] 响应状态:', response.status);
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('[handleGenerateObjectives] 错误:', errorText);
        throw new Error(`请求失败: ${errorText}`);
      }
      
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('无法读取响应流');
      }
      
      const decoder = new TextDecoder();
      let buffer = '';
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          console.log('[handleGenerateObjectives] 流结束');
          break;
        }
        
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              console.log('[handleGenerateObjectives] 收到数据:', data);
              
              if (data.progress !== undefined) {
                setObjectivesProgress(data.progress);
              }
              if (data.message) {
                setObjectivesMessage(data.message);
              }
              if (data.type === 'complete') {
                setObjectivesMessage(`完成！成功生成 ${data.generatedCount || 0} 门课程目标`);
                // 刷新课程列表
                await fetchCourses();
              }
              if (data.error) {
                throw new Error(data.error);
              }
            } catch (e) {
              if (e instanceof SyntaxError) continue;
              throw e;
            }
          }
        }
      }
      
      setIsGeneratingObjectives(false);
      
    } catch (error) {
      console.error('[handleGenerateObjectives] 生成课程目标失败:', error);
      alert(`生成失败：${error instanceof Error ? error.message : '未知错误'}`);
      setIsGeneratingObjectives(false);
    }
  };

  // 按学期分组
  const coursesBySemester = courses.reduce<Record<number, typeof courses>>((acc, course) => {
    if (!acc[course.semester]) {
      acc[course.semester] = [];
    }
    acc[course.semester].push(course);
    return acc;
  }, {});

  const typeColors: Record<string, string> = {
    '通识教育': 'bg-sky-blue/20 text-sky-blue',
    '学科基础': 'bg-mint-green/20 text-mint-green',
    '专业核心': 'bg-morning-orange/20 text-morning-orange',
    '专业选修': 'bg-warm-wood/20 text-warm-wood',
    '实践教学': 'bg-coral-red/20 text-coral-red',
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-warm-wood">课程体系</h2>
        <div className="flex gap-2">
          <Button 
            onClick={handleAutoGenerate} 
            disabled={loading || isGenerating}
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                生成中 {generateProgress}%
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                AI 生成课程
              </>
            )}
          </Button>
          <Button 
            variant="outline"
            onClick={handleGenerateObjectives} 
            disabled={loading || isGeneratingObjectives || courses.length === 0}
          >
            {isGeneratingObjectives ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {objectivesProgress}%
              </>
            ) : (
              <>
                <Target className="w-4 h-4" />
                生成课程目标
              </>
            )}
          </Button>
        </div>
      </div>
      
      {/* 课程目标生成进度 */}
      {isGeneratingObjectives && (
        <div className="mb-4 p-4 bg-cream-white rounded-lg border border-warm-wood/20">
          <div className="flex items-center gap-2 mb-2">
            <Loader2 className="w-4 h-4 animate-spin text-morning-orange" />
            <span className="text-sm text-warm-wood">{objectivesMessage}</span>
          </div>
          <div className="w-full h-2 bg-warm-wood/10 rounded-full overflow-hidden">
            <div 
              className="h-full bg-morning-orange transition-all duration-300"
              style={{ width: `${objectivesProgress}%` }}
            />
          </div>
        </div>
      )}
      
      {/* 课程目标统计 */}
      {stats && stats.totalObjectives && stats.totalObjectives > 0 && (
        <div className="mb-4 p-3 bg-mint-green/10 rounded-lg border border-mint-green/20">
          <div className="flex items-center gap-2 text-sm">
            <Target className="w-4 h-4 text-mint-green" />
            <span className="text-mint-green">
              已生成 {stats.totalObjectives} 个课程目标，覆盖 {stats.coursesWithObjectives ?? 0}/{stats.totalCourses ?? 0} 门课程
            </span>
          </div>
        </div>
      )}
      
      {/* 流式生成进度条 */}
      {isGenerating && (
        <div className="bg-white rounded-xl border border-morning-orange/30 p-4 mb-6">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-full bg-morning-orange/20 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-morning-orange animate-pulse" />
            </div>
            <div className="flex-1">
              <p className="font-bold text-warm-wood">{generateStage}</p>
              <p className="text-sm text-warm-wood/60">{generateMessage}</p>
            </div>
            <span className="text-lg font-bold text-morning-orange">{generateProgress}%</span>
          </div>
          
          {/* 进度条 */}
          <div className="w-full bg-warm-wood/10 rounded-full h-2 mb-3">
            <div 
              className="bg-morning-orange h-2 rounded-full transition-all duration-300"
              style={{ width: `${generateProgress}%` }}
            />
          </div>

          {/* 已生成的课程 */}
          {generatedCourses.length > 0 && (
            <div className="max-h-40 overflow-y-auto">
              <p className="text-xs text-warm-wood/60 mb-2">
                已生成 {generatedCourses.length} 门课程
              </p>
              <div className="flex flex-wrap gap-1">
                {generatedCourses.slice(-10).map((course, idx) => (
                  <span 
                    key={idx}
                    className="text-xs px-2 py-1 rounded bg-mint-green/10 text-mint-green"
                  >
                    {course.name}
                  </span>
                ))}
                {generatedCourses.length > 10 && (
                  <span className="text-xs px-2 py-1 rounded bg-warm-wood/10 text-warm-wood/60">
                    +{generatedCourses.length - 10} 更多
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 学分统计 */}
      {stats && (
        <div className="grid grid-cols-5 gap-2 mb-6">
          {Object.entries(stats.creditByType).map(([type, credit]) => (
            <div key={type} className="bg-white rounded-lg border border-warm-wood/10 p-3 text-center">
              <p className="text-xs text-warm-wood/60 mb-1">{type}</p>
              <p className="text-lg font-bold text-warm-wood">{credit}</p>
              <p className="text-xs text-warm-wood/40">学分</p>
            </div>
          ))}
        </div>
      )}

      {/* 学期课程列表 */}
      <div className="space-y-4">
        {Object.entries(coursesBySemester).map(([semester, semesterCourses]) => (
          <div key={semester} className="bg-white rounded-xl border border-warm-wood/10 overflow-hidden">
            <div className="bg-warm-wood/5 px-4 py-2 border-b border-warm-wood/10">
              <h3 className="font-bold text-warm-wood">第 {semester} 学期</h3>
              <p className="text-xs text-warm-wood/60">
                学分: {semesterCourses.reduce((sum, c) => sum + c.credit, 0).toFixed(1)}
              </p>
            </div>
            <div className="p-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                {semesterCourses.map((course) => (
                  <div 
                    key={course.id} 
                    className="p-3 rounded-lg bg-white border border-warm-wood/10 hover:border-morning-orange/30 transition-colors"
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1">
                        <p className="text-sm font-bold text-warm-wood">{course.name}</p>
                        <p className="text-xs text-warm-wood/60">{course.credit} 学分 · {course.hour} 学时</p>
                      </div>
                      <Tag 
                        className={typeColors[course.type] || ''}
                        size="sm"
                      >
                        {course.type}
                      </Tag>
                    </div>
                    
                    {/* 课程目标展示 */}
                    {course.objectives && course.objectives.length > 0 && (
                      <div className="mb-2">
                        <button
                          onClick={() => setExpandedCourse(expandedCourse === course.id ? null : course.id)}
                          className="flex items-center gap-1 text-xs text-mint-green hover:text-mint-green/80"
                        >
                          <Target className="w-3 h-3" />
                          <span>{course.objectives.length} 个课程目标</span>
                          {expandedCourse === course.id ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>
                        
                        {expandedCourse === course.id && (
                          <div className="mt-2 space-y-1 pl-4">
                            {course.objectives.map((obj: any, idx: number) => (
                              <div key={obj.id || idx} className="text-xs text-warm-wood/80 flex items-start gap-2">
                                <span className="text-mint-green font-medium shrink-0">CO{obj.orderIndex || idx + 1}</span>
                                <span className="flex-1">{obj.content}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    
                    {/* 已授权老师 */}
                    {course.teachers && course.teachers.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-2">
                        {course.teachers.map((t: any) => (
                          <span 
                            key={t.teacher_id}
                            className="text-xs px-2 py-0.5 rounded-full bg-mint-green/10 text-mint-green flex items-center gap-1"
                          >
                            <span>{t.teacher_name}</span>
                            {t.role === 'main_teacher' && (
                              <span className="text-morning-orange">(主讲)</span>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                    
                    {/* 操作按钮 */}
                    <div className="flex gap-2">
                      <Link 
                        href={`/course/${course.id}`}
                        className="flex-1 text-center text-xs px-2 py-1.5 rounded bg-morning-orange/10 text-morning-orange hover:bg-morning-orange/20 transition-colors"
                      >
                        进入课程
                      </Link>
                      <button
                        onClick={() => handleOpenAuth(course)}
                        className="flex items-center gap-1 text-xs px-2 py-1.5 rounded bg-sky-blue/10 text-sky-blue hover:bg-sky-blue/20 transition-colors"
                      >
                        <UserPlus className="w-3 h-3" />
                        授权
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      {courses.length === 0 && (
        <div className="text-center py-12 text-warm-wood/40">
          <BookOpen className="w-12 h-12 mx-auto mb-3 opacity-20" />
          <p>暂无课程，点击上方按钮生成</p>
        </div>
      )}

      {/* 授权对话框 */}
      {showAuthDialog && authorizingCourse && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-cream-white rounded-xl p-6 w-full max-w-md max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-warm-wood">授权课程负责人</h3>
              <button 
                onClick={() => {
                  setShowAuthDialog(false);
                  setAuthorizingCourse(null);
                  setSearchTeacher('');
                  setSearchResults([]);
                }}
                className="text-warm-wood/40 hover:text-warm-wood"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-warm-wood/60 mb-4">
              课程：{authorizingCourse.name}
            </p>

            {/* 已授权老师 */}
            <div className="mb-4">
              <p className="text-sm font-medium text-warm-wood mb-2">已授权老师</p>
              {courseTeachers.length === 0 ? (
                <p className="text-sm text-warm-wood/40">暂未授权</p>
              ) : (
                <div className="space-y-2">
                  {courseTeachers.map((t: any) => (
                    <div key={t.id} className="flex items-center justify-between p-2 bg-warm-wood/5 rounded">
                      <div>
                        <span className="text-sm text-warm-wood">{t.teacher_name}</span>
                        {t.role === 'main_teacher' && (
                          <Tag variant="warning" size="sm" className="ml-2">主讲</Tag>
                        )}
                      </div>
                      <button
                        onClick={() => handleRemoveTeacher(t.teacher_id)}
                        className="text-coral-red hover:text-coral-red/80"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 同校教师列表 */}
            <div className="mb-4">
              <div className="flex items-center gap-2 mb-2">
                <p className="text-sm font-medium text-warm-wood">同校教师</p>
                <span className="text-xs text-warm-wood/40">（点击授权）</span>
              </div>
              
              {loadingTeachers ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="w-5 h-5 text-morning-orange animate-spin" />
                </div>
              ) : allTeachers.length === 0 ? (
                <p className="text-sm text-warm-wood/40 py-2">暂无同校教师</p>
              ) : (
                <div className="border border-warm-wood/10 rounded-lg max-h-48 overflow-y-auto">
                  {allTeachers.map((teacher: any) => {
                    // 检查是否已授权
                    const isAuthorized = courseTeachers.some(
                      (t: any) => t.teacher_id === teacher.id
                    );
                    const currentRole = courseTeachers.find(
                      (t: any) => t.teacher_id === teacher.id
                    )?.role;
                    
                    return (
                      <div 
                        key={teacher.id}
                        className="flex items-center justify-between p-2 hover:bg-warm-wood/5 border-b border-warm-wood/5 last:border-0"
                      >
                        <div className="flex items-center gap-2">
                          <div>
                            <p className="text-sm text-warm-wood">{teacher.name}</p>
                            <p className="text-xs text-warm-wood/40">{teacher.email}</p>
                          </div>
                          {isAuthorized && (
                            <Tag variant={currentRole === 'main_teacher' ? 'warning' : 'success'} size="sm">
                              {currentRole === 'main_teacher' ? '主讲' : '已授权'}
                            </Tag>
                          )}
                        </div>
                        <div className="flex gap-1">
                          <button
                            onClick={() => handleAuthorizeTeacher(teacher.id, 'main_teacher')}
                            disabled={isAuthorized && currentRole === 'main_teacher'}
                            className={`text-xs px-2 py-1 rounded ${
                              isAuthorized && currentRole === 'main_teacher'
                                ? 'bg-warm-wood/10 text-warm-wood/40 cursor-not-allowed'
                                : 'bg-morning-orange text-white hover:bg-morning-orange/80'
                            }`}
                          >
                            设为主讲
                          </button>
                          <button
                            onClick={() => handleAuthorizeTeacher(teacher.id, 'teacher')}
                            disabled={isAuthorized && currentRole === 'teacher'}
                            className={`text-xs px-2 py-1 rounded ${
                              isAuthorized && currentRole === 'teacher'
                                ? 'bg-warm-wood/10 text-warm-wood/40 cursor-not-allowed'
                                : 'bg-sky-blue text-white hover:bg-sky-blue/80'
                            }`}
                          >
                            设为教师
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 搜索老师 */}
            <div className="border-t border-warm-wood/10 pt-4">
              <p className="text-sm font-medium text-warm-wood mb-2">搜索添加</p>
              <input
                type="text"
                value={searchTeacher}
                onChange={(e) => handleSearchTeacher(e.target.value)}
                placeholder="输入老师姓名、邮箱或工号搜索"
                className="w-full px-3 py-2 border border-warm-wood/20 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-morning-orange/50"
              />
              
              {searchResults.length > 0 && (
                <div className="mt-2 border border-warm-wood/10 rounded-lg max-h-40 overflow-y-auto">
                  {searchResults.map((teacher: any) => {
                    const isAuthorized = courseTeachers.some(
                      (t: any) => t.teacher_id === teacher.id
                    );
                    
                    return (
                      <div 
                        key={teacher.id}
                        className="flex items-center justify-between p-2 hover:bg-warm-wood/5 border-b border-warm-wood/5 last:border-0"
                      >
                        <div>
                          <p className="text-sm text-warm-wood">{teacher.name}</p>
                          <p className="text-xs text-warm-wood/40">{teacher.email}</p>
                        </div>
                        <div className="flex gap-1">
                          <button
                            onClick={() => handleAuthorizeTeacher(teacher.id, 'main_teacher')}
                            className="text-xs px-2 py-1 rounded bg-morning-orange text-white hover:bg-morning-orange/80"
                          >
                            设为主讲
                          </button>
                          <button
                            onClick={() => handleAuthorizeTeacher(teacher.id, 'teacher')}
                            className="text-xs px-2 py-1 rounded bg-sky-blue text-white hover:bg-sky-blue/80"
                          >
                            设为教师
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 底部按钮 */}
            <div className="mt-6 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setShowAuthDialog(false);
                  setAuthorizingCourse(null);
                  setSearchTeacher('');
                  setSearchResults([]);
                }}
              >
                完成
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// 知识图谱 Tab
function GraphTab({ majorId, onRefresh, onSwitchTab }: { majorId: string; onRefresh: () => void; onSwitchTab?: (tab: string) => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statistics, setStatistics] = useState<{
    goalsCount: number;
    grsCount: number;
    mappingsCount: number;
    coursesCount: number;
    indicatorsCount: number;
    objectivesCount?: number;
    supportsCount?: number;
  } | null>(null);
  const [graphType, setGraphType] = useState<'full' | 'goal-gr' | 'course-indicator'>('goal-gr');
  
  // 生成状态
  const [generatingObjectives, setGeneratingObjectives] = useState(false);
  const [generatingSupports, setGeneratingSupports] = useState(false);
  const [generateProgress, setGenerateProgress] = useState<string>('');

  const fetchGraphStats = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await authFetch(`/api/majors/${majorId}/knowledge-graph?type=${graphType}`);
      const data = await response.json();

      if (response.ok && data.success) {
        setStatistics(data.data.statistics);
      } else {
        setError(data.error || '获取知识图谱失败');
      }
    } catch (err) {
      console.error('获取知识图谱失败:', err);
      setError('获取知识图谱失败');
    } finally {
      setLoading(false);
    }
  };

  // 生成课程目标（流式）
  const handleGenerateObjectives = async () => {
    if (!statistics?.coursesCount) {
      alert('请先生成课程体系');
      return;
    }
    
    setGeneratingObjectives(true);
    setGenerateProgress('正在初始化...');
    
    try {
      const token = localStorage.getItem('accessToken');
      
      const response = await fetch(`/api/majors/${majorId}/objectives/generate-stream`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      
      if (!response.ok) {
        throw new Error('请求失败');
      }
      
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      
      if (!reader) {
        throw new Error('无法读取响应流');
      }
      
      let generatedCount = 0;
      let totalCourses = 0;
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const text = decoder.decode(value);
        const lines = text.split('\n\n');
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              switch (data.type) {
                case 'start':
                  totalCourses = data.totalCourses;
                  setGenerateProgress(`开始为 ${data.totalCourses} 门课程生成目标...`);
                  break;
                case 'progress':
                  const emoji = data.status === 'success' ? '✅' : 
                               data.status === 'skipped' ? '⏭️' : 
                               data.status === 'failed' ? '❌' : '⏳';
                  setGenerateProgress(`${emoji} [${data.current}/${data.total}] ${data.message}`);
                  if (data.status === 'success') {
                    generatedCount++;
                  }
                  break;
                case 'complete':
                  setGenerateProgress(`✅ ${data.message}`);
                  fetchGraphStats();
                  break;
                case 'error':
                  setError(data.message);
                  setGenerateProgress('');
                  break;
              }
            } catch (e) {
              // 忽略解析错误
            }
          }
        }
      }
    } catch (err) {
      console.error('生成课程目标失败:', err);
      setError('生成课程目标失败');
      setGenerateProgress('');
    } finally {
      setGeneratingObjectives(false);
      setTimeout(() => setGenerateProgress(''), 5000);
    }
  };

  // 生成课程-指标点支撑关系（流式）
  const handleGenerateSupports = async () => {
    if (!statistics?.objectivesCount) {
      alert('请先生成课程目标');
      return;
    }
    
    if (!statistics?.indicatorsCount) {
      alert('毕业要求指标点不存在，请先完成毕业要求设置');
      return;
    }
    
    setGeneratingSupports(true);
    setGenerateProgress('正在初始化...');
    
    try {
      const token = localStorage.getItem('accessToken');
      
      const response = await fetch(`/api/majors/${majorId}/supports/generate-stream`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      
      if (!response.ok) {
        throw new Error('请求失败');
      }
      
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      
      if (!reader) {
        throw new Error('无法读取响应流');
      }
      
      let supportsCount = 0;
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const text = decoder.decode(value);
        const lines = text.split('\n\n');
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              switch (data.type) {
                case 'start':
                  setGenerateProgress(data.message);
                  break;
                case 'progress':
                  const emoji = data.status === 'success' ? '✅' : 
                               data.status === 'skipped' ? '⏭️' : 
                               data.status === 'failed' ? '❌' : '⏳';
                  setGenerateProgress(`${emoji} [${data.current}/${data.total}] ${data.message}`);
                  if (data.status === 'success') {
                    supportsCount += data.relationsCount || 0;
                  }
                  break;
                case 'complete':
                  setGenerateProgress(`✅ ${data.message}`);
                  fetchGraphStats();
                  break;
                case 'error':
                  setError(data.message);
                  setGenerateProgress('');
                  break;
              }
            } catch (e) {
              // 忽略解析错误
            }
          }
        }
      }
    } catch (err) {
      console.error('生成支撑关系失败:', err);
      setError('生成支撑关系失败');
      setGenerateProgress('');
    } finally {
      setGeneratingSupports(false);
      setTimeout(() => setGenerateProgress(''), 5000);
    }
  };

  useEffect(() => {
    fetchGraphStats();
  }, [majorId, graphType]);

  // 计算数据完整度
  const dataCompleteness = statistics ? {
    hasGoals: (statistics.goalsCount || 0) > 0,
    hasGRs: (statistics.grsCount || 0) > 0,
    hasMappings: (statistics.mappingsCount || 0) > 0,
    hasCourses: (statistics.coursesCount || 0) > 0,
    hasObjectives: (statistics.objectivesCount || 0) > 0,
    hasSupports: (statistics.supportsCount || 0) > 0,
  } : {
    hasGoals: false,
    hasGRs: false,
    hasMappings: false,
    hasCourses: false,
    hasObjectives: false,
    hasSupports: false,
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-warm-wood">知识图谱</h2>
        <div className="flex gap-2">
          <Button 
            variant="outline" 
            size="sm"
            onClick={fetchGraphStats}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </Button>
          <Link href={`/major/${majorId}/support-matrix`}>
            <Button variant="outline" size="sm">
              <Table className="w-4 h-4" />
              支撑矩阵
            </Button>
          </Link>
          <Link href={`/major/${majorId}/graph`}>
            <Button variant="primary" size="sm">
              <Network className="w-4 h-4" />
              全屏可视化
            </Button>
          </Link>
        </div>
      </div>

      {/* 数据生成进度 */}
      {generateProgress && (
        <div className="mb-4 p-3 bg-mint-green/10 rounded-lg flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-mint-green" />
          <span className="text-sm text-mint-green">{generateProgress}</span>
        </div>
      )}

      {/* AI 智能生成区域 */}
      <div className="bg-gradient-to-r from-morning-orange/5 to-mint-green/5 rounded-xl border border-warm-wood/10 p-4 mb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-morning-orange/20 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-morning-orange" />
            </div>
            <div>
              <h3 className="font-bold text-warm-wood">AI 智能生成知识图谱</h3>
              <p className="text-xs text-warm-wood/60">基于课程体系自动生成课程目标和指标点支撑关系</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleGenerateObjectives}
              disabled={generatingObjectives || !dataCompleteness.hasCourses}
            >
              {generatingObjectives ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  生成中...
                </>
              ) : (
                <>
                  <Target className="w-4 h-4" />
                  生成课程目标
                </>
              )}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  console.log('开始生成指标点...');
                  const response = await authFetch(`/api/majors/${majorId}/indicators/generate`, {
                    method: 'POST',
                  });
                  console.log('响应状态:', response.status);
                  const data = await response.json();
                  console.log('响应数据:', data);
                  if (response.ok) {
                    alert(`指标点生成成功！共生成 ${data.totalIndicators || data.count || data.indicators?.length || 0} 个指标点`);
                    fetchGraphStats();
                  } else {
                    console.error('生成失败:', data);
                    alert(`生成失败：${data.error || data.details || '未知错误'}`);
                  }
                } catch (err) {
                  console.error('生成指标点异常:', err);
                  alert(`生成失败：${err instanceof Error ? err.message : '请重试'}`);
                }
              }}
              disabled={(statistics?.indicatorsCount || 0) > 0}
            >
              <Target className="w-4 h-4" />
              生成指标点
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleGenerateSupports}
              disabled={generatingSupports || !dataCompleteness.hasObjectives}
            >
              {generatingSupports ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  生成中...
                </>
              ) : (
                <>
                  <Network className="w-4 h-4" />
                  生成支撑关系
                </>
              )}
            </Button>
          </div>
        </div>

        {/* 数据状态提示 */}
        <div className="mt-3 pt-3 border-t border-warm-wood/10">
          <div className="flex items-center gap-4 text-xs">
            <span className="text-warm-wood/50">数据状态：</span>
            <div className="flex items-center gap-1">
              {dataCompleteness.hasCourses ? (
                <CheckCircle className="w-3 h-3 text-mint-green" />
              ) : (
                <AlertTriangle className="w-3 h-3 text-coral-red" />
              )}
              <span className={dataCompleteness.hasCourses ? 'text-mint-green' : 'text-coral-red'}>
                课程体系
              </span>
            </div>
            <div className="flex items-center gap-1">
              {dataCompleteness.hasObjectives ? (
                <CheckCircle className="w-3 h-3 text-mint-green" />
              ) : (
                <AlertTriangle className="w-3 h-3 text-warm-wood/40" />
              )}
              <span className={dataCompleteness.hasObjectives ? 'text-mint-green' : 'text-warm-wood/40'}>
                课程目标
              </span>
            </div>
            <div className="flex items-center gap-1">
              {dataCompleteness.hasSupports ? (
                <CheckCircle className="w-3 h-3 text-mint-green" />
              ) : (
                <AlertTriangle className="w-3 h-3 text-warm-wood/40" />
              )}
              <span className={dataCompleteness.hasSupports ? 'text-mint-green' : 'text-warm-wood/40'}>
                支撑关系
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 图谱类型选择 */}
      <div className="flex gap-2 mb-4">
        <Button
          variant={graphType === 'goal-gr' ? 'primary' : 'outline'}
          size="sm"
          onClick={() => setGraphType('goal-gr')}
        >
          培养目标-毕业要求
        </Button>
        <Button
          variant={graphType === 'course-indicator' ? 'primary' : 'outline'}
          size="sm"
          onClick={() => setGraphType('course-indicator')}
          disabled={!dataCompleteness.hasSupports}
        >
          课程-指标点
          {!dataCompleteness.hasSupports && (
            <span className="ml-1 text-xs opacity-60">(需生成支撑关系)</span>
          )}
        </Button>
        <Button
          variant={graphType === 'full' ? 'primary' : 'outline'}
          size="sm"
          onClick={() => setGraphType('full')}
          disabled={!dataCompleteness.hasSupports}
        >
          完整图谱
          {!dataCompleteness.hasSupports && (
            <span className="ml-1 text-xs opacity-60">(需生成支撑关系)</span>
          )}
        </Button>
      </div>

      {/* 统计信息 */}
      {statistics && (
        <div className="grid grid-cols-7 gap-3 mb-4">
          <div className="bg-white rounded-lg border border-warm-wood/10 p-3 text-center">
            <p className="text-xs text-warm-wood/60 mb-1">培养目标</p>
            <p className="text-xl font-bold text-morning-orange">{statistics.goalsCount || 0}</p>
          </div>
          <div className="bg-white rounded-lg border border-warm-wood/10 p-3 text-center">
            <p className="text-xs text-warm-wood/60 mb-1">毕业要求</p>
            <p className="text-xl font-bold text-mint-green">{statistics.grsCount || 0}</p>
          </div>
          <div className="bg-white rounded-lg border border-warm-wood/10 p-3 text-center">
            <p className="text-xs text-warm-wood/60 mb-1">映射关系</p>
            <p className="text-xl font-bold text-sky-blue">{statistics.mappingsCount || 0}</p>
          </div>
          <div className="bg-white rounded-lg border border-warm-wood/10 p-3 text-center">
            <p className="text-xs text-warm-wood/60 mb-1">课程</p>
            <p className={`text-xl font-bold ${statistics.coursesCount > 0 ? 'text-warm-wood' : 'text-coral-red'}`}>
              {statistics.coursesCount || 0}
            </p>
          </div>
          <div className="bg-white rounded-lg border border-warm-wood/10 p-3 text-center">
            <p className="text-xs text-warm-wood/60 mb-1">指标点</p>
            <p className={`text-xl font-bold ${statistics.indicatorsCount > 0 ? 'text-mint-green' : 'text-coral-red'}`}>
              {statistics.indicatorsCount || 0}
            </p>
          </div>
          <div className="bg-white rounded-lg border border-warm-wood/10 p-3 text-center">
            <p className="text-xs text-warm-wood/60 mb-1">课程目标</p>
            <p className={`text-xl font-bold ${statistics.objectivesCount ? 'text-morning-orange' : 'text-warm-wood/40'}`}>
              {statistics.objectivesCount || 0}
            </p>
          </div>
          <div className="bg-white rounded-lg border border-warm-wood/10 p-3 text-center">
            <p className="text-xs text-warm-wood/60 mb-1">支撑关系</p>
            <p className={`text-xl font-bold ${statistics.supportsCount ? 'text-sky-blue' : 'text-warm-wood/40'}`}>
              {statistics.supportsCount || 0}
            </p>
          </div>
        </div>
      )}

      {/* 说明区域 */}
      <div className="bg-white rounded-xl border border-warm-wood/10 p-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-full bg-morning-orange/10 flex items-center justify-center flex-shrink-0">
            <Network className="w-6 h-6 text-morning-orange" />
          </div>
          <div className="flex-1">
            <h3 className="font-bold text-warm-wood mb-2">知识图谱说明</h3>
            <div className="text-sm text-warm-wood/70 space-y-2">
              <p>知识图谱展示专业的完整知识体系，体现 OBE 理念的课程支撑逻辑：</p>
              <ul className="list-disc list-inside space-y-1 ml-2">
                <li><strong>培养目标-毕业要求图</strong>：展示培养目标与12项毕业要求的映射关系</li>
                <li><strong>课程-指标点图</strong>：展示课程目标对毕业要求指标点的支撑关系</li>
                <li><strong>完整图谱</strong>：展示专业→培养目标→毕业要求→指标点→课程目标的完整链条</li>
              </ul>
            </div>
            
            <div className="mt-4 p-3 bg-warm-wood/5 rounded-lg">
              <p className="text-xs text-warm-wood/60">
                💡 <strong>生成流程</strong>：先生成课程体系 → 再生成课程目标 → 最后生成支撑关系
              </p>
            </div>
          </div>
        </div>

        {/* 快速导航 */}
        <div className="mt-4 pt-4 border-t border-warm-wood/10">
          <p className="text-xs text-warm-wood/50 mb-2">数据完善指南：</p>
          <div className="flex gap-2 flex-wrap">
            <Link href={`/major/${majorId}?tab=goals`}>
              <Tag size="sm" className="cursor-pointer hover:bg-morning-orange/20">
                + 添加培养目标
              </Tag>
            </Link>
            <Link href={`/major/${majorId}?tab=mappings`}>
              <Tag size="sm" className="cursor-pointer hover:bg-mint-green/20">
                + 生成映射关系
              </Tag>
            </Link>
            <Link href={`/major/${majorId}?tab=courses`}>
              <Tag size="sm" className="cursor-pointer hover:bg-sky-blue/20">
                + 生成课程体系
              </Tag>
            </Link>
          </div>
        </div>
      </div>

      {/* 数据缺失提示 - 独立显示 */}
      {statistics && (
        <div className="mt-4 space-y-3">
          {statistics.grsCount > 0 && statistics.indicatorsCount === 0 && (
            <div className="bg-mint-green/10 border border-mint-green/30 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-mint-green/20 flex items-center justify-center flex-shrink-0">
                  <Target className="w-4 h-4 text-mint-green" />
                </div>
                <div className="flex-1">
                  <div className="font-medium text-mint-green mb-2">需要生成指标点</div>
                  <p className="text-sm text-warm-wood/70 mb-3">
                    已有 {statistics.grsCount} 项毕业要求，但还没有生成指标点。指标点是毕业要求的具体分解，生成后才能建立课程支撑关系。
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      try {
                        const response = await authFetch(`/api/majors/${majorId}/indicators/generate`, {
                          method: 'POST',
                        });
                        const data = await response.json();
                        if (response.ok) {
                          alert(`指标点生成成功！共生成 ${data.count || data.indicators?.length || 0} 个指标点`);
                          fetchGraphStats();
                        } else {
                          alert(`生成失败：${data.error || '未知错误'}`);
                        }
                      } catch (err) {
                        alert('生成失败，请重试');
                      }
                    }}
                  >
                    <Target className="w-4 h-4 mr-2" />
                    生成指标点
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="mt-4 p-4 bg-coral-red/10 rounded-lg border border-coral-red/20">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-coral-red mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <div className="font-medium text-coral-red mb-2">数据不完整</div>
              <div className="text-sm text-coral-red/80 mb-3">
                {error}
              </div>

              {/* 提供解决方案 */}
              {error.includes('指标点') && (
                <div className="bg-white/50 rounded-lg p-3 mt-3">
                  <div className="text-sm text-warm-wood mb-2">💡 解决方案：</div>
                  <div className="text-xs text-warm-wood/60 mb-3">
                    指标点是毕业要求的具体分解，需要先为毕业要求生成指标点
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={async () => {
                        try {
                          const response = await authFetch(`/api/majors/${majorId}/indicators/generate`, {
                            method: 'POST',
                          });
                          const data = await response.json();
                          if (response.ok) {
                            alert('指标点生成成功！');
                            setError('');
                            fetchGraphStats();
                          } else {
                            alert(`生成失败：${data.error || '未知错误'}`);
                          }
                        } catch (err) {
                          alert('生成失败，请重试');
                        }
                      }}
                    >
                      <Target className="w-4 h-4 mr-2" />
                      生成指标点
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onSwitchTab?.('mapping')}
                    >
                      查看毕业要求映射
                    </Button>
                  </div>
                </div>
              )}

              {error.includes('毕业要求') && (
                <div className="bg-white/50 rounded-lg p-3 mt-3">
                  <div className="text-sm text-warm-wood mb-2">💡 解决方案：</div>

                  {(statistics?.grsCount ?? 0) > 0 ? (
                    // 毕业要求已存在，需要生成指标点
                    <>
                      <div className="text-xs text-warm-wood/60 mb-3">
                        毕业要求已存在（{statistics?.grsCount}项），但指标点不存在（{statistics?.indicatorsCount}个）
                      </div>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={async () => {
                          try {
                            const response = await authFetch(`/api/majors/${majorId}/indicators/generate`, {
                              method: 'POST',
                            });
                            const data = await response.json();
                            if (response.ok) {
                              alert(`指标点生成成功！共生成 ${data.count || data.indicators?.length || 0} 个指标点`);
                              setError('');
                              fetchGraphStats();
                            } else {
                              alert(`生成失败：${data.error || '未知错误'}`);
                            }
                          } catch (err) {
                            alert('生成失败，请重试');
                          }
                        }}
                      >
                        生成指标点
                      </Button>
                    </>
                  ) : (
                    // 毕业要求不存在，需要先初始化
                    <>
                      <div className="text-xs text-warm-wood/60 mb-3">
                        需要先创建毕业要求（标准12项工程认证毕业要求）
                      </div>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={async () => {
                          try {
                            const response = await authFetch(`/api/majors/${majorId}/graduate-requirements/init`, {
                              method: 'POST',
                            });
                            const data = await response.json();
                            if (response.ok) {
                              alert('毕业要求初始化成功！');
                              setError('');
                              fetchGraphStats();
                            } else {
                              alert(`初始化失败：${data.error || '未知错误'}`);
                            }
                          } catch (err) {
                            alert('初始化失败，请重试');
                          }
                        }}
                      >
                        初始化毕业要求
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// 协作者管理 Tab
function ManagersTab({ majorId, managers, onRefresh }: { 
  majorId: string; 
  managers: any[];
  onRefresh: () => void;
}) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [searchEmail, setSearchEmail] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [selectedRole, setSelectedRole] = useState<'manager' | 'collaborator'>('collaborator');
  const [adding, setAdding] = useState(false);

  // 搜索用户
  const handleSearchUser = async () => {
    if (!searchEmail.trim()) return;
    
    setSearching(true);
    try {
      const response = await authFetch(`/api/users/search?email=${encodeURIComponent(searchEmail)}`);
      const data = await response.json();
      
      if (response.ok) {
        setSearchResults(data.users || []);
      } else {
        alert(data.error || '搜索失败');
      }
    } catch (error) {
      console.error('搜索用户失败:', error);
      alert('搜索失败');
    } finally {
      setSearching(false);
    }
  };

  // 添加协作者
  const handleAddManager = async (userId: string) => {
    setAdding(true);
    try {
      const response = await authFetch(`/api/majors/${majorId}/managers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          roleType: selectedRole,
          permissions: selectedRole === 'manager' 
            ? ['read', 'write', 'delete'] 
            : ['read', 'write'],
        }),
      });

      const data = await response.json();
      
      if (response.ok) {
        setShowAddForm(false);
        setSearchEmail('');
        setSearchResults([]);
        onRefresh();
      } else {
        alert(data.error || '添加失败');
      }
    } catch (error) {
      console.error('添加协作者失败:', error);
      alert('添加失败');
    } finally {
      setAdding(false);
    }
  };

  // 移除协作者
  const handleRemoveManager = async (userId: string, userName: string) => {
    if (!confirm(`确定要移除协作者"${userName}"吗？`)) return;
    
    try {
      const response = await authFetch(`/api/majors/${majorId}/managers?userId=${userId}`, {
        method: 'DELETE',
      });

      const data = await response.json();
      
      if (response.ok) {
        onRefresh();
      } else {
        alert(data.error || '移除失败');
      }
    } catch (error) {
      console.error('移除协作者失败:', error);
      alert('移除失败');
    }
  };

  // 角色标签映射
  const getRoleTag = (roleType: string) => {
    switch (roleType) {
      case 'creator':
        return <Tag variant="success">创建者</Tag>;
      case 'manager':
        return <Tag variant="info">管理员</Tag>;
      case 'collaborator':
        return <Tag variant="default">协作者</Tag>;
      default:
        return <Tag>{roleType}</Tag>;
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-warm-wood">协作者管理</h2>
        <Button onClick={() => setShowAddForm(true)}>
          <UserPlus className="w-4 h-4" />
          添加协作者
        </Button>
      </div>

      {/* 添加协作者表单 */}
      {showAddForm && (
        <div className="bg-white rounded-xl border border-warm-wood/10 p-4 mb-4">
          <h3 className="font-bold text-warm-wood mb-3">搜索并添加协作者</h3>
          
          <div className="flex gap-2 mb-3">
            <input
              type="email"
              className="flex-1 px-4 py-2 rounded-lg border border-warm-wood/20 focus:border-morning-orange outline-none"
              placeholder="输入用户邮箱搜索..."
              value={searchEmail}
              onChange={(e) => setSearchEmail(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleSearchUser()}
            />
            <Button onClick={handleSearchUser} disabled={searching}>
              {searching ? '搜索中...' : '搜索'}
            </Button>
          </div>

          {/* 角色选择 */}
          <div className="mb-3">
            <label className="text-sm text-warm-wood/60 mb-2 block">选择角色</label>
            <div className="flex gap-2">
              <button
                className={`px-4 py-2 rounded-lg text-sm ${
                  selectedRole === 'collaborator'
                    ? 'bg-morning-orange text-white'
                    : 'bg-warm-wood/10 text-warm-wood'
                }`}
                onClick={() => setSelectedRole('collaborator')}
              >
                协作者（读写权限）
              </button>
              <button
                className={`px-4 py-2 rounded-lg text-sm ${
                  selectedRole === 'manager'
                    ? 'bg-morning-orange text-white'
                    : 'bg-warm-wood/10 text-warm-wood'
                }`}
                onClick={() => setSelectedRole('manager')}
              >
                管理员（完全权限）
              </button>
            </div>
          </div>

          {/* 搜索结果 */}
          {searchResults.length > 0 && (
            <div className="border-t border-warm-wood/10 pt-3">
              <p className="text-sm text-warm-wood/60 mb-2">搜索结果：</p>
              <div className="space-y-2">
                {searchResults.map((user) => (
                  <div key={user.id} className="flex items-center justify-between p-3 bg-cream-white rounded-lg">
                    <div>
                      <p className="font-medium text-warm-wood">{user.name}</p>
                      <p className="text-sm text-warm-wood/60">{user.email}</p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => handleAddManager(String(user.id))}
                      disabled={adding}
                    >
                      {adding ? '添加中...' : '添加'}
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end mt-3">
            <Button variant="ghost" onClick={() => {
              setShowAddForm(false);
              setSearchEmail('');
              setSearchResults([]);
            }}>
              取消
            </Button>
          </div>
        </div>
      )}

      {/* 协作者列表 */}
      <div className="space-y-3">
        {managers.map((manager) => (
          <div key={manager.id} className="bg-white rounded-xl border border-warm-wood/10 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-morning-orange/10 flex items-center justify-center text-morning-orange font-bold">
                  {manager.userName?.charAt(0) || '?'}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-warm-wood">{manager.userName}</p>
                    {getRoleTag(manager.roleType)}
                  </div>
                  <p className="text-sm text-warm-wood/60">{manager.userEmail}</p>
                </div>
              </div>
              
              {/* 只有非创建者可以移除 */}
              {manager.roleType !== 'creator' && (
                <button
                  className="p-2 text-warm-wood/40 hover:text-coral-red transition-colors"
                  onClick={() => handleRemoveManager(manager.userId, manager.userName)}
                  title="移除"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            
            {/* 权限列表 */}
            <div className="mt-3 flex items-center gap-2">
              <span className="text-xs text-warm-wood/40">权限：</span>
              {manager.permissions?.map((perm: string) => (
                <span key={perm} className="text-xs bg-warm-wood/5 px-2 py-1 rounded text-warm-wood/60">
                  {perm === 'read' && '查看'}
                  {perm === 'write' && '编辑'}
                  {perm === 'delete' && '删除'}
                  {perm === 'admin' && '管理'}
                  {perm === 'manage_managers' && '管理协作者'}
                </span>
              ))}
            </div>
          </div>
        ))}

        {managers.length === 0 && (
          <div className="text-center py-12 text-warm-wood/40">
            <Users className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p>暂无协作者</p>
          </div>
        )}
      </div>
    </div>
  );
}

// 支撑关系矩阵 Tab
function SupportMatrixTab({ majorId, onSwitchTab }: { majorId: string; onSwitchTab?: (tab: string) => void }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState({
    current: 0,
    total: 0,
    courseName: '',
    message: '',
  });
  const [courses, setCourses] = useState<any[]>([]);
  const [indicators, setIndicators] = useState<any[]>([]);
  const [supports, setSupports] = useState<any[]>([]);
  
  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const [coursesRes, indicatorsRes, supportsRes] = await Promise.all([
          authFetch(`/api/majors/${majorId}/courses`),
          authFetch(`/api/majors/${majorId}/indicators`),
          authFetch(`/api/majors/${majorId}/supports`),
        ]);
        
        const coursesData = await coursesRes.json();
        const indicatorsData = await indicatorsRes.json();
        const supportsData = await supportsRes.json();
        
        setCourses(coursesData.courses || []);
        setIndicators(indicatorsData.indicators || []);
        setSupports(supportsData.supports || []);
      } catch (error) {
        console.error('获取数据失败:', error);
      } finally {
        setLoading(false);
      }
    };
    
    fetchData();
  }, [majorId]);
  
  // 计算统计信息
  const totalObjectives = courses.reduce((sum, c) => sum + (c.objectives?.length || 0), 0);
  const coveredObjectives = new Set(supports.map(s => s.objectiveId)).size;
  const coverageRate = totalObjectives > 0 ? Math.round((coveredObjectives / totalObjectives) * 100) : 0;

  // 生成支撑关系
  const handleGenerateSupports = async () => {
    if (!confirm('确定要生成支撑关系吗？\n\n注意：已有支撑关系的课程将被跳过。')) {
      return;
    }

    setGenerating(true);
    setGenerationProgress({ current: 0, total: 0, courseName: '', message: '正在初始化...' });

    try {
      const token = localStorage.getItem('accessToken');
      
      const response = await fetch(`/api/majors/${majorId}/supports/generate-stream`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let done = false;
      let hasError = false;
      let errorMessage = '';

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
                    errorMessage = data.message || '生成失败';
                    alert(`生成失败：${errorMessage}`);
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
        setLoading(true);
        try {
          const [coursesRes, indicatorsRes, supportsRes] = await Promise.all([
            authFetch(`/api/majors/${majorId}/courses`),
            authFetch(`/api/majors/${majorId}/indicators`),
            authFetch(`/api/majors/${majorId}/supports`),
          ]);

          const coursesData = await coursesRes.json();
          const indicatorsData = await indicatorsRes.json();
          const supportsData = await supportsRes.json();

          setCourses(coursesData.courses || []);
          setIndicators(indicatorsData.indicators || []);
          setSupports(supportsData.supports || []);
        } catch (error) {
          console.error('刷新数据失败:', error);
        } finally {
          setLoading(false);
        }
      }
    } catch (err) {
      console.error('[generate-supports] 生成失败:', err);
      const errorMsg = err instanceof Error ? err.message : '未知错误';
      alert(`请求失败：${errorMsg}`);
    } finally {
      setGenerating(false);
    }
  };
  
  // 获取支撑强度颜色
  const getLevelColor = (level: string) => {
    switch (level) {
      case 'H': return 'bg-morning-orange text-white';
      case 'M': return 'bg-mint-green text-white';
      case 'L': return 'bg-sky-blue text-white';
      default: return 'bg-warm-wood/20 text-warm-wood';
    }
  };
  
  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 text-morning-orange animate-spin" />
      </div>
    );
  }
  
  // 无论是否有课程目标，都显示生成按钮
  if (totalObjectives === 0) {
    return (
      <div className="space-y-4">
        <div className="text-center py-12">
          <Table className="w-16 h-16 mx-auto mb-4 text-warm-wood/20" />
          <h3 className="text-lg font-bold text-warm-wood mb-2">支撑关系矩阵</h3>
          <p className="text-warm-wood/60 mb-2">
            还没有课程目标数据
          </p>
          <p className="text-sm text-warm-wood/40 mb-6">
            支撑关系需要基于课程目标来生成
          </p>
        </div>

        {/* 提示：需要先生成课程目标 */}
        <div className="bg-morning-orange/5 rounded-xl border border-morning-orange/20 p-4">
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <Info className="w-5 h-5 text-morning-orange mt-0.5" />
              <div>
                <div className="font-medium text-warm-wood mb-1">需要先生成课程目标</div>
                <div className="text-sm text-warm-wood/60 mb-3">
                  支撑关系矩阵需要课程目标数据，请在"知识图谱"页面生成课程目标
                </div>
              </div>
            </div>

            {/* 操作按钮 */}
            <div className="flex items-center gap-3 pl-8">
              <Button
                variant="primary"
                size="sm"
                onClick={() => onSwitchTab?.('graph')}
                className="flex items-center gap-2"
              >
                <Network className="w-4 h-4" />
                去知识图谱页面
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onSwitchTab?.('courses')}
              >
                查看课程体系
              </Button>
            </div>

            {/* 流程说明 */}
            <div className="pl-8 text-xs text-warm-wood/40 bg-cream-white/50 rounded-lg p-3">
              <div className="font-medium text-warm-wood/60 mb-1">💡 完整生成流程：</div>
              <ol className="list-decimal list-inside space-y-1">
                <li>在"课程体系"页面生成课程体系</li>
                <li>⭐ 在"知识图谱"页面生成课程目标（按钮在该页面顶部）</li>
                <li>在"支撑关系"页面生成支撑关系矩阵</li>
              </ol>
              <div className="mt-2 text-coral-red">
                ⚠️ 重要：生成课程目标的按钮只在"知识图谱"页面中！
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 生成进度显示
  if (generating) {
    return (
      <div className="bg-white rounded-xl border border-warm-wood/10 p-6">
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
      </div>
    );
  }
  
  return (
    <div className="space-y-4">
      {/* 统计概览 */}
      <div className="grid grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-warm-wood/10 p-4 text-center">
          <p className="text-2xl font-bold text-warm-wood">{courses.length}</p>
          <p className="text-xs text-warm-wood/60">课程数</p>
        </div>
        <div className="bg-white rounded-xl border border-warm-wood/10 p-4 text-center">
          <p className="text-2xl font-bold text-warm-wood">{totalObjectives}</p>
          <p className="text-xs text-warm-wood/60">课程目标</p>
        </div>
        <div className="bg-white rounded-xl border border-warm-wood/10 p-4 text-center">
          <p className="text-2xl font-bold text-warm-wood">{indicators.length}</p>
          <p className="text-xs text-warm-wood/60">指标点</p>
        </div>
        <div className="bg-white rounded-xl border border-warm-wood/10 p-4 text-center">
          <p className="text-2xl font-bold text-morning-orange">{coverageRate}%</p>
          <p className="text-xs text-warm-wood/60">覆盖率</p>
        </div>
      </div>

      {/* 提示：没有支撑关系 */}
      {supports.length === 0 && (
        <div className="bg-morning-orange/5 rounded-xl border border-morning-orange/20 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Info className="w-5 h-5 text-morning-orange" />
              <div>
                <div className="font-medium text-warm-wood mb-1">尚未生成支撑关系</div>
                <div className="text-sm text-warm-wood/60">
                  当前已有 {totalObjectives} 个课程目标和 {indicators.length} 个指标点，可以开始生成支撑关系
                </div>
              </div>
            </div>
            <Button variant="primary" size="sm" onClick={handleGenerateSupports} disabled={generating}>
              <RefreshCw className={`w-4 h-4 mr-2 ${generating ? 'animate-spin' : ''}`} />
              生成支撑关系
            </Button>
          </div>
        </div>
      )}
      
      {/* 简化版矩阵表格 */}
      <div className="bg-white rounded-xl border border-warm-wood/10 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-warm-wood/5">
                <th className="px-4 py-3 text-left font-medium text-warm-wood border-b border-warm-wood/10 sticky left-0 bg-warm-wood/5 min-w-[200px]">
                  课程目标
                </th>
                {indicators.slice(0, 8).map((ind: any) => (
                  <th key={ind.id} className="px-3 py-3 text-center font-medium text-warm-wood border-b border-warm-wood/10 min-w-[80px]">
                    <div className="text-xs">{ind.code}</div>
                  </th>
                ))}
                {indicators.length > 8 && (
                  <th className="px-3 py-3 text-center font-medium text-warm-wood border-b border-warm-wood/10">
                    +{indicators.length - 8}
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {courses.slice(0, 5).map((course: any) => (
                course.objectives?.slice(0, 2).map((obj: any, objIndex: number) => (
                  <tr key={obj.id} className="hover:bg-warm-wood/5">
                    <td className="px-4 py-2 border-b border-warm-wood/10 sticky left-0 bg-white">
                      <div className="font-medium text-warm-wood text-xs truncate max-w-[180px]">
                        {course.name} - 目标{objIndex + 1}
                      </div>
                    </td>
                    {indicators.slice(0, 8).map((ind: any) => {
                      const support = supports.find(
                        (s: any) => s.objectiveId === obj.id && s.indicatorId === ind.id
                      );
                      return (
                        <td key={ind.id} className="px-3 py-2 text-center border-b border-warm-wood/10">
                          {support ? (
                            <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${getLevelColor(support.level)}`}>
                              {support.level}
                            </span>
                          ) : (
                            <span className="text-warm-wood/20">-</span>
                          )}
                        </td>
                      );
                    })}
                    {indicators.length > 8 && (
                      <td className="px-3 py-2 text-center border-b border-warm-wood/10 text-warm-wood/40">
                        ...
                      </td>
                    )}
                  </tr>
                ))
              ))}
            </tbody>
          </table>
        </div>
        
        {/* 底部操作栏 */}
        <div className="px-4 py-3 bg-warm-wood/5 border-t border-warm-wood/10 flex items-center justify-between">
          <p className="text-xs text-warm-wood/60">
            显示前 {Math.min(5, courses.length)} 门课程的前 2 个目标
          </p>
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => router.push(`/major/${majorId}/support-matrix`)}
          >
            查看完整矩阵
            <ChevronRight className="w-4 h-4 ml-1" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// 达成度分析 Tab
function AchievementTab({ majorId }: { majorId: string }) {
  const router = useRouter();
  
  return (
    <div className="text-center py-12">
      <BarChart3 className="w-16 h-16 mx-auto mb-4 text-warm-wood/20" />
      <h3 className="text-lg font-bold text-warm-wood mb-2">达成度分析</h3>
      <p className="text-warm-wood/60 mb-4">
        分析培养目标、毕业要求的达成情况，生成评估报告
      </p>
      <Button onClick={() => router.push(`/major/${majorId}/achievement`)}>
        查看分析报告
        <ChevronRight className="w-4 h-4 ml-1" />
      </Button>
    </div>
  );
}
