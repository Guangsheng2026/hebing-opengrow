'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BookwormCompanion } from '@/components/bookworm-companion';

interface BookwormContextType {
  textbookId?: string;
  textbookTitle?: string;
  currentChapter?: {
    id: string;
    title: string;
    content?: string;
  };
  studentId?: string;
  setContext: (ctx: Partial<Omit<BookwormContextType, 'setContext'>>) => void;
}

const BookwormContext = createContext<BookwormContextType | null>(null);

export function useBookwormContext() {
  const context = useContext(BookwormContext);
  if (!context) {
    return {
      setContext: () => {}
    } as BookwormContextType;
  }
  return context;
}

/**
 * 从 cookie 恢复用户信息
 */
function getUserFromCookie(): { id?: string; nickname?: string; roles?: string[] } | null {
  if (typeof document === 'undefined') return null;
  
  const cookies = document.cookie.split('; ');
  const userCookie = cookies.find(c => c.startsWith('user='));
  
  if (userCookie) {
    try {
      return JSON.parse(decodeURIComponent(userCookie.split('=')[1]));
    } catch {
      return null;
    }
  }
  return null;
}

export function BookwormProvider({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [userInfo, setUserInfo] = useState<{ id?: string; nickname?: string } | null>(null);
  
  const [context, setContextState] = useState<BookwormContextType>({
    studentId: undefined,
    setContext: (ctx) => {
      setContextState(prev => ({ ...prev, ...ctx }));
    }
  });

  // 组件挂载后从 cookie 获取用户信息
  useEffect(() => {
    setMounted(true);
    
    // 从 cookie 获取用户信息
    const user = getUserFromCookie();
    if (user?.id) {
      setUserInfo(user);
      setContextState(prev => ({ ...prev, studentId: user.id }));
    } else {
      // 尝试从 localStorage 获取
      const stored = localStorage.getItem('textbook_user');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (parsed?.id) {
            setUserInfo(parsed);
            setContextState(prev => ({ ...prev, studentId: parsed.id }));
          }
        } catch {
          // 解析失败
        }
      }
    }
  }, []);

  // 全局渲染书虫组件（使用 Portal 渲染到 body，始终显示）
  return (
    <BookwormContext.Provider value={context}>
      {children}
      {mounted && createPortal(
        <BookwormCompanion
          textbookId={context.textbookId}
          textbookTitle={context.textbookTitle}
          currentChapter={context.currentChapter}
          studentId={context.studentId || userInfo?.id || 'anonymous'}
        />,
        document.body
      )}
    </BookwormContext.Provider>
  );
}
