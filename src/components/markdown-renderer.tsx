'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { 
  Lightbulb, 
  AlertTriangle, 
  Info, 
  BookOpen, 
  Target, 
  CheckCircle,
  Star,
  Zap,
  HelpCircle,
  PenTool,
  FileQuestion,
  GraduationCap,
  ZoomIn,
  X
} from 'lucide-react';
import 'katex/dist/katex.min.css';
import { InlineExercise } from './inline-exercise';
import { motion, AnimatePresence } from 'motion/react';

interface MarkdownRendererProps {
  content: string;
  className?: string;
  /** 是否为教师预览模式（显示答案和解析） */
  isTeacherPreview?: boolean;
  /** 章节配图 */
  images?: string[];
}

// 信息框类型
type InfoBoxType = 'tip' | 'warning' | 'info' | 'note' | 'important' | 'example' | 'quiz' | 'analysis' | 'answer';

// 内容片段类型
interface ContentSegment {
  type: 'markdown' | 'exercise';
  content: string;
  exerciseId?: string;
}

// 解析内容，分割出习题标记
function parseContentSegments(content: string): ContentSegment[] {
  const segments: ContentSegment[] = [];
  
  // 匹配习题标记 :::exercise{id="xxx"}
  const exerciseRegex = /:::\s*exercise\s*\{id="([^"]+)"\}\s*\n*:::/g;
  
  let lastIndex = 0;
  let match;
  
  while ((match = exerciseRegex.exec(content)) !== null) {
    // 添加习题前的内容
    if (match.index > lastIndex) {
      const beforeContent = content.slice(lastIndex, match.index);
      if (beforeContent.trim()) {
        segments.push({ type: 'markdown', content: beforeContent });
      }
    }
    
    // 添加习题片段
    segments.push({ 
      type: 'exercise', 
      content: match[0],
      exerciseId: match[1]
    });
    
    lastIndex = match.index + match[0].length;
  }
  
  // 添加最后的内容
  if (lastIndex < content.length) {
    const afterContent = content.slice(lastIndex);
    if (afterContent.trim()) {
      segments.push({ type: 'markdown', content: afterContent });
    }
  }
  
  return segments.length > 0 ? segments : [{ type: 'markdown', content }];
}

