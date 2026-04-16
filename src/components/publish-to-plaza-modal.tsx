'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, Globe, Building, School, Users, User, Check, Loader2 } from 'lucide-react';
import { PlazaType } from '@/lib/modules/class/types';
import { useUser } from '@/lib/textbook/UserContext';

interface PublishToPlazaModalProps {
  isOpen: boolean;
  onClose: () => void;
  trainingId: string;
  trainingTitle: string;
  onPublishSuccess: () => void;
  /** 是否隐藏班级广场选项（学生用户只能发布到班级以外） */
  excludeClassPlaza?: boolean;
}

const PLAZA_OPTIONS: { type: PlazaType; name: string; icon: React.ElementType; description: string }[] = [
  { type: 'platform', name: '平台广场', icon: Globe, description: '发布到全平台，所有用户可见' },
  { type: 'campus', name: '校园广场', icon: Building, description: '发布到本校，同校师生可见' },
  { type: 'college', name: '学院广场', icon: School, description: '发布到本学院，学院内可见' },
  { type: 'class', name: '班级广场', icon: Users, description: '发布到指定班级，班级成员可见' },
  { type: 'personal', name: '我的创作', icon: User, description: '仅自己可见，暂不公开' },
];

export function PublishToPlazaModal({ 
  isOpen, 
  onClose, 
  trainingId, 
  trainingTitle,
  onPublishSuccess,
  excludeClassPlaza = false,
}: PublishToPlazaModalProps) {
  const { user } = useUser();
  const [selectedPlaza, setSelectedPlaza] = useState<PlazaType | null>(null);
  const [classes, setClasses] = useState<{ id: string; name: string; student_count: number }[]>([]);
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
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
    if (isOpen && selectedPlaza === 'class') {
      fetchClasses();
    }
  }, [isOpen, selectedPlaza]);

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
      }
    } catch (err) {
      console.error('获取班级列表失败:', err);
    } finally {
      setIsFetchingClasses(false);
    }
  };

  const handlePublish = async () => {
    if (!selectedPlaza) {
      setError('请选择发布目标');
      return;
    }

    if (selectedPlaza === 'class' && selectedClasses.length === 0) {
      setError('请至少选择一个班级');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/training/publish-to-plaza', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          training_id: trainingId,
          plaza_type: selectedPlaza,
          target_ids: selectedPlaza === 'class' ? selectedClasses : undefined,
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
              <div>
                <h2 className="text-lg font-bold text-foreground font-serif">发布到广场</h2>
                <p className="text-sm text-muted-foreground/60 mt-0.5">{trainingTitle}</p>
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
              {/* 广场选项 */}
              <div className="space-y-3 mb-6">
                {PLAZA_OPTIONS.filter(opt => !(excludeClassPlaza && opt.type === 'class')).map(option => {
                  const Icon = option.icon;
                  const isSelected = selectedPlaza === option.type;
                  return (
                    <button
                      key={option.type}
                      onClick={() => setSelectedPlaza(option.type)}
                      className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 text-left transition-all ${
                        isSelected
                          ? 'border-accent bg-accent/10'
                          : 'border-border hover:border-accent/50 hover:bg-muted/30'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        isSelected ? 'bg-accent text-white' : 'bg-muted/50 text-muted-foreground'
                      }`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="flex-1">
                        <div className="font-semibold text-foreground">{option.name}</div>
                        <div className="text-xs text-muted-foreground/60 mt-0.5">{option.description}</div>
                      </div>
                      {isSelected && (
                        <div className="w-6 h-6 rounded-full bg-accent flex items-center justify-center">
                          <Check className="w-4 h-4 text-white" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* 班级选择 */}
              {selectedPlaza === 'class' && (
                <div className="mb-6">
                  <h3 className="text-sm font-semibold text-foreground mb-3">选择目标班级</h3>
                  {isFetchingClasses ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : classes.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground/60 text-sm">
                      暂无可选班级，请先创建班级
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                      {classes.map(cls => {
                        const isSelected = selectedClasses.includes(cls.id);
                        return (
                          <button
                            key={cls.id}
                            onClick={() => toggleClass(cls.id)}
                            className={`flex items-center gap-2 p-3 rounded-lg border text-left transition-all ${
                              isSelected
                                ? 'border-accent bg-accent/10'
                                : 'border-border hover:border-accent/50'
                            }`}
                          >
                            <div className={`w-5 h-5 rounded border-2 flex items-center justify-center ${
                              isSelected ? 'border-accent bg-accent' : 'border-muted-foreground/30'
                            }`}>
                              {isSelected && <Check className="w-3 h-3 text-white" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium text-foreground truncate">{cls.name}</div>
                              <div className="text-xs text-muted-foreground/50">{cls.student_count} 人</div>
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
              )}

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
                disabled={!selectedPlaza || isLoading || (selectedPlaza === 'class' && selectedClasses.length === 0)}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-bold text-white bg-accent rounded-xl hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    发布中...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    立即发布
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
