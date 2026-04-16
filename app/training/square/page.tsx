'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Filter,
  Star,
  Users,
  TrendingUp,
  Clock,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Award,
  Flame,
  Calendar,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { MajorTagSelector } from '@/components/major-tag-selector';

// 广场级别
export type SquareLevel = 'platform' | 'campus' | 'college' | 'class' | 'personal';

// 排序方式
type SortBy = 'latest' | 'hot' | 'rating' | 'featured';

// 实训卡片数据接口
interface TrainingCard {
  scenario_id: string;
  title: string;
  description: string;
  difficulty: string;
  author_name: string;
  author_avatar?: string;
  poster_url?: string;
  style_theme?: string;
  tagline?: string;
  avg_rating: number;
  rating_count: number;
  bookmark_count: number;
  learner_count: number;
  view_count: number;
  square_level: SquareLevel;
  is_featured: boolean;
  created_at: string;
  // 专业标签
  major_tag_id?: string;
  major_tag_name?: string;
  major_tag_path?: string;
}

// 广场级别配置
const LEVEL_CONFIG = {
  platform: {
    label: '平台广场',
    icon: Award,
    color: 'from-primary to-primary/80',
    description: '官方精选，全网最优质的实训内容',
  },
  campus: {
    label: '校园广场',
    icon: BookOpen,
    color: 'from-accent to-accent/80',
    description: '校园内优秀作品',
  },
  college: {
    label: '学院广场',
    icon: Sparkles,
    color: 'from-chart-1 to-chart-1/80',
    description: '学院推荐内容',
  },
  class: {
    label: '班级广场',
    icon: Users,
    color: 'from-chart-3 to-chart-3/80',
    description: '班级内部交流',
  },
  personal: {
    label: '我的创作',
    icon: Calendar,
    color: 'from-secondary to-secondary/80',
    description: '个人发布的实训',
  },
};

