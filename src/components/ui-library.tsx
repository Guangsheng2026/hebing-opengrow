/**
 * 统一UI组件库 - 书房晨光设计系统
 * 
 * 设计理念：清晨阳光透过米白色纱帘洒进书房，木质书架散发着温润光泽
 * 配色：暖木色、奶油白、晨光橙、薄荷绿书签
 */

import { cn } from '@/lib/utils';
import { forwardRef, ButtonHTMLAttributes, HTMLAttributes } from 'react';

// ==================== 按钮组件 ====================

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

/**
 * 统一按钮组件
 * 
 * variant:
 * - primary: 主要按钮，晨光橙渐变
 * - secondary: 次要按钮，暖木色
 * - outline: 边框按钮，奶油白底
 * - ghost: 幽灵按钮，无背景
 * - danger: 危险按钮，珊瑚红
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', children, ...props }, ref) => {
    const baseStyles = 'inline-flex items-center justify-center gap-2 font-bold rounded-full transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed';
    
    const variants = {
      primary: 'bg-gradient-to-r from-morning-orange to-morning-orange/80 text-white hover:shadow-lg hover:shadow-morning-orange/25 hover:from-morning-orange/90 hover:to-morning-orange/70 active:scale-95',
      secondary: 'bg-warm-wood text-white hover:bg-warm-wood/90 hover:shadow-md active:scale-95',
      outline: 'bg-cream-white border-2 border-warm-wood/30 text-warm-wood hover:bg-warm-wood/5 hover:border-warm-wood/50 active:scale-95',
      ghost: 'text-warm-wood hover:bg-warm-wood/10 active:scale-95',
      danger: 'bg-coral-red text-white hover:bg-coral-red/90 hover:shadow-md active:scale-95',
    };
    
    const sizes = {
      sm: 'px-3 py-1.5 text-xs',
      md: 'px-5 py-2.5 text-sm',
      lg: 'px-7 py-3.5 text-base',
    };
    
    return (
      <button
        ref={ref}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      >
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';

// ==================== 标签组件 ====================

interface TagProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'success' | 'warning' | 'error' | 'info';
  size?: 'sm' | 'md';
}

/**
 * 统一标签组件
 * 
 * variant:
 * - default: 默认，暖木色
 * - success: 成功，薄荷绿
 * - warning: 警告，晨光橙
 * - error: 错误，珊瑚红
 * - info: 信息，天蓝
 */
export const Tag = forwardRef<HTMLSpanElement, TagProps>(
  ({ className, variant = 'default', size = 'sm', children, ...props }, ref) => {
    const baseStyles = 'inline-flex items-center font-bold rounded-full transition-colors';
    
    const variants = {
      default: 'bg-warm-wood/15 text-warm-wood border border-warm-wood/20',
      success: 'bg-mint-green/15 text-mint-green border border-mint-green/20',
      warning: 'bg-morning-orange/15 text-morning-orange border border-morning-orange/20',
      error: 'bg-coral-red/15 text-coral-red border border-coral-red/20',
      info: 'bg-sky-blue/15 text-sky-blue border border-sky-blue/20',
    };
    
    const sizes = {
      sm: 'px-2 py-0.5 text-[10px] uppercase tracking-wider',
      md: 'px-3 py-1 text-xs',
    };
    
    return (
      <span
        ref={ref}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      >
        {children}
      </span>
    );
  }
);
Tag.displayName = 'Tag';

// ==================== 卡片组件 ====================

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'interactive';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

/**
 * 统一卡片组件
 * 
 * variant:
 * - default: 默认卡片，奶油白背景
 * - elevated: 浮起效果，有阴影
 * - interactive: 可交互，悬停有动效
 */
export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ className, variant = 'default', padding = 'md', children, ...props }, ref) => {
    const baseStyles = 'rounded-2xl bg-cream-white border border-warm-wood/10 transition-all duration-200';
    
    const variants = {
      default: '',
      elevated: 'shadow-lg shadow-warm-wood/5',
      interactive: 'cursor-pointer hover:shadow-xl hover:shadow-warm-wood/10 hover:border-warm-wood/20 hover:-translate-y-1 active:translate-y-0',
    };
    
    const paddings = {
      none: '',
      sm: 'p-3',
      md: 'p-5',
      lg: 'p-7',
    };
    
    return (
      <div
        ref={ref}
        className={cn(baseStyles, variants[variant], paddings[padding], className)}
        {...props}
      >
        {children}
      </div>
    );
  }
);
Card.displayName = 'Card';

// ==================== 输入框组件 ====================

interface InputProps extends HTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

/**
 * 统一输入框组件
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, ...props }, ref) => {
    return (
      <div className="space-y-1.5">
        {label && (
          <label className="block text-sm font-medium text-warm-wood">
            {label}
          </label>
        )}
        <input
          ref={ref}
          className={cn(
            'w-full px-4 py-2.5 bg-cream-white border-2 border-warm-wood/20 rounded-xl',
            'text-warm-wood placeholder:text-warm-wood/40',
            'focus:outline-none focus:border-morning-orange focus:ring-2 focus:ring-morning-orange/20',
            'transition-all duration-200',
            error && 'border-coral-red focus:border-coral-red focus:ring-coral-red/20',
            className
          )}
          {...props}
        />
        {error && (
          <p className="text-xs text-coral-red">{error}</p>
        )}
      </div>
    );
  }
);
Input.displayName = 'Input';

// ==================== 空状态组件 ====================

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

/**
 * 空状态组件
 */
