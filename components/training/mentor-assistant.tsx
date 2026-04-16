'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { 
  GraduationCap, 
  X, 
  Send, 
  Loader2, 
  HelpCircle,
  Lightbulb,
  BookOpen,
  Target,
  Volume2,
  VolumeX,
  PenLine,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { BloomLevel } from '@/lib/training/mentor-service';
import type { TrainingActionOutput, TrainingActionName } from '@/lib/training/training-actions';
import type { MainScreenContent, WhiteboardItem } from './main-screen-renderer';
import { HTMLRenderContainer } from './html-render-container';

/**
 * 导师助手组件（完整版）
 * 
 * 功能：
 * 1. 流式对话（打字机效果）
 * 2. TTS 语音播放
 * 3. 白板交互（复用 OpenMAIC）
 * 4. HTML 渲染（万能能力）
 * 5. 布鲁姆层次显示
 * 
 * v2.0 改进：
 * - HTML/白板渲染移到主屏区域，提供更大的展示空间
 * - 通过回调函数通知父组件渲染内容
 */

interface MentorMessage {
  id: string;
  role: 'student' | 'mentor';
  content: string;
  timestamp: string;
  bloomLevel?: BloomLevel;
  audioUrl?: string;
  audioPlayed?: boolean;
  actions?: TrainingActionOutput[];
}

interface MentorAssistantProps {
  scenarioId: string;
  sessionId: string;
  studentId?: string;  // 学生/教师 ID，用于个性化指导
  taskContext?: {
    title: string;
    description: string;
  };
  mentorConfig?: {
    name: string;
    style: 'socratic' | 'supportive' | 'challenging';
    avatarUrl?: string;
  };
  // ⭐ 新增：主屏渲染回调
  onMainScreenRender?: (content: MainScreenContent) => void;
  // ⭐ 新增：关闭主屏渲染回调
  onMainScreenClose?: () => void;
  className?: string;
}

