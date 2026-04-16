'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser } from '@/lib/textbook/UserContext';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Send,
  Copy,
  Check,
  Loader2,
  CheckCircle2,
  BookOpen,
  Key,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface Textbook {
  id: string;
  title: string;
  description?: string;
  status: 'draft' | 'published';
  access_code?: string;
}

export default function PublishPage() {
  const { user } = useUser();
  const router = useRouter();
  const params = useParams();
  const textbookId = params.id as string;

  const [textbook, setTextbook] = useState<Textbook | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPublishing, setIsPublishing] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!user) {
      router.push('/auth');
      return;
    }
    loadTextbook();
  }, [textbookId, user, router]);

  const loadTextbook = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/chapters?textbook_id=${textbookId}`);
      if (response.ok) {
        setTextbook({
          id: textbookId,
          title: '教材',
          status: 'draft',
        });
      }
    } catch (error) {
      console.error('加载教材失败:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const generateAccessCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  };

  const handlePublish = async () => {
    if (!textbook) return;
    
    setIsPublishing(true);
    try {
      const accessCode = generateAccessCode();
      
      await fetch('/api/textbooks', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: textbookId,
          status: 'published',
        }),
      });

      const updateResponse = await fetch('/api/textbooks/access-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: textbookId,
          access_code: accessCode,
        }),
      });

      if (updateResponse.ok) {
        setTextbook({ ...textbook, status: 'published', access_code: accessCode });
      }
    } catch (error) {
      console.error('发布失败:', error);
    } finally {
      setIsPublishing(false);
    }
  };

  const copyAccessCode = () => {
    if (textbook?.access_code) {
      navigator.clipboard.writeText(textbook.access_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950 flex items-center justify-center">
        <div className="flex items-center gap-3 text-gray-500">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>加载中...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950 py-12 px-4">
      <div className="max-w-xl mx-auto">
        {/* Back Button */}
        <button
          onClick={() => router.push(`/teacher/editor/${textbookId}`)}
          className="flex items-center gap-2 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors mb-8"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="text-sm font-medium">返回编辑</span>
        </button>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white dark:bg-gray-800/50 rounded-2xl border border-gray-100 dark:border-gray-800 p-8 shadow-sm"
        >
          {textbook?.status === 'published' ? (
            <div className="text-center">
              {/* Success Icon */}
              <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                <CheckCircle2 className="w-10 h-10 text-green-500" />
              </div>
              
              <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">
                教学资源已发布！
              </h1>
              <p className="text-gray-500 dark:text-gray-400 mb-8">
                学生可以通过以下访问码加入学习
              </p>
              
              {/* Access Code */}
              <div className="bg-gray-50 dark:bg-gray-900/50 rounded-2xl p-6 mb-6">
                <div className="flex items-center justify-center gap-2 mb-3">
                  <Key className="w-4 h-4 text-gray-400" />
                  <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">访问码</span>
                </div>
                <div className="flex items-center justify-center gap-4">
                  <code className="text-3xl font-mono font-bold text-indigo-600 dark:text-indigo-400 tracking-widest">
                    {textbook.access_code}
                  </code>
                  <button
                    onClick={copyAccessCode}
                    className={cn(
                      'p-3 rounded-xl transition-all',
                      copied
                        ? 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400'
                        : 'bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-200 dark:hover:bg-indigo-900/50'
                    )}
                  >
                    {copied ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <p className="text-sm text-gray-400 dark:text-gray-500">
                学生可在「学生端」输入此访问码加入学习
              </p>
            </div>
          ) : (
            <div className="text-center">
              {/* Publish Icon */}
              <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center">
                <BookOpen className="w-10 h-10 text-indigo-500" />
              </div>
              
              <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">
                准备发布
              </h1>
              <p className="text-gray-500 dark:text-gray-400 mb-8">
                发布后将生成唯一的访问码，学生可凭码加入学习
              </p>
              
              <button
                onClick={handlePublish}
                disabled={isPublishing}
                className="inline-flex items-center gap-2 px-8 py-3.5 bg-gradient-to-r from-green-500 to-emerald-600 text-white font-bold rounded-full hover:shadow-lg hover:shadow-green-500/25 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {isPublishing ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    发布中...
                  </>
                ) : (
                  <>
                    <Send className="w-5 h-5" />
                    确认发布
                  </>
                )}
              </button>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
