'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { cn } from '@/lib/utils';
import type { PTC_ValidatedScene, PTC_RuntimeConfig } from '@/lib/training/ptc/ptc-types';
import { PTCMaterialsContainer } from '@/components/training/ptc-materials-container';
import { PTCTaskPanel } from '@/components/training/ptc-task-panel';
import { PTCScoringDisplay } from '@/components/training/ptc-scoring-display';
import {
  BookOpen,
  ListChecks,
  Trophy,
  X,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
} from 'lucide-react';

type PanelTab = 'materials' | 'tasks' | 'scoring';

interface PTCFloatingPanelProps {
  ptcScene: PTC_ValidatedScene;
  ptcRuntime?: PTC_RuntimeConfig | null;
  unlockedMaterialIds: string[];
  onMaterialClick: (materialId: string) => void;
  currentTaskIndex: number;
  isScenarioCompleted: boolean;
  finalScore: number;
}

const ZOOM_LEVELS = [0.6, 0.75, 0.9, 1.0, 1.1, 1.25];
const DEFAULT_ZOOM_INDEX = 3; // 1.0

/**
 * PTC 浮动面板组件
 *
 * 设计理念：
 * - 默认缩小到右下角，显示3个图标按钮（材料/任务/评分）
 * - 点击图标展开对应面板，居中显示在画面中
 * - 展开时支持缩放控制
 * - 不遮挡角色UI和对话框
 */
