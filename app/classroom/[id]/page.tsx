'use client';

import React, { useEffect, useState, use } from 'react';
import { ArrowLeft, Loader2, AlertCircle, Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [classroomName, setClassroomName] = useState('互动课堂');
  const [showPublishModal, setShowPublishModal] = useState(false);

  const stageStoreStage = useStageStore((s) => s.stage);
  const loadFromStorage = useStageStore((s) => s.loadFromStorage);

  // classroomName 优先从 store 获取
  useEffect(() => {
    if (stageStoreStage?.name) {
      setClassroomName(stageStoreStage.name);
    }
  }, [stageStoreStage?.name]);

  useEffect(() => {
    loadClassroom();
  }, [id]);

  const loadClassroom = async () => {
    try {
      // 1. 优先从 IndexedDB 加载（刚生成完的数据在这里）
      try {
        await loadFromStorage(id);
        // loadFromStorage 成功说明 IndexedDB 有数据，store 会自动更新
        // 设置 classroomName
        setLoading(false);
        return;
      } catch {
        // IndexedDB 没有数据，继续走 API
      }

      // 2. 从数据库 API 获取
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
        const classroom = data.classroom;
        setClassroomName(classroom.name || '互动课堂');

        // 如果有本地 stage 数据，保存到 IndexedDB 并加载到 store
        if (classroom.stage && !classroom.embedUrl && !classroom.openmaicId) {
          await saveStageData(id, {
            stage: classroom.stage,
            scenes: classroom.scenes || [],
            currentSceneId: classroom.scenes?.[0]?.id || null,
            chats: [] as ChatSession[],
          });
          await loadFromStorage(id);
        } else if (classroom.embedUrl || classroom.openmaicId) {
          // 外部 OpenMAIC 课堂，无需加载到 store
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

  if (error) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center max-w-md">
          <AlertCircle className="w-12 h-12 text-coral-red mx-auto mb-4" />
          <h2 className="text-xl font-bold text-foreground mb-2">加载失败</h2>
          <p className="text-muted-foreground mb-6">{error}</p>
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

  // 有 stage 数据 → 渲染 Stage 组件（预览 + 发布按钮）
  if (stageStoreStage?.id === id) {
    return (
      <>
        <StagePlayer classroomId={id} />

        {/* 悬浮操作栏：返回 + 发布 */}
        <div className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-4 py-2.5 bg-foreground/80 backdrop-blur-md text-white">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.back()}
              className="p-1.5 hover:bg-white/10 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <p className="text-sm font-medium">{classroomName}</p>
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

        <PublishToClassModal
          isOpen={showPublishModal}
          onClose={() => setShowPublishModal(false)}
          contentType="classroom"
          contentId={id}
          contentTitle={classroomName}
          onPublishSuccess={() => {
            setShowPublishModal(false);
            router.push('/openmaic');
          }}
        />
      </>
    );
  }

  // 无 stage 数据，显示错误
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="text-center">
        <AlertCircle className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
        <p className="text-muted-foreground">课堂内容暂不可用</p>
        <p className="text-sm text-muted-foreground/50 mt-1">请联系教师重新发布</p>
      </div>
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