export default function TrainingSquarePage() {
  const router = useRouter();
  const [currentLevel, setCurrentLevel] = useState<SquareLevel>('platform');
  const [sortBy, setSortBy] = useState<SortBy>('featured');
  const [searchQuery, setSearchQuery] = useState('');
  const [scenarios, setScenarios] = useState<TrainingCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [featuredScenarios, setFeaturedScenarios] = useState<TrainingCard[]>([]);
  const [currentFeaturedIndex, setCurrentFeaturedIndex] = useState(0);
  
  // 专业标签筛选
  const [majorTagId, setMajorTagId] = useState<string>('');
  const [majorTagName, setMajorTagName] = useState<string>('');

  // 获取实训列表
  useEffect(() => {
    fetchScenarios();
  }, [currentLevel, sortBy, searchQuery, majorTagId]);

  // 获取精选实训
  useEffect(() => {
    if (currentLevel === 'platform') {
      fetchFeaturedScenarios();
    }
  }, [currentLevel]);

  const fetchScenarios = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        level: currentLevel,
        sortBy,
        page: '1',
        pageSize: '20',
      });

      if (searchQuery) {
        params.append('search', searchQuery);
      }
      
      // 添加专业标签筛选
      if (majorTagId) {
        params.append('majorTagId', majorTagId);
      }

      const response = await fetch(`/api/training/square?${params}`);
      const data = await response.json();

      if (data.success) {
        setScenarios(data.data || []);
      }
    } catch (error) {
      console.error('获取实训列表失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchFeaturedScenarios = async () => {
    try {
      const response = await fetch(`/api/training/square?level=platform&sortBy=featured&page=1&pageSize=5`);
      const data = await response.json();

      if (data.success) {
        setFeaturedScenarios(data.data || []);
      }
    } catch (error) {
      console.error('获取精选实训失败:', error);
    }
  };

  // 轮播图自动播放
  useEffect(() => {
    const interval = setInterval(() => {
      if (featuredScenarios.length > 1) {
        setCurrentFeaturedIndex((prev) => (prev + 1) % featuredScenarios.length);
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [featuredScenarios.length]);

  // 渲染星级评分
  const renderStars = (rating: number) => {
    const stars = [];
    for (let i = 1; i <= 5; i++) {
      if (i <= Math.floor(rating)) {
        stars.push(<Star key={i} className="w-4 h-4 fill-amber-400 text-amber-400" />);
      } else if (i - 0.5 <= rating) {
        stars.push(<Star key={i} className="w-4 h-4 fill-amber-400/50 text-amber-400" />);
      } else {
        stars.push(<Star key={i} className="w-4 h-4 text-muted-foreground/30" />);
      }
    }
    return stars;
  };

  // 渲染轮播图
  const renderFeaturedCarousel = () => {
    if (featuredScenarios.length === 0) return null;

    const current = featuredScenarios[currentFeaturedIndex];

    return (
      <div className="relative w-full aspect-[21/9] rounded-3xl overflow-hidden mb-12">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentFeaturedIndex}
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -50 }}
            transition={{ duration: 0.5 }}
            className="absolute inset-0 cursor-pointer"
            onClick={() => router.push(`/student/training/${current.scenario_id}`)}
          >
            {/* 背景图 */}
            <div className="absolute inset-0 bg-gradient-to-br from-background via-background/95 to-foreground/10">
              {current.poster_url && (
                <Image
                  src={current.poster_url}
                  alt={current.title}
                  fill
                  className="object-cover opacity-60"
                  priority
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-r from-background via-background/80 to-transparent" />
            </div>

            {/* 内容 */}
            <div className="absolute inset-0 flex items-center px-12">
              <div className="max-w-2xl">
                <div className="flex items-center gap-2 mb-4">
                  <Award className="w-6 h-6 text-primary" />
                  <span className="text-sm font-bold text-primary uppercase tracking-wider">
                    精选推荐
                  </span>
                </div>
                <h2 className="text-4xl font-bold text-foreground mb-4 font-serif">
                  {current.title}
                </h2>
                {current.tagline && (
                  <p className="text-xl text-muted-foreground/80 mb-6 font-serif">
                    {current.tagline}
                  </p>
                )}
                <div className="flex items-center gap-6 text-sm text-muted-foreground/70 mb-8">
                  <div className="flex items-center gap-1">
                    {renderStars(current.avg_rating)}
                    <span className="ml-1 font-semibold text-foreground">
                      {current.avg_rating.toFixed(1)}
                    </span>
                    <span className="text-muted-foreground/50">
                      ({current.rating_count} 人评分)
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Users className="w-4 h-4" />
                    <span>{current.learner_count} 人学习</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Flame className="w-4 h-4" />
                    <span>{current.view_count} 次浏览</span>
                  </div>
                </div>
                <button
                  onClick={() => router.push(`/student/training/${current.scenario_id}`)}
                  className="inline-flex items-center gap-2 px-8 py-3 bg-gradient-to-r from-primary to-primary/90 text-white text-sm font-bold rounded-2xl hover:shadow-2xl hover:shadow-primary/30 hover:scale-105 transition-all"
                >
                  <Sparkles className="w-5 h-5" />
                  立即开始
                </button>
              </div>
            </div>

            {/* 轮播指示器 */}
            <div className="absolute bottom-6 right-12 flex gap-2">
              {featuredScenarios.map((_, index) => (
                <button
                  key={index}
                  onClick={() => setCurrentFeaturedIndex(index)}
                  className={cn(
                    'w-2 h-2 rounded-full transition-all',
                    index === currentFeaturedIndex
                      ? 'w-8 bg-primary'
                      : 'bg-muted-foreground/30 hover:bg-muted-foreground/50'
                  )}
                />
              ))}
            </div>

            {/* 左右箭头 */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                setCurrentFeaturedIndex((prev) => (prev - 1 + featuredScenarios.length) % featuredScenarios.length);
              }}
              className="absolute left-6 top-1/2 -translate-y-1/2 p-2 bg-background/80 backdrop-blur-sm rounded-full border border-border/50 hover:bg-background transition-all"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setCurrentFeaturedIndex((prev) => (prev + 1) % featuredScenarios.length);
              }}
              className="absolute right-6 top-1/2 -translate-y-1/2 p-2 bg-background/80 backdrop-blur-sm rounded-full border border-border/50 hover:bg-background transition-all"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </motion.div>
        </AnimatePresence>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-secondary/20">
      {/* Header */}
      <header className="h-20 px-8 flex items-center justify-between bg-background/80 backdrop-blur-md border-b border-border/50">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.back()}
            className="p-2.5 rounded-xl text-muted-foreground/60 hover:bg-muted/50 hover:text-foreground transition-all"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-primary/90 flex items-center justify-center shadow-lg shadow-primary/20">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground font-serif">实训广场</h1>
              <p className="text-xs text-muted-foreground/60 font-medium">
                发现优质实训，提升专业技能
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-8 py-8">
        {/* 搜索栏 */}
        <div className="relative mb-8">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground/50" />
          <input
            type="text"
            placeholder="搜索实训..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-12 pr-4 py-4 bg-card/80 border border-border/50 rounded-2xl text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary/50 focus:ring-4 focus:ring-primary/10 transition-all"
          />
        </div>

        {/* 轮播区 */}
        {currentLevel === 'platform' && renderFeaturedCarousel()}

        {/* 广场级别标签 */}
        <div className="flex items-center gap-3 mb-8 overflow-x-auto pb-2">
          {Object.entries(LEVEL_CONFIG).map(([level, config]) => {
            const Icon = config.icon;
            return (
              <button
                key={level}
                onClick={() => setCurrentLevel(level as SquareLevel)}
                className={cn(
                  'flex items-center gap-2 px-5 py-3 rounded-2xl border transition-all whitespace-nowrap',
                  currentLevel === level
                    ? 'bg-gradient-to-r ' + config.color + ' text-white border-transparent shadow-lg'
                    : 'bg-card/80 border-border/50 text-muted-foreground/70 hover:border-border hover:bg-card'
                )}
              >
                <Icon className="w-4 h-4" />
                <span className="text-sm font-bold">{config.label}</span>
              </button>
            );
          })}
        </div>

        {/* 当前广场描述 */}
        <div className="mb-8 p-4 bg-card/60 rounded-xl border border-border/50">
          <p className="text-sm text-muted-foreground/70">
            {LEVEL_CONFIG[currentLevel].description}
          </p>
        </div>

        {/* 排序选项和专业标签筛选 */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Filter className="w-5 h-5 text-muted-foreground/50" />
            <span className="text-sm text-muted-foreground/60">排序:</span>
            {[
              { value: 'featured', label: '精选', icon: Award },
              { value: 'latest', label: '最新', icon: Clock },
              { value: 'hot', label: '热门', icon: Flame },
              { value: 'rating', label: '评分', icon: Star },
            ].map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                onClick={() => setSortBy(value as SortBy)}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all',
                  sortBy === value
                    ? 'bg-primary text-white'
                    : 'bg-muted/50 text-muted-foreground/60 hover:bg-muted/70'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
          
          {/* 专业标签筛选 */}
          <div className="flex items-center gap-3">
            {majorTagName && (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-primary/10 text-primary rounded-lg text-sm">
                <BookOpen className="w-3.5 h-3.5" />
                <span>{majorTagName}</span>
                <button
                  onClick={() => {
                    setMajorTagId('');
                    setMajorTagName('');
                  }}
                  className="hover:bg-primary/20 rounded-full p-0.5 transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            <div className="w-48">
              <MajorTagSelector
                value={majorTagId}
                onChange={(id, name) => {
                  setMajorTagId(id);
                  setMajorTagName(name);
                }}
                placeholder="按专业筛选"
              />
            </div>
          </div>
        </div>

        {/* 实训卡片网格 */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="bg-card/60 rounded-2xl border border-border/50 overflow-hidden"
              >
                <div className="aspect-video bg-muted/30 animate-pulse" />
                <div className="p-4 space-y-3">
                  <div className="h-4 bg-muted/30 rounded animate-pulse" />
                  <div className="h-3 bg-muted/20 rounded w-3/4 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : scenarios.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-24 h-24 mx-auto mb-6 rounded-3xl bg-muted/30 flex items-center justify-center">
              <BookOpen className="w-12 h-12 text-muted-foreground/50" />
            </div>
            <h3 className="text-lg font-semibold text-foreground/70 mb-3">
              暂无实训内容
            </h3>
            <p className="text-muted-foreground/50 text-sm">
              {searchQuery ? '试试其他关键词' : '快去发布第一个实训吧'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {scenarios.map((scenario, index) => (
              <motion.div
                key={scenario.scenario_id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                onClick={() => router.push(`/student/training/${scenario.scenario_id}`)}
                className="group bg-card/80 rounded-2xl border border-border/50 overflow-hidden hover:shadow-2xl hover:shadow-primary/10 hover:border-primary/30 transition-all cursor-pointer"
              >
                {/* 封面区域（16:9） */}
                <div className="relative aspect-video bg-gradient-to-br from-muted/30 via-muted/20 to-primary/5 overflow-hidden">
                  {scenario.poster_url ? (
                    <Image
                      src={scenario.poster_url}
                      alt={scenario.title}
                      fill
                      className="object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <BookOpen className="w-16 h-16 text-muted-foreground/30" />
                    </div>
                  )}

                  {/* 封面遮罩 */}
                  <div className="absolute inset-0 bg-gradient-to-t from-background/80 via-transparent to-transparent" />

                  {/* 精选标签 */}
                  {scenario.is_featured && (
                    <div className="absolute top-3 left-3 flex items-center gap-1.5 px-3 py-1.5 bg-primary/90 backdrop-blur-sm rounded-xl">
                      <Award className="w-3.5 h-3.5 text-white" />
                      <span className="text-[10px] font-bold text-white uppercase tracking-wider">
                        精选
                      </span>
                    </div>
                  )}

                  {/* 专业标签 */}
                  {scenario.major_tag_name && (
                    <div className="absolute top-3 right-3 flex items-center gap-1.5 px-3 py-1.5 bg-accent/90 backdrop-blur-sm rounded-xl">
                      <BookOpen className="w-3.5 h-3.5 text-white" />
                      <span className="text-[10px] font-bold text-white">
                        {scenario.major_tag_name}
                      </span>
                    </div>
                  )}

                  {/* 评分 */}
                  <div className="absolute bottom-3 right-3 flex items-center gap-1.5 px-3 py-1.5 bg-background/90 backdrop-blur-sm rounded-xl">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span className="text-xs font-bold text-foreground">
                      {scenario.avg_rating.toFixed(1)}
                    </span>
                    <span className="text-[10px] text-muted-foreground/60">
                      ({scenario.rating_count})
                    </span>
                  </div>
                </div>

                {/* 信息区域 */}
                <div className="p-4">
                  <h3 className="font-semibold text-foreground mb-2 line-clamp-2 font-serif text-lg leading-tight">
                    {scenario.title}
                  </h3>
                  {scenario.tagline && (
                    <p className="text-xs text-muted-foreground/70 mb-3 line-clamp-1 italic">
                      {scenario.tagline}
                    </p>
                  )}
                  <p className="text-sm text-muted-foreground/60 mb-4 line-clamp-2 leading-relaxed">
                    {scenario.description}
                  </p>

                  {/* 作者和统计 */}
                  <div className="flex items-center justify-between text-xs text-muted-foreground/50">
                    <div className="flex items-center gap-1.5">
                      {scenario.author_avatar && (
                        <div className="w-5 h-5 rounded-full bg-muted/30 overflow-hidden">
                          <Image
                            src={scenario.author_avatar}
                            alt={scenario.author_name}
                            width={20}
                            height={20}
                            className="object-cover"
                          />
                        </div>
                      )}
                      <span>{scenario.author_name}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        <span>{scenario.learner_count}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Flame className="w-3 h-3" />
                        <span>{scenario.view_count}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
