'use client';

import { Stage } from '@/components/stage';
import { ThemeProvider } from '@/lib/hooks/use-theme';
import { useStageStore } from '@/lib/store';
import { loadImageMapping } from '@/lib/utils/image-storage';
import { useEffect, useRef, useState, useCallback, Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { useSceneGenerator } from '@/lib/hooks/use-scene-generator';
import { useMediaGenerationStore } from '@/lib/store/media-generation';
import { useWhiteboardHistoryStore } from '@/lib/store/whiteboard-history';
import { createLogger } from '@/lib/logger';
import { MediaStageProvider } from '@/lib/contexts/media-stage-context';
import { generateMediaForOutlines } from '@/lib/media/media-orchestrator';
import { useLearningRecord } from '@/lib/hooks/use-learning-record';

const log = createLogger('Classroom');

function ClassroomContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const classroomId = params?.id as string;
  const isEmbed = searchParams?.get('embed') === 'true';

  const { loadFromStorage } = useStageStore();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<'teacher' | 'student' | null>(null);

  const generationStartedRef = useRef(false);

  // 学习记录追踪
  const { markCompleted } = useLearningRecord({
    classroomId,
    enabled: !loading && !error,
    syncInterval: 30,
  });

  const { generateRemaining, retrySingleOutline, stop } = useSceneGenerator({
    onComplete: () => {
      log.info('[Classroom] All scenes generated');
    },
  });

  const loadClassroom = useCallback(async () => {
    try {
      // === 权限校验 ===
      log.info('Checking classroom access:', classroomId);
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
        const accessRes = await fetch(`/api/classroom/access?classroomId=${encodeURIComponent(classroomId)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (accessRes.ok) {
          const accessData = await accessRes.json();
          if (accessData.success && !accessData.allowed) {
            // 无权限访问
            setAccessDenied(accessData.message || '无权访问此课堂');
            setLoading(false);
            return;
          }
          if (accessData.success && accessData.allowed) {
            setUserRole(accessData.role);
          }
        }
      } catch (accessErr) {
        // 权限校验失败不阻断，继续尝试加载（兼容离线场景）
        log.warn('Access check failed, proceeding:', accessErr);
      }

      // 优先从服务端 API 加载（确保跨终端数据一致）
      log.info('Loading classroom from server API:', classroomId);
      let loadedFromServer = false;
      
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
        const res = await fetch(`/api/classroom?id=${encodeURIComponent(classroomId)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.status === 401 || res.status === 403) {
          // 权限被拒绝，不再 fallback 到 IndexedDB
          const json = await res.json();
          setAccessDenied(json.error || '您无权访问此课堂');
          setLoading(false);
          return;
        }
        if (res.ok) {
          const json = await res.json();
          if (json.success && json.classroom) {
            const { stage, scenes } = json.classroom;
            useStageStore.getState().setStage(stage);
            useStageStore.setState({
              scenes,
              currentSceneId: scenes[0]?.id ?? null,
            });
            loadedFromServer = true;
            log.info('Loaded from server API:', classroomId, 'scenes:', scenes.length);
          }
        }
      } catch (fetchErr) {
        log.warn('Server API fetch failed, trying IndexedDB:', fetchErr);
      }

      // 如果服务端没有数据，尝试从 IndexedDB 加载（支持离线场景）
      if (!loadedFromServer) {
        log.info('No server data, trying IndexedDB:', classroomId);
        await loadFromStorage(classroomId);
        
        if (useStageStore.getState().stage) {
          log.info('Loaded from IndexedDB:', classroomId);
        }
      }

      // Restore completed media generation tasks from IndexedDB
      await useMediaGenerationStore.getState().restoreFromDB(classroomId);
      // Restore agents for this stage
      const { loadGeneratedAgentsForStage, useAgentRegistry } =
        await import('@/lib/orchestration/registry/store');
      const generatedAgentIds = await loadGeneratedAgentsForStage(classroomId);
      const { useSettingsStore } = await import('@/lib/store/settings');
      if (generatedAgentIds.length > 0) {
        // Auto mode — use generated agents from IndexedDB
        useSettingsStore.getState().setAgentMode('auto');
        useSettingsStore.getState().setSelectedAgentIds(generatedAgentIds);
      } else {
        // Preset mode — restore agent IDs saved in the stage at creation time.
        // Filter out any stale generated IDs that may have been persisted before
        // the bleed-fix, so they don't resolve against a leftover registry entry.
        const stage = useStageStore.getState().stage;
        const stageAgentIds = stage?.agentIds;
        const registry = useAgentRegistry.getState();
        const cleanIds = stageAgentIds?.filter((id) => {
          const a = registry.getAgent(id);
          return a && !a.isGenerated;
        });
        useSettingsStore.getState().setAgentMode('preset');
        useSettingsStore
          .getState()
          .setSelectedAgentIds(
            cleanIds && cleanIds.length > 0 ? cleanIds : ['default-1', 'default-2', 'default-3'],
          );
      }
    } catch (error) {
      log.error('Failed to load classroom:', error);
      setError(error instanceof Error ? error.message : 'Failed to load classroom');
    } finally {
      setLoading(false);
    }
  }, [classroomId, loadFromStorage]);

  useEffect(() => {
    // Reset loading state on course switch to unmount Stage during transition,
    // preventing stale data from syncing back to the new course
    setLoading(true);
    setError(null);
    generationStartedRef.current = false;

    // Clear previous classroom's media tasks to prevent cross-classroom contamination.
    // Placeholder IDs (gen_img_1, gen_vid_1) are NOT globally unique across stages,
    // so stale tasks from a previous classroom would shadow the new one's.
    const mediaStore = useMediaGenerationStore.getState();
    mediaStore.revokeObjectUrls();
    useMediaGenerationStore.setState({ tasks: {} });

    // Clear whiteboard history to prevent snapshots from a previous course leaking in.
    useWhiteboardHistoryStore.getState().clearHistory();

    loadClassroom();

    // Cancel ongoing generation when classroomId changes or component unmounts
    return () => {
      stop();
    };
  }, [classroomId, loadClassroom, stop]);

  // 通知父窗口课堂已准备好（在 iframe 内时）
  useEffect(() => {
    if (!loading && !error && classroomId) {
      // 判断是否在 iframe 内
      const isInIframe = window !== window.parent;
      if (isInIframe) {
        log.info('[Classroom] Notifying parent that classroom is ready:', classroomId);
        window.parent.postMessage({
          type: 'OPENMAIC_CLASSROOM_READY',
          payload: { classroomId }
        }, '*');
      }
    }
  }, [loading, error, classroomId]);

  // Auto-resume generation for pending outlines
  useEffect(() => {
    if (loading || error || generationStartedRef.current) return;

    const state = useStageStore.getState();
    const { outlines, scenes, stage } = state;

    // Check if there are pending outlines
    const completedOrders = new Set(scenes.map((s) => s.order));
    const hasPending = outlines.some((o) => !completedOrders.has(o.order));

    if (hasPending && stage) {
      generationStartedRef.current = true;

      // Load generation params from sessionStorage (stored by generation-preview before navigating)
      const genParamsStr = sessionStorage.getItem('generationParams');
      const params = genParamsStr ? JSON.parse(genParamsStr) : {};

      // Reconstruct imageMapping from IndexedDB using pdfImages storageIds
      const storageIds = (params.pdfImages || [])
        .map((img: { storageId?: string }) => img.storageId)
        .filter(Boolean);

      loadImageMapping(storageIds).then((imageMapping) => {
        generateRemaining({
          pdfImages: params.pdfImages,
          imageMapping,
          stageInfo: {
            name: stage.name || '',
            description: stage.description,
            language: stage.language,
            style: stage.style,
          },
          agents: params.agents,
          userProfile: params.userProfile,
        });
      });
    } else if (outlines.length > 0 && stage) {
      // All scenes are generated, but some media may not have finished.
      // Resume media generation for any tasks not yet in IndexedDB.
      // generateMediaForOutlines skips already-completed tasks automatically.
      generationStartedRef.current = true;
      generateMediaForOutlines(outlines, stage.id).catch((err) => {
        log.warn('[Classroom] Media generation resume error:', err);
      });
    }
  }, [loading, error, generateRemaining]);

  return (
    <ThemeProvider>
      <MediaStageProvider value={classroomId}>
        <div className="h-screen flex flex-col overflow-hidden">
          {accessDenied ? (
            <div className="flex-1 flex items-center justify-center bg-gray-50 dark:bg-gray-900">
              <div className="text-center max-w-md mx-auto p-8">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-muted flex items-center justify-center">
                  <svg className="w-8 h-8 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                </div>
                <h2 className="text-lg font-semibold text-foreground mb-2">无法访问此课堂</h2>
                <p className="text-sm text-muted-foreground mb-6">{accessDenied}</p>
                <button
                  onClick={() => window.location.href = '/student/classes'}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 text-sm"
                >
                  返回我的班级
                </button>
              </div>
            </div>
          ) : loading ? (
            <div className="flex-1 flex items-center justify-center bg-gray-50 dark:bg-gray-900">
              <div className="text-center text-muted-foreground">
                <p>Loading classroom...</p>
              </div>
            </div>
          ) : error ? (
            <div className="flex-1 flex items-center justify-center bg-gray-50 dark:bg-gray-900">
              <div className="text-center">
                <p className="text-destructive mb-4">Error: {error}</p>
                <button
                  onClick={() => {
                    setError(null);
                    setLoading(true);
                    loadClassroom();
                  }}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
                >
                  Retry
                </button>
              </div>
            </div>
          ) : (
            <Stage onRetryOutline={retrySingleOutline} isEmbed={isEmbed} classroomId={userRole === 'teacher' ? classroomId : undefined} />
          )}
        </div>
      </MediaStageProvider>
    </ThemeProvider>
  );
}

export default function ClassroomDetailPage() {
  return (
    <Suspense fallback={
      <div className="h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center text-muted-foreground">
          <p>Loading classroom...</p>
        </div>
      </div>
    }>
      <ClassroomContent />
    </Suspense>
  );
}
