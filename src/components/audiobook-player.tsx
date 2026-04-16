'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Settings,
  ChevronUp,
  ChevronDown,
  X,
  Loader2,
  BookOpen,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { toast } from 'sonner';

interface TextSegment {
  id: string;
  text: string;
  audio?: string; // base64 encoded audio
  format?: string;
}

interface AudiobookPlayerProps {
  // 内容
  title?: string;
  segments: TextSegment[];
  // 播放控制
  autoPlay?: boolean;
  onClose?: () => void;
  // 播放结束回调
  onEnd?: () => void;
  // 切换段落回调（用于同步阅读高亮）
  onSegmentChange?: (index: number) => void;
}

// 默认声音配置
const DEFAULT_VOICE = 'zh_female_xiaohe_uranus_bigtts'; // 小何 - 女声通用
const CHILDREN_VOICE = 'zh_female_xueayi_saturn_bigtts'; // 雪爱 - 儿童有声书

// 语速选项
const SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5, 2.0];

// 将文本分段（每段最多 1500 字）
function splitTextIntoSegments(text: string, maxLength = 1500): string[] {
  if (text.length <= maxLength) return [text];

  const segments: string[] = [];
  // 按段落分割
  const paragraphs = text.split(/\n\n+/);

  let currentSegment = '';
  for (const para of paragraphs) {
    if (currentSegment.length + para.length + 2 <= maxLength) {
      currentSegment += (currentSegment ? '\n\n' : '') + para;
    } else {
      if (currentSegment) segments.push(currentSegment);
      // 如果单段太长，按句子分割
      if (para.length > maxLength) {
        const sentences = para.match(/[^。！？.!?]+[。！？.!?]+/g) || [para];
        currentSegment = '';
        for (const sentence of sentences) {
          if (currentSegment.length + sentence.length <= maxLength) {
            currentSegment += sentence;
          } else {
            if (currentSegment) segments.push(currentSegment);
            currentSegment = sentence;
          }
        }
      } else {
        currentSegment = para;
      }
    }
  }
  if (currentSegment) segments.push(currentSegment);

  return segments;
}

/**
 * 将 Markdown 转换为适合朗读的纯文本
 * - 去掉格式标记（# ** * 等）
 * - 去掉代码块
 * - 保留链接文字
 * - 处理列表为自然语言
 * - 处理信息框语法
 * - 简化 LaTeX 公式为自然语言
 */
