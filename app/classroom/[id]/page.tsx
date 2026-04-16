'use client';

import React, { useEffect, useState, use } from 'react';
import { ArrowLeft, Loader2, AlertCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface ClassroomPlayerPageProps {
  params: Promise<{ id: string }>;
}

export default function ClassroomPlayerPage({ params }: ClassroomPlayerPageProps) {
  const { id } = use(params);
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [classroomData, setClassroomData] = useState<{
    id: string;
    name: string;
    openmaicId?: string;
    embedUrl?: string;
  } | null>(null);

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
      } else {
        throw new Error(data.error || '加载课堂失败');
      }
    } catch (err: any) {
      setError(err.message || '加载课堂失败');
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

  // 构建 OpenMAIC 嵌入 URL
  const embedUrl = classroomData.embedUrl || 
    (classroomData.openmaicId 
      ? `${process.env.NEXT_PUBLIC_OPENMAIC_URL || 'https://open.maic.chat'}/stage/${classroomData.openmaicId}?embed=true`
      : null);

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
    </div>
  );
}
