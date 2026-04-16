'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, Users, Check, Loader2, Calendar, BookOpen } from 'lucide-react';
import { useUser } from '@/lib/textbook/UserContext';

interface PublishToClassModalProps {
  isOpen: boolean;
  onClose: () => void;
  textbookId: string;
  textbookTitle: string;
  onPublishSuccess: () => void;
}

export function PublishToClassModal({ 
  isOpen, 
  onClose, 
  textbookId, 
  textbookTitle,
  onPublishSuccess 
}: PublishToClassModalProps) {
  const { user } = useUser();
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
      const response = await fetch('/api/textbooks/publish-to-class', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          textbook_id: textbookId,
          class_ids: selectedClasses,
          deadline: deadline || undefined,
          is_required: isRequired,
        }),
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
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-morning-orange to-morning-orange/80 flex items-center justify-center">
                  <BookOpen className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-foreground font-serif">发布到班级</h2>
                  <p className="text-sm text-muted-foreground/60 mt-0.5">{textbookTitle}</p>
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
                    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                  </div>
                ) : classes.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground/60 text-sm">
                    暂无可选班级，请先创建班级
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto">
                    {classes.map(cls => {
                      const isSelected = selectedClasses.includes(cls.id);
                      return (
                        <button
                          key={cls.id}
                          onClick={() => toggleClass(cls.id)}
                          className={`flex items-center gap-3 p-3 rounded-lg border text-left transition-all ${
                            isSelected
                              ? 'border-morning-orange bg-morning-orange/10'
                              : 'border-border hover:border-morning-orange/50'
                          }`}
                        >
                          <div className={`w-5 h-5 rounded border-2 flex items-center justify-center ${
                            isSelected ? 'border-morning-orange bg-morning-orange' : 'border-muted-foreground/30'
                          }`}>
                            {isSelected && <Check className="w-3 h-3 text-white" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-foreground">{cls.name}</div>
                            <div className="text-xs text-muted-foreground/50">{cls.student_count} 名学生</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
                {selectedClasses.length > 0 && (
                  <div className="mt-2 text-xs text-muted-foreground/60">
                    已选择 {selectedClasses.length} 个班级
                  </div>
                )}
              </div>

              {/* 截止日期 */}
              <div className="mb-6">
                <label className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  学习截止日期（可选）
                </label>
                <input
                  type="datetime-local"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full px-4 py-2.5 border border-border rounded-xl text-foreground bg-background focus:border-morning-orange focus:ring-2 focus:ring-morning-orange/20 outline-none transition-all"
                />
              </div>

              {/* 是否必修 */}
              <div className="mb-6">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isRequired}
                    onChange={(e) => setIsRequired(e.target.checked)}
                    className="w-5 h-5 rounded border-border text-morning-orange focus:ring-morning-orange/20"
                  />
                  <div>
                    <div className="text-sm font-medium text-foreground">设为必学内容</div>
                    <div className="text-xs text-muted-foreground/60">学生必须在截止日期前完成学习</div>
                  </div>
                </label>
              </div>

              {/* 错误提示 */}
              {error && (
                <div className="p-3 bg-destructive/10 border border-destructive/30 rounded-xl text-sm text-destructive">
                  {error}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-border flex items-center justify-end gap-3">
              <button
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                取消
              </button>
              <button
                onClick={handlePublish}
                disabled={selectedClasses.length === 0 || isLoading}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-bold text-white bg-gradient-to-r from-morning-orange to-morning-orange/90 rounded-xl hover:shadow-lg hover:shadow-morning-orange/25 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    发布中...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    发布到 {selectedClasses.length} 个班级
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