export function MentorAssistant({
  scenarioId,
  sessionId,
  studentId,
  taskContext,
  mentorConfig = {
    name: '导师',
    style: 'socratic',
  },
  onMainScreenRender,
  onMainScreenClose,
  className,
}: MentorAssistantProps) {
  // 状态
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [messages, setMessages] = useState<MentorMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [currentBloomLevel, setCurrentBloomLevel] = useState<BloomLevel>('understand');
  const [showHint, setShowHint] = useState(true);
  
  // TTS 状态
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioQueueRef = useRef<Array<{ url: string; text: string }>>([]);
  
  // 白板/HTML 状态
  const [whiteboardOpen, setWhiteboardOpen] = useState(false);
  const [whiteboardContent, setWhiteboardContent] = useState<any[]>([]);
  const [htmlContent, setHtmlContent] = useState<{ html: string; css?: string; js?: string } | null>(null);
  
  // 引用
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const messageIdCounter = useRef(0);

  // 生成唯一 ID
  const generateId = () => `msg-${++messageIdCounter.current}-${Date.now()}`;

  // 打开面板时聚焦输入框
  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  // 自动滚动到底部
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // 播放下一个音频
  const playNextAudio = useCallback(() => {
    console.log('[导师TTS] playNextAudio', { 
      ttsEnabled, 
      queueLength: audioQueueRef.current.length,
    });
    
    if (!ttsEnabled || audioQueueRef.current.length === 0) {
      setIsSpeaking(false);
      return;
    }

    const { url } = audioQueueRef.current.shift()!;
    console.log('[导师TTS] 播放音频', { url: url.slice(0, 50) });
    
    if (audioRef.current) {
      audioRef.current.pause();
    }
    
    audioRef.current = new Audio(url);
    audioRef.current.onended = () => {
      console.log('[导师TTS] 音频播放完成');
      playNextAudio();
    };
    audioRef.current.onerror = (e) => {
      console.warn('[导师TTS] 音频播放失败', e);
      playNextAudio();
    };
    
    setIsSpeaking(true);
    audioRef.current.play().catch((err) => {
      console.error('[导师TTS] 播放异常', err);
      playNextAudio();
    });
  }, [ttsEnabled]);

  // 过滤掉 JSON 动作部分（防御性过滤）
  const filterJsonActions = useCallback((text: string): string => {
    // 匹配 JSON 动作格式（多种变体）
    const patterns = [
      // 标准 JSON 动作格式
      /\{"type"\s*:\s*"action"\s*,\s*"name"\s*:\s*"[^"]+"\s*,\s*"params"\s*:\s*\{[\s\S]*?\}\s*\}/g,
      // JSON 数组格式
      /\[\s*\{"type"\s*:\s*"action"[\s\S]*?\}\s*\]/g,
      // JSON 数组中的文本对象
      /\{"type"\s*:\s*"text"\s*,\s*"content"\s*:\s*"[^"]*"\s*\}/g,
    ];
    
    let result = text;
    for (const pattern of patterns) {
      result = result.replace(pattern, '');
    }
    
    // 清理可能的残留字符
    result = result.replace(/^\s*[\[\{]\s*$/, '').replace(/^\s*[\]\}]\s*$/, '');
    
    return result.trim();
  }, []);

  // 执行动作（必须在 handleSSEEvent 之前定义）
  const executeAction = useCallback((name: string, params: Record<string, any>) => {
    console.log('[导师动作] 执行动作', name, '参数:', JSON.stringify(params).slice(0, 200));
    
    switch (name) {
      case 'wb_open':
        if (onMainScreenRender) {
          // ⭐ 使用主屏渲染
          onMainScreenRender({ type: 'whiteboard', items: [] });
          console.log('[导师动作] 打开白板（主屏模式）');
        } else {
          // 后备：内部状态
          setWhiteboardOpen(true);
          console.log('[导师动作] 打开白板（内部模式）');
        }
        break;
        
      case 'wb_close':
        if (onMainScreenClose) {
          onMainScreenClose();
          console.log('[导师动作] 关闭白板（主屏模式）');
        } else {
          setWhiteboardOpen(false);
          console.log('[导师动作] 关闭白板');
        }
        break;
        
      case 'wb_draw_text':
        if (onMainScreenRender) {
          // 添加文字到白板
          onMainScreenRender({ 
            type: 'whiteboard', 
            items: [{ 
              type: 'text', 
              text: params.text || params.content, 
              position: params.position || { x: 100, y: 100 } 
            }] 
          });
          console.log('[导师动作] 在白板绘制文字（主屏模式）', params.text || params.content);
        } else {
          setWhiteboardContent(prev => [...prev, {
            type: 'text',
            text: params.text || params.content,
            position: params.position || { x: 100, y: 100 },
          }]);
          console.log('[导师动作] 在白板绘制文字', params.text || params.content);
        }
        break;
        
      case 'wb_draw_diagram':
        // ⭐ 兼容两种参数格式：
        // 格式1: { type, nodes, edges } - 直接传参
        // 格式2: { type, data: { nodes, edges } } - 嵌套传参（后端提示词格式）
        const diagramNodes = params.nodes || params.data?.nodes;
        const diagramEdges = params.edges || params.data?.edges;
        const diagramType = params.type || params.diagramType;
        
        if (onMainScreenRender) {
          // 渲染图表到主屏
          onMainScreenRender({ 
            type: 'whiteboard', 
            items: [{
              type: 'diagram',
              diagramType: diagramType,
              nodes: diagramNodes,
              edges: diagramEdges,
            }] 
          });
          console.log('[导师动作] 在白板绘制图表（主屏模式）', diagramType, '节点数:', diagramNodes?.length);
        } else {
          setWhiteboardContent(prev => [...prev, {
            type: 'diagram',
            diagramType: diagramType,
            nodes: diagramNodes,
            edges: diagramEdges,
          }]);
          console.log('[导师动作] 在白板绘制图表', diagramType, '节点数:', diagramNodes?.length);
        }
        break;
        
      case 'wb_draw_chart':
        // ⭐ OpenMAIC 标准图表动作
        if (onMainScreenRender) {
          onMainScreenRender({ 
            type: 'whiteboard', 
            items: [{
              type: 'chart',
              chartType: params.chartType,
              data: params.data,
              x: params.x,
              y: params.y,
              width: params.width,
              height: params.height,
            }] 
          });
          console.log('[导师动作] 绘制图表（主屏模式）', params.chartType, params.data);
        } else {
          setWhiteboardContent(prev => [...prev, {
            type: 'chart',
            chartType: params.chartType,
            data: params.data,
          }]);
          console.log('[导师动作] 绘制图表', params.chartType);
        }
        break;
        
      case 'wb_clear':
        if (onMainScreenRender) {
          onMainScreenRender({ type: 'whiteboard', items: [] });
          console.log('[导师动作] 清空白板（主屏模式）');
        } else {
          setWhiteboardContent([]);
          console.log('[导师动作] 清空白板');
        }
        break;
        
      case 'html_render':
        console.log('[导师动作] ⭐ 渲染 HTML', { 
          htmlLength: params.html?.length || 0,
          hasCss: !!params.css,
          hasJs: !!params.js,
          htmlPreview: params.html?.slice(0, 100) || '(empty)',
        });
        
        if (onMainScreenRender) {
          // ⭐ 使用主屏渲染
          onMainScreenRender({
            type: 'html',
            html: params.html || '',
            css: params.css || '',
            js: params.js || '',
          });
          console.log('[导师动作] HTML 内容已发送到主屏');
        } else {
          // 后备：内部状态
          setHtmlContent({
            html: params.html || '',
            css: params.css || '',
            js: params.js || '',
          });
          console.log('[导师动作] HTML 内容已设置到内部状态');
        }
        break;
        
      case 'tool_open':
        console.log('[导师动作] 打开工具', params.toolId);
        // 可以扩展支持工具面板
        break;
        
      case 'show_message':
        console.log('[导师动作] 显示消息', params.message);
        break;
        
      default:
        console.log('[导师动作] 未知动作', name);
    }
  }, [onMainScreenRender, onMainScreenClose]);

  // 处理 SSE 事件
  const handleSSEEvent = useCallback((event: string, data: any, currentMessageId: string) => {
    switch (event) {
      case 'start':
        // 开始生成
        console.log('[导师] 开始生成');
        break;
        
      case 'text':
        // 追加文本（防御性过滤）
        const chunk = data.chunk;
        
        // 检查是否包含 JSON 动作特征
        if (chunk.includes('"type":"action"') || 
            chunk.includes('"type": "action"') ||
            chunk.includes('"type":"text"') ||
            chunk.includes('"type": "text"')) {
          // 过滤掉 JSON 内容
          const filtered = filterJsonActions(chunk);
          if (filtered) {
            setMessages(prev => prev.map(msg => 
              msg.id === currentMessageId 
                ? { ...msg, content: msg.content + filtered }
                : msg
            ));
          }
          break;
        }
        
        // 正常文本，直接追加
        setMessages(prev => prev.map(msg => 
          msg.id === currentMessageId 
            ? { ...msg, content: msg.content + chunk }
            : msg
        ));
        break;
        
      case 'audio':
        // 添加音频到队列
        console.log('[导师TTS] 收到音频事件', { 
          sentenceIndex: data.sentenceIndex, 
          audioUrl: data.audioUrl?.slice(0, 50),
          ttsEnabled 
        });
        if (data.audioUrl && ttsEnabled) {
          audioQueueRef.current.push({
            url: data.audioUrl,
            text: data.text,
          });
          
          // 如果没有在播放，开始播放
          if (!isSpeaking) {
            console.log('[导师TTS] 开始播放音频队列');
            playNextAudio();
          }
        }
        break;
        
      case 'actions':
        // 处理动作（核心！）
        if (data.actions && data.actions.length > 0) {
          console.log('[导师动作] 收到动作列表', { 
            count: data.actions.length,
            types: data.actions.map((a: any) => a.name || a.type)
          });
          
          const actions = data.actions as TrainingActionOutput[];
          
          // 依次执行每个动作
          actions.forEach((action, index) => {
            if (action.type === 'action' && action.name) {
              console.log(`[导师动作] 执行动作 ${index + 1}/${actions.length}`, action.name);
              executeAction(action.name, action.params || {});
            }
          });
          
          // 更新消息的动作列表（用于显示）
          setMessages(prev => prev.map(msg => 
            msg.id === currentMessageId 
              ? { ...msg, actions }
              : msg
          ));
        }
        break;
        
      case 'done':
        // 完成
        console.log('[导师] 生成完成', { bloomLevel: data.bloomLevel });
        if (data.bloomLevel) {
          setCurrentBloomLevel(data.bloomLevel);
        }
        setIsLoading(false);
        break;
        
      case 'error':
        // 错误
        console.error('[导师对话错误]', data.message);
        setMessages(prev => prev.map(msg => 
          msg.id === currentMessageId 
            ? { ...msg, content: '抱歉，我遇到了一些问题，请稍后再试。' }
            : msg
        ));
        setIsLoading(false);
        break;
        
      default:
        console.log('[导师] 未知事件', event, data);
    }
  }, [ttsEnabled, isSpeaking, playNextAudio, executeAction, filterJsonActions]);

  // 发送消息
  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput('');
    
    // 添加用户消息
    const userMsgId = generateId();
    setMessages(prev => [...prev, {
      id: userMsgId,
      role: 'student',
      content: userMessage,
      timestamp: new Date().toISOString(),
    }]);

    setIsLoading(true);
    
    // 创建导师消息占位
    const mentorMsgId = generateId();
    setMessages(prev => [...prev, {
      id: mentorMsgId,
      role: 'mentor',
      content: '',
      timestamp: new Date().toISOString(),
    }]);

    try {
      const response = await fetch('/api/training/mentor-chat-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'help_request',
          studentId: studentId || 'anonymous',
          sessionId,
          scenarioId,
          message: userMessage,
          taskContext,
          mentorConfig,
        }),
      });

      if (!response.ok) {
        throw new Error('请求失败');
      }

      // 处理 SSE 流
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          
          // 解析 SSE 事件
          const lines = buffer.split('\n\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (line.startsWith('event: ')) {
              const event = line.substring(7).split('\n')[0];
              const dataLine = line.split('\ndata: ')[1];
              if (dataLine) {
                try {
                  const data = JSON.parse(dataLine);
                  handleSSEEvent(event, data, mentorMsgId);
                } catch (e) {
                  console.warn('[SSE 解析错误]', e);
                }
              }
            }
          }
        }
      }
    } catch (error) {
      setMessages(prev => prev.map(msg => 
        msg.id === mentorMsgId 
          ? { ...msg, content: '抱歉，我遇到了一些问题，请稍后再试。' }
          : msg
      ));
      setIsLoading(false);
    }
  };

  // 快捷问题
  const quickQuestions = [
    { text: '我不太明白...', icon: HelpCircle },
    { text: '给我一些提示', icon: Lightbulb },
    { text: '我需要更详细的解释', icon: BookOpen },
    { text: '下一步该做什么？', icon: Target },
  ];

  // 面板宽度
  const panelWidth = isExpanded ? 'w-[600px]' : 'w-96';

  return (
    <div className={cn('relative', className)}>
      {/* 导师头像按钮 */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'fixed bottom-24 right-6 z-50',
          'w-14 h-14 rounded-full',
          'bg-gradient-to-br from-blue-500 to-indigo-600',
          'shadow-lg shadow-blue-500/30',
          'flex items-center justify-center',
          'transition-all duration-300',
          'hover:scale-110 hover:shadow-xl',
          'group',
          isOpen && 'scale-0'
        )}
        title="呼叫导师"
      >
        <GraduationCap className="w-7 h-7 text-white" />
        
        {/* 提示气泡 */}
        {showHint && !isOpen && (
          <div className={cn(
            'absolute -top-12 right-0',
            'px-3 py-1.5 rounded-lg',
            'bg-slate-900 text-white text-sm',
            'whitespace-nowrap',
            'animate-bounce',
            'after:content-[""] after:absolute after:bottom-[-6px] after:right-4',
            'after:border-l-8 after:border-r-8 after:border-t-8',
            'after:border-l-transparent after:border-r-transparent after:border-t-slate-900'
          )}>
            需要帮助？点击我
            <span 
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  setShowHint(false);
                }
              }}
              onClick={(e) => {
                e.stopPropagation();
                setShowHint(false);
              }}
              className="ml-2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </span>
          </div>
        )}
      </button>

      {/* 导师对话面板 */}
      {isOpen && (
        <div className={cn(
          'fixed bottom-24 right-6 z-50',
          panelWidth,
          'max-w-[calc(100vw-3rem)]',
          'bg-card rounded-2xl shadow-2xl',
          'border border-border',
          'animate-in slide-in-from-bottom-4',
          'flex flex-col',
          isExpanded ? 'h-[85vh]' : 'h-[60vh]'
        )}>
          {/* 头部 */}
          <div className="flex items-center justify-between p-4 border-b border-border shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center">
                <GraduationCap className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="font-semibold">{mentorConfig.name}</h3>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>教学层次：</span>
                  <BloomLevelBadge level={currentBloomLevel} />
                  {isSpeaking && (
                    <span className="flex items-center gap-1 text-blue-500">
                      <Volume2 className="w-3 h-3 animate-pulse" />
                      说话中
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {/* TTS 开关 */}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setTtsEnabled(!ttsEnabled)}
                title={ttsEnabled ? '关闭语音' : '开启语音'}
                className="rounded-full"
              >
                {ttsEnabled ? (
                  <Volume2 className="w-4 h-4" />
                ) : (
                  <VolumeX className="w-4 h-4 text-muted-foreground" />
                )}
              </Button>
              {/* 白板开关 */}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setWhiteboardOpen(!whiteboardOpen)}
                title={whiteboardOpen ? '关闭白板' : '打开白板'}
                className="rounded-full"
              >
                <PenLine className={cn('w-4 h-4', whiteboardOpen && 'text-blue-500')} />
              </Button>
              {/* 展开/收起 */}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setIsExpanded(!isExpanded)}
                title={isExpanded ? '收起' : '展开'}
                className="rounded-full"
              >
                {isExpanded ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </Button>
              {/* 关闭 */}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setIsOpen(false)}
                className="rounded-full"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* 白板区域（预览模式，主渲染在主屏） */}
          {whiteboardOpen && !onMainScreenRender && (
            <div className="border-b border-border shrink-0">
              <div className="h-48 bg-slate-50 dark:bg-slate-900 relative overflow-hidden">
                {/* 简易白板渲染 */}
                <div className="absolute inset-0 p-4">
                  {whiteboardContent.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-muted-foreground text-sm">
                      <PenLine className="w-5 h-5 mr-2" />
                      导师会在讲解时在这里画图
                    </div>
                  ) : (
                    <div className="h-full overflow-auto">
                      {whiteboardContent.map((item, i) => (
                        <div key={i} className="mb-2">
                          {item.type === 'text' && (
                            <p 
                              className="text-sm"
                              style={{ marginLeft: item.position?.x || 0 }}
                            >
                              {item.text}
                            </p>
                          )}
                          {item.type === 'diagram' && (
                            <div className="p-2 bg-white dark:bg-slate-800 rounded text-xs">
                              📊 {item.diagramType} 图表
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {/* 清空按钮 */}
                {whiteboardContent.length > 0 && (
                  <button
                    onClick={() => setWhiteboardContent([])}
                    className="absolute bottom-2 right-2 px-2 py-1 text-xs bg-white dark:bg-slate-800 rounded shadow hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    清空
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ⭐ HTML 渲染提示（内容在主屏显示） */}
          {htmlContent && !onMainScreenRender && (
            <div className="border-b border-border shrink-0 relative">
              {/* 调试信息 */}
              {process.env.NODE_ENV === 'development' && (
                <div className="absolute top-0 left-0 right-0 bg-yellow-100 text-xs p-1 z-20">
                  HTML 渲染中... 长度: {htmlContent.html.length}
                </div>
              )}
              <HTMLRenderContainer
                html={htmlContent.html}
                css={htmlContent.css}
                js={htmlContent.js}
                className="min-h-[300px] max-h-[400px] bg-white dark:bg-slate-900"
                onClose={() => {
                  console.log('[导师动作] 关闭 HTML 渲染');
                  setHtmlContent(null);
                }}
              />
            </div>
          )}
          
          {/* ⭐ 主屏渲染提示（当使用回调模式时） */}
          {htmlContent && onMainScreenRender && (
            <div className="border-b border-border shrink-0 p-3 bg-blue-50 dark:bg-blue-900/20 text-sm text-blue-600 dark:text-blue-400 flex items-center gap-2">
              <Maximize2 className="w-4 h-4" />
              交互内容已在主屏区域显示
              <button 
                onClick={() => setHtmlContent(null)}
                className="ml-auto text-xs hover:underline"
              >
                关闭
              </button>
            </div>
          )}

          {/* 消息区域 - 原生滚动条 */}
          <div 
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-4"
            style={{ 
              scrollbarWidth: 'thin',
              scrollbarColor: '#94a3b8 transparent'
            }}
          >
            {messages.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <GraduationCap className="w-12 h-12 mx-auto mb-3 opacity-30" />
                  <p className="text-sm">
                    你好！我是你的{mentorConfig.name}。
                  </p>
                  <p className="text-sm mt-1">
                    有任何问题都可以问我，我会引导你找到答案。
                  </p>
                  
                  {/* 快捷问题 */}
                  <div className="mt-4 space-y-2">
                    {quickQuestions.map((q, i) => (
                      <button
                        key={i}
                        onClick={() => {
                          setInput(q.text);
                          inputRef.current?.focus();
                        }}
                        className={cn(
                          'w-full px-3 py-2 rounded-lg',
                          'bg-muted/50 hover:bg-muted',
                          'text-sm text-left',
                          'flex items-center gap-2',
                          'transition-colors'
                        )}
                      >
                        <q.icon className="w-4 h-4 text-blue-500" />
                        {q.text}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={cn(
                        'flex',
                        msg.role === 'student' ? 'justify-end' : 'justify-start'
                      )}
                    >
                      <div
                        className={cn(
                          'max-w-[85%] px-4 py-2.5 rounded-2xl',
                          msg.role === 'student'
                            ? 'bg-primary text-primary-foreground rounded-br-md'
                            : 'bg-muted rounded-bl-md'
                        )}
                      >
                        <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                        {msg.bloomLevel && (
                          <div className="mt-1 pt-1 border-t border-border/50">
                            <BloomLevelBadge level={msg.bloomLevel} size="xs" />
                          </div>
                        )}
                        {/* 动作按钮 */}
                        {msg.actions && msg.actions.length > 0 && (
                          <div className="mt-2 flex gap-1 flex-wrap">
                            {msg.actions.map((action, i) => (
                              <span 
                                key={i}
                                className="text-xs px-2 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300"
                              >
                                {action.type === 'action' ? action.name : 'text'}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  
                  {isLoading && messages[messages.length - 1]?.content === '' && (
                    <div className="flex justify-start">
                      <div className="bg-muted px-4 py-2.5 rounded-2xl rounded-bl-md">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          正在思考...
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
          </div>

          {/* 输入区域 */}
          <div className="p-4 border-t border-border shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex gap-2"
            >
              <Input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="输入你的问题..."
                disabled={isLoading}
                className="flex-1"
              />
              <Button type="submit" size="icon" disabled={isLoading || !input.trim()}>
                <Send className="w-4 h-4" />
              </Button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * 布鲁姆层次徽章
 */
function BloomLevelBadge({ level, size = 'sm' }: { level: BloomLevel; size?: 'xs' | 'sm' }) {
  const config: Record<BloomLevel, { label: string; color: string }> = {
    remember: { label: '记忆', color: 'bg-slate-500' },
    understand: { label: '理解', color: 'bg-blue-500' },
    apply: { label: '应用', color: 'bg-green-500' },
    analyze: { label: '分析', color: 'bg-yellow-500' },
    evaluate: { label: '评价', color: 'bg-orange-500' },
    create: { label: '创造', color: 'bg-purple-500' },
  };

  const { label, color } = config[level] || config.understand;

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full text-white font-medium',
        color,
        size === 'xs' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-xs'
      )}
    >
      {label}
    </span>
  );
}

export default MentorAssistant;
