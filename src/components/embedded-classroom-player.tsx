'use client';

import { useState, useRef, useEffect, forwardRef, useImperativeHandle, useMemo } from 'react';
import { Loader2, Maximize, ExternalLink, Video, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ChapterInfo {
  id: string;
  title: string;
  raw_text?: string | null;
}

interface EmbeddedClassroomPlayerProps {
  classroomId?: string | null;
  chapterInfo?: ChapterInfo | null;
  mode: 'edit' | 'preview'; // 编辑模式显示输入页，预览模式显示课堂
  userRole?: 'teacher' | 'student'; // 用户角色，学生模式下没有课堂时显示占位
  onGenerate?: () => void;
  isGenerating?: boolean;
}

// 暴露给父组件的方法
export interface EmbeddedClassroomPlayerRef {
  sendChapterContext: (chapter: ChapterInfo) => void;
  clearChapterContext: () => void;
  getCurrentSrc: () => string;
}

export const EmbeddedClassroomPlayer = forwardRef<EmbeddedClassroomPlayerRef, EmbeddedClassroomPlayerProps>(
  function EmbeddedClassroomPlayer(
    { classroomId, chapterInfo, mode, userRole = 'teacher', onGenerate, isGenerating = false },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [iframeLoaded, setIframeLoaded] = useState(false);
    const [currentSrc, setCurrentSrc] = useState<string>('/openmaic');

    // 是否显示占位组件（学生模式且无课堂ID）
    const showPlaceholder = mode === 'preview' && userRole === 'student' && !classroomId;

    // 根据 mode 和 classroomId 计算 iframe src
    const targetSrc = useMemo(() => {
      if (mode === 'edit') {
        // 编辑模式：显示输入页
        return '/openmaic';
      } else {
        // 预览模式
        if (classroomId) {
          // 有课堂 ID：显示课堂，添加 embed 参数
          return `/classroom/${classroomId}?embed=true`;
        } else {
          // 无课堂 ID：显示输入页（仅老师），添加 embed=true 隐藏返回按钮和历史课程
          return '/openmaic?embed=true';
        }
      }
    }, [mode, classroomId]);

    // 监听 src 变化，重新加载 iframe
    useEffect(() => {
      if (currentSrc !== targetSrc) {
        setIframeLoaded(false);
        setCurrentSrc(targetSrc);
      }
    }, [targetSrc, currentSrc]);

    // 监听全屏状态变化
    useEffect(() => {
      const handleFullscreenChange = () => {
        setIsFullscreen(!!document.fullscreenElement);
      };

      document.addEventListener('fullscreenchange', handleFullscreenChange);
      return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }, []);

    // 暴露方法给父组件
    useImperativeHandle(ref, () => ({
      // 发送章节上下文到 iframe
      sendChapterContext: (chapter: ChapterInfo) => {
        if (iframeRef.current?.contentWindow) {
          iframeRef.current.contentWindow.postMessage(
            {
              type: 'OPENMAIC_CHAPTER_CONTEXT',
              payload: {
                chapterId: chapter.id,
                chapterTitle: chapter.title,
                chapterContent: chapter.raw_text || '',
              },
            },
            '*'
          );
        }
      },
      // 清除 iframe 内的章节上下文
      clearChapterContext: () => {
        if (iframeRef.current?.contentWindow) {
          iframeRef.current.contentWindow.postMessage(
            {
              type: 'OPENMAIC_CLEAR_CHAPTER_CONTEXT',
            },
            '*'
          );
        }
      },
      // 获取当前 iframe src
      getCurrentSrc: () => currentSrc,
    }), [currentSrc]);

    // 切换全屏
    const toggleFullscreen = async () => {
      if (!containerRef.current) return;

      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await containerRef.current.requestFullscreen();
      }
    };

    // 新窗口打开
    const openInNewTab = () => {
      window.open(currentSrc, '_blank');
    };

    return (
      <div
        ref={containerRef}
        className={cn(
          'h-full flex flex-col bg-white dark:bg-gray-800 rounded-xl overflow-hidden',
          isFullscreen && 'rounded-none'
        )}
      >
        {/* 工具栏 */}
        <div className="px-3 py-2 bg-purple-600 dark:bg-purple-700 text-white flex items-center justify-between shrink-0">
          <h3 className="text-sm font-medium truncate">
            {mode === 'edit' ? 'AI 互动课堂' : classroomId ? '互动课堂预览' : 'AI 互动课堂'}
          </h3>
          <div className="flex items-center gap-1">
            {!showPlaceholder && (
              <>
                <button
                  onClick={openInNewTab}
                  className="p-1.5 hover:bg-white/20 rounded transition-colors"
                  title="新窗口打开"
                >
                  <ExternalLink className="w-4 h-4" />
                </button>
                <button
                  onClick={toggleFullscreen}
                  className="p-1.5 hover:bg-white/20 rounded transition-colors"
                  title="全屏"
                >
                  <Maximize className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* 内容区域 */}
        <div className="flex-1 relative min-h-0">
          {showPlaceholder ? (
            // 学生模式且无课堂：显示占位提示
            <div className="h-full flex flex-col items-center justify-center bg-gradient-to-b from-purple-50 to-white p-6">
              <div className="w-16 h-16 rounded-full bg-purple-100 flex items-center justify-center mb-4">
                <Video className="w-8 h-8 text-purple-400" />
              </div>
              <h4 className="text-lg font-bold text-gray-700 mb-2">暂无互动课堂</h4>
              <p className="text-sm text-gray-500 text-center max-w-xs">
                老师还未为本章节生成互动课堂，请耐心等待或继续阅读教材内容
              </p>
              <div className="mt-4 flex items-center gap-2 text-xs text-gray-400">
                <Sparkles className="w-3.5 h-3.5" />
                <span>互动课堂可以让学习更生动有趣</span>
              </div>
            </div>
          ) : (
            <>
              {!iframeLoaded && (
                <div className="absolute inset-0 flex items-center justify-center bg-gray-50 dark:bg-gray-900">
                  <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
                </div>
              )}
              <iframe
                key={currentSrc} // key 变化时重新加载 iframe
                ref={iframeRef}
                src={currentSrc}
                className={cn(
                  'w-full h-full border-0',
                  !iframeLoaded && 'opacity-0'
                )}
                title="AI 互动课堂"
                allow="microphone; camera; fullscreen"
                onLoad={() => setIframeLoaded(true)}
              />
            </>
          )}
        </div>
      </div>
    );
  }
);