// 解析特殊语法（信息框、字幕条等）
function parseSpecialBlocks(content: string) {
  // 匹配 ::: type 格式的信息框
  const infoBoxRegex = /:::\s*(tip|warning|info|note|important|example|quiz|analysis|answer)\s*\n([\s\S]*?)\n:::/g;
  
  // 匹配 ;; 字幕条语法
  const subtitleRegex = /;;\s*(.+?)\s*;;/g;
  
  // 匹配例题格式 #### 例X 或 ### 例X
  const exampleRegex = /^(#{3,4}\s*例\s*\d+[^\n]*)\n([\s\S]*?)(?=\n#{3,4}\s*例\s*\d+|\n###\s*(?!例)|\n##\s|$)/gm;
  
  let processedContent = content;
  
  // 替换例题为特殊格式
  processedContent = processedContent.replace(exampleRegex, (match, title, body) => {
    // 提取题干和选项
    const lines = body.trim().split('\n');
    let questionLines: string[] = [];
    let options: string[] = [];
    let analysisContent = '';
    let answerContent = '';
    
    let currentSection = 'question';
    for (const line of lines) {
      const trimmedLine = line.trim();
      
      // 检测是否是选项行 (A. B. C. D. 开头)
      if (/^[A-F]\./.test(trimmedLine)) {
        currentSection = 'options';
      }
      
      // 检测分析部分
      if (trimmedLine.startsWith('**分析**') || trimmedLine.startsWith('**解析**')) {
        currentSection = 'analysis';
        analysisContent = trimmedLine.replace(/^\*\*(分析|解析)\*\*[：:]\s*/, '');
        continue;
      }
      
      // 检测答案部分
      if (trimmedLine.startsWith('**解答**') || trimmedLine.startsWith('**答案**')) {
        currentSection = 'answer';
        answerContent = trimmedLine.replace(/^\*\*(解答|答案)\*\*[：:]\s*/, '');
        continue;
      }
      
      if (currentSection === 'question') {
        questionLines.push(trimmedLine);
      } else if (currentSection === 'options') {
        options.push(trimmedLine);
      } else if (currentSection === 'analysis') {
        analysisContent += (analysisContent ? ' ' : '') + trimmedLine;
      } else if (currentSection === 'answer') {
        answerContent += (answerContent ? ' ' : '') + trimmedLine;
      }
    }
    
    // 构建格式化输出
    let formatted = `<div class="example-block">\n`;
    formatted += `<div class="example-header">${title}</div>\n`;
    formatted += `<div class="example-question">\n${questionLines.join('\n')}\n</div>\n`;
    
    if (options.length > 0) {
      formatted += `<div class="example-options">\n`;
      for (const opt of options) {
        formatted += `<div class="option-item">${opt}</div>\n`;
      }
      formatted += `</div>\n`;
    }
    
    if (analysisContent) {
      formatted += `<div class="example-analysis">\n`;
      formatted += `<div class="analysis-title">解析</div>\n`;
      formatted += `${analysisContent}\n`;
      formatted += `</div>\n`;
    }
    
    if (answerContent) {
      formatted += `<div class="example-answer">\n`;
      formatted += `<div class="answer-title">答案</div>\n`;
      formatted += `${answerContent}\n`;
      formatted += `</div>\n`;
    }
    
    formatted += `</div>\n`;
    return formatted;
  });
  
  // 替换信息框语法为自定义标签
  processedContent = processedContent.replace(infoBoxRegex, (match, type, content) => {
    return `<info-box type="${type}">${content.trim()}</info-box>`;
  });
  
  // 替换字幕条语法
  processedContent = processedContent.replace(subtitleRegex, (match, text) => {
    return `<subtitle-bar>${text.trim()}</subtitle-bar>`;
  });
  
  return processedContent;
}

// 信息框配置
const infoBoxConfig: Record<InfoBoxType, {
  icon: React.ReactNode;
  title: string;
  bgColor: string;
  borderColor: string;
  iconColor: string;
  titleColor: string;
}> = {
  tip: {
    icon: <Lightbulb className="w-5 h-5" />,
    title: '提示',
    bgColor: 'bg-amber-50',
    borderColor: 'border-amber-400',
    iconColor: 'text-amber-500',
    titleColor: 'text-amber-700',
  },
  warning: {
    icon: <AlertTriangle className="w-5 h-5" />,
    title: '注意',
    bgColor: 'bg-orange-50',
    borderColor: 'border-orange-400',
    iconColor: 'text-orange-500',
    titleColor: 'text-orange-700',
  },
  info: {
    icon: <Info className="w-5 h-5" />,
    title: '信息',
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-400',
    iconColor: 'text-blue-500',
    titleColor: 'text-blue-700',
  },
  note: {
    icon: <BookOpen className="w-5 h-5" />,
    title: '笔记',
    bgColor: 'bg-gray-50',
    borderColor: 'border-gray-400',
    iconColor: 'text-gray-500',
    titleColor: 'text-gray-700',
  },
  important: {
    icon: <Star className="w-5 h-5" />,
    title: '重点',
    bgColor: 'bg-purple-50',
    borderColor: 'border-purple-400',
    iconColor: 'text-purple-500',
    titleColor: 'text-purple-700',
  },
  example: {
    icon: <Zap className="w-5 h-5" />,
    title: '示例',
    bgColor: 'bg-green-50',
    borderColor: 'border-green-400',
    iconColor: 'text-green-500',
    titleColor: 'text-green-700',
  },
  quiz: {
    icon: <HelpCircle className="w-5 h-5" />,
    title: '思考题',
    bgColor: 'bg-indigo-50',
    borderColor: 'border-indigo-400',
    iconColor: 'text-indigo-500',
    titleColor: 'text-indigo-700',
  },
  analysis: {
    icon: <PenTool className="w-5 h-5" />,
    title: '解析',
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-400',
    iconColor: 'text-blue-500',
    titleColor: 'text-blue-700',
  },
  answer: {
    icon: <CheckCircle className="w-5 h-5" />,
    title: '答案',
    bgColor: 'bg-green-50',
    borderColor: 'border-green-400',
    iconColor: 'text-green-500',
    titleColor: 'text-green-700',
  },
};

// 信息框组件
function InfoBox({ type, children }: { type: InfoBoxType; children: string }) {
  const config = infoBoxConfig[type] || infoBoxConfig.info;
  
  return (
    <div className={`my-4 rounded-lg border-l-4 ${config.bgColor} ${config.borderColor} p-4 shadow-sm`}>
      <div className="flex items-start gap-3">
        <div className={`${config.iconColor} mt-0.5`}>{config.icon}</div>
        <div className="flex-1 min-w-0">
          <div className={`font-semibold ${config.titleColor} mb-1`}>{config.title}</div>
          <div className="text-gray-600 text-sm leading-relaxed">{children}</div>
        </div>
      </div>
    </div>
  );
}

// 字幕条组件
function SubtitleBar({ text }: { text: string }) {
  return (
    <div className="my-4 relative">
      <div className="flex items-center gap-3 py-2 px-4 bg-gradient-to-r from-indigo-500/10 via-indigo-500/5 to-transparent rounded-lg border-l-4 border-indigo-500">
        <Target className="w-4 h-4 text-indigo-500 shrink-0" />
        <span className="text-gray-700 font-medium">{text}</span>
      </div>
    </div>
  );
}

// 知识点标签
function KnowledgeTag({ text }: { text: string }) {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-100 text-indigo-700 text-xs rounded-full font-medium">
      <CheckCircle className="w-3 h-3" />
      {text}
    </span>
  );
}

