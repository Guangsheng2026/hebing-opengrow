'use client';

import { Loader2, FileText, Image as ImageIcon, FileQuestion } from 'lucide-react';
import { motion } from 'motion/react';

interface ContentPlaceholderProps {
  phase: 'content' | 'images' | 'exercises';
  message?: string;
}

export function ContentPlaceholder({ phase, message }: ContentPlaceholderProps) {
  const getPlaceholderContent = () => {
    switch (phase) {
      case 'content':
        return {
          icon: FileText,
          title: '正在生成章节内容',
          description: message || 'AI 正在精心编排知识点...',
          gradient: 'from-blue-500 to-cyan-500',
        };
      case 'images':
        return {
          icon: ImageIcon,
          title: '正在生成章节配图',
          description: message || 'AI 正在创作精美插图...',
          gradient: 'from-amber-500 to-orange-500',
        };
      case 'exercises':
        return {
          icon: FileQuestion,
          title: '正在生成本节习题',
          description: message || 'AI 正在设计精炼习题...',
          gradient: 'from-green-500 to-emerald-500',
        };
    }
  };

  const config = getPlaceholderContent();
  const Icon = config.icon;

  return (
    <div className="flex flex-col items-center justify-center h-64 space-y-6">
      {/* 动画图标 */}
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5 }}
        className={`relative`}
      >
        <div className={`absolute inset-0 bg-gradient-to-r ${config.gradient} opacity-20 blur-xl rounded-full`} />
        <div className={`relative bg-gradient-to-r ${config.gradient} p-4 rounded-2xl`}>
          <Icon className="w-8 h-8 text-white" />
        </div>
        
        {/* 旋转加载圈 */}
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
          className="absolute inset-0 border-3 border-transparent border-t-white/30 rounded-2xl"
        />
      </motion.div>

      {/* 标题和描述 */}
      <div className="text-center space-y-2">
        <motion.h3
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="text-lg font-semibold text-gray-800 dark:text-gray-200"
        >
          {config.title}
        </motion.h3>
        <motion.p
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="text-sm text-gray-500 dark:text-gray-400"
        >
          {config.description}
        </motion.p>
      </div>

      {/* 骨架屏占位 */}
      <div className="w-full max-w-md space-y-3">
        {[1, 2, 3].map((i) => (
          <motion.div
            key={i}
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: `${60 + Math.random() * 40}%`, opacity: 1 }}
            transition={{ delay: 0.4 + i * 0.1 }}
            className="h-3 bg-gradient-to-r from-gray-200 to-gray-100 dark:from-gray-700 dark:to-gray-600 rounded-full"
          />
        ))}
      </div>
    </div>
  );
}
