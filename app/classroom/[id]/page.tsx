'use client';

import React, { useEffect, useState, use, useCallback } from 'react';
import { ArrowLeft, Loader2, AlertCircle, Send } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useStageStore } from '@/lib/store/stage';
import { saveStageData } from '@/lib/utils/stage-storage';
import { PublishToClassModal } from '@/src/components/publish-to-class-modal';
import type { Stage as StageType, Scene } from '@/lib/types/stage';
import type { ChatSession } from '@/lib/types/chat';

interface ClassroomData {
  id: string;
  name: string;
  description?: string;
  status?: string;
  openmaicId?: string;
  embedUrl?: string;
  stage?: StageType;
  scenes?: Scene[];
  created_at?: string;
}

interface ClassroomPlayerPageProps {
  params: Promise<{ id: string }>;
}

export default function ClassroomPlayerPage({ params }: ClassroomPlayerPageProps) {
  const { id } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const isPreview = searchParams.get('preview') === 'true';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [classroomData, setClassroomData] = useState<ClassroomData | null>(null);
  const [playMode, setPlayMode] = useState(false);
  const [showPublishModal, setShowPublishModal] = useState(false);

  const stageStoreStage = useStageStore((s) => s.stage);
  const loadFromStorage = useStageStore((s) => s.loadFromStorage);

  useEffect(() => {
    fetchClassroom();
  }, [id]);

  const fetchClassroom = async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
      const response = await fetch(`/api/classroom/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('课堂不存在或无法访问');
      }

      const data = await response.json();
      if (data.success && data.classroom) {
        setClassroomData(data.classroom);

        // 如果有本地 stage 数据（非外部 OpenMAIC 平台课堂），保存到 IndexedDB 并加载到 store
        if (data.classroom.stage && !data.classroom.embedUrl && !data.classroom.openmaicId) {
          await saveStageData(id, {
            stage: data.classroom.stage,
            scenes: data.classroom.scenes || [],
            currentSceneId: data.classroom.scenes?.[0]?.id || null,
            chats: [] as ChatSession[],
          });
          await loadFromStorage(id);
          setPlayMode(true);
        }
      } else {
        throw new Error(data.error || '加载课堂失败');
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : '加载课堂失败';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          <span className="text-muted-foreground">加载课堂中...</span>
        </div>
      </div>
    );
  }

  if (error || !classroomData) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center max-w-md">
          <AlertCircle className="w-12 h-12 text-coral-red mx-auto mb-4" />
          <h2 className="text-xl font-bold text-foreground mb-2">加载失败</h2>
          <p className="text-muted-foreground mb-6">{error || '课堂不存在'}</p>
          <button
            onClick={() => router.back()}
            className="px-6 py-2.5 bg-morning-orange text-white rounded-xl hover:bg-morning-orange/90 transition-colors"
          >
            返回
          </button>
        </div>
      </div>
    );
  }

  // 构建 OpenMAIC 嵌入 URL（仅用于外部 OpenMAIC 平台课堂）
  const embedUrl = classroomData.embedUrl ||
    (classroomData.openmaicId
      ? `${process.env.NEXT_PUBLIC_OPENMAIC_URL || 'https://open.maic.chat'}/stage/${classroomData.openmaicId}?embed=true`
      : null);

  // 本地生成的课堂且已加载到 store → 渲染 Stage 组件
  if (playMode && stageStoreStage?.id === id) {
    return (
      <>
        <StagePlayer classroomId={id} />
        {/* 预览模式下显示顶部操作栏 */}
        {isPreview && (
          <div className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-4 py-2.5 bg-foreground/80 backdrop-blur-md text-white">
            <div className="flex items-center gap-3">
              <button
                onClick={() => router.back()}
                className="p-1.5 hover:bg-white/10 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <p className="text-sm font-medium">{classroomData.name}</p>
                <p className="text-xs text-white/60">预览模式</p>
              </div>
            </div>
            <button
              onClick={() => setShowPublishModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-morning-orange hover:bg-morning-orange/90 rounded-xl text-sm font-medium transition-colors"
            >
              <Send className="w-4 h-4" />
              发布到班级
            </button>
          </div>
        )}

        <PublishToClassModal
          isOpen={showPublishModal}
          onClose={() => setShowPublishModal(false)}
          contentType="classroom"
          contentId={id}
          contentTitle={classroomData.name}
          onPublishSuccess={() => {
            setShowPublishModal(false);
            // 发布成功后跳回 OpenMAIC 页面
            router.push('/openmaic');
          }}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-card/80 backdrop-blur-sm shrink-0">
        <button
          onClick={() => router.back()}
          className="p-2 hover:bg-muted/50 rounded-xl transition-colors"
        >
          <ArrowLeft className="w-5 h-5 text-foreground" />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-base font-semibold text-foreground truncate">
            {classroomData.name}
          </h1>
          <p className="text-xs text-muted-foreground/60">互动课堂</p>
        </div>
        {/* 预览模式下显示发布按钮 */}
        {isPreview && (
          <button
            onClick={() => setShowPublishModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-morning-orange text-white rounded-xl text-sm font-medium hover:bg-morning-orange/90 transition-colors"
          >
            <Send className="w-4 h-4" />
            发布到班级
          </button>
        )}
      </div>

      {/* Content */}
      {embedUrl ? (
        <div className="flex-1 relative">
          <iframe
            src={embedUrl}
            className="absolute inset-0 w-full h-full border-0"
            allow="microphone; camera; fullscreen"
            title={classroomData.name}
          />
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <AlertCircle className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-muted-foreground">课堂内容暂不可用</p>
            <p className="text-sm text-muted-foreground/50 mt-1">请联系教师重新发布</p>
          </div>
        </div>
      )}

      {/* 发布弹窗 */}
      <PublishToClassModal
        isOpen={showPublishModal}
        onClose={() => setShowPublishModal(false)}
        contentType="classroom"
        contentId={id}
        contentTitle={classroomData.name}
        onPublishSuccess={() => {
          setShowPublishModal(false);
          router.push('/openmaic');
        }}
      />
    </div>
  );
}

/**
 * Stage 播放器组件 - 动态加载 Stage 组件
 */
function StagePlayer({ classroomId }: { classroomId: string }) {
  const [StageComp, setStageComp] = useState<React.ComponentType<{
    isEmbed?: boolean;
    classroomId?: string;
  }> | null>(null);

  useEffect(() => {
    import('@/components/stage').then(({ Stage }) => {
      setStageComp(() => Stage);
    });
  }, []);

  if (!StageComp) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          <span className="text-muted-foreground">加载播放器...</span>
        </div>
      </div>
    );
  }

  return <StageComp isEmbed={true} classroomId={classroomId} />;
}
