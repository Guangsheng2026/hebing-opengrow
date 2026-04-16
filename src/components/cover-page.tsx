'use client';

import { useState } from 'react';
import { BookOpen, GraduationCap, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CoverPageProps {
  title: string;
  coverUrl?: string;
  author?: string;
  description?: string;
  metadata?: {
    subject?: string;
    grade?: string;
    target_audience?: string;
  };
}

/**
 * 封面页组件 - 支持多套排版模板
 */
export function CoverPage({ 
  title, 
  coverUrl, 
  author, 
  description,
  metadata 
}: CoverPageProps) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);

  return (
    <div className="min-h-[600px] flex flex-col items-center justify-center p-8 bg-gradient-to-br from-gray-50 to-gray-100">
      {/* 封面图片容器 */}
      <div className="relative w-full max-w-md aspect-[3/4] mb-6">
        {coverUrl && !imageError ? (
          <>
            {/* 加载占位符 */}
            {!imageLoaded && (
              <div className="absolute inset-0 bg-gray-200 rounded-lg animate-pulse flex items-center justify-center">
                <BookOpen className="w-12 h-12 text-gray-400" />
              </div>
            )}
            {/* 封面图片 */}
            <img
              src={coverUrl}
              alt={title}
              className={cn(
                "w-full h-full object-cover rounded-lg shadow-2xl transition-all duration-500",
                imageLoaded ? "opacity-100 scale-100" : "opacity-0 scale-95"
              )}
              onLoad={() => setImageLoaded(true)}
              onError={() => setImageError(true)}
            />
            {/* 书脊效果 */}
            <div className="absolute left-0 top-0 bottom-0 w-3 bg-gradient-to-r from-gray-800 to-transparent rounded-l-lg" />
          </>
        ) : (
          // 无封面图片时的占位符
          <div className="w-full h-full bg-gradient-to-br from-indigo-500 to-purple-600 rounded-lg shadow-2xl flex flex-col items-center justify-center p-8 text-white">
            <BookOpen className="w-16 h-16 mb-4 opacity-80" />
            <h1 className="text-2xl font-bold text-center leading-tight">{title}</h1>
            {metadata?.subject && (
              <span className="mt-4 px-3 py-1 bg-white/20 rounded-full text-sm">
                {metadata.subject}
              </span>
            )}
          </div>
        )}
      </div>

      {/* 书籍信息 */}
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold text-gray-800">{title}</h1>
        {author && (
          <p className="text-gray-500 flex items-center justify-center gap-2">
            <Users className="w-4 h-4" />
            {author}
          </p>
        )}
        {description && (
          <p className="text-gray-600 text-sm max-w-md mt-3 line-clamp-2">
            {description}
          </p>
        )}
        {metadata?.target_audience && (
          <div className="flex items-center justify-center gap-2 text-sm text-gray-500 mt-2">
            <GraduationCap className="w-4 h-4" />
            <span>适用对象：{metadata.target_audience}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * 封面页模板2 - 现代简约风格
 */
export function CoverPageModern({ 
  title, 
  coverUrl, 
  author, 
  description 
}: CoverPageProps) {
  return (
    <div className="min-h-[600px] flex items-center justify-center p-8 bg-white">
      <div className="flex flex-col md:flex-row items-center gap-8 max-w-4xl">
        {/* 左侧封面图片 */}
        <div className="w-64 shrink-0">
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={title}
              className="w-full aspect-[3/4] object-cover rounded-lg shadow-xl"
            />
          ) : (
            <div className="w-full aspect-[3/4] bg-gradient-to-br from-indigo-100 to-purple-100 rounded-lg flex items-center justify-center">
              <BookOpen className="w-12 h-12 text-indigo-400" />
            </div>
          )}
        </div>
        
        {/* 右侧信息 */}
        <div className="flex-1 space-y-4">
          <h1 className="text-3xl font-bold text-gray-900">{title}</h1>
          {author && (
            <p className="text-lg text-gray-600">作者：{author}</p>
          )}
          {description && (
            <p className="text-gray-500 leading-relaxed">{description}</p>
          )}
          <div className="pt-4 flex items-center gap-4 text-sm text-gray-400">
            <span className="flex items-center gap-1">
              <BookOpen className="w-4 h-4" />
              数字教学资源
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 封面页模板3 - 学术期刊风格
 */
export function CoverPageAcademic({ 
  title, 
  coverUrl, 
  author, 
  description,
  metadata 
}: CoverPageProps) {
  return (
    <div className="min-h-[600px] bg-white border-4 border-gray-800 m-4">
      {/* 顶部装饰条 */}
      <div className="h-2 bg-gradient-to-r from-gray-800 via-gray-600 to-gray-800" />
      
      <div className="p-8">
        {/* 顶部标签 */}
        <div className="flex items-center gap-2 mb-8">
          <span className="px-3 py-1 bg-gray-100 text-gray-600 text-xs font-medium rounded">
            {metadata?.subject || '教材'}
          </span>
          {metadata?.target_audience && (
            <span className="px-3 py-1 bg-indigo-50 text-indigo-600 text-xs font-medium rounded">
              {metadata.target_audience}
            </span>
          )}
        </div>

        {/* 主标题 */}
        <h1 className="text-4xl font-bold text-gray-900 mb-6 leading-tight">
          {title}
        </h1>

        {/* 作者信息 */}
        {author && (
          <div className="flex items-center gap-2 text-gray-600 mb-8">
            <Users className="w-4 h-4" />
            <span>{author}</span>
          </div>
        )}

        {/* 封面图片 */}
        {coverUrl && (
          <div className="mb-8">
            <img
              src={coverUrl}
              alt={title}
              className="w-full max-w-sm mx-auto aspect-[3/4] object-cover rounded shadow-lg"
            />
          </div>
        )}

        {/* 简介 */}
        {description && (
          <p className="text-gray-600 leading-relaxed border-l-4 border-gray-300 pl-4">
            {description}
          </p>
        )}
      </div>

      {/* 底部装饰 */}
      <div className="h-2 bg-gradient-to-r from-gray-800 via-gray-600 to-gray-800" />
    </div>
  );
}
