'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, ArrowRight, AlertCircle, Loader2 } from 'lucide-react';

/**
 * 沉浸式实训访问码入口页
 * 
 * 学生输入 6 位访问码，进入沉浸式实训
 */
export default function AccessCodePage() {
  const router = useRouter();
  const [accessCode, setAccessCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // 处理访问码输入
  const handleInput = (value: string) => {
    // 只允许字母和数字
    const cleaned = value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (cleaned.length <= 6) {
      setAccessCode(cleaned);
      setError('');
    }
  };

  // 验证访问码
  const verifyAccessCode = async () => {
    if (accessCode.length !== 6) {
      setError('请输入完整的 6 位访问码');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/training/access', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ accessCode }),
      });

      const result = await response.json();

      if (!response.ok) {
        setError(result.error || '访问码无效');
        return;
      }

      // 跳转到会话页面
      router.push(`/student/training?sceneId=${result.data.scenarioId}`);
    } catch (err) {
      setError('网络错误，请重试');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // 处理回车键
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      verifyAccessCode();
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50 to-orange-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo 和标题 */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-orange-500 shadow-lg mb-4">
            <BookOpen className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            沉浸式实训
          </h1>
          <p className="text-gray-600">
            输入访问码，进入实训场景
          </p>
        </div>

        {/* 访问码输入卡片 */}
        <div className="bg-white rounded-2xl shadow-xl p-8">
          {/* 访问码输入框 */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-3 text-center">
              请输入 6 位访问码
            </label>
            
            <div 
              className="flex justify-center gap-3"
              onKeyDown={handleKeyDown}
            >
              {[0, 1, 2, 3, 4, 5].map((index) => (
                <div
                  key={index}
                  className={`
                    w-12 h-14 rounded-lg border-2 text-center text-2xl font-bold
                    flex items-center justify-center
                    transition-all duration-200
                    ${accessCode[index]
                      ? 'border-orange-500 bg-orange-50 text-gray-900'
                      : 'border-gray-200 bg-gray-50 text-gray-400'
                    }
                    ${accessCode.length === index ? 'ring-2 ring-orange-300 ring-offset-2' : ''}
                  `}
                >
                  {accessCode[index] || ''}
                </div>
              ))}
            </div>

            {/* 隐藏的输入框 */}
            <input
              type="text"
              value={accessCode}
              onChange={(e) => handleInput(e.target.value)}
              className="sr-only"
              autoFocus
              maxLength={6}
              placeholder="请输入访问码"
            />
          </div>

          {/* 错误提示 */}
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-red-700">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span className="text-sm">{error}</span>
            </div>
          )}

          {/* 确认按钮 */}
          <button
            onClick={verifyAccessCode}
            disabled={loading || accessCode.length !== 6}
            className={`
              w-full py-3 px-4 rounded-lg font-medium text-white
              flex items-center justify-center gap-2
              transition-all duration-200
              ${loading || accessCode.length !== 6
                ? 'bg-gray-300 cursor-not-allowed'
                : 'bg-orange-500 hover:bg-orange-600 active:scale-[0.98]'
              }
            `}
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                验证中...
              </>
            ) : (
              <>
                进入实训
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>

          {/* 提示信息 */}
          <p className="mt-4 text-center text-sm text-gray-500">
            访问码由教师或系统提供
          </p>
        </div>

        {/* 底部装饰 */}
        <div className="mt-8 flex justify-center gap-2">
          {[...Array(3)].map((_, i) => (
            <div
              key={i}
              className="w-2 h-2 rounded-full bg-orange-300 opacity-60"
              style={{ animationDelay: `${i * 200}ms` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