// 自定义组件渲染
const components = {
  // 代码块渲染
  code({ node, inline, className, children, ...props }: any) {
    const match = /language-(\w+)/.exec(className || '');
    const language = match ? match[1] : '';
    
    if (!inline && language) {
      return (
        <div className="relative my-4 rounded-xl overflow-hidden shadow-sm border border-gray-200">
          <div className="flex items-center justify-between px-4 py-2 bg-gray-50 border-b border-gray-200">
            <span className="text-xs text-gray-500 font-medium uppercase">{language}</span>
            <div className="flex gap-1.5">
              <div className="w-3 h-3 rounded-full bg-red-400"></div>
              <div className="w-3 h-3 rounded-full bg-yellow-400"></div>
              <div className="w-3 h-3 rounded-full bg-green-400"></div>
            </div>
          </div>
          <SyntaxHighlighter
            style={oneLight}
            language={language}
            PreTag="div"
            className="!m-0 !bg-white"
            {...props}
          >
            {String(children).replace(/\n$/, '')}
          </SyntaxHighlighter>
        </div>
      );
    }
    
    return (
      <code className="px-1.5 py-0.5 bg-indigo-50 border border-indigo-100 rounded text-sm font-mono text-indigo-600" {...props}>
        {children}
      </code>
    );
  },
  
  // 标题渲染 - 带装饰元素
  h1: ({ children }: any) => (
    <h1 className="text-3xl font-bold text-gray-900 mt-8 mb-4 pb-3 border-b-2 border-indigo-500 relative">
      <span className="absolute left-0 bottom-0 w-16 h-0.5 bg-indigo-500"></span>
      {children}
    </h1>
  ),
  h2: ({ children }: any) => (
    <h2 className="text-2xl font-bold text-gray-800 mt-6 mb-3 flex items-center gap-2">
      <span className="w-1 h-6 bg-indigo-500 rounded-full"></span>
      {children}
    </h2>
  ),
  h3: ({ children }: any) => (
    <h3 className="text-xl font-semibold text-gray-700 mt-4 mb-2 pl-3 border-l-2 border-gray-300">
      {children}
    </h3>
  ),
  h4: ({ children }: any) => (
    <h4 className="text-lg font-semibold text-gray-600 mt-3 mb-2 flex items-center gap-2">
      <Star className="w-4 h-4 text-amber-400" />
      {children}
    </h4>
  ),
  
  // 段落渲染 - 检测是否包含块级元素
  p: ({ children }: any) => {
    // 递归检测是否包含块级元素（figure, div 等）
    const hasBlockElement = (node: any): boolean => {
      // 检查是否是 React 元素
      if (React.isValidElement(node)) {
        const type = node.type;
        
        // 检查是否是 figure 或 div（块级元素）
        if (type === 'figure' || type === 'div') return true;
        
        // 检查自定义组件
        if (typeof type === 'function' && type.name === 'figure') return true;
        
        // 如果是片段（Fragment），递归检查子元素
        if (type === React.Fragment) {
          const childArray = React.Children.toArray((node.props as any)?.children);
          return childArray.some((child: any) => hasBlockElement(child));
        }
        
        // 如果元素有子元素，递归检查
        const props = node.props as any;
        if (props && props.children) {
          const childArray = React.Children.toArray(props.children);
          return childArray.some((child: any) => hasBlockElement(child));
        }
      }
      
      return false;
    };
    
    // 检测所有子元素
    const childArray = React.Children.toArray(children);
    const containsBlockElement = childArray.some((child: any) => hasBlockElement(child));
    
    // 如果包含块级元素，使用 div 代替 p
    if (containsBlockElement) {
      return <div className="text-gray-700 leading-relaxed my-3 text-[15px]">{children}</div>;
    }
    
    return <p className="text-gray-700 leading-relaxed my-3 text-[15px]">{children}</p>;
  },
  
  // 列表渲染 - 带美化
  ul: ({ children }: any) => (
    <ul className="my-4 space-y-2">{children}</ul>
  ),
  ol: ({ children }: any) => (
    <ol className="my-4 space-y-2">{children}</ol>
  ),
  li: ({ children, ordered, index }: any) => (
    <li className="flex items-start gap-2 text-gray-700 leading-relaxed">
      {ordered ? (
        <span className="w-5 h-5 flex items-center justify-center bg-indigo-100 text-indigo-600 text-xs font-bold rounded-full shrink-0 mt-0.5">
          {index + 1}
        </span>
      ) : (
        <span className="w-2 h-2 bg-indigo-400 rounded-full shrink-0 mt-2"></span>
      )}
      <span>{children}</span>
    </li>
  ),
  
  // 引用块渲染 - 美化样式
  blockquote: ({ children }: any) => (
    <blockquote className="my-4 relative">
      <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-indigo-400 via-purple-400 to-pink-400 rounded-full"></div>
      <div className="bg-gradient-to-r from-gray-50 to-white pl-4 pr-4 py-3 rounded-r-lg border border-gray-100">
        <div className="text-gray-600 italic leading-relaxed">{children}</div>
      </div>
    </blockquote>
  ),
  
  // 表格渲染 - 美化样式
  table: ({ children }: any) => (
    <div className="my-4 overflow-x-auto rounded-lg border border-gray-200 shadow-sm">
      <table className="min-w-full">{children}</table>
    </div>
  ),
  thead: ({ children }: any) => (
    <thead className="bg-gradient-to-r from-gray-50 to-gray-100">{children}</thead>
  ),
  th: ({ children }: any) => (
    <th className="px-4 py-3 text-left font-semibold text-gray-700 border-b border-gray-200">{children}</th>
  ),
  td: ({ children }: any) => (
    <td className="px-4 py-2.5 border-b border-gray-100 text-gray-600">{children}</td>
  ),
  
  // 链接渲染
  a: ({ href, children }: any) => (
    <a href={href} className="text-indigo-600 hover:text-indigo-700 underline decoration-indigo-300 hover:decoration-indigo-500 transition-colors" target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ),
  
  // 分割线 - 美化样式
  hr: () => (
    <div className="my-6 flex items-center gap-2">
      <div className="flex-1 h-px bg-gradient-to-r from-transparent via-gray-300 to-transparent"></div>
      <div className="w-2 h-2 bg-gray-300 rounded-full"></div>
      <div className="flex-1 h-px bg-gradient-to-r from-transparent via-gray-300 to-transparent"></div>
    </div>
  ),
  
  // 强调
  strong: ({ children }: any) => (
    <strong className="font-bold text-gray-900 bg-amber-50 px-0.5">{children}</strong>
  ),
  em: ({ children }: any) => (
    <em className="italic text-gray-600">{children}</em>
  ),
  
  // 图片渲染 - 支持点击放大预览（使用 span 避免嵌套在 p 内的 HTML 错误）
  img: ({ src, alt }: any) => {
    const [isPreviewOpen, setIsPreviewOpen] = useState(false);
    
    return (
      <>
        <span className="block my-3 clear-both" role="figure">
          <span 
            className="relative rounded-lg overflow-hidden shadow-sm border border-gray-100 cursor-pointer group max-w-sm mx-auto block"
            onClick={() => setIsPreviewOpen(true)}
          >
            <img 
              src={src} 
              alt={alt} 
              className="w-full h-auto transition-transform duration-200 group-hover:scale-[1.02]" 
              loading="lazy"
            />
            {/* 悬浮放大提示 */}
            <span className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors flex items-center justify-center">
              <ZoomIn className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow-lg" />
            </span>
          </span>
          {alt && (
            <span className="block text-center text-xs text-gray-500 mt-1.5 italic px-2">
              {alt}
            </span>
          )}
        </span>

        {/* 全屏预览弹窗 */}
        <AnimatePresence>
          {isPreviewOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
              onClick={() => setIsPreviewOpen(false)}
            >
              <button
                onClick={() => setIsPreviewOpen(false)}
                className="absolute top-4 right-4 p-2 text-white/80 hover:text-white bg-white/10 rounded-full hover:bg-white/20 transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
              <motion.img
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                src={src}
                alt={alt}
                className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              />
              {alt && (
                <div className="absolute bottom-4 left-0 right-0 text-center">
                  <p className="text-white/80 text-sm">{alt}</p>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  },
  
  // div 元素 - 处理例题块
  div: ({ className, children }: any) => {
    // 例题块
    if (className === 'example-block') {
      return (
        <div className="my-6 bg-gradient-to-br from-emerald-50 to-teal-50 rounded-xl border border-emerald-200 overflow-hidden shadow-sm">
          {children}
        </div>
      );
    }
    // 例题标题
    if (className === 'example-header') {
      return (
        <div className="flex items-center gap-2 px-4 py-3 bg-gradient-to-r from-emerald-500 to-teal-500 text-white">
          <GraduationCap className="w-5 h-5" />
          <span className="font-bold">{children}</span>
        </div>
      );
    }
    // 例题题干
    if (className === 'example-question') {
      return (
        <div className="px-4 py-3 text-gray-800 font-medium leading-relaxed border-b border-emerald-100">
          {children}
        </div>
      );
    }
    // 例题选项
    if (className === 'example-options') {
      return (
        <div className="px-4 py-3 space-y-2 bg-white/50">
          {children}
        </div>
      );
    }
    // 选项项
    if (className === 'option-item') {
      return (
        <div className="flex items-start gap-2 p-2 rounded-lg hover:bg-emerald-50 transition-colors">
          <span className="w-6 h-6 flex items-center justify-center bg-emerald-100 text-emerald-700 text-xs font-bold rounded-full shrink-0">
            {String(children).charAt(0)}
          </span>
          <span className="text-gray-700">{String(children).substring(3)}</span>
        </div>
      );
    }
    // 解析部分
    if (className === 'example-analysis') {
      return (
        <div className="px-4 py-3 bg-blue-50 border-t border-blue-100">
          {children}
        </div>
      );
    }
    // 解析标题
    if (className === 'analysis-title') {
      return (
        <div className="flex items-center gap-1 text-blue-700 font-semibold mb-1">
          <PenTool className="w-4 h-4" />
          {children}
        </div>
      );
    }
    // 答案部分
    if (className === 'example-answer') {
      return (
        <div className="px-4 py-3 bg-green-50 border-t border-green-100">
          {children}
        </div>
      );
    }
    // 答案标题
    if (className === 'answer-title') {
      return (
        <div className="flex items-center gap-1 text-green-700 font-semibold mb-1">
          <CheckCircle className="w-4 h-4" />
          {children}
        </div>
      );
    }
    return <div className={className}>{children}</div>;
  },
};

// 单个 Markdown 片段渲染器
function MarkdownSegment({ content }: { content: string }) {
  const processedContent = useMemo(() => parseSpecialBlocks(content), [content]);
  
  return (
    <ReactMarkdown
      remarkPlugins={[remarkMath, remarkGfm]}
      rehypePlugins={[rehypeKatex]}
      components={components}
    >
      {processedContent}
    </ReactMarkdown>
  );
}

export function MarkdownRenderer({ content, className = '', isTeacherPreview = false, images = [] }: MarkdownRendererProps) {
  // 解析内容片段
  const segments = useMemo(() => parseContentSegments(content), [content]);

  return (
    <div className={`markdown-content ${className}`}>
      {/* 图片已插入到内容中，不需要单独显示 */}
      
      {segments.map((segment, index) => {
        if (segment.type === 'exercise' && segment.exerciseId) {
          return (
            <InlineExercise 
              key={`exercise-${index}`}
              exerciseId={segment.exerciseId}
              isTeacherPreview={isTeacherPreview}
            />
          );
        }
        
        return (
          <MarkdownSegment 
            key={`markdown-${index}`}
            content={segment.content}
          />
        );
      })}
    </div>
  );
}

// 流式渲染组件 - 支持实时更新
export function StreamingMarkdownRenderer({ 
  content, 
  isStreaming = false,
  className = '',
  isTeacherPreview = false,
  images = []
}: MarkdownRendererProps & { isStreaming?: boolean }) {
  return (
    <div className="relative">
      <MarkdownRenderer content={content} className={className} isTeacherPreview={isTeacherPreview} images={images} />
      {isStreaming && (
        <span className="inline-block w-2 h-5 bg-primary animate-pulse ml-1 rounded-full" />
      )}
    </div>
  );
}