function markdownToPlainText(markdown: string): string {
  if (!markdown) return '';

  let text = markdown;

  // 1. 去掉代码块（```...```）
  text = text.replace(/```[\s\S]*?```/g, '');

  // 2. 去掉行内代码（`code`）
  text = text.replace(/`([^`]+)`/g, '$1');

  // 3. 去掉图片 ![alt](url)
  text = text.replace(/!\[([^\]]*)\]\([^)]+\)/g, '');

  // 4. 保留链接文字，去掉链接语法 [text](url)
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

  // 5. 去掉标题标记（# ## ### 等）
  text = text.replace(/^#{1,6}\s+/gm, '');

  // 6. 去掉粗体和斜体标记
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
  text = text.replace(/\*([^*]+)\*/g, '$1');
  text = text.replace(/__([^_]+)__/g, '$1');
  text = text.replace(/_([^_]+)_/g, '$1');

  // 7. 去掉删除线
  text = text.replace(/~~([^~]+)~~/g, '$1');

  // 8. 去掉水平线
  text = text.replace(/^[-*_]{3,}\s*$/gm, '');

  // 9. 处理信息框语法 ::: type ... :::
  text = text.replace(/:::\s*(tip|warning|info|note|important|example|quiz|analysis|answer)\s*\n([\s\S]*?)\n:::/g, (_, type, content) => {
    const typeNames: Record<string, string> = {
      tip: '提示',
      warning: '警告',
      info: '信息',
      note: '笔记',
      important: '重要',
      example: '示例',
      quiz: '测验',
      analysis: '分析',
      answer: '答案',
    };
    return `${typeNames[type] || ''}：${content.trim()}`;
  });

  // 10. 处理字幕条语法 ;; text ;;
  text = text.replace(/;;\s*(.+?)\s*;;/g, '$1');

  // 11. 处理习题标记 :::exercise{id="xxx"}:::
  text = text.replace(/:::\s*exercise\s*\{id="[^"]+"\}\s*\n*:::/g, '');

  // 12. 处理无序列表（- 或 * 开头）
  text = text.replace(/^[-*]\s+/gm, '');

  // 13. 处理有序列表（1. 2. 等开头）- 保留数字
  text = text.replace(/^(\d+)\.\s+/gm, '$1、');

  // 14. 去掉引用标记
  text = text.replace(/^>\s+/gm, '');

  // 15. 去掉 HTML 标签
  text = text.replace(/<[^>]+>/g, '');

  // 16. 去掉转义字符
  text = text.replace(/\\([\\`*_{}[\]()#+\-.!])/g, '$1');

  // 17. 简化 LaTeX 公式为更易读的形式
  // 行内公式 $...$
  text = text.replace(/\$\$([^$]+)\$\$/g, '\n公式：$1\n');
  text = text.replace(/\$([^$]+)\$/g, '（$1）');

  // 18. 简化常见数学符号
  text = text
    .replace(/\\sqrt\{([^}]+)\}/g, '根号$1')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1分之$2')
    .replace(/\^2/g, '的平方')
    .replace(/\^3/g, '的立方')
    .replace(/\^(\d+)/g, '的$1次方')
    .replace(/\\times/g, '乘以')
    .replace(/\\div/g, '除以')
    .replace(/\\pm/g, '正负')
    .replace(/\\neq/g, '不等于')
    .replace(/\\leq/g, '小于等于')
    .replace(/\\geq/g, '大于等于')
    .replace(/\\approx/g, '约等于')
    .replace(/\\infty/g, '无穷大')
    .replace(/\\sum/g, '求和')
    .replace(/\\int/g, '积分')
    .replace(/\\pi/g, '派')
    .replace(/\\alpha/g, '阿尔法')
    .replace(/\\beta/g, '贝塔')
    .replace(/\\theta/g, '西塔')
    .replace(/\\Delta/g, '德尔塔')
    .replace(/\\angle/g, '角')
    .replace(/\\triangle/g, '三角形')
    .replace(/\\circ/g, '度')
    .replace(/\\cdot/g, '点乘')
    .replace(/\\ldots/g, '省略号')
    .replace(/[{}]/g, '');

  // 19. 清理多余空行（超过 2 个连续空行变成 2 个）
  text = text.replace(/\n{3,}/g, '\n\n');

  // 20. 清理行首行尾空白
  text = text.split('\n').map(line => line.trim()).join('\n').trim();

  return text;
}

// 浏览器原生 TTS（零延迟）
function useBrowserTTS() {
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const speak = useCallback((text: string, rate: number, onEnd: () => void) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      return false;
    }

    // 停止当前播放
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = rate;
    utterance.lang = 'zh-CN';

    // 尝试找中文声音
    const voices = window.speechSynthesis.getVoices();
    const zhVoice = voices.find(v => v.lang.includes('zh'));
    if (zhVoice) {
      utterance.voice = zhVoice;
    }

    utterance.onend = onEnd;
    utterance.onerror = (e) => {
      console.error('Browser TTS error:', e);
      onEnd();
    };

    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
    return true;
  }, []);

  const stop = useCallback(() => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }, []);

  return { speak, stop };
}

