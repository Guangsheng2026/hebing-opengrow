'use client';

import { SceneBackground } from '@/lib/training/types';
import { cn } from '@/lib/utils';
import Image from 'next/image';

/**
 * 背景层组件
 * 
 * 全屏背景图片，营造沉浸式场景氛围
 */

interface BackgroundLayerProps {
  background: SceneBackground;
  className?: string;
}

export function BackgroundLayer({
  background,
  className,
}: BackgroundLayerProps) {
  return (
    <div className={cn('relative w-full h-full min-h-[100vh]', className)}>
      {/* 背景图片 */}
      {background.imageUrl ? (
        <Image
          src={background.imageUrl}
          alt={background.description || '场景背景'}
          fill
          className="object-cover"
          priority
          unoptimized // 允许外部 URL
        />
      ) : (
        // 没有图片时的默认背景
        <div className={cn(
          'w-full h-full absolute inset-0',
          getAtmosphereGradient(background.atmosphere)
        )} />
      )}
      
      {/* 暗角遮罩（增强文字可读性） */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/30" />
    </div>
  );
}

/**
 * 根据氛围获取渐变背景
 */
function getAtmosphereGradient(atmosphere: SceneBackground['atmosphere']): string {
  switch (atmosphere) {
    case 'daylight':
      return 'bg-gradient-to-b from-sky-400 to-sky-200';
    case 'evening':
      return 'bg-gradient-to-b from-orange-400 to-purple-500';
    case 'night':
      return 'bg-gradient-to-b from-slate-900 to-slate-700';
    case 'indoor':
      return 'bg-gradient-to-b from-slate-200 to-slate-100';
    case 'outdoor':
      return 'bg-gradient-to-b from-emerald-400 to-sky-300';
    default:
      return 'bg-slate-800';
  }
}
