'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, Users, Check, Loader2, Calendar, BookOpen, Video } from 'lucide-react';

interface PublishToClassModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** 内容类型：textbook 或 classroom */
  contentType?: 'textbook' | 'classroom';
  /** 内容ID */
  contentId: string;
  /** 内容标题 */
  contentTitle: string;
  /** 发布成功回调 */
  onPublishSuccess: () => void;
}

export function PublishToClassModal({ 
  isOpen, 
  onClose, 
  contentType = 'textbook',
  contentId,
  contentTitle,
  onPublishSuccess 
}: PublishToClassModalProps) {
  const [classes, setClasses] = useState<{ id: string; name: string; student_count: number }[]>([]);
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [deadline, setDeadline] = useState<string>('');
  const [isRequired, setIsRequired] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingClasses, setIsFetchingClasses] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 获取认证 header
  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    return {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    };
  };

  // 获取教师班级列表
  useEffect(() => {
    if (isOpen) {
      fetchClasses();
    }
  }, [isOpen]);

  const fetchClasses = async () => {
    setIsFetchingClasses(true);
    try {
      const response = await fetch('/api/teacher/my-classes', {
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      const data = await response.json();
      if (data.success) {
        setClasses(data.classes || []);
      } else {
        console.error('获取班级列表失败:', data.error);
        setError(data.error || '获取班级列表失败');
      }
    } catch (err) {
      console.error('获取班级列表失败:', err);
      setError('获取班级列表失败，请检查网络连接');
    } finally {
      setIsFetchingClasses(false);
    }
  };

  const handlePublish = async () => {
    if (selectedClasses.length === 0) {
      setError('请至少选择一个班级');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      // ⭐ 根据 contentType 选择不同的 API
      const apiEndpoint = contentType === 'classroom'
        ? '/api/classroom/publish-to-class'
        : '/api/textbooks/publish-to-class';

      const requestBody = contentType === 'classroom'
        ? {
            classroom_id: contentId,
            class_ids: selectedClasses,
            deadline: deadline || undefined,
            is_required: isRequired,
          }
        : {
            textbook_id: contentId,
            class_ids: selectedClasses,
            deadline: deadline || undefined,
            is_required: isRequired,
          };

      const response = await fetch(apiEndpoint, {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify(requestBody),
      });

      const data = await response.json();
      if (data.success) {
        onPublishSuccess();
        onClose();
      } else {
        setError(data.error || '发布失败');
      }
    } catch (err) {
      setError('发布失败，请重试');
    } finally {
      setIsLoading(false);
    }
  };

  const toggleClass = (classId: string) => {
    setSelectedClasses(prev => 
      prev.includes(classId) 
        ? prev.filter(id => id !== classId)
        : [...prev, classId]
    );
  };

  const typeLabel = contentType === 'classroom' ? '互动课堂' : '教材';
  const TypeIcon = contentType === 'classroom' ? Video : BookOpen;

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="relative w-full max-w-lg bg-card rounded-2xl shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={cn(
                  "w-10 h-10 rounded-xl flex items-center justify-center",
                  contentType === 'classroom'
                    ? "bg-gradient-to-br from-sky-blue to-sky-blue/80"
                    : "bg-gradient-to-br from-morning-orange to-morning-orange/80"
                )}>
                  <TypeIcon className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-foreground font-serif">发布到班级</h2>
                  <p className="text-sm text-muted-foreground/60 mt-0.5">{contentTitle}</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 text-muted-foreground/40 hover:text-foreground hover:bg-muted/50 rounded-xl transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 max-h-[60vh] overflow-y-auto">
              {/* 班级选择 */}
              <div className="mb-6">
                <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                  <Users className="w-4 h-4" />
                  选择目标班级
                </h3>

                {isFetchingClasses ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground/40" />
                    <span className="ml-2 text-sm text-muted-foreground/60">加载班级列表...</span>
                  </div>
                ) : classes.length === 0 ? (
                  <div className="text-center py-8">
                    <Users className="w-10 h-10 text-muted-foreground/20 mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground/60">暂无关联班级</p>
                    <p className="text-xs text-muted-foreground/40 mt-1">请先创建或加入班级</p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[30vh] overflow-y-auto">
                    {classes.map(cls => (
                      <button
                        key={cls.id}
                        onClick={() => toggleClass(cls.id)}
                        className={cn(
                          "w-full flex items-center gap-3 p-3 rounded-xl border transition-all",
                          selectedClasses.includes(cls.id)
                            ? "border-morning-orange/40 bg-morning-orange/5"
                            : "border-border hover:border-morning-orange/20 hover:bg-muted/30"
                        )}
                      >
                        <div className={cn(
                          "w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all",
                          selectedClasses.includes(cls.id)
                            ? "border-morning-orange bg-morning-orange"
                            : "border-muted-foreground/30"
                        )}>
                          {selectedClasses.includes(cls.id) && (
                            <Check className="w-3.5 h-3.5 text-white" />
                          )}
                        </div>
                        <div className="flex-1 text-left">
                          <p className="text-sm font-medium text-foreground">{cls.name}</p>
                          <p className="text-xs text-muted-foreground/60">{cls.student_count || 0} 名学生</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 可选设置 */}
              <div className="space-y-4">
                <div>
                  <label className="flex items-center gap-2 text-sm font-medium text-foreground mb-2">
                    <Calendar className="w-4 h-4" />
                    截止日期（可选）
                  </label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full px-4 py-2 bg-muted/30 border border-border rounded-xl text-foreground focus:ring-2 focus:ring-morning-orange/20 outline-none transition-all"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setIsRequired(!isRequired)}
                    className={cn(
                      "w-10 h-6 rounded-full transition-all relative",
                      isRequired ? "bg-morning-orange" : "bg-muted-foreground/20"
                    )}
                  >
                    <div className={cn(
                      "absolute top-1 w-4 h-4 rounded-full bg-white transition-all shadow-sm",
                      isRequired ? "left-5" : "left-1"
                    )} />
                  </button>
                  <span className="text-sm text-foreground">设为必修</span>
                </div>
              </div>

              {/* Error */}
              {error && (
                <div className="mt-4 p-3 bg-coral-red/10 border border-coral-red/20 rounded-xl">
                  <p className="text-sm text-coral-red">{error}</p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-border flex items-center justify-between">
              <button
                onClick={onClose}
                className="px-4 py-2 text-sm text-muted-foreground/60 hover:text-foreground transition-colors"
              >
                取消
              </button>
              <button
                onClick={handlePublish}
                disabled={isLoading || selectedClasses.length === 0}
                className={cn(
                  "flex items-center gap-2 px-6 py-2.5 rounded-xl text-white text-sm font-medium transition-all",
                  isLoading || selectedClasses.length === 0
                    ? "bg-muted-foreground/20 cursor-not-allowed"
                    : "bg-gradient-to-r from-morning-orange to-morning-orange/80 hover:shadow-lg hover:shadow-morning-orange/20"
                )}
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                发布到 {selectedClasses.length} 个班级
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function cn(...inputs: (string | undefined | null | false)[]) {
  return inputs.filter(Boolean).join(' ');
}
