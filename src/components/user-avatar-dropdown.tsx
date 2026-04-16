/**
 * 用户头像下拉菜单组件
 * 
 * 统一的用户入口，包含：
 * - 个人中心
 * - 设置
 * - 退出登录
 * 
 * 可在所有页面复用
 */

'use client';

import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  User,
  Settings,
  LogOut,
  ChevronDown,
  Loader2,
  Building,
  School,
} from 'lucide-react';

interface UserInfo {
  id: string;
  nickname: string;
  avatar?: string;
  real_name?: string;
  email?: string;
  school_name?: string;
  organization_name?: string;
}

interface UserAvatarDropdownProps {
  user: UserInfo | null;
  onLogout: () => void;
  settingsPath?: string; // 设置页面路径，可选
  className?: string;
  showName?: boolean; // 是否显示昵称
  showOrg?: boolean; // 是否显示组织信息
}

export function UserAvatarDropdown({
  user,
  onLogout,
  settingsPath,
  className = '',
  showName = true,
  showOrg = false,
}: UserAvatarDropdownProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [buttonPosition, setButtonPosition] = useState({ top: 0, right: 0, left: 0, bottom: 0 });
  const [menuDirection, setMenuDirection] = useState<'up' | 'down'>('down');
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // 点击外部关闭下拉菜单
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node) &&
          buttonRef.current && !buttonRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 计算按钮位置和菜单方向
  const updateButtonPosition = () => {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const windowHeight = window.innerHeight;

      // 预估菜单高度（用户信息 + 菜单项）
      const estimatedMenuHeight = 320;

      // 计算按钮下方可用空间
      const spaceBelow = windowHeight - rect.bottom;

      // 如果下方空间不足，向上弹出；否则向下弹出
      const direction = spaceBelow < estimatedMenuHeight ? 'up' : 'down';

      setButtonPosition({
        top: rect.bottom,
        right: window.innerWidth - rect.right,
        left: rect.left,
        bottom: rect.top,
      });

      setMenuDirection(direction);
    }
  };

  // 处理退出登录
  const handleLogout = () => {
    setIsOpen(false);
    onLogout();
  };

  // 处理个人中心
  const handleProfile = () => {
    setIsOpen(false);
    router.push('/profile');
  };

  // 处理设置
  const handleSettings = () => {
    setIsOpen(false);
    if (settingsPath) {
      router.push(settingsPath);
    }
  };

  // 切换下拉菜单
  const toggleDropdown = () => {
    if (!isOpen) {
      updateButtonPosition();
    }
    setIsOpen(!isOpen);
  };

  if (!user) {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        <Loader2 className="w-5 h-5 text-warm-wood/40 animate-spin" />
      </div>
    );
  }

  return (
    <>
      <div className={className}>
        {/* 触发按钮 */}
        <button
          ref={buttonRef}
          onClick={toggleDropdown}
          className="flex items-center gap-2 px-2 py-1.5 rounded-full hover:bg-warm-wood/5 transition-all w-full"
        >
          {/* 头像 */}
          <div className="w-9 h-9 rounded-full overflow-hidden bg-morning-orange/10 flex items-center justify-center shrink-0">
            {user.avatar ? (
              <img
                src={user.avatar}
                alt={user.nickname}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-morning-orange font-bold text-sm">
                {user.nickname?.charAt(0) || 'U'}
              </span>
            )}
          </div>
          
          {/* 昵称和下拉箭头 */}
          {showName && (
            <div className="flex items-center gap-1">
              <span className="text-sm font-medium text-warm-wood truncate max-w-[100px]">
                {user.nickname}
              </span>
              <ChevronDown 
                className={`w-4 h-4 text-warm-wood/40 transition-transform ${isOpen ? 'rotate-180' : ''}`} 
              />
            </div>
          )}
        </button>
      </div>

      {/* 下拉菜单 - 使用 Portal 渲染到 body */}
      {isOpen && typeof document !== 'undefined' && createPortal(
        <div
          ref={dropdownRef}
          className="fixed z-[9999]"
          style={{
            ...menuDirection === 'down'
              ? { top: `${buttonPosition.top + 8}px`, right: `${buttonPosition.right}px` }
              : { bottom: `${window.innerHeight - buttonPosition.bottom + 8}px`, right: `${buttonPosition.right}px` },
          }}
        >
          <div className="w-64 bg-white rounded-xl shadow-lg border border-warm-wood/10 overflow-hidden">
          {/* 用户信息卡片 */}
          <div className="p-4 bg-gradient-to-br from-warm-wood/5 to-morning-orange/5 border-b border-warm-wood/10">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full overflow-hidden bg-morning-orange/10 flex items-center justify-center shrink-0">
                {user.avatar ? (
                  <img
                    src={user.avatar}
                    alt={user.nickname}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-morning-orange font-bold text-lg">
                    {user.nickname?.charAt(0) || 'U'}
                  </span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-warm-wood truncate">{user.nickname}</p>
                {user.real_name && (
                  <p className="text-sm text-warm-wood/60 truncate">{user.real_name}</p>
                )}
                {user.email && (
                  <p className="text-xs text-warm-wood/40 truncate">{user.email}</p>
                )}
              </div>
            </div>
            
            {/* 组织信息 */}
            {showOrg && (user.school_name || user.organization_name) && (
              <div className="mt-3 pt-3 border-t border-warm-wood/10 space-y-1">
                {user.school_name && (
                  <div className="flex items-center gap-2 text-xs text-warm-wood/60">
                    <School className="w-3 h-3" />
                    <span className="truncate">{user.school_name}</span>
                  </div>
                )}
                {user.organization_name && (
                  <div className="flex items-center gap-2 text-xs text-warm-wood/60">
                    <Building className="w-3 h-3" />
                    <span className="truncate">{user.organization_name}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 菜单项 */}
          <div className="p-2">
            <button
              onClick={handleProfile}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-warm-wood/70 hover:bg-warm-wood/5 hover:text-warm-wood transition-colors"
            >
              <User className="w-4 h-4" />
              <span className="text-sm">个人中心</span>
            </button>

            {settingsPath && (
              <button
                onClick={handleSettings}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-warm-wood/70 hover:bg-warm-wood/5 hover:text-warm-wood transition-colors"
              >
                <Settings className="w-4 h-4" />
                <span className="text-sm">设置</span>
              </button>
            )}

            <div className="my-2 border-t border-warm-wood/10" />

            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-coral-red/70 hover:bg-coral-red/5 hover:text-coral-red transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span className="text-sm">退出登录</span>
            </button>
          </div>
        </div>
      </div>,
      document.body
      )}
    </>
  );
}
