'use client';

import { useState, useEffect } from 'react';
import { TrainingCharacter, PresenceEvent } from '@/lib/training/types';
import { cn } from '@/lib/utils';
import Image from 'next/image';

/**
 * 角色层组件 - 重构版
 * 
 * 新布局设计：
 * 1. 左侧：所有在场角色的缩略图列表（垂直排列）
 * 2. 中间：当前发言角色的放大显示
 * 3. 右侧：离场角色的灰度显示
 * 
 * ⭐ 新增：进场/离场动画
 * 
 * 优点：
 * - 不需要计算位置，避免重叠
 * - 发言角色自动放大到中间
 * - 离场角色清晰可见
 * - 工程稳定
 */

interface CharacterLayerProps {
  // 所有角色
  characters: TrainingCharacter[];
  
  // 当前发言的角色 ID
  activeCharacterId: string | null;
  
  // 当前任务相关的角色 ID 列表（在场角色）
  presentCharacterIds?: string[];
  
  // ⭐ 新增：进场/离场事件（用于触发动画）
  presenceEvents?: PresenceEvent[];
  
  // 样式
  className?: string;
}

export function CharacterLayer({
  characters,
  activeCharacterId,
  presentCharacterIds,
  presenceEvents,
  className,
}: CharacterLayerProps) {
  // 如果没有指定在场角色，默认所有角色都在场
  const presentIds = presentCharacterIds || characters.map(c => c.id);
  
  // ⭐ 动画状态：记录正在进场/离场的角色
  const [enteringCharacters, setEnteringCharacters] = useState<Set<string>>(new Set());
  const [exitingCharacters, setExitingCharacters] = useState<Set<string>>(new Set());
  
  // ⭐ 处理进场/离场事件
  useEffect(() => {
    if (!presenceEvents || presenceEvents.length === 0) return;
    
    for (const event of presenceEvents) {
      if (event.type === 'enter') {
        // 进场动画
        setEnteringCharacters(prev => new Set([...prev, event.characterId]));
        // 1.5秒后移除进场状态
        setTimeout(() => {
          setEnteringCharacters(prev => {
            const next = new Set(prev);
            next.delete(event.characterId);
            return next;
          });
        }, 1500);
      } else if (event.type === 'exit') {
        // 离场动画
        setExitingCharacters(prev => new Set([...prev, event.characterId]));
        // 1.5秒后移除离场状态
        setTimeout(() => {
          setExitingCharacters(prev => {
            const next = new Set(prev);
            next.delete(event.characterId);
            return next;
          });
        }, 1500);
      }
    }
  }, [presenceEvents]);
  
  // 分离在场和离场角色
  const presentCharacters = characters.filter(c => presentIds.includes(c.id));
  const absentCharacters = characters.filter(c => !presentIds.includes(c.id));
  
  // 当前发言的角色，如果没有发言角色则显示第一个在场角色
  const activeCharacter = activeCharacterId 
    ? characters.find(c => c.id === activeCharacterId) 
    : presentCharacters[0];
  
  return (
    <div className={cn('relative w-full h-full pointer-events-none', className)}>
      {/* ⭐ 进场/离场事件提示 */}
      {presenceEvents && presenceEvents.length > 0 && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50">
          {presenceEvents.map((event, index) => (
            <div
              key={`${event.characterId}-${event.timestamp}-${index}`}
              className={cn(
                'px-4 py-2 rounded-lg mb-2 animate-fade-in',
                'text-white text-sm font-medium',
                event.type === 'enter' 
                  ? 'bg-green-600/90 shadow-lg shadow-green-600/30' 
                  : 'bg-red-600/90 shadow-lg shadow-red-600/30'
              )}
            >
              <span className="mr-2">
                {event.type === 'enter' ? '👤 进场' : '👋 离场'}
              </span>
              <span>{event.characterName || event.characterId}</span>
              {event.dialogue && (
                <div className="text-xs opacity-80 mt-1">{event.dialogue}</div>
              )}
            </div>
          ))}
        </div>
      )}
      
      {/* 左侧：在场角色缩略图列表 */}
      <div className="absolute left-4 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-3 pointer-events-auto">
        {presentCharacters.map((character) => (
          <CharacterThumbnail
            key={character.id}
            character={character}
            isActive={character.id === (activeCharacterId || presentCharacters[0]?.id)}
            isPresent={true}
            isEntering={enteringCharacters.has(character.id)}
            onClick={() => {
              // 点击缩略图可以切换当前显示的角色
              // 这个功能可以后续扩展
            }}
          />
        ))}
      </div>
      
      {/* 中间：当前发言角色（放大显示，居中偏下，不遮挡底部对话框） */}
      {activeCharacter && (
        <div className="absolute left-1/2 top-[48%] -translate-x-1/2 -translate-y-1/2 z-30">
          <CharacterPortrait
            character={activeCharacter}
            isActive={!!activeCharacterId}
            size="large"
            isEntering={enteringCharacters.has(activeCharacter.id)}
            isExiting={exitingCharacters.has(activeCharacter.id)}
          />
        </div>
      )}
      
      {/* 右侧：离场角色 */}
      {absentCharacters.length > 0 && (
        <div className="absolute right-4 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-3 pointer-events-auto">
          <div className="text-slate-500 text-xs text-center mb-2">已离场</div>
          {absentCharacters.map((character) => (
            <CharacterThumbnail
              key={character.id}
              character={character}
              isActive={false}
              isPresent={false}
              isExiting={exitingCharacters.has(character.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * 角色缩略图（左侧/右侧）
 */
interface CharacterThumbnailProps {
  character: TrainingCharacter;
  isActive: boolean;
  isPresent: boolean;
  isEntering?: boolean;
  isExiting?: boolean;
  onClick?: () => void;
}

function CharacterThumbnail({ 
  character, 
  isActive, 
  isPresent, 
  isEntering,
  isExiting,
  onClick 
}: CharacterThumbnailProps) {
  const { portrait, name, role, roleName, description } = character;
  const portraitUrl = portrait?.imageUrl;
  
  // ⭐ 显示优先级：
  // 1. 如果 roleName 是具体职务（不是通用标签如"协作者"），显示 roleName
  // 2. 否则显示 description（具体描述）
  // 3. 最后才显示角色类型标签
  const isGenericRoleLabel = ['协作者', '评审专家', '利益相关方', '领域专家', '导师', '对手'].includes(roleName || '');
  const roleLabel = isGenericRoleLabel 
    ? (description || getRoleLabel(role))
    : (roleName || description || getRoleLabel(role));
  
  return (
    <div className={cn(
      'relative group transition-all duration-500',
      isActive ? 'scale-110' : 'scale-100',
      !isPresent && 'opacity-50 grayscale',
      // ⭐ 进场动画
      isEntering && 'animate-bounce-in scale-110',
      // ⭐ 离场动画
      isExiting && 'animate-fade-out scale-90 opacity-0'
    )}>
      {/* 缩略图容器 */}
      <div className={cn(
        'w-16 h-16 md:w-20 md:h-20 rounded-full overflow-hidden border-2',
        'transition-all duration-300',
        isActive 
          ? 'border-primary shadow-lg shadow-primary/30' 
          : 'border-slate-600 hover:border-slate-400',
        !isPresent && 'border-slate-700',
        // ⭐ 进场高亮
        isEntering && 'border-green-500 shadow-lg shadow-green-500/50'
      )}>
        {portraitUrl ? (
          <Image
            src={portraitUrl}
            alt={name}
            width={80}
            height={80}
            className="w-full h-full object-cover"
            unoptimized
          />
        ) : (
          <div className={cn(
            'w-full h-full flex items-center justify-center',
            'bg-gradient-to-b from-slate-600 to-slate-800',
            'text-white text-xl font-bold'
          )}>
            {name.charAt(0)}
          </div>
        )}
      </div>
      
      {/* 角色名称和身份（始终显示） */}
      <div className={cn(
        'absolute left-full ml-2 top-1/2 -translate-y-1/2',
        'whitespace-nowrap z-50',
        'px-2 py-1 rounded bg-black/80 text-white text-xs',
        'pointer-events-none'
      )}>
        <div className="font-medium">{name}</div>
        <div className="text-slate-400 text-[10px]">
          {roleLabel}
        </div>
      </div>
      
      {/* 激活状态指示器 */}
      {isActive && (
        <div className="absolute -bottom-1 left-1/2 -translate-x-1/2">
          <div className="w-3 h-3 bg-primary rounded-full animate-pulse" />
        </div>
      )}
      
      {/* ⭐ 进场指示器 */}
      {isEntering && (
        <div className="absolute -top-2 -right-2">
          <div className="w-4 h-4 bg-green-500 rounded-full animate-ping" />
        </div>
      )}
      
      {/* 离场标记 */}
      {!isPresent && !isExiting && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-slate-400 text-xs">离场</div>
        </div>
      )}
    </div>
  );
}

/**
 * 角色立绘（中间放大显示）
 */
interface CharacterPortraitProps {
  character: TrainingCharacter;
  isActive: boolean;
  size?: 'medium' | 'large';
  isEntering?: boolean;
  isExiting?: boolean;
}

function CharacterPortrait({ 
  character, 
  isActive, 
  size = 'large',
  isEntering,
  isExiting 
}: CharacterPortraitProps) {
  const { portrait, name, role, roleName, description } = character;
  const portraitUrl = portrait?.imageUrl;
  
  // ⭐ 显示优先级：
  // 1. 如果 roleName 是具体职务（不是通用标签如"协作者"），显示 roleName
  // 2. 否则显示 description（具体描述）
  // 3. 最后才显示角色类型标签
  const isGenericRoleLabel = ['协作者', '评审专家', '利益相关方', '领域专家', '导师', '对手'].includes(roleName || '');
  const roleLabel = isGenericRoleLabel 
    ? (description || getRoleLabel(role))
    : (roleName || description || getRoleLabel(role));
  
  // ⭐ 使用 aspect-ratio 保持图片原始比例，不再限制固定宽高
  // 透明 PNG 需要根据实际图片比例显示
  
  return (
    <div className={cn(
      'relative transition-all duration-500',
      isActive && 'drop-shadow-[0_0_30px_rgba(255,255,255,0.2)]',
      // ⭐ 进场动画
      isEntering && 'animate-slide-in-right',
      // ⭐ 离场动画  
      isExiting && 'animate-slide-out-left opacity-0'
    )}>
      {/* 立绘图片 - 使用 aspect-[9/16] 保持 9:16 比例 */}
      <div className={cn(
        'relative overflow-hidden rounded-2xl',
        'bg-black/20', // 半透明背景，衬托透明 PNG
        'aspect-[9/16]', // ⭐ 保持 9:16 比例
        isActive ? 'w-56 md:w-72' : 'w-40 md:w-52' // 根据激活状态调整宽度
      )}>
        {portraitUrl ? (
          <Image
            src={portraitUrl}
            alt={name}
            fill
            className="object-contain" // 使用 contain 保留透明通道
            unoptimized
          />
        ) : (
          <div className={cn(
            'w-full h-full flex items-center justify-center',
            'bg-gradient-to-b from-slate-600 to-slate-800',
            'text-white text-6xl font-bold'
          )}>
            {name.charAt(0)}
          </div>
        )}
        
        {/* 底部渐变遮罩（只覆盖底部边缘，不影响中间角色显示） */}
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />
      </div>
      
      {/* 角色名称标签 */}
      <div className={cn(
        'absolute -bottom-8 left-1/2 -translate-x-1/2',
        'px-4 py-1.5 rounded-full',
        'bg-primary text-primary-foreground',
        'text-sm font-medium whitespace-nowrap',
        'shadow-lg'
      )}>
        {name}
        <span className="ml-2 text-primary-foreground/70 text-xs">
          {roleLabel}
        </span>
      </div>
      
      {/* 发光效果 */}
      {isActive && (
        <div className="absolute -inset-2 rounded-3xl bg-primary/10 blur-xl -z-10" />
      )}
    </div>
  );
}

/**
 * 获取角色类型标签
 */
function getRoleLabel(role: string): string {
  const labels: Record<string, string> = {
    evaluator: '评审专家',
    collaborator: '协作者',
    stakeholder: '利益相关方',
    expert: '领域专家',
    mentor: '导师',
    opponent: '对手',
  };
  return labels[role] || role;
}

// 添加动画样式
const style = `
@keyframes fade-in {
  from {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.8);
  }
  to {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
  }
}

.animate-fade-in {
  animation: fade-in 0.5s ease-out forwards;
}
`;

// 注入样式
if (typeof document !== 'undefined') {
  const styleElement = document.createElement('style');
  styleElement.textContent = style;
  document.head.appendChild(styleElement);
}
