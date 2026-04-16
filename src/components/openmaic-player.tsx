'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Loader2, Play, ExternalLink } from 'lucide-react';

interface OpenMAICPlayerProps {
  chapterId: string;
  chapterTitle: string;
  chapterContent?: string;
  onClassroomGenerated?: (classroomId: string) => void;
}

export function OpenMAICPlayer({
  chapterId,
  chapterTitle,
  chapterContent,
  onClassroomGenerated,
}: OpenMAICPlayerProps) {
  const [loading, setLoading] = useState(false);
  const [classroomId, setClassroomId] = useState<string | null>(null);
  const [jobStatus, setJobStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const OPENMAIC_URL = process.env.NEXT_PUBLIC_OPENMAIC_URL || 'https://open.maic.chat';

  // 生成课堂
  const handleGenerate = async () => {
    if (!chapterContent) {
      setError('请先输入章节内容');
      return;
    }

    setLoading(true);
    setError(null);
    setJobStatus('正在生成课堂...');

    try {
      // 调用生成 API
      const response = await fetch('/api/openmaic/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requirement: `请根据以下教材章节内容，创建一个互动课堂讲解。章节标题：${chapterTitle}\n\n内容：\n${chapterContent}`,
          language: 'zh-CN',
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || '生成失败');
      }

      // 开始轮询状态
      const jobId = data.jobId;
      pollJobStatus(jobId);
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败');
      setLoading(false);
    }
  };

  // 轮询生成状态
  const pollJobStatus = async (jobId: string) => {
    const maxAttempts = 60; // 最多轮询 60 次
    let attempts = 0;

    const poll = async () => {
      try {
        const response = await fetch(`/api/openmaic/status/${jobId}`);
        const data = await response.json();

        if (data.status === 'succeeded') {
          setClassroomId(data.result.classroomId);
          setJobStatus(null);
          setLoading(false);
          onClassroomGenerated?.(data.result.classroomId);
        } else if (data.status === 'failed') {
          setError(data.error || '生成失败');
          setJobStatus(null);
          setLoading(false);
        } else if (attempts < maxAttempts) {
          attempts++;
          setJobStatus(`正在生成课堂... (${data.step || '处理中'})`);
          setTimeout(poll, 5000);
        } else {
          setError('生成超时，请稍后重试');
          setJobStatus(null);
          setLoading(false);
        }
      } catch (err) {
        setError('查询状态失败');
        setLoading(false);
      }
    };

    poll();
  };

  // 如果已有课堂，显示 iframe
  if (classroomId) {
    return (
      <div className="h-full flex flex-col">
        <div className="flex items-center justify-between p-2 bg-gray-100 border-b">
          <span className="text-sm font-medium">AI 互动课堂</span>
          <a
            href={`${OPENMAIC_URL}/classroom/${classroomId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
          >
            <ExternalLink className="w-4 h-4" />
            新窗口打开
          </a>
        </div>
        <iframe
          src={`${OPENMAIC_URL}/classroom/${classroomId}`}
          className="flex-1 w-full border-0"
          title="AI 课堂"
          allow="microphone; camera"
        />
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col items-center justify-center p-6 bg-gray-50">
      <div className="text-center max-w-md">
        <div className="w-16 h-16 mx-auto mb-4 bg-indigo-100 rounded-full flex items-center justify-center">
          <Play className="w-8 h-8 text-indigo-600" />
        </div>
        <h3 className="text-lg font-semibold mb-2">AI 互动课堂</h3>
        <p className="text-gray-500 text-sm mb-6">
          基于本章节内容，生成多智能体互动课堂讲解
        </p>

        {error && (
          <div className="mb-4 p-3 bg-red-50 text-red-600 text-sm rounded-lg">
            {error}
          </div>
        )}

        {jobStatus && (
          <div className="mb-4 p-3 bg-blue-50 text-blue-600 text-sm rounded-lg">
            {jobStatus}
          </div>
        )}

        <Button
          onClick={handleGenerate}
          disabled={loading || !chapterContent}
          className="px-6"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              生成中...
            </>
          ) : (
            <>
              <Play className="w-4 h-4 mr-2" />
              生成课堂
            </>
          )}
        </Button>

        {!chapterContent && (
          <p className="mt-2 text-xs text-gray-400">
            请先输入章节内容
          </p>
        )}
      </div>
    </div>
  );
}
