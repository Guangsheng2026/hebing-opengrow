'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  Play,
  Clock,
  Target,
  ChevronRight,
  GraduationCap,
  Search,
  Award,
  FileText,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * 学生端 - 实训场景列表页面
 * 
 * 功能：
 * - 查看可参与的实训场景
 * - 搜索场景
 * - 开始实训
 * - 查看学习记录
 */

interface TrainingScenario {
  id: string;
  title: string;
  description: string | null;
  difficulty: string | null;
  status: string;
  createdAt: string;
  completed?: boolean;
  score?: number;
}

export default function StudentTrainingListPage() {
  const router = useRouter();
  
  const [scenarios, setScenarios] = useState<TrainingScenario[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  
  // 加载场景列表
  useEffect(() => {
    loadScenarios();
  }, []);
  
  const loadScenarios = async () => {
    setIsLoading(true);
    try {
      // 从 localStorage 获取用户 ID
      const userId = localStorage.getItem('userId');
      const url = userId 
        ? `/api/training/list?role=student&userId=${userId}`
        : '/api/training/list?role=student';
      
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.success) {
        setScenarios(data.scenarios || []);
      }
    } catch (error) {
      console.error('加载场景列表失败:', error);
    } finally {
      setIsLoading(false);
    }
  };
  
  const getDifficultyLabel = (difficulty: string | null | undefined) => {
    const labels: Record<string, { text: string; color: string }> = {
      easy: { text: '入门', color: 'bg-green-100 text-green-700' },
      medium: { text: '进阶', color: 'bg-yellow-100 text-yellow-700' },
      hard: { text: '挑战', color: 'bg-red-100 text-red-700' },
    };
    const config = labels[difficulty || 'medium'] || labels.medium;
    return (
      <span className={cn('px-2 py-0.5 rounded text-xs font-medium', config.color)}>
        {config.text}
      </span>
    );
  };
  
  const filteredScenarios = scenarios.filter(s => 
    s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.description?.toLowerCase().includes(searchQuery.toLowerCase())
  );
  
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* 顶部导航 */}
      <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
        <div className="max-w-6xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <Link href="/student" className="text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100">
              ← 返回学习中心
            </Link>
            <div className="flex items-center gap-3">
              <button
                onClick={() => router.push('/teacher/training/create')}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors"
              >
                <Play className="w-4 h-4" />
                创建实训
              </button>
              <div className="flex items-center gap-2">
                <GraduationCap className="w-6 h-6 text-blue-600" />
                <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                  实训中心
                </h1>
              </div>
            </div>
          </div>
        </div>
      </header>
      
      {/* 主内容 */}
      <main className="max-w-6xl mx-auto px-6 py-8">
        {/* 搜索栏 */}
        <div className="mb-8">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索实训场景..."
              className="w-full pl-12 pr-4 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
        </div>
        
        {/* 快速体验区 */}
        <div className="mb-8 p-6 bg-gradient-to-r from-blue-600 to-purple-600 rounded-2xl text-white">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold mb-2">快速体验演示场景</h2>
              <p className="text-blue-100 text-sm">
                客服投诉处理实训 - 体验完整的沉浸式交互流程
              </p>
            </div>
            <button
              onClick={() => router.push('/student/training/customer-complaint')}
              className="flex items-center gap-2 px-6 py-3 bg-white text-blue-600 rounded-xl font-medium hover:bg-blue-50 transition-colors"
            >
              <Play className="w-5 h-5" />
              开始体验
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
        
        {/* 场景列表 */}
        {isLoading ? (
          <div className="text-center py-12">
            <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="mt-4 text-gray-500">加载中...</p>
          </div>
        ) : filteredScenarios.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700">
            <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">
              {searchQuery ? '未找到匹配的场景' : '暂无可参与的实训'}
            </h3>
            <p className="text-gray-500 dark:text-gray-400">
              {searchQuery ? '尝试其他关键词搜索' : '请等待老师发布实训场景'}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredScenarios.map((scenario, index) => (
              <motion.div
                key={scenario.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 hover:shadow-lg transition-all hover:-translate-y-1 cursor-pointer"
                onClick={() => router.push(`/student/training/${scenario.id}`)}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    {getDifficultyLabel(scenario.difficulty)}
                    {scenario.completed && (
                      <span className="flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-700">
                        <Award className="w-3 h-3" />
                        已完成
                      </span>
                    )}
                  </div>
                  {scenario.score !== undefined && (
                    <span className="text-lg font-bold text-blue-600">
                      {scenario.score}分
                    </span>
                  )}
                </div>
                
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
                  {scenario.title}
                </h3>
                
                {scenario.description && (
                  <p className="text-gray-500 dark:text-gray-400 text-sm mb-4 line-clamp-2">
                    {scenario.description}
                  </p>
                )}
                
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-xs text-gray-400">
                    <Clock className="w-3 h-3" />
                    {new Date(scenario.createdAt).toLocaleDateString()}
                  </span>
                  
                  <span className="flex items-center gap-1 text-blue-600 text-sm font-medium">
                    {scenario.completed ? '再次练习' : '开始实训'}
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </div>
              </motion.div>
            ))}
          </div>
        )}
        
        {/* 学习统计 */}
        <div className="mt-8 grid grid-cols-3 gap-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 text-center">
            <div className="text-3xl font-bold text-blue-600 mb-1">
              {scenarios.filter(s => s.completed).length}
            </div>
            <div className="text-sm text-gray-500 dark:text-gray-400">已完成</div>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 text-center">
            <div className="text-3xl font-bold text-green-600 mb-1">
              {scenarios.length}
            </div>
            <div className="text-sm text-gray-500 dark:text-gray-400">可参与</div>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 text-center">
            <div className="text-3xl font-bold text-purple-600 mb-1">
              {Math.round(scenarios.filter(s => s.completed).reduce((sum, s) => sum + (s.score || 0), 0) / Math.max(scenarios.filter(s => s.completed).length, 1)) || 0}
            </div>
            <div className="text-sm text-gray-500 dark:text-gray-400">平均分</div>
          </div>
        </div>
      </main>
    </div>
  );
}
