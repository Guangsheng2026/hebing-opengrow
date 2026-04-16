'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { SceneManagementList } from './components/scene-management-list';

export default function TeacherImmersiveScenesPage() {
  const router = useRouter();
  const [teacherId, setTeacherId] = useState<string>('');

  useEffect(() => {
    // 获取教师 ID
    const user = localStorage.getItem('user');
    if (user) {
      const userData = JSON.parse(user);
      setTeacherId(userData.id || 'teacher-001');
    } else {
      // 默认使用演示 ID
      setTeacherId('teacher-001');
    }
  }, []);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 头部 */}
      <div className="bg-white border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 py-4">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.back()}
              className="p-2 rounded-lg hover:bg-gray-100 text-gray-600"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center">
                <BookOpen className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">沉浸式实训管理</h1>
                <p className="text-sm text-gray-500">创建和管理沉浸式实训场景</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 内容区域 */}
      <div className="max-w-6xl mx-auto px-4 py-6">
        {teacherId && <SceneManagementList teacherId={teacherId} />}
      </div>
    </div>
  );
}
