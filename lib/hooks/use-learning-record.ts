/**
 * 学习记录追踪 Hook
 * 自动追踪学生在互动课堂中的学习进度和时长
 */

import { useEffect, useRef, useCallback } from 'react';
import { useStageStore } from '@/lib/store';

interface UseLearningRecordOptions {
  classroomId: string;
  classId?: string;
  enabled?: boolean;
  syncInterval?: number; // 同步间隔（秒）
}

interface LearningRecord {
  scene_index: number;
  scene_id: string;
  learning_time: number; // 累计学习时长（秒）
  completed: boolean;
}

export function useLearningRecord({
  classroomId,
  classId,
  enabled = true,
  syncInterval = 30, // 默认 30 秒同步一次
}: UseLearningRecordOptions) {
  const startTimeRef = useRef<number>(Date.now());
  const learningTimeRef = useRef<number>(0);
  const lastSyncTimeRef = useRef<number>(0);
  const syncIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const { currentSceneId, scenes } = useStageStore();

  // 获取当前场景索引
  const getCurrentSceneIndex = useCallback(() => {
    if (!currentSceneId || !scenes.length) return 0;
    const index = scenes.findIndex(s => s.id === currentSceneId);
    return index >= 0 ? index : 0;
  }, [currentSceneId, scenes]);

  // 同步学习记录到服务端
  const syncLearningRecord = useCallback(async () => {
    if (!enabled || !classroomId) return;

    const currentTime = Date.now();
    const sessionTime = Math.floor((currentTime - startTimeRef.current) / 1000);
    const totalLearningTime = learningTimeRef.current + sessionTime;

    const record: LearningRecord = {
      scene_index: getCurrentSceneIndex(),
      scene_id: currentSceneId || '',
      learning_time: totalLearningTime,
      completed: false, // 暂时标记为未完成，后续可以根据条件判断
    };

    try {
      const token = localStorage.getItem('accessToken');
      const response = await fetch('/api/classroom/learning-record', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          classroomId,
          classId,
          ...record,
        }),
      });

      if (response.ok) {
        lastSyncTimeRef.current = currentTime;
        // 重置累计时间，避免重复计算
        learningTimeRef.current = totalLearningTime;
        startTimeRef.current = currentTime;
      }
    } catch (error) {
      console.error('[LearningRecord] 同步失败:', error);
    }
  }, [classroomId, classId, enabled, getCurrentSceneIndex, currentSceneId]);

  // 标记学习完成
  const markCompleted = useCallback(async () => {
    if (!enabled || !classroomId) return;

    try {
      const token = localStorage.getItem('accessToken');
      const response = await fetch('/api/classroom/learning-record', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          classroomId,
          classId,
          scene_index: getCurrentSceneIndex(),
          scene_id: currentSceneId || '',
          learning_time: learningTimeRef.current,
          completed: true,
        }),
      });

      if (response.ok) {
        console.log('[LearningRecord] 已标记为完成');
      }
    } catch (error) {
      console.error('[LearningRecord] 标记完成失败:', error);
    }
  }, [classroomId, classId, enabled, getCurrentSceneIndex, currentSceneId]);

  // 页面可见性变化时同步
  useEffect(() => {
    if (!enabled) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        // 页面隐藏时同步记录
        syncLearningRecord();
      } else {
        // 页面重新可见时重置计时
        startTimeRef.current = Date.now();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [enabled, syncLearningRecord]);

  // 定时同步
  useEffect(() => {
    if (!enabled) return;

    syncIntervalRef.current = setInterval(() => {
      syncLearningRecord();
    }, syncInterval * 1000);

    return () => {
      if (syncIntervalRef.current) {
        clearInterval(syncIntervalRef.current);
      }
    };
  }, [enabled, syncInterval, syncLearningRecord]);

  // 页面卸载时同步
  useEffect(() => {
    if (!enabled) return;

    const handleBeforeUnload = () => {
      // 使用 navigator.sendBeacon 确保请求被发送
      const currentTime = Date.now();
      const sessionTime = Math.floor((currentTime - startTimeRef.current) / 1000);
      const totalLearningTime = learningTimeRef.current + sessionTime;

      const data = {
        classroomId,
        classId,
        scene_index: getCurrentSceneIndex(),
        scene_id: currentSceneId || '',
        learning_time: totalLearningTime,
        completed: false,
      };

      const token = localStorage.getItem('accessToken');
      const headers: HeadersInit = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      navigator.sendBeacon(
        '/api/classroom/learning-record',
        JSON.stringify({
          ...data,
          headers, // 注意：sendBeacon 不支持自定义 headers，这里只是记录
        })
      );
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [classroomId, classId, enabled, getCurrentSceneIndex, currentSceneId]);

  return {
    syncLearningRecord,
    markCompleted,
    getCurrentSceneIndex,
  };
}
