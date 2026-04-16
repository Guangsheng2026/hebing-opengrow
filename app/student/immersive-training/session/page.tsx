'use client';

import { Suspense, useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, ArrowLeft, Users, AlertCircle } from 'lucide-react';
import { ImmersiveScene } from '@/components/immersive-training/immersive-scene';
import type { DialogueMessage, SceneCharacter, SceneChallenge } from '@/lib/immersive-training/types';

interface SessionInfo {
  sessionId: string;
  sceneId: string;
  title: string;
  description: string;
  difficulty: string;
  characters: SceneCharacter[];
  tasks: SceneChallenge[];
  status: string;
  dialogues: DialogueMessage[];
  characterStates: { characterId: string; satisfaction: number; emotion: string }[];
}

/**
 * 会话内容组件
 */
function SessionContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sceneId = searchParams.get('sceneId');
  const sessionIdParam = searchParams.get('sessionId');

  // 状态
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [userInfo, setUserInfo] = useState({ name: '学员', role: '' });

  // 加载会话
  const loadSession = useCallback(async () => {
    if (!sceneId) {
      setError('缺少场景 ID');
      setLoading(false);
      return;
    }

    try {
      // 获取用户信息（从 localStorage 或 context）
      if (typeof window !== 'undefined') {
        const storedUser = localStorage.getItem('user');
        if (storedUser) {
          const user = JSON.parse(storedUser);
          setUserInfo({
            name: user.nickname || user.name || '学员',
            role: user.role || '',
          });
        }
      }

      // 检查是否有现有的会话
      const sessionsResponse = await fetch(
        `/api/training/sessions?studentId=${typeof window !== 'undefined' ? localStorage.getItem('userId') || 'anonymous' : 'anonymous'}&sceneId=${sceneId}`
      );
      
      if (sessionsResponse.ok) {
        const sessionsResult = await sessionsResponse.json();
        const existingSessions = sessionsResult.data?.filter(
          (s: any) => s.sceneId === sceneId && ['not_started', 'in_progress'].includes(s.status)
        );

        if (existingSessions?.length > 0) {
          // 使用现有会话
          const existingSession = existingSessions[0];
          
          // 获取完整会话信息
          const detailResponse = await fetch(
            `/api/training/sessions/${existingSession.sessionId}`
          );
          
          if (detailResponse.ok) {
            const detail = await detailResponse.json();
            setSession({
              sessionId: detail.data.sessionId,
              sceneId: detail.data.sceneId,
              title: detail.data.scene?.title || '沉浸式实训',
              description: detail.data.scene?.description || '',
              difficulty: detail.data.scene?.difficulty || 'intermediate',
              characters: detail.data.scene?.config?.characters || [],
              tasks: detail.data.scene?.config?.tasks || [],
              status: detail.data.status,
              dialogues: detail.data.dialogues || [],
              characterStates: detail.data.characterStates || [],
            });
            setLoading(false);
            return;
          }
        }
      }

      // 创建新会话
      const createResponse = await fetch('/api/training/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sceneId,
          studentId: typeof window !== 'undefined' ? localStorage.getItem('userId') || 'anonymous' : 'anonymous',
          studentName: userInfo.name,
        }),
      });

      if (!createResponse.ok) {
        const err = await createResponse.json();
        throw new Error(err.error || '创建会话失败');
      }

      const result = await createResponse.json();
      
      setSession({
        sessionId: result.data.sessionId,
        sceneId: result.data.sceneId,
        title: result.data.title || '沉浸式实训',
        description: result.data.description || '',
        difficulty: 'intermediate',
        characters: result.data.characters || [],
        tasks: result.data.tasks || [],
        status: result.data.status,
        dialogues: [],
        characterStates: [],
      });

    } catch (err) {
      console.error('[加载会话失败]', err);
      setError(err instanceof Error ? err.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, [sceneId, userInfo.name]);

  // 初始化
  useEffect(() => {
    loadSession();
  }, [loadSession]);

  // 更新会话状态
  const handleStateChange = useCallback(async (state: { dialogues: DialogueMessage[]; characterStates: any[] }) => {
    if (!session) return;

    try {
      // 更新状态
      setSession(prev => prev ? {
        ...prev,
        dialogues: state.dialogues,
        characterStates: state.characterStates,
      } : null);

      // 如果是第一次发言，更新会话状态为进行中
      if (session.status === 'not_started') {
        await fetch(`/api/training/sessions/${session.sessionId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'in_progress' }),
        });
        
        setSession(prev => prev ? { ...prev, status: 'in_progress' } : null);
      }
    } catch (err) {
      console.error('[更新会话状态失败]', err);
    }
  }, [session]);

  // 完成回调
  const handleComplete = useCallback((evaluationReport: any) => {
    // 跳转到报告页面
    router.push(`/student/immersive-training/report/${session?.sessionId}`);
  }, [router, session]);

  // 加载状态
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-orange-500 animate-spin mx-auto mb-4" />
          <p className="text-white/80">正在加载实训场景...</p>
        </div>
      </div>
    );
  }

  // 错误状态
  if (error || !session) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
        <div className="text-center max-w-md">
          <div className="w-16 h-16 rounded-full bg-red-500/20 flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-8 h-8 text-red-500" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">加载失败</h2>
          <p className="text-white/60 mb-6">{error || '未知错误'}</p>
          <button
            onClick={() => router.back()}
            className="px-6 py-3 rounded-full bg-orange-500 text-white font-medium hover:bg-orange-600 transition-colors"
          >
            返回上一页
          </button>
        </div>
      </div>
    );
  }

  // 获取当前任务
  const currentTask = session.tasks.find((t, i) => 
    i === 0 || session.characterStates.some(s => s.characterId === t.id)
  );

  // 难度标签颜色
  const difficultyColors: Record<string, string> = {
    beginner: 'bg-green-500',
    intermediate: 'bg-yellow-500',
    advanced: 'bg-red-500',
  };

  return (
    <div className="h-screen overflow-hidden">
      {/* 顶部信息栏（可折叠） */}
      <div className="fixed top-0 left-0 right-0 z-30 bg-black/40 backdrop-blur-sm p-2">
        <div className="flex items-center justify-between text-white text-sm">
          <div className="flex items-center gap-2">
            <button
              onClick={() => router.back()}
              className="p-2 rounded-full hover:bg-white/20 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <span className="font-medium">{session.title}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className={`px-2 py-0.5 rounded text-xs font-medium ${difficultyColors[session.difficulty] || 'bg-gray-500'}`}>
              {session.difficulty === 'beginner' ? '入门' : session.difficulty === 'intermediate' ? '进阶' : '挑战'}
            </span>
            <span className="flex items-center gap-1 text-white/70">
              <Users className="w-4 h-4" />
              {session.characters.length} 人
            </span>
          </div>
        </div>
      </div>

      {/* 沉浸式场景 */}
      <ImmersiveScene
        sessionId={session.sessionId}
        scenarioId={session.sceneId}
        title={session.title}
        description={session.description}
        backgroundUrl={session.characters[0]?.background || undefined}
        characters={session.characters}
        initialDialogues={session.dialogues}
        currentTask={currentTask}
        userName={userInfo.name}
        userRole={userInfo.role}
        initialCharacterStates={session.characterStates}
        onComplete={handleComplete}
        onStateChange={handleStateChange}
      />
    </div>
  );
}

/**
 * 加载状态组件
 */
function LoadingFallback() {
  return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center">
      <div className="text-center">
        <Loader2 className="w-12 h-12 text-orange-500 animate-spin mx-auto mb-4" />
        <p className="text-white/80">正在加载...</p>
      </div>
    </div>
  );
}

/**
 * 沉浸式实训核心页面
 * 
 * 使用 Suspense boundary 包裹 useSearchParams
 */
export default function ImmersiveTrainingPage() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <SessionContent />
    </Suspense>
  );
}