export function PTCFloatingPanel({
  ptcScene,
  ptcRuntime,
  unlockedMaterialIds,
  onMaterialClick,
  currentTaskIndex,
  isScenarioCompleted,
  finalScore,
}: PTCFloatingPanelProps) {
  // 当前展开的 tab（null = 全部收起）
  const [activeTab, setActiveTab] = useState<PanelTab | null>(null);
  // 缩放级别
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM_INDEX);
  // 是否全屏
  const [isFullscreen, setIsFullscreen] = useState(false);

  const panelRef = useRef<HTMLDivElement>(null);

  const zoom = ZOOM_LEVELS[zoomIndex];

  const handleTabClick = useCallback((tab: PanelTab) => {
    setActiveTab(prev => (prev === tab ? null : tab));
  }, []);

  const handleClose = useCallback(() => {
    setActiveTab(null);
  }, []);

  const handleZoomIn = useCallback(() => {
    setZoomIndex(prev => Math.min(prev + 1, ZOOM_LEVELS.length - 1));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoomIndex(prev => Math.max(prev - 1, 0));
  }, []);

  const handleResetZoom = useCallback(() => {
    setZoomIndex(DEFAULT_ZOOM_INDEX);
  }, []);

  const toggleFullscreen = useCallback(() => {
    setIsFullscreen(prev => !prev);
  }, []);

  // ESC 关闭面板
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && activeTab) {
        setActiveTab(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab]);

  // 材料解锁计数
  const acquiredCount = ptcScene.materials.filter(m => m.layer === 'key').length > 0
    ? ptcScene.materials.filter(m => m.layer === 'key' && unlockedMaterialIds.includes(m.id)).length
    : 0;
  const totalKeyMaterials = ptcScene.materials.filter(m => m.layer === 'key').length;

  return (
    <>
      {/* ====== 右下角浮动工具栏 ====== */}
      <div
        className={cn(
          "fixed z-[60] flex items-center gap-1.5",
          "bottom-4 right-4",
          "bg-black/70 backdrop-blur-md rounded-2xl px-2 py-1.5",
          "border border-white/10 shadow-xl shadow-black/30",
          "transition-all duration-300",
          activeTab ? "opacity-0 pointer-events-none scale-90" : "opacity-100 scale-100"
        )}
      >
        {/* 材料按钮 */}
        <button
          onClick={() => handleTabClick('materials')}
          className={cn(
            "flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all duration-200",
            "text-white/80 hover:text-white hover:bg-white/10",
            "active:scale-95"
          )}
          title="材料库"
        >
          <BookOpen className="w-4 h-4" />
          <span className="text-xs font-medium">材料</span>
          {totalKeyMaterials > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/20 leading-none">
              {acquiredCount}/{totalKeyMaterials}
            </span>
          )}
        </button>

        {/* 任务按钮 */}
        <button
          onClick={() => handleTabClick('tasks')}
          className={cn(
            "flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all duration-200",
            "text-white/80 hover:text-white hover:bg-white/10",
            "active:scale-95"
          )}
          title="任务进度"
        >
          <ListChecks className="w-4 h-4" />
          <span className="text-xs font-medium">任务</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/20 leading-none">
            {currentTaskIndex + 1}/{ptcScene.tasks.length}
          </span>
        </button>

        {/* 评分按钮 */}
        {isScenarioCompleted && ptcScene.scoring && (
          <button
            onClick={() => handleTabClick('scoring')}
            className={cn(
              "flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all duration-200",
              "text-white/80 hover:text-white hover:bg-white/10",
              "active:scale-95"
            )}
            title="评分结果"
          >
            <Trophy className="w-4 h-4" />
            <span className="text-xs font-medium">{Math.round(finalScore)}分</span>
          </button>
        )}
      </div>

      {/* ====== 展开面板（居中浮层） ====== */}
      {activeTab && (
        <>
          {/* 半透明遮罩 */}
          <div
            className="fixed inset-0 z-[65] bg-black/40 backdrop-blur-sm"
            onClick={handleClose}
          />

          {/* 面板容器 */}
          <div
            ref={panelRef}
            className={cn(
              "fixed z-[70] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
              "transition-all duration-300 ease-out",
              isFullscreen
                ? "w-[98vw] h-[95vh]"
                : "w-[min(90vw,800px)] h-[min(80vh,640px)]"
            )}
            style={{ transform: `translate(-50%, -50%) scale(${zoom})` }}
          >
            <div className="w-full h-full flex flex-col rounded-2xl overflow-hidden bg-[var(--cream-white)] border border-[var(--warm-wood)]/20 shadow-2xl shadow-black/40">
              {/* 标题栏 */}
              <div className="flex items-center justify-between px-4 py-3 bg-[var(--warm-wood)]/5 border-b border-[var(--warm-wood)]/10 shrink-0">
                <div className="flex items-center gap-3">
                  {/* Tab 切换 */}
                  <button
                    onClick={() => setActiveTab('materials')}
                    className={cn(
                      "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all",
                      activeTab === 'materials'
                        ? "bg-[var(--morning-orange)] text-white shadow-sm"
                        : "text-[var(--warm-wood)]/60 hover:text-[var(--warm-wood)] hover:bg-[var(--warm-wood)]/5"
                    )}
                  >
                    <BookOpen className="w-4 h-4" />
                    材料库
                  </button>
                  <button
                    onClick={() => setActiveTab('tasks')}
                    className={cn(
                      "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all",
                      activeTab === 'tasks'
                        ? "bg-[var(--morning-orange)] text-white shadow-sm"
                        : "text-[var(--warm-wood)]/60 hover:text-[var(--warm-wood)] hover:bg-[var(--warm-wood)]/5"
                    )}
                  >
                    <ListChecks className="w-4 h-4" />
                    任务进度
                  </button>
                  {isScenarioCompleted && ptcScene.scoring && (
                    <button
                      onClick={() => setActiveTab('scoring')}
                      className={cn(
                        "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all",
                        activeTab === 'scoring'
                          ? "bg-[var(--morning-orange)] text-white shadow-sm"
                          : "text-[var(--warm-wood)]/60 hover:text-[var(--warm-wood)] hover:bg-[var(--warm-wood)]/5"
                      )}
                    >
                      <Trophy className="w-4 h-4" />
                      评分
                    </button>
                  )}
                </div>

                {/* 右侧工具栏 */}
                <div className="flex items-center gap-1">
                  {/* 缩放控制 */}
                  <button
                    onClick={handleZoomOut}
                    disabled={zoomIndex === 0}
                    className="p-1.5 rounded-lg text-[var(--warm-wood)]/50 hover:text-[var(--warm-wood)] hover:bg-[var(--warm-wood)]/5 disabled:opacity-30 transition-all"
                    title="缩小"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <button
                    onClick={handleResetZoom}
                    className="px-2 py-1 rounded-lg text-xs text-[var(--warm-wood)]/60 hover:text-[var(--warm-wood)] hover:bg-[var(--warm-wood)]/5 transition-all min-w-[3rem] text-center"
                    title="重置缩放"
                  >
                    {Math.round(zoom * 100)}%
                  </button>
                  <button
                    onClick={handleZoomIn}
                    disabled={zoomIndex === ZOOM_LEVELS.length - 1}
                    className="p-1.5 rounded-lg text-[var(--warm-wood)]/50 hover:text-[var(--warm-wood)] hover:bg-[var(--warm-wood)]/5 disabled:opacity-30 transition-all"
                    title="放大"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>

                  <div className="w-px h-5 bg-[var(--warm-wood)]/10 mx-1" />

                  {/* 全屏切换 */}
                  <button
                    onClick={toggleFullscreen}
                    className="p-1.5 rounded-lg text-[var(--warm-wood)]/50 hover:text-[var(--warm-wood)] hover:bg-[var(--warm-wood)]/5 transition-all"
                    title={isFullscreen ? "退出全屏" : "全屏"}
                  >
                    {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  </button>

                  {/* 关闭按钮 */}
                  <button
                    onClick={handleClose}
                    className="p-1.5 rounded-lg text-[var(--coral-red)]/60 hover:text-[var(--coral-red)] hover:bg-[var(--coral-red)]/10 transition-all"
                    title="关闭 (ESC)"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 内容区域 */}
              <div className="flex-1 overflow-y-auto p-4">
                {activeTab === 'materials' && (
                  <PTCMaterialsContainer
                    materials={ptcScene.materials}
                    unlockRules={ptcRuntime?.materialUnlockRules}
                    acquiredMaterialIds={new Set(unlockedMaterialIds)}
                    npcNameMap={Object.fromEntries(
                      ptcScene.characters.map(c => [c.id, c.name])
                    )}
                    onMaterialClick={onMaterialClick}
                  />
                )}

                {activeTab === 'tasks' && ptcRuntime && (
                  <PTCTaskPanel
                    tasks={ptcScene.tasks}
                    currentTaskIndex={currentTaskIndex}
                    acquiredMaterialIds={new Set(unlockedMaterialIds)}
                    progressMonitors={ptcRuntime.taskProgressMonitors}
                  />
                )}

                {activeTab === 'scoring' && ptcScene.scoring && (
                  <PTCScoringDisplay
                    scoringEngine={ptcRuntime?.scoringEngine}
                    scoringDef={ptcScene.scoring}
                    currentScore={finalScore}
                  />
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