export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      {icon && (
        <div className="w-20 h-20 mb-6 rounded-2xl bg-warm-wood/10 flex items-center justify-center text-warm-wood/50">
          {icon}
        </div>
      )}
      <h3 className="text-lg font-bold text-warm-wood mb-2">{title}</h3>
      {description && (
        <p className="text-sm text-warm-wood/60 mb-6 max-w-sm">{description}</p>
      )}
      {action}
    </div>
  );
}

// ==================== 页面头部组件 ====================

interface PageHeaderProps {
  title: string;
  description?: string;
  backHref?: string;
  onBack?: () => void;
  actions?: React.ReactNode;
}

/**
 * 页面头部组件
 */
export function PageHeader({ title, description, backHref, onBack, actions }: PageHeaderProps) {
  return (
    <header className="h-20 px-8 flex items-center justify-between bg-cream-white/60 backdrop-blur-md border-b border-warm-wood/10">
      <div className="flex items-center gap-4">
        {(backHref || onBack) && (
          <button
            onClick={onBack}
            className="p-2 rounded-lg text-warm-wood/40 hover:bg-warm-wood/5 hover:text-warm-wood transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
        )}
        <div>
          <h1 className="text-lg font-bold text-warm-wood">{title}</h1>
          {description && (
            <p className="text-sm text-warm-wood/50">{description}</p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex items-center gap-3">
          {actions}
        </div>
      )}
    </header>
  );
}

// ==================== 教材卡片组件 ====================

interface TextbookCardProps {
  id: string;
  title: string;
  coverUrl?: string;
  status: 'draft' | 'published';
  accessCode?: string;
  onClick?: () => void;
  onEdit?: () => void;
  onPublish?: () => void;
  onDelete?: () => void;
}

/**
 * 教材卡片组件 - 竖版书籍样式
 */
export function TextbookCard({
  title,
  coverUrl,
  status,
  accessCode,
  onClick,
  onEdit,
  onPublish,
  onDelete,
}: TextbookCardProps) {
  return (
    <div
      onClick={onClick}
      className="group bg-cream-white rounded-xl border border-warm-wood/10 overflow-hidden hover:shadow-xl hover:border-warm-wood/20 transition-all cursor-pointer"
    >
      {/* 竖版封面区域 - 3:4 比例 */}
      <div className="aspect-[3/4] bg-gradient-to-br from-warm-wood/5 to-morning-orange/5 flex items-center justify-center relative overflow-hidden">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={title}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="text-warm-wood/30">
            <svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          </div>
        )}
        
        {/* 状态标签 */}
        <div className="absolute top-2 right-2">
          <Tag variant={status === 'published' ? 'success' : 'warning'}>
            {status === 'published' ? '已发布' : '草稿'}
          </Tag>
        </div>
        
        {/* 悬停操作层 */}
        <div className="absolute inset-0 bg-warm-wood/0 group-hover:bg-warm-wood/40 transition-all flex items-center justify-center opacity-0 group-hover:opacity-100">
          <div className="flex gap-2">
            {onEdit && (
              <button
                onClick={(e) => { e.stopPropagation(); onEdit(); }}
                className="p-2 bg-cream-white/90 rounded-lg hover:bg-cream-white transition-colors"
                title="编辑"
              >
                <svg className="w-4 h-4 text-warm-wood" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
              </button>
            )}
            {status === 'draft' && onPublish && (
              <button
                onClick={(e) => { e.stopPropagation(); onPublish(); }}
                className="p-2 bg-cream-white/90 rounded-lg hover:bg-cream-white transition-colors"
                title="发布"
              >
                <svg className="w-4 h-4 text-mint-green" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              </button>
            )}
            {onDelete && (
              <button
                onClick={(e) => { e.stopPropagation(); onDelete(); }}
                className="p-2 bg-cream-white/90 rounded-lg hover:bg-cream-white transition-colors"
                title="删除"
              >
                <svg className="w-4 h-4 text-coral-red" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 书籍信息 */}
      <div className="p-3">
        <h3 className="font-semibold text-warm-wood text-sm line-clamp-2 leading-tight min-h-[2.5rem]">
          {title}
        </h3>
        {accessCode && (
          <div className="flex items-center gap-1 mt-2 px-2 py-1 bg-warm-wood/5 rounded">
            <span className="text-[10px] text-warm-wood/40">码</span>
            <code className="flex-1 text-[10px] font-mono font-bold text-warm-wood truncate">
              {accessCode}
            </code>
          </div>
        )}
      </div>
    </div>
  );
}

// ==================== 导出所有组件 ====================

export default {
  Button,
  Tag,
  Card,
  Input,
  EmptyState,
  PageHeader,
  TextbookCard,
};
