'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { motion, AnimatePresence } from 'motion/react';
import {
  Star,
  Users,
  Flame,
  Award,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Play,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * 实训轮播组件
 *
 * 用于首页展示精选实训，支持自动轮播和手动切换
 */

interface TrainingCarouselItem {
  scenario_id: string;
  title: string;
  description?: string;
  poster_url?: string;
  tagline?: string;
  avg_rating: number;
  rating_count: number;
  learner_count: number;
  view_count: number;
  is_featured: boolean;
}

interface TrainingCarouselProps {
  items?: TrainingCarouselItem[];
  autoplay?: boolean;
  interval?: number;
  onSeeAll?: () => void;
  className?: string;
}

export default function TrainingCarousel({
  items = [],
  autoplay = true,
  interval = 5000,
  onSeeAll,
  className,
}: TrainingCarouselProps) {
  const router = useRouter();
  const [currentIndex, setCurrentIndex] = useState(0);

  // 自动轮播
  useEffect(() => {
    if (!autoplay || items.length <= 1) return;

    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % items.length);
    }, interval);

    return () => clearInterval(timer);
  }, [items.length, autoplay, interval]);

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

  // 如果没有项目，显示空状态
  if (!items || items.length === 0) {
    return (
      <div className={cn('w-full aspect-[21/9] rounded-3xl bg-muted/30 flex items-center justify-center', className)}>
        <div className="text-center">
          <Award className="w-12 h-12 mx-auto text-muted-foreground/30 mb-3" />
          <p className="text-sm text-muted-foreground/50">暂无精选实训</p>
        </div>
      </div>
    );
  }

  const currentItem = items[currentIndex];

  return (
    <div className={cn('relative w-full aspect-[21/9] rounded-3xl overflow-hidden group', className)}>
      <AnimatePresence mode="wait">
        <motion.div
          key={currentIndex}
          initial={{ opacity: 0, x: 50 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -50 }}
          transition={{ duration: 0.5 }}
          className="absolute inset-0 cursor-pointer"
          onClick={() => router.push(`/student/training/${currentItem.scenario_id}`)}
        >
          {/* 背景图 */}
          <div className="absolute inset-0 bg-gradient-to-br from-background via-background/95 to-foreground/10">
            {currentItem.poster_url ? (
              <Image
                src={currentItem.poster_url}
                alt={currentItem.title}
                fill
                className="object-cover opacity-60"
                priority
              />
            ) : null}
            <div className="absolute inset-0 bg-gradient-to-r from-background via-background/80 to-transparent" />
          </div>

          {/* 内容 */}
          <div className="absolute inset-0 flex items-center px-12">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 mb-4">
                {currentItem.is_featured && (
                  <>
                    <Award className="w-6 h-6 text-primary" />
                    <span className="text-sm font-bold text-primary uppercase tracking-wider">
                      精选推荐
                    </span>
                  </>
                )}
              </div>
              <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4 font-serif line-clamp-2">
                {currentItem.title}
              </h2>
              {currentItem.tagline && (
                <p className="text-lg md:text-xl text-muted-foreground/80 mb-6 font-serif line-clamp-1">
                  {currentItem.tagline}
                </p>
              )}
              {currentItem.description && (
                <p className="text-sm md:text-base text-muted-foreground/70 mb-6 line-clamp-2">
                  {currentItem.description}
                </p>
              )}
              <div className="flex items-center gap-6 text-sm text-muted-foreground/70 mb-8">
                <div className="flex items-center gap-1">
                  {renderStars(currentItem.avg_rating)}
                  <span className="ml-1 font-semibold text-foreground">
                    {currentItem.avg_rating.toFixed(1)}
                  </span>
                  <span className="text-muted-foreground/50">
                    ({currentItem.rating_count} 人评分)
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Users className="w-4 h-4" />
                  <span>{currentItem.learner_count} 人学习</span>
                </div>
                <div className="flex items-center gap-1">
                  <Flame className="w-4 h-4" />
                  <span>{currentItem.view_count} 次浏览</span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    router.push(`/student/training/${currentItem.scenario_id}`);
                  }}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-primary to-primary/90 text-white text-sm font-bold rounded-2xl hover:shadow-2xl hover:shadow-primary/30 hover:scale-105 transition-all"
                >
                  <Play className="w-4 h-4" />
                  立即开始
                </button>
                {onSeeAll && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onSeeAll();
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-background/80 backdrop-blur-sm text-foreground text-sm font-bold rounded-2xl border border-border/50 hover:bg-background hover:border-primary/50 hover:text-primary transition-all"
                  >
                    <Sparkles className="w-4 h-4" />
                    查看更多
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 轮播指示器 */}
          {items.length > 1 && (
            <div className="absolute bottom-6 right-12 flex gap-2">
              {items.map((_, index) => (
                <button
                  key={index}
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentIndex(index);
                  }}
                  className={cn(
                    'w-2 h-2 rounded-full transition-all',
                    index === currentIndex
                      ? 'w-8 bg-primary'
                      : 'bg-muted-foreground/30 hover:bg-muted-foreground/50'
                  )}
                />
              ))}
            </div>
          )}

          {/* 左右箭头 */}
          {items.length > 1 && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentIndex((prev) => (prev - 1 + items.length) % items.length);
                }}
                className="absolute left-6 top-1/2 -translate-y-1/2 p-2 bg-background/80 backdrop-blur-sm rounded-full border border-border/50 hover:bg-background transition-all opacity-0 group-hover:opacity-100"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentIndex((prev) => (prev + 1) % items.length);
                }}
                className="absolute right-6 top-1/2 -translate-y-1/2 p-2 bg-background/80 backdrop-blur-sm rounded-full border border-border/50 hover:bg-background transition-all opacity-0 group-hover:opacity-100"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
