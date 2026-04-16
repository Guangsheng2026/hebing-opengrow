/**
 * 品牌图标组件 - 使用真实品牌图标图片
 */

interface IconProps {
  className?: string;
  size?: number;
}

// QQ 图标 - 腾讯QQ企鹅图标
export function QQIcon({ className, size = 24 }: IconProps) {
  return (
    <img 
      src="/qq-icon.png" 
      alt="QQ" 
      width={size} 
      height={size} 
      className={className}
    />
  );
}

// 飞书图标 - 字节跳动飞书
export function FeishuIcon({ className, size = 24 }: IconProps) {
  return (
    <img 
      src="/feishu-icon.png" 
      alt="飞书" 
      width={size} 
      height={size} 
      className={className}
    />
  );
}

// 钉钉图标 - 阿里钉钉
export function DingTalkIcon({ className, size = 24 }: IconProps) {
  return (
    <img 
      src="/dingtalk-icon.png" 
      alt="钉钉" 
      width={size} 
      height={size} 
      className={className}
    />
  );
}

// 组合图标 - 用于显示三个平台
export function SocialIconsGroup({ size = 24 }: { size?: number }) {
  return (
    <div className="flex -space-x-1.5">
      <div className="w-6 h-6 rounded-full bg-white dark:bg-stone-700 flex items-center justify-center border-2 border-white dark:border-stone-800 shadow-sm">
        <QQIcon size={14} />
      </div>
      <div className="w-6 h-6 rounded-full bg-white dark:bg-stone-700 flex items-center justify-center border-2 border-white dark:border-stone-800 shadow-sm">
        <FeishuIcon size={14} />
      </div>
      <div className="w-6 h-6 rounded-full bg-white dark:bg-stone-700 flex items-center justify-center border-2 border-white dark:border-stone-800 shadow-sm">
        <DingTalkIcon size={14} />
      </div>
    </div>
  );
}
