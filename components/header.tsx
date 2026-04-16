'use client';

import {
  Settings,
  Sun,
  Moon,
  Monitor,
  ArrowLeft,
  Loader2,
  Download,
  FileDown,
  Package,
  Users,
  CheckCircle,
} from 'lucide-react';
import { useI18n } from '@/lib/hooks/use-i18n';
import { useTheme } from '@/lib/hooks/use-theme';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { SettingsDialog } from './settings';
import { cn } from '@/lib/utils';
import { useStageStore } from '@/lib/store/stage';
import { useMediaGenerationStore } from '@/lib/store/media-generation';
import { useExportPPTX } from '@/lib/export/use-export-pptx';

interface HeaderProps {
  readonly currentSceneTitle: string;
  readonly hideBackButton?: boolean; // Hide back button when embedded
  readonly classroomId?: string; // 课堂ID，用于发布功能
}

export function Header({ currentSceneTitle, hideBackButton = false, classroomId }: HeaderProps) {
  const { t, locale, setLocale } = useI18n();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);

  // Export
  const { exporting: isExporting, exportPPTX, exportResourcePack } = useExportPPTX();
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);
  const scenes = useStageStore((s) => s.scenes);
  const generatingOutlines = useStageStore((s) => s.generatingOutlines);
  const failedOutlines = useStageStore((s) => s.failedOutlines);
  const mediaTasks = useMediaGenerationStore((s) => s.tasks);

  // 发布到班级功能
  const [publishMenuOpen, setPublishMenuOpen] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [classes, setClasses] = useState<any[]>([]);
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [publishedClasses, setPublishedClasses] = useState<any[]>([]);
  const publishRef = useRef<HTMLDivElement>(null);

  const canExport =
    scenes.length > 0 &&
    generatingOutlines.length === 0 &&
    failedOutlines.length === 0 &&
    Object.values(mediaTasks).every((task) => task.status === 'done' || task.status === 'failed');

  // 加载教师的班级列表
  const loadTeacherClasses = useCallback(async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/teacher/classes', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setClasses(data.classes || []);
      }
    } catch (error) {
      console.error('加载班级列表失败:', error);
    }
  }, []);

  // 加载已发布的班级
  const loadPublishedClasses = useCallback(async () => {
    if (!classroomId) return;
    try {
      const res = await fetch(`/api/classroom/publish-to-class?classroom_id=${classroomId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setPublishedClasses(data.data || []);
          setSelectedClasses((data.data || []).map((p: any) => p.class_id));
        }
      }
    } catch (error) {
      console.error('加载已发布班级失败:', error);
    }
  }, [classroomId]);

  // 打开发布菜单时加载数据
  useEffect(() => {
    if (publishMenuOpen && classroomId) {
      loadTeacherClasses();
      loadPublishedClasses();
    }
  }, [publishMenuOpen, classroomId, loadTeacherClasses, loadPublishedClasses]);

  const languageRef = useRef<HTMLDivElement>(null);
  const themeRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  const handleClickOutside = useCallback(
    (e: MouseEvent) => {
      if (languageOpen && languageRef.current && !languageRef.current.contains(e.target as Node)) {
        setLanguageOpen(false);
      }
      if (themeOpen && themeRef.current && !themeRef.current.contains(e.target as Node)) {
        setThemeOpen(false);
      }
      if (exportMenuOpen && exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
      if (publishMenuOpen && publishRef.current && !publishRef.current.contains(e.target as Node)) {
        setPublishMenuOpen(false);
      }
    },
    [languageOpen, themeOpen, exportMenuOpen, publishMenuOpen],
  );

  useEffect(() => {
    if (languageOpen || themeOpen || exportMenuOpen || publishMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [languageOpen, themeOpen, exportMenuOpen, publishMenuOpen, handleClickOutside]);

  // 切换班级选择
  const toggleClassSelection = (classId: string) => {
    setSelectedClasses(prev => 
      prev.includes(classId) 
        ? prev.filter(id => id !== classId)
        : [...prev, classId]
    );
  };

  // 发布到班级
  const handlePublish = async () => {
    if (!classroomId || selectedClasses.length === 0) return;
    
    setIsPublishing(true);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/classroom/publish-to-class', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          classroom_id: classroomId,
          class_ids: selectedClasses,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          alert(`发布成功！已发布到 ${data.summary.success} 个班级`);
          setPublishMenuOpen(false);
          loadPublishedClasses();
        } else {
          alert('发布失败：' + (data.error || '未知错误'));
        }
      } else {
        alert('发布失败，请重试');
      }
    } catch (error) {
      console.error('发布失败:', error);
      alert('发布失败，请重试');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <>
      <header className="h-20 px-8 flex items-center justify-between z-10 bg-transparent gap-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {!hideBackButton && (
            <button
              onClick={() => router.back()}
              className="shrink-0 p-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              title={t('generation.backToHome')}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground dark:text-gray-500 mb-0.5">
              {t('stage.currentScene')}
            </span>
            <h1
              className="text-xl font-bold text-foreground tracking-tight truncate"
              suppressHydrationWarning
            >
              {currentSceneTitle || t('common.loading')}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-4 bg-card/60 backdrop-blur-md border border-border/50 shadow-sm shrink-0">
          {/* Language Selector */}
          <div className="relative" ref={languageRef}>
            <button
              onClick={() => {
                setLanguageOpen(!languageOpen);
                setThemeOpen(false);
              }}
              className="flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold text-muted-foreground hover:bg-card hover:text-foreground"
            >
              {locale === 'zh-CN' ? 'CN' : 'EN'}
            </button>
            {languageOpen && (
              <div className="absolute top-full mt-2 right-0 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg overflow-hidden z-50 min-w-[120px]">
                <button
                  onClick={() => {
                    setLocale('zh-CN');
                    setLanguageOpen(false);
                  }}
                  className={cn(
                    'w-full px-4 py-2 text-left text-sm hover:bg-muted transition-colors',
                    locale === 'zh-CN' &&
                      'bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary',
                  )}
                >
                  简体中文
                </button>
                <button
                  onClick={() => {
                    setLocale('en-US');
                    setLanguageOpen(false);
                  }}
                  className={cn(
                    'w-full px-4 py-2 text-left text-sm hover:bg-muted transition-colors',
                    locale === 'en-US' &&
                      'bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary',
                  )}
                >
                  English
                </button>
              </div>
            )}
          </div>

          <div className="w-[1px] h-4 bg-border" />

          {/* Theme Selector */}
          <div className="relative" ref={themeRef}>
            <button
              onClick={() => {
                setThemeOpen(!themeOpen);
                setLanguageOpen(false);
              }}
              className="p-2 rounded-full text-muted-foreground dark:text-gray-500 hover:bg-card dark:hover:bg-muted hover:text-foreground"
            >
              {theme === 'light' && <Sun className="w-4 h-4" />}
              {theme === 'dark' && <Moon className="w-4 h-4" />}
              {theme === 'system' && <Monitor className="w-4 h-4" />}
            </button>
            {themeOpen && (
              <div className="absolute top-full mt-2 right-0 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg overflow-hidden z-50 min-w-[140px]">
                <button
                  onClick={() => {
                    setTheme('light');
                    setThemeOpen(false);
                  }}
                  className={cn(
                    'w-full px-4 py-2 text-left text-sm hover:bg-muted transition-colors flex items-center gap-2',
                    theme === 'light' &&
                      'bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary',
                  )}
                >
                  <Sun className="w-4 h-4" />
                  {t('settings.themeOptions.light')}
                </button>
                <button
                  onClick={() => {
                    setTheme('dark');
                    setThemeOpen(false);
                  }}
                  className={cn(
                    'w-full px-4 py-2 text-left text-sm hover:bg-muted transition-colors flex items-center gap-2',
                    theme === 'dark' &&
                      'bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary',
                  )}
                >
                  <Moon className="w-4 h-4" />
                  {t('settings.themeOptions.dark')}
                </button>
                <button
                  onClick={() => {
                    setTheme('system');
                    setThemeOpen(false);
                  }}
                  className={cn(
                    'w-full px-4 py-2 text-left text-sm hover:bg-muted transition-colors flex items-center gap-2',
                    theme === 'system' &&
                      'bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary',
                  )}
                >
                  <Monitor className="w-4 h-4" />
                  {t('settings.themeOptions.system')}
                </button>
              </div>
            )}
          </div>

          <div className="w-[1px] h-4 bg-border" />

          {/* Settings Button */}
          <div className="relative">
            <button
              onClick={() => setSettingsOpen(true)}
              className="p-2 rounded-full text-muted-foreground dark:text-gray-500 hover:bg-card dark:hover:bg-muted hover:text-foreground"
            >
              <Settings className="w-4 h-4 group-hover:rotate-90 transition-transform duration-500" />
            </button>
          </div>
        </div>

        {/* Export Dropdown */}
        <div className="relative" ref={exportRef}>
          <button
            onClick={() => {
              if (canExport && !isExporting) setExportMenuOpen(!exportMenuOpen);
            }}
            disabled={!canExport || isExporting}
            title={
              canExport
                ? isExporting
                  ? t('export.exporting')
                  : t('export.pptx')
                : t('share.notReady')
            }
            className={cn(
              'shrink-0 p-2 rounded-full transition-all',
              canExport && !isExporting
                ? 'text-muted-foreground dark:text-gray-500 hover:bg-card dark:hover:bg-muted hover:text-foreground'
                : 'text-muted-foreground/50 cursor-not-allowed opacity-50',
            )}
          >
            {isExporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
          </button>
          {exportMenuOpen && (
            <div className="absolute top-full mt-2 right-0 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg overflow-hidden z-50 min-w-[200px]">
              <button
                onClick={() => {
                  setExportMenuOpen(false);
                  exportPPTX();
                }}
                className="w-full px-4 py-2.5 text-left text-sm hover:bg-muted transition-colors flex items-center gap-2.5"
              >
                <FileDown className="w-4 h-4 text-muted-foreground shrink-0" />
                <span>{t('export.pptx')}</span>
              </button>
              <button
                onClick={() => {
                  setExportMenuOpen(false);
                  exportResourcePack();
                }}
                className="w-full px-4 py-2.5 text-left text-sm hover:bg-muted transition-colors flex items-center gap-2.5"
              >
                <Package className="w-4 h-4 text-muted-foreground shrink-0" />
                <div>
                  <div>{t('export.resourcePack')}</div>
                  <div className="text-[11px] text-muted-foreground dark:text-gray-500">
                    {t('export.resourcePackDesc')}
                  </div>
                </div>
              </button>
            </div>
          )}
        </div>

        {/* 发布到班级按钮 - 仅当有课堂 ID 时显示 */}
        {classroomId && (
          <div className="relative" ref={publishRef}>
            <button
              onClick={() => setPublishMenuOpen(!publishMenuOpen)}
              disabled={!canExport}
              title={canExport ? '发布到班级' : '课堂内容未就绪'}
              className={cn(
                'shrink-0 flex items-center gap-2 px-4 py-2 rounded-xl transition-all font-medium text-sm',
                canExport
                  ? 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm'
                  : 'bg-muted text-muted-foreground cursor-not-allowed opacity-50',
              )}
            >
              {isPublishing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Users className="w-4 h-4" />
              )}
              <span>发布到班级</span>
              {publishedClasses.length > 0 && (
                <span className="ml-1 px-1.5 py-0.5 text-[10px] bg-white/20 rounded-full">
                  {publishedClasses.length}
                </span>
              )}
            </button>
            {publishMenuOpen && (
              <div className="absolute top-full mt-2 right-0 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg overflow-hidden z-50 min-w-[280px]">
                <div className="p-3 border-b border-gray-200 dark:border-gray-700">
                  <h3 className="font-semibold text-sm">选择要发布的班级</h3>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    学生将能在班级中看到此互动课堂
                  </p>
                </div>
                <div className="max-h-[200px] overflow-y-auto p-2">
                  {classes.length === 0 ? (
                    <div className="p-4 text-center text-sm text-muted-foreground">
                      暂无可发布的班级
                    </div>
                  ) : (
                    classes.map((cls) => {
                      const isSelected = selectedClasses.includes(cls.id);
                      const isPublished = publishedClasses.some((p: any) => p.class_id === cls.id);
                      return (
                        <button
                          key={cls.id}
                          onClick={() => toggleClassSelection(cls.id)}
                          className={cn(
                            'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors',
                            isSelected
                              ? 'bg-primary/10 text-primary'
                              : 'hover:bg-muted'
                          )}
                        >
                          <div className={cn(
                            'w-5 h-5 rounded border flex items-center justify-center shrink-0',
                            isSelected
                              ? 'bg-primary border-primary text-white'
                              : 'border-gray-300 dark:border-gray-600'
                          )}>
                            {isSelected && <CheckCircle className="w-3 h-3" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-sm truncate">{cls.name}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {cls.student_count || 0} 名学生
                              {isPublished && ' · 已发布'}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
                <div className="p-3 border-t border-gray-200 dark:border-gray-700 flex gap-2">
                  <button
                    onClick={() => setPublishMenuOpen(false)}
                    className="flex-1 px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-muted transition-colors"
                  >
                    取消
                  </button>
                  <button
                    onClick={handlePublish}
                    disabled={selectedClasses.length === 0 || isPublishing}
                    className={cn(
                      'flex-1 px-3 py-2 text-sm rounded-lg transition-colors',
                      selectedClasses.length > 0 && !isPublishing
                        ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                        : 'bg-muted text-muted-foreground cursor-not-allowed'
                    )}
                  >
                    {isPublishing ? '发布中...' : `发布 (${selectedClasses.length})`}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </header>
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </>
  );
}
