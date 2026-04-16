'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { cn } from '@/lib/utils';
import type { PTC_ValidatedScene, PTC_RuntimeConfig, PTC_MaterialDef } from '@/lib/training/ptc/ptc-types';
import { PTCMaterialsContainer } from '@/components/training/ptc-materials-container';
import { PTCTaskPanel } from '@/components/training/ptc-task-panel';
import { PTCScoringDisplay } from '@/components/training/ptc-scoring-display';
import {
  BookOpen,
  ListChecks,
  Trophy,
  X,
  ChevronLeft,
  ChevronRight,
  FileText,
  Lock,
  User,
  PanelRightClose,
  PanelRightOpen,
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

/**
 * PTC 右侧停靠面板组件
 *
 * 设计理念：
 * - 面板始终停靠在右侧，不遮挡场景核心区域（角色、对话框）
 * - 默认收起为窄条（显示图标），点击展开为完整面板
 * - 展开时宽度约 380px，不居中，而是从右侧滑入
 * - 收起时仅显示一列小图标，几乎不占空间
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
  // 面板是否展开
  const [isExpanded, setIsExpanded] = useState(false);
  // 当前展开的 tab
  const [activeTab, setActiveTab] = useState<PanelTab>('tasks');
  // 当前查看的材料ID
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);

  const handleTabClick = useCallback((tab: PanelTab) => {
    setActiveTab(tab);
    setSelectedMaterialId(null);
    if (!isExpanded) {
      setIsExpanded(true);
    }
  }, [isExpanded]);

  const handleToggle = useCallback(() => {
    setIsExpanded(prev => !prev);
    if (isExpanded) {
      setSelectedMaterialId(null);
    }
  }, [isExpanded]);

  const handleClose = useCallback(() => {
    setIsExpanded(false);
    setSelectedMaterialId(null);
  }, []);

  // ESC 关闭面板
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isExpanded) {
        setIsExpanded(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isExpanded]);

  // 材料解锁计数
  const acquiredCount = ptcScene.materials.filter(m => m.layer === 'key').length > 0
    ? ptcScene.materials.filter(m => m.layer === 'key' && unlockedMaterialIds.includes(m.id)).length
    : 0;
  const totalKeyMaterials = ptcScene.materials.filter(m => m.layer === 'key').length;

  return (
    <>
      {/* ====== 右侧停靠面板 ====== */}
      <div
        className={cn(
          "fixed z-[60] top-0 right-0 h-full",
          "flex",
          "transition-all duration-300 ease-out",
        )}
      >
        {/* 收起时的图标栏（始终显示） */}
        <div
          className={cn(
            "flex flex-col items-center py-4 gap-2",
            "bg-[#1a1a2e]/90 backdrop-blur-md",
            "border-l border-white/10",
            "transition-all duration-300",
            isExpanded ? "w-0 overflow-hidden opacity-0" : "w-12"
          )}
        >
          {/* 材料按钮 */}
          <button
            onClick={() => handleTabClick('materials')}
            className={cn(
              "w-9 h-9 flex items-center justify-center rounded-lg transition-all",
              "text-white/70 hover:text-white hover:bg-white/10",
              activeTab === 'materials' && isExpanded && "bg-[var(--morning-orange)]/20 text-[var(--morning-orange)]"
            )}
            title="材料库"
          >
            <BookOpen className="w-4 h-4" />
          </button>

          {/* 任务按钮 */}
          <button
            onClick={() => handleTabClick('tasks')}
            className={cn(
              "w-9 h-9 flex items-center justify-center rounded-lg transition-all relative",
              "text-white/70 hover:text-white hover:bg-white/10",
              activeTab === 'tasks' && isExpanded && "bg-[var(--morning-orange)]/20 text-[var(--morning-orange)]"
            )}
            title="任务进度"
          >
            <ListChecks className="w-4 h-4" />
            <span className="absolute -top-0.5 -right-0.5 text-[9px] bg-[var(--morning-orange)] text-white w-4 h-4 rounded-full flex items-center justify-center leading-none">
              {currentTaskIndex + 1}
            </span>
          </button>

          {/* 评分按钮 */}
          {isScenarioCompleted && ptcScene.scoring && (
            <button
              onClick={() => handleTabClick('scoring')}
              className={cn(
                "w-9 h-9 flex items-center justify-center rounded-lg transition-all",
                "text-white/70 hover:text-white hover:bg-white/10",
                activeTab === 'scoring' && isExpanded && "bg-[var(--morning-orange)]/20 text-[var(--morning-orange)]"
              )}
              title="评分结果"
            >
              <Trophy className="w-4 h-4" />
            </button>
          )}

          {/* 展开按钮 */}
          <div className="flex-1" />
          <button
            onClick={handleToggle}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-all"
            title="展开面板"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        {/* 展开面板主体 */}
        <div
          className={cn(
            "h-full flex flex-col",
            "bg-[#1a1a2e]/95 backdrop-blur-md",
            "border-l border-white/10 shadow-xl shadow-black/30",
            "transition-all duration-300 ease-out",
            isExpanded ? "w-[380px] opacity-100" : "w-0 opacity-0 overflow-hidden"
          )}
        >
          {/* 标题栏 */}
          <div className="flex items-center justify-between px-4 py-3 bg-white/5 border-b border-white/10 shrink-0">
            <div className="flex items-center gap-2">
              {/* Tab 切换 */}
              <button
                onClick={() => { setActiveTab('materials'); setSelectedMaterialId(null); }}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium transition-all",
                  activeTab === 'materials'
                    ? "bg-[var(--morning-orange)] text-white shadow-sm"
                    : "text-white/60 hover:text-white hover:bg-white/10"
                )}
              >
                <BookOpen className="w-4 h-4" />
                材料
                {totalKeyMaterials > 0 && (
                  <span className="text-[10px] px-1 py-0.5 rounded-full bg-white/20 leading-none">
                    {acquiredCount}/{totalKeyMaterials}
                  </span>
                )}
              </button>
              <button
                onClick={() => { setActiveTab('tasks'); setSelectedMaterialId(null); }}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium transition-all",
                  activeTab === 'tasks'
                    ? "bg-[var(--morning-orange)] text-white shadow-sm"
                    : "text-white/60 hover:text-white hover:bg-white/10"
                )}
              >
                <ListChecks className="w-4 h-4" />
                任务
              </button>
              {isScenarioCompleted && ptcScene.scoring && (
                <button
                  onClick={() => { setActiveTab('scoring'); setSelectedMaterialId(null); }}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium transition-all",
                    activeTab === 'scoring'
                      ? "bg-[var(--morning-orange)] text-white shadow-sm"
                      : "text-white/60 hover:text-white hover:bg-white/10"
                  )}
                >
                  <Trophy className="w-4 h-4" />
                  评分
                </button>
              )}
            </div>

            {/* 收起按钮 */}
            <button
              onClick={handleClose}
              className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-all"
              title="收起面板"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* 内容区域 */}
          <div className="flex-1 overflow-y-auto p-4">
            {activeTab === 'materials' && (
              selectedMaterialId ? (
                <MaterialContentViewer
                  material={ptcScene.materials.find(m => m.id === selectedMaterialId)}
                  isUnlocked={unlockedMaterialIds.includes(selectedMaterialId)}
                  npcNameMap={Object.fromEntries(
                    ptcScene.characters.map(c => [c.id, c.name])
                  )}
                  onBack={() => setSelectedMaterialId(null)}
                />
              ) : (
                <PTCMaterialsContainer
                  materials={ptcScene.materials}
                  unlockRules={ptcRuntime?.materialUnlockRules}
                  acquiredMaterialIds={new Set(unlockedMaterialIds)}
                  npcNameMap={Object.fromEntries(
                    ptcScene.characters.map(c => [c.id, c.name])
                  )}
                  onMaterialClick={(materialId: string) => {
                    setSelectedMaterialId(materialId);
                    onMaterialClick(materialId);
                  }}
                />
              )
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
  );
}

