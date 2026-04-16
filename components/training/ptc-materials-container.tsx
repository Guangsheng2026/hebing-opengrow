'use client';

import { useState, useCallback } from 'react';
import { cn } from '@/lib/utils';
import type { PTC_MaterialDef, PTC_UnlockRule } from '@/lib/training/ptc/ptc-types';
import {
  FileText,
  Lock,
  Unlock,
  BookOpen,
  Key,
  ChevronDown,
  ChevronRight,
  User,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';

/**
 * PTC 材料容器组件
 *
 * 核心改进：
 * - 材料分层展示：基础材料（开场发放）vs 关键材料（NPC持有）
 * - 关键材料显示获取状态（锁定/解锁）
 * - 显示材料持有人和获取提示
 */

interface PTCMaterialsContainerProps {
  /** PTC 材料列表 */
  materials: PTC_MaterialDef[];
  /** 解锁规则 */
  unlockRules?: PTC_UnlockRule[];
  /** 已获取的材料 ID 集合 */
  acquiredMaterialIds?: Set<string>;
  /** 材料点击回调 */
  onMaterialClick?: (materialId: string) => void;
  /** NPC 名称映射（ID → 名称） */
  npcNameMap?: Record<string, string>;
  /** 样式 */
  className?: string;
}

export function PTCMaterialsContainer({
  materials,
  unlockRules,
  acquiredMaterialIds = new Set(),
  onMaterialClick,
  npcNameMap = {},
  className,
}: PTCMaterialsContainerProps) {
  const [expandedLayer, setExpandedLayer] = useState<'basic' | 'key' | null>('basic');
  const [selectedMaterial, setSelectedMaterial] = useState<string | null>(null);

  const basicMaterials = materials.filter(m => m.layer === 'basic');
  const keyMaterials = materials.filter(m => m.layer === 'key');

  const getUnlockRule = (materialId: string) =>
    unlockRules?.find(r => r.materialId === materialId);

  const handleMaterialClick = useCallback((materialId: string) => {
    setSelectedMaterial(materialId);
    onMaterialClick?.(materialId);
  }, [onMaterialClick]);

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {/* 基础材料区（开场发放） */}
      <div className="rounded-lg border border-[var(--morning-orange)]/20 bg-[var(--cream-white)]/50 overflow-hidden">
        <button
          onClick={() => setExpandedLayer(expandedLayer === 'basic' ? null : 'basic')}
          className="w-full flex items-center justify-between px-3 py-2 hover:bg-[var(--morning-orange)]/5 transition-colors"
        >
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[var(--morning-orange)]" />
            <span className="text-sm font-medium text-[var(--warm-wood)]">
              基础材料
            </span>
            <span className="text-xs text-[var(--warm-wood)]/60">
              ({basicMaterials.length})
            </span>
            <span className="text-xs px-1.5 py-0.5 rounded bg-[var(--mint-green)]/10 text-[var(--mint-green)]">
              开场发放
            </span>
          </div>
          {expandedLayer === 'basic' ? (
            <ChevronDown className="w-4 h-4 text-[var(--warm-wood)]/60" />
          ) : (
            <ChevronRight className="w-4 h-4 text-[var(--warm-wood)]/60" />
          )}
        </button>

        {expandedLayer === 'basic' && (
          <div className="px-2 pb-2 space-y-1">
            {basicMaterials.map(mat => (
              <PTCMaterialItem
                key={mat.id}
                material={mat}
                isAcquired={true} // 基础材料始终可用
                unlockRule={getUnlockRule(mat.id)}
                npcNameMap={npcNameMap}
                isSelected={selectedMaterial === mat.id}
                onClick={() => handleMaterialClick(mat.id)}
              />
            ))}
            {basicMaterials.length === 0 && (
              <p className="text-xs text-[var(--warm-wood)]/50 px-2 py-1">暂无基础材料</p>
            )}
          </div>
        )}
      </div>

      {/* 关键材料区（NPC持有） */}
      <div className="rounded-lg border border-[var(--warm-wood)]/20 bg-[var(--cream-white)]/50 overflow-hidden">
        <button
          onClick={() => setExpandedLayer(expandedLayer === 'key' ? null : 'key')}
          className="w-full flex items-center justify-between px-3 py-2 hover:bg-[var(--warm-wood)]/5 transition-colors"
        >
          <div className="flex items-center gap-2">
            <Key className="w-4 h-4 text-[var(--warm-wood)]" />
            <span className="text-sm font-medium text-[var(--warm-wood)]">
              关键材料
            </span>
            <span className="text-xs text-[var(--warm-wood)]/60">
              ({keyMaterials.filter(m => acquiredMaterialIds.has(m.id)).length}/{keyMaterials.length})
            </span>
            <span className="text-xs px-1.5 py-0.5 rounded bg-[var(--warm-wood)]/10 text-[var(--warm-wood)]">
              NPC持有
            </span>
          </div>
          {expandedLayer === 'key' ? (
            <ChevronDown className="w-4 h-4 text-[var(--warm-wood)]/60" />
          ) : (
            <ChevronRight className="w-4 h-4 text-[var(--warm-wood)]/60" />
          )}
        </button>

        {expandedLayer === 'key' && (
          <div className="px-2 pb-2 space-y-1">
            {keyMaterials.map(mat => (
              <PTCMaterialItem
                key={mat.id}
                material={mat}
                isAcquired={acquiredMaterialIds.has(mat.id)}
                unlockRule={getUnlockRule(mat.id)}
                npcNameMap={npcNameMap}
                isSelected={selectedMaterial === mat.id}
                onClick={() => handleMaterialClick(mat.id)}
              />
            ))}
            {keyMaterials.length === 0 && (
              <p className="text-xs text-[var(--warm-wood)]/50 px-2 py-1">暂无关键材料</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================
// 材料项组件
// ============================================

interface PTCMaterialItemProps {
  material: PTC_MaterialDef;
  isAcquired: boolean;
  unlockRule?: PTC_UnlockRule;
  npcNameMap: Record<string, string>;
  isSelected: boolean;
  onClick: () => void;
}

function PTCMaterialItem({
  material,
  isAcquired,
  unlockRule,
  npcNameMap,
  isSelected,
  onClick,
}: PTCMaterialItemProps) {
  const npcName = material.heldByNPC
    ? npcNameMap[material.heldByNPC] || material.heldByNPC
    : null;

  return (
    <button
      onClick={onClick}
      disabled={!isAcquired}
      className={cn(
        'w-full text-left px-3 py-2 rounded-lg transition-all',
        'flex items-start gap-2',
        isSelected
          ? 'bg-[var(--morning-orange)]/10 border border-[var(--morning-orange)]/30'
          : 'hover:bg-[var(--cream-white)] border border-transparent',
        !isAcquired && 'opacity-60 cursor-not-allowed',
      )}
    >
      {/* 图标 */}
      <div className={cn(
        'mt-0.5 flex-shrink-0',
        isAcquired ? 'text-[var(--mint-green)]' : 'text-[var(--warm-wood)]/40'
      )}>
        {isAcquired ? (
          <Unlock className="w-4 h-4" />
        ) : (
          <Lock className="w-4 h-4" />
        )}
      </div>

      {/* 内容 */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className={cn(
            'text-sm font-medium truncate',
            isAcquired ? 'text-[var(--warm-wood)]' : 'text-[var(--warm-wood)]/60'
          )}>
            {material.title}
          </span>
          {isAcquired && (
            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--mint-green)] flex-shrink-0" />
          )}
        </div>

        {/* 关键材料的额外信息 */}
        {material.layer === 'key' && (
          <div className="mt-1 space-y-0.5">
            {/* 持有者 */}
            {npcName && (
              <div className="flex items-center gap-1 text-xs text-[var(--warm-wood)]/60">
                <User className="w-3 h-3" />
                <span>持有者：{npcName}</span>
              </div>
            )}

            {/* 获取提示（未获取时显示） */}
            {!isAcquired && material.acquireHint && (
              <div className="flex items-center gap-1 text-xs text-[var(--morning-orange)]">
                <AlertCircle className="w-3 h-3" />
                <span>提示：{material.acquireHint}</span>
              </div>
            )}

            {/* 获取条件（已获取时显示） */}
            {isAcquired && material.acquireCondition && (
              <div className="flex items-center gap-1 text-xs text-[var(--mint-green)]/70">
                <CheckCircle2 className="w-3 h-3" />
                <span>获取方式：{material.acquireCondition}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 类型标签 */}
      <span className={cn(
        'text-xs px-1.5 py-0.5 rounded flex-shrink-0',
        material.layer === 'basic'
          ? 'bg-[var(--mint-green)]/10 text-[var(--mint-green)]'
          : 'bg-[var(--warm-wood)]/10 text-[var(--warm-wood)]/60'
      )}>
        {material.type}
      </span>
    </button>
  );
}