export function AudiobookPlayer({
  title = '听书',
  segments: initialSegments,
  autoPlay = false,
  onClose,
  onEnd,
  onSegmentChange,
}: AudiobookPlayerProps) {
  // 状态
  const [segments, setSegments] = useState<TextSegment[]>(initialSegments);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [speed, setSpeed] = useState(1.0);
  const [volume, setVolume] = useState(1.0);
  const [isMuted, setIsMuted] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [voiceType, setVoiceType] = useState<'female' | 'children' | 'male'>('female');

  // 播放模式：quick=浏览器原生（快），quality=服务端TTS（高质量）
  const [playMode, setPlayMode] = useState<'quick' | 'quality'>('quick');

  // 浏览器原生 TTS
  const browserTTS = useBrowserTTS();

  // 音频引用
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  // 清理音频 URL
  useEffect(() => {
    return () => {
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
    };
  }, []);

  // 生成当前段落的音频
  const generateAudio = useCallback(async (segment: TextSegment): Promise<string | null> => {
    try {
      const voice = voiceType === 'children' ? CHILDREN_VOICE : DEFAULT_VOICE;

      const response = await fetch('/api/audiobook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: segment.text,
          voice,
          speed,
        }),
      });

      if (!response.ok) {
        throw new Error('音频生成失败');
      }

      const data = await response.json();
      if (!data.success || !data.data?.audio) {
        throw new Error(data.error || '音频生成失败');
      }

      // 将 base64 转换为 Blob URL
      const audioData = Uint8Array.from(atob(data.data.audio), (c) => c.charCodeAt(0));
      const blob = new Blob([audioData], { type: `audio/${data.data.format || 'mp3'}` });

      // 清理旧的 URL
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }

      const audioUrl = URL.createObjectURL(blob);
      audioUrlRef.current = audioUrl;

      // 缓存音频
      setSegments((prev) =>
        prev.map((s) =>
          s.id === segment.id ? { ...s, audio: data.data.audio, format: data.data.format } : s
        )
      );

      return audioUrl;
    } catch (error) {
      console.error('生成音频失败:', error);
      toast.error('音频生成失败，请重试');
      return null;
    }
  }, [speed, voiceType]);

  // 播放当前段落
  const playSegment = useCallback(async () => {
    const segment = segments[currentIndex];
    if (!segment) return;

    // 快速模式：使用浏览器原生 TTS
    if (playMode === 'quick') {
      setIsPlaying(true);
      setIsLoading(false);

      browserTTS.speak(segment.text, speed, () => {
        // 当前段落播放完毕，播放下一段
        if (currentIndex < segments.length - 1) {
          setCurrentIndex((prev) => prev + 1);
        } else {
          setIsPlaying(false);
          onEnd?.();
        }
      });

      onSegmentChange?.(currentIndex);
      return;
    }

    // 高质量模式：使用服务端 TTS
    setIsLoading(true);

    try {
      let audioUrl: string | null = null;

      // 检查是否已有缓存的音频
      if (segment.audio) {
        const audioData = Uint8Array.from(atob(segment.audio), (c) => c.charCodeAt(0));
        const blob = new Blob([audioData], { type: `audio/${segment.format || 'mp3'}` });

        if (audioUrlRef.current) {
          URL.revokeObjectURL(audioUrlRef.current);
        }

        audioUrl = URL.createObjectURL(blob);
        audioUrlRef.current = audioUrl;
      } else {
        // 生成音频
        audioUrl = await generateAudio(segment);
      }

      if (!audioUrl) {
        setIsLoading(false);
        // 降级到浏览器 TTS
        setPlayMode('quick');
        toast.info('高质量音频生成失败，已切换到快速模式');
        return;
      }

      // 创建或更新音频元素
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }

      audioRef.current.src = audioUrl;
      audioRef.current.volume = isMuted ? 0 : volume;
      audioRef.current.playbackRate = 1.0; // 速度已经通过 API 控制

      await audioRef.current.play();
      setIsPlaying(true);
      setIsLoading(false);

      // 通知段落切换
      onSegmentChange?.(currentIndex);
    } catch (error) {
      console.error('播放失败:', error);
      setIsPlaying(false);
      setIsLoading(false);
      // 降级到浏览器 TTS
      setPlayMode('quick');
      toast.info('音频播放失败，已切换到快速模式');
    }
  }, [segments, currentIndex, generateAudio, volume, isMuted, onSegmentChange, playMode, browserTTS, speed, onEnd]);

  // 暂停播放
  const pause = useCallback(() => {
    // 停止浏览器 TTS
    if (playMode === 'quick') {
      browserTTS.stop();
    }
    // 停止音频元素
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
  }, [playMode, browserTTS]);

  // 继续播放
  const resume = useCallback(() => {
    playSegment();
  }, [playSegment]);

  // 停止播放
  const stop = useCallback(() => {
    // 停止浏览器 TTS
    if (playMode === 'quick') {
      browserTTS.stop();
    }
    // 停止音频元素
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentIndex(0);
  }, [playMode, browserTTS]);

  // 上一段
  const prevSegment = useCallback(() => {
    // 先停止当前播放
    if (playMode === 'quick') {
      browserTTS.stop();
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }

    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  }, [currentIndex, playMode, browserTTS]);

  // 下一段
  const nextSegment = useCallback(() => {
    // 先停止当前播放
    if (playMode === 'quick') {
      browserTTS.stop();
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }

    if (currentIndex < segments.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    }
  }, [currentIndex, segments.length, playMode, browserTTS]);

  // 音频结束事件（仅用于高质量模式）
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleEnded = () => {
      // 自动播放下一段
      if (currentIndex < segments.length - 1) {
        setCurrentIndex((prev) => prev + 1);
      } else {
        setIsPlaying(false);
        onEnd?.();
      }
    };

    audio.addEventListener('ended', handleEnded);
    return () => audio.removeEventListener('ended', handleEnded);
  }, [currentIndex, segments.length, onEnd]);

  // 段落变化时自动播放
  useEffect(() => {
    if (isPlaying && segments[currentIndex]) {
      playSegment();
    }
  }, [currentIndex]);

  // 音量变化
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  // 当前段落文本（截取显示）
  const currentText = segments[currentIndex]?.text || '';
  const displayText = currentText.length > 80 ? currentText.slice(0, 80) + '...' : currentText;

  // 进度百分比
  const progress = segments.length > 0 ? ((currentIndex + 1) / segments.length) * 100 : 0;

  return (
    <motion.div
      initial={{ y: 100, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 100, opacity: 0 }}
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50"
    >
      <div
        className={cn(
          'bg-card border border-border rounded-2xl shadow-2xl transition-all duration-300',
          'backdrop-blur-xl',
          isExpanded ? 'w-[480px]' : 'w-[400px]'
        )}
      >
        {/* 最小化状态 */}
        {!isExpanded && (
          <div className="flex items-center gap-3 p-3">
            {/* 标题 */}
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <BookOpen className="w-4 h-4 text-primary shrink-0" />
              <span className="text-sm font-medium truncate">{title}</span>
              {/* 模式指示器 */}
              {playMode === 'quick' && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 flex items-center gap-0.5">
                  <Zap className="w-2.5 h-2.5" />
                  快速
                </span>
              )}
            </div>

            {/* 进度 */}
            <div className="text-xs text-muted-foreground">
              {currentIndex + 1}/{segments.length}
            </div>

            {/* 播放控制 */}
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={prevSegment}
                disabled={currentIndex === 0}
              >
                <SkipBack className="w-4 h-4" />
              </Button>

              <Button
                variant="default"
                size="icon"
                className="h-9 w-9"
                onClick={isPlaying ? pause : resume}
                disabled={isLoading}
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4 ml-0.5" />
                )}
              </Button>

              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={nextSegment}
                disabled={currentIndex === segments.length - 1}
              >
                <SkipForward className="w-4 h-4" />
              </Button>
            </div>

            {/* 展开/关闭 */}
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setIsExpanded(true)}
              >
                <ChevronUp className="w-4 h-4" />
              </Button>
              {onClose && (
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose}>
                  <X className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>
        )}

        {/* 展开状态 */}
        {isExpanded && (
          <div className="p-4">
            {/* 标题栏 */}
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-primary" />
                <span className="font-medium">{title}</span>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setIsExpanded(false)}
                >
                  <ChevronDown className="w-4 h-4" />
                </Button>
                {onClose && (
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose}>
                    <X className="w-4 h-4" />
                  </Button>
                )}
              </div>
            </div>

            {/* 当前段落文本 */}
            <div className="bg-muted/50 rounded-lg p-3 mb-3 max-h-24 overflow-y-auto">
              <p className="text-sm text-muted-foreground leading-relaxed">{displayText}</p>
            </div>

            {/* 进度条 */}
            <div className="mb-3">
              <div className="flex justify-between text-xs text-muted-foreground mb-1">
                <span>段落 {currentIndex + 1} / {segments.length}</span>
                <span>{Math.round(progress)}%</span>
              </div>
              <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-primary"
                  style={{ width: `${progress}%` }}
                  transition={{ duration: 0.3 }}
                />
              </div>
            </div>

            {/* 播放控制 */}
            <div className="flex items-center justify-center gap-2 mb-3">
              <Button
                variant="ghost"
                size="icon"
                onClick={prevSegment}
                disabled={currentIndex === 0}
              >
                <SkipBack className="w-5 h-5" />
              </Button>

              <Button
                variant="default"
                size="icon"
                className="h-12 w-12"
                onClick={isPlaying ? pause : resume}
                disabled={isLoading}
              >
                {isLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-5 h-5" />
                ) : (
                  <Play className="w-5 h-5 ml-0.5" />
                )}
              </Button>

              <Button
                variant="ghost"
                size="icon"
                onClick={nextSegment}
                disabled={currentIndex === segments.length - 1}
              >
                <SkipForward className="w-5 h-5" />
              </Button>

              <Button variant="ghost" size="icon" onClick={stop}>
                <Square className="w-5 h-5" />
              </Button>
            </div>

            {/* 设置面板 */}
            <AnimatePresence>
              {showSettings && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="border-t border-border pt-3 space-y-3">
                    {/* 语速 */}
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">语速</label>
                      <div className="flex gap-1">
                        {SPEED_OPTIONS.map((s) => (
                          <Button
                            key={s}
                            variant={speed === s ? 'default' : 'outline'}
                            size="sm"
                            className="flex-1 h-7 text-xs"
                            onClick={() => setSpeed(s)}
                          >
                            {s}x
                          </Button>
                        ))}
                      </div>
                    </div>

                    {/* 音量 */}
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">音量</label>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => setIsMuted(!isMuted)}
                        >
                          {isMuted ? (
                            <VolumeX className="w-4 h-4" />
                          ) : (
                            <Volume2 className="w-4 h-4" />
                          )}
                        </Button>
                        <Slider
                          value={[isMuted ? 0 : volume * 100]}
                          onValueChange={([v]) => {
                            setVolume(v / 100);
                            if (v > 0) setIsMuted(false);
                          }}
                          max={100}
                          step={1}
                          className="flex-1"
                        />
                      </div>
                    </div>

                    {/* 声音类型 */}
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">声音</label>
                      <div className="flex gap-1">
                        <Button
                          variant={voiceType === 'female' ? 'default' : 'outline'}
                          size="sm"
                          className="flex-1 h-7 text-xs"
                          onClick={() => setVoiceType('female')}
                        >
                          女声
                        </Button>
                        <Button
                          variant={voiceType === 'male' ? 'default' : 'outline'}
                          size="sm"
                          className="flex-1 h-7 text-xs"
                          onClick={() => setVoiceType('male')}
                        >
                          男声
                        </Button>
                        <Button
                          variant={voiceType === 'children' ? 'default' : 'outline'}
                          size="sm"
                          className="flex-1 h-7 text-xs"
                          onClick={() => setVoiceType('children')}
                        >
                          童声
                        </Button>
                      </div>
                    </div>

                    {/* 播放模式 */}
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">播放模式</label>
                      <div className="flex gap-1">
                        <Button
                          variant={playMode === 'quick' ? 'default' : 'outline'}
                          size="sm"
                          className="flex-1 h-7 text-xs gap-1"
                          onClick={() => {
                            setPlayMode('quick');
                            // 停止当前播放
                            browserTTS.stop();
                            if (audioRef.current) audioRef.current.pause();
                            setIsPlaying(false);
                          }}
                        >
                          <Zap className="w-3 h-3" />
                          快速
                        </Button>
                        <Button
                          variant={playMode === 'quality' ? 'default' : 'outline'}
                          size="sm"
                          className="flex-1 h-7 text-xs"
                          onClick={() => {
                            setPlayMode('quality');
                            // 停止当前播放
                            browserTTS.stop();
                            if (audioRef.current) audioRef.current.pause();
                            setIsPlaying(false);
                            toast.info('高质量模式需要等待几秒生成音频');
                          }}
                        >
                          高质量
                        </Button>
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-1">
                        {playMode === 'quick'
                          ? '快速模式：零延迟，使用浏览器语音'
                          : '高质量模式：AI 语音，需等待生成'}
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 设置按钮 */}
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => setShowSettings(!showSettings)}
            >
              <Settings className="w-4 h-4 mr-2" />
              {showSettings ? '收起设置' : '播放设置'}
            </Button>
          </div>
        )}
      </div>
    </motion.div>
  );
}

// 工具函数：从 Markdown 创建段落（自动转换为纯文本）
export function createSegmentsFromText(markdown: string): TextSegment[] {
  // 先转换为纯文本，去掉 markdown 格式
  const plainText = markdownToPlainText(markdown);
  // 再分段
  const splitTexts = splitTextIntoSegments(plainText);
  return splitTexts.map((text, index) => ({
    id: `segment-${index}`,
    text,
  }));
}