// ============================================
// 材料内容查看器
// ============================================

interface MaterialContentViewerProps {
  material: PTC_MaterialDef | undefined;
  isUnlocked: boolean;
  npcNameMap: Record<string, string>;
  onBack: () => void;
}

function MaterialContentViewer({
  material,
  isUnlocked,
  npcNameMap,
  onBack,
}: MaterialContentViewerProps) {
  if (!material) {
    return (
      <div className="text-center py-8 text-white/60">
        <p>材料不存在</p>
        <button
          onClick={onBack}
          className="mt-2 text-sm text-[var(--morning-orange)] hover:underline"
        >
          返回列表
        </button>
      </div>
    );
  }

  const npcName = material.heldByNPC ? npcNameMap[material.heldByNPC] || material.heldByNPC : null;

  return (
    <div className="flex flex-col gap-3">
      {/* 顶部：返回按钮 + 材料标题 */}
      <div className="flex items-center gap-2">
        <button
          onClick={onBack}
          className="flex items-center gap-1 text-sm text-[var(--morning-orange)] hover:underline"
        >
          <ChevronRight className="w-4 h-4 rotate-180" />
          返回列表
        </button>
      </div>

      <div className="flex items-center gap-2">
        <FileText className="w-5 h-5 text-[var(--morning-orange)]" />
        <h3 className="text-base font-medium text-white">{material.title}</h3>
        <span className="text-xs px-1.5 py-0.5 rounded bg-[var(--morning-orange)]/10 text-[var(--morning-orange)]">
          {material.type}
        </span>
        {material.layer === 'basic' && (
          <span className="text-xs px-1.5 py-0.5 rounded bg-[var(--mint-green)]/10 text-[var(--mint-green)]">
            基础
          </span>
        )}
        {material.layer === 'key' && (
          <span className="text-xs px-1.5 py-0.5 rounded bg-white/10 text-white/60">
            关键
          </span>
        )}
      </div>

      {/* 持有者信息 */}
      {npcName && (
        <div className="flex items-center gap-1.5 text-xs text-white/60">
          <User className="w-3.5 h-3.5" />
          <span>持有者：{npcName}</span>
        </div>
      )}

      {/* 获取条件（未解锁时显示） */}
      {!isUnlocked && (
        <div className="rounded-lg border border-[var(--coral-red)]/20 bg-[var(--coral-red)]/5 p-3">
          <div className="flex items-center gap-1.5 text-sm text-[var(--coral-red)]">
            <Lock className="w-4 h-4" />
            <span className="font-medium">材料未获取</span>
          </div>
          {material.acquireHint && (
            <p className="mt-1 text-xs text-white/70">
              提示：{material.acquireHint}
            </p>
          )}
        </div>
      )}

      {/* 材料正文内容 */}
      {isUnlocked ? (
        <div className="rounded-lg border border-white/10 bg-white/5 p-4">
          <div
            className="prose prose-sm prose-invert max-w-none text-white/90"
            dangerouslySetInnerHTML={{
              __html: renderMarkdown(material.content || '（材料内容为空）'),
            }}
          />
        </div>
      ) : (
        <div className="rounded-lg border border-white/5 bg-white/5 p-4 blur-sm select-none">
          <p className="text-sm text-white/30">
            需要先获取材料才能查看内容
          </p>
        </div>
      )}

      {/* 关键要点 */}
      {isUnlocked && material.keyPoints && material.keyPoints.length > 0 && (
        <div className="rounded-lg border border-[var(--mint-green)]/20 bg-[var(--mint-green)]/5 p-3">
          <p className="text-xs font-medium text-[var(--mint-green)] mb-1">关键要点</p>
          <ul className="space-y-0.5">
            {material.keyPoints.map((point, i) => (
              <li key={i} className="text-xs text-white/70 flex items-start gap-1">
                <span className="text-[var(--mint-green)] mt-0.5">•</span>
                {point}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// 简易 Markdown 渲染（将 #/##/###/**/- 等转为 HTML）
function renderMarkdown(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/^### (.+)$/gm, '<h3 class="text-sm font-semibold mt-3 mb-1">$1</h3>')
    .replace(/^## (.+)$/gm, '<h2 class="text-base font-semibold mt-4 mb-1">$1</h2>')
    .replace(/^# (.+)$/gm, '<h1 class="text-lg font-bold mt-4 mb-2">$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/^- (.+)$/gm, '<li class="ml-4 list-disc">$1</li>')
    .replace(/^> (.+)$/gm, '<blockquote class="border-l-2 pl-2 text-sm opacity-70">$1</blockquote>')
    .replace(/\n\n/g, '<br/><br/>')
    .replace(/\n/g, '<br/>');
}
