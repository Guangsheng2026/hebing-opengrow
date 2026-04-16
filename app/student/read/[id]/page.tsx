'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser } from '@/lib/textbook/UserContext';
import {
  ArrowLeft,
  BookOpen,
  FileText,
  Network,
  Loader2,
  Send,
  Sparkles,
  ChevronRight,
  ChevronDown,
  Menu,
  PanelLeftClose,
  PanelLeft,
  Headphones,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { EmbeddedClassroomPlayer } from '@/components/embedded-classroom-player';
import { KnowledgeGraphViewer } from '@/components/knowledge-graph-viewer';
import { ContentPageViewer } from '@/components/content-page-viewer';
import { CoverPage } from '@/components/cover-page';
import { AudiobookPlayer, createSegmentsFromText } from '@/components/audiobook-player';
import { useBookwormContext } from '@/lib/bookworm-context';

interface Chapter {
  id: string;
  title: string;
  type: 'cover' | 'toc' | 'content';
  order_index: number;
  parent_id?: string | null;
  level?: number;
  raw_text?: string;
  content?: any;
  classroom_id?: string | null;
  images?: any[];
  knowledge_graph?: { nodes: unknown[]; edges: unknown[] };
  problem_graph?: { nodes: unknown[]; edges: unknown[] };
  ability_graph?: { nodes: unknown[]; edges: unknown[] };
}

interface TreeNode extends Chapter {
  children: TreeNode[];
}

interface Textbook {
  id: string;
  title: string;
  description?: string;
  cover_url?: string;
  author_id?: string;
  metadata?: {
    subject?: string;
    grade?: string;
    target_audience?: string;
  };
}

export default function TextbookReaderPage() {
  const { user } = useUser();
  const { setContext } = useBookwormContext();
  const router = useRouter();
  const params = useParams();
  const textbookId = params.id as string;

  // 数据状态
  const [textbook, setTextbook] = useState<Textbook | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'cover' | 'content'>('cover');
  
  // 阅读进度状态
  const [lastChapterId, setLastChapterId] = useState<string | null>(null);
  const [completedChapters, setCompletedChapters] = useState<Set<string>>(new Set());
  const isRestoringProgress = useRef(false); // 防止初始化时触发保存

  // 更新书虫上下文
  useEffect(() => {
    setContext({
      textbookId,
      textbookTitle: textbook?.title,
      studentId: user?.id,
    });
  }, [textbookId, textbook?.title, user?.id, setContext]);

  // 更新当前章节上下文
  useEffect(() => {
    if (selectedChapter) {
      setContext({
        currentChapter: {
          id: selectedChapter.id,
          title: selectedChapter.title,
          content: selectedChapter.raw_text,
        },
      });
    }
  }, [selectedChapter, setContext]);

  // 布局状态
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(220);
  const [mainSplitRatio, setMainSplitRatio] = useState(0.38);
  const [classroomHeight, setClassroomHeight] = useState(0.65);
  const isDraggingSidebar = useRef(false);
  const isDraggingMain = useRef(false);
  const isDraggingClassroom = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // 目录状态
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());

  // AI助教
  const [showChat, setShowChat] = useState(false);
  const [chatMessages, setChatMessages] = useState<{ role: string; content: string }[]>([]);
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  // 全屏状态
  const [isContentFullscreen, setIsContentFullscreen] = useState(false);

  // 听书状态
  const [showAudiobook, setShowAudiobook] = useState(false);
  const [audiobookSegments, setAudiobookSegments] = useState<{ id: string; text: string }[]>([]);

  // 构建树形结构
  const chapterTree = useMemo(() => {
    const contentChapters = chapters.filter(ch => ch.type === 'content');
    const buildTree = (items: Chapter[], parentId: string | null = null): TreeNode[] => {
      return items
        .filter(item => (item.parent_id || null) === parentId)
        .sort((a, b) => a.order_index - b.order_index)
        .map(item => ({ ...item, children: buildTree(items, item.id) }));
    };
    return buildTree(contentChapters);
  }, [chapters]);

  // 获取所有知识点列表
  const allLeafNodes = useMemo(() => {
    const leaves: Chapter[] = [];
    const traverse = (nodes: TreeNode[]) => {
      for (const node of nodes) {
        if (node.children.length === 0) leaves.push(node);
        else traverse(node.children);
      }
    };
    traverse(chapterTree);
    return leaves;
  }, [chapterTree]);

  // 开始听书
  const startAudiobook = useCallback(() => {
    if (selectedChapter?.raw_text) {
      setAudiobookSegments(createSegmentsFromText(selectedChapter.raw_text));
      setShowAudiobook(true);
    } else {
      // 如果没有选中的章节，使用所有章节
      const allText = allLeafNodes
        .map((node) => node.raw_text || '')
        .filter(Boolean)
        .join('\n\n');
      if (allText) {
        setAudiobookSegments(createSegmentsFromText(allText));
        setShowAudiobook(true);
      }
    }
  }, [selectedChapter, allLeafNodes]);

  // 当选中章节变化时，更新听书内容
  useEffect(() => {
    if (showAudiobook && selectedChapter?.raw_text) {
      setAudiobookSegments(createSegmentsFromText(selectedChapter.raw_text));
    }
  }, [selectedChapter?.id, showAudiobook]);

  // 拖动处理
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const containerRect = containerRef.current.getBoundingClientRect();

      if (isDraggingSidebar.current) {
        const newWidth = Math.max(180, Math.min(320, e.clientX - containerRect.left));
        setSidebarWidth(newWidth);
      }

      if (isDraggingMain.current) {
        const ratio = (e.clientX - containerRect.left - (sidebarCollapsed ? 0 : sidebarWidth)) / containerRect.width;
        setMainSplitRatio(Math.max(0.25, Math.min(0.55, ratio)));
      }

      if (isDraggingClassroom.current) {
        const ratio = (e.clientY - 56 - containerRect.top) / (containerRect.height - 56);
        setClassroomHeight(Math.max(0.4, Math.min(0.8, ratio)));
      }
    };

    const handleMouseUp = () => {
      isDraggingSidebar.current = false;
      isDraggingMain.current = false;
      isDraggingClassroom.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [sidebarCollapsed, sidebarWidth, mainSplitRatio]);

  const startDraggingSidebar = () => {
    isDraggingSidebar.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  const startDraggingMain = () => {
    isDraggingMain.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  const startDraggingClassroom = () => {
    isDraggingClassroom.current = true;
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
  };

  // 加载数据
  useEffect(() => {
    if (!user) {
      router.push('/auth');
      return;
    }
    loadData();
  }, [textbookId, user, router]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      // 并行加载教材信息、章节、学习进度
      const [textbookRes, chaptersRes, progressRes] = await Promise.all([
        fetch(`/api/textbooks?id=${textbookId}`),
        fetch(`/api/chapters?textbook_id=${textbookId}&full=true`),
        user ? fetch(`/api/textbooks/learning-progress?student_id=${user.id}&textbook_id=${textbookId}`) : Promise.resolve(null)
      ]);
      
      if (textbookRes.ok) {
        const data = await textbookRes.json();
        setTextbook(data.textbook);
      }
      
      if (chaptersRes.ok) {
        const data = await chaptersRes.json();
        setChapters(data.chapters || []);
        const contentChapters = (data.chapters || []).filter((ch: Chapter) => ch.type === 'content');
        if (contentChapters.length > 0) {
          // 展开所有章节
          setExpandedNodes(new Set(contentChapters.map((ch: Chapter) => ch.id)));
        }
      }
      
      // 处理学习进度
      if (progressRes && progressRes.ok) {
        const progressData = await progressRes.json();
        const currentChapterId = progressData.current_chapter_id;
        const completed = progressData.completed_chapters || [];
        
        setLastChapterId(currentChapterId);
        setCompletedChapters(new Set(completed));
        
        // 如果有上次阅读记录，自动跳转到该章节
        if (currentChapterId) {
          const chaptersData = await chaptersRes.json();
          const allChapters = chaptersData.chapters || [];
          const lastChapter = allChapters.find((ch: Chapter) => ch.id === currentChapterId);
          
          if (lastChapter) {
            console.log('[阅读进度] 恢复到上次阅读位置:', lastChapter.title);
            isRestoringProgress.current = true;
            setSelectedChapter(lastChapter);
            setViewMode('content');
            // 延迟重置标志，确保 useEffect 不会立即触发保存
            setTimeout(() => {
              isRestoringProgress.current = false;
            }, 100);
          }
        }
      }
    } catch (error) {
      console.error('加载数据失败:', error);
    } finally {
      setIsLoading(false);
    }
  };
  
  // 保存阅读进度
  const saveProgress = useCallback(async (chapterId: string) => {
    if (!user || isRestoringProgress.current) return;
    
    try {
      await fetch('/api/textbooks/learning-progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: user.id,
          textbook_id: textbookId,
          chapter_id: chapterId,
        }),
      });
      console.log('[阅读进度] 已保存:', chapterId);
    } catch (error) {
      console.error('保存进度失败:', error);
    }
  }, [user, textbookId]);
  
  // 当章节切换时保存进度
  useEffect(() => {
    if (selectedChapter && selectedChapter.type === 'content' && !isRestoringProgress.current) {
      saveProgress(selectedChapter.id);
    }
  }, [selectedChapter?.id, saveProgress]);

  const sendChatMessage = async () => {
    if (!chatInput.trim()) return;
    const userMessage = chatInput.trim();
    setChatMessages([...chatMessages, { role: 'user', content: userMessage }]);
    setChatInput('');
    try {
      const response = await fetch('/api/textbooks/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ textbook_id: textbookId, student_id: user?.id, message: userMessage }),
      });
      const data = await response.json();
      if (response.ok) setChatMessages(prev => [...prev, { role: 'assistant', content: data.response }]);
    } catch (error) {
      console.error('发送消息失败:', error);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedNodes(prev => {
      const newSet = new Set(prev);
      newSet.has(id) ? newSet.delete(id) : newSet.add(id);
      return newSet;
    });
  };

  // 节点翻页
  const goToPrevNode = useCallback(() => {
    if (!selectedChapter) return;
    const currentIndex = allLeafNodes.findIndex((n: Chapter) => n.id === selectedChapter.id);
    if (currentIndex > 0) setSelectedChapter(allLeafNodes[currentIndex - 1]);
  }, [selectedChapter, allLeafNodes]);

  const goToNextNode = useCallback(() => {
    if (!selectedChapter) return;
    const currentIndex = allLeafNodes.findIndex((n: Chapter) => n.id === selectedChapter.id);
    if (currentIndex < allLeafNodes.length - 1) setSelectedChapter(allLeafNodes[currentIndex + 1]);
  }, [selectedChapter, allLeafNodes]);

  // 渲染目录节点
  const renderNode = (node: TreeNode, depth: number = 0) => {
    const isExpanded = expandedNodes.has(node.id);
    const hasChildren = node.children.length > 0;
    const isSelected = selectedChapter?.id === node.id;
    const level = node.level || 1;

    return (
      <div key={node.id}>
        <div 
          onClick={() => {
            setSelectedChapter(node);
            setViewMode('content');
          }} 
          className={cn('flex items-center gap-1.5 py-1.5 px-2 rounded-lg cursor-pointer transition-all', isSelected ? 'bg-green-100 border-l-2 border-green-500' : 'hover:bg-gray-100')} 
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
        >
          {hasChildren ? (
            <button onClick={(e) => { e.stopPropagation(); toggleExpand(node.id); }} className="p-0.5">
              {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-gray-400" /> : <ChevronRight className="w-3.5 h-3.5 text-gray-400" />}
            </button>
          ) : <span className="w-4" />}
          <span className={cn('text-[9px] font-bold px-1 py-0.5 rounded', level === 1 && 'bg-green-100 text-green-700', level === 2 && 'bg-blue-100 text-blue-700', level === 3 && 'bg-gray-100 text-gray-600')}>
            {level === 1 ? '章' : level === 2 ? '节' : '点'}
          </span>
          <span className="flex-1 text-xs text-gray-700 line-clamp-2 hover:line-clamp-none transition-all" title={node.title}>{node.title}</span>
        </div>
        {hasChildren && isExpanded && <div>{node.children.map(child => renderNode(child, depth + 1))}</div>}
      </div>
    );
  };

  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-green-500" /></div>;
  }

  return (
    <div ref={containerRef} className="h-screen flex flex-col bg-gray-50 overflow-hidden">
      {/* Header */}
      <header className="h-14 px-4 flex items-center justify-between bg-white border-b border-gray-200 shrink-0 z-20">
        <div className="flex items-center gap-3">
          <button onClick={() => setSidebarCollapsed(!sidebarCollapsed)} className="p-2 rounded-lg hover:bg-gray-100">
            {sidebarCollapsed ? <PanelLeft className="w-5 h-5 text-gray-500" /> : <PanelLeftClose className="w-5 h-5 text-gray-500" />}
          </button>
          <button onClick={() => router.push('/student')} className="p-2 rounded-lg hover:bg-gray-100">
            <ArrowLeft className="w-5 h-5 text-gray-500" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center">
              <BookOpen className="w-4 h-4 text-white" />
            </div>
            <span className="text-sm font-bold text-gray-800">数字教学资源</span>
          </div>
        </div>
        <button onClick={() => setShowChat(!showChat)} className={cn('p-2.5 rounded-xl', showChat ? 'bg-green-100 text-green-600' : 'text-gray-500 hover:bg-gray-100')}>
          <Send className="w-5 h-5" />
        </button>
        {/* 听书按钮 */}
        <button
          onClick={startAudiobook}
          disabled={!selectedChapter?.raw_text && allLeafNodes.length === 0}
          className={cn(
            'p-2.5 rounded-xl flex items-center gap-1.5',
            showAudiobook ? 'bg-green-100 text-green-600' : 'text-gray-500 hover:bg-gray-100 disabled:opacity-30'
          )}
          title="听书"
        >
          <Headphones className="w-5 h-5" />
        </button>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <AnimatePresence>
          {!sidebarCollapsed && (
            <motion.aside initial={{ width: 0 }} animate={{ width: sidebarWidth }} exit={{ width: 0 }} className="bg-white border-r border-gray-200 flex flex-col shrink-0 overflow-hidden">
              <div className="h-10 px-3 flex items-center border-b border-gray-200"><span className="text-xs font-bold text-gray-500">目录</span></div>
              <div className="flex-1 overflow-y-auto py-2">{chapterTree.map(node => renderNode(node))}</div>
              <div onMouseDown={startDraggingSidebar} className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-green-400 transition-colors" />
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Left Panel: Classroom + Graph */}
        <div style={{ width: sidebarCollapsed ? `${mainSplitRatio * 100}%` : `calc(${mainSplitRatio * 100}% - ${sidebarWidth}px)` }} className="flex flex-col shrink-0 min-w-[300px]">
          {/* 互动课堂 */}
          <div style={{ height: `${classroomHeight * 100}%` }} className="p-2 shrink-0">
            <div className="h-full bg-white rounded-xl shadow-sm overflow-hidden">
              <EmbeddedClassroomPlayer 
                classroomId={selectedChapter?.classroom_id || null} 
                mode="preview"
                userRole="student"
              />
            </div>
          </div>
          
          {/* 拖动分割线 */}
          <div onMouseDown={startDraggingClassroom} className="h-1.5 cursor-row-resize hover:bg-green-400 transition-colors mx-2 rounded-full bg-gray-200 shrink-0" />
          
          {/* 知识图谱 */}
          <div className="flex-1 p-2 overflow-hidden">
            <KnowledgeGraphViewer knowledgeGraph={selectedChapter?.knowledge_graph} problemGraph={selectedChapter?.problem_graph} abilityGraph={selectedChapter?.ability_graph} />
          </div>
        </div>

        {/* 拖动分割线 */}
        <div onMouseDown={startDraggingMain} className="w-1.5 cursor-col-resize hover:bg-green-400 transition-colors shrink-0 bg-gray-200 z-10" />

        {/* Right Panel: Content */}
        <div className="flex-1 flex flex-col overflow-hidden bg-white">
          {/* 封面页或内容页 */}
          {viewMode === 'cover' || !selectedChapter ? (
            <div className="flex-1 overflow-y-auto">
              <CoverPage
                title={textbook?.title || '教材'}
                coverUrl={textbook?.cover_url}
                description={textbook?.description}
                metadata={textbook?.metadata}
              />
              {/* 开始阅读按钮 */}
              {allLeafNodes.length > 0 && (
                <div className="flex justify-center pb-8">
                  <button
                    onClick={() => {
                      setViewMode('content');
                      setSelectedChapter(allLeafNodes[0]);
                    }}
                    className="px-6 py-3 bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-xl font-medium shadow-lg hover:shadow-xl transition-all flex items-center gap-2"
                  >
                    <BookOpen className="w-5 h-5" />
                    开始阅读
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <ContentPageViewer
                content={selectedChapter?.raw_text || ''}
                mode="preview"
                onModeChange={() => {}}
                onContentChange={() => {}}
                showFullscreen={isContentFullscreen}
                onToggleFullscreen={() => setIsContentFullscreen(!isContentFullscreen)}
                isTeacherPreview={false}
                chapterId={selectedChapter?.id}
                images={selectedChapter?.images || []}
              />
              
              {/* 节点翻页控制 */}
              <div className="h-12 px-4 flex items-center justify-between border-t border-gray-100 bg-gray-50 shrink-0">
                <button 
                  onClick={() => {
                    const currentIndex = allLeafNodes.findIndex((n: Chapter) => n.id === selectedChapter.id);
                    if (currentIndex === 0) {
                      setViewMode('cover');
                      setSelectedChapter(null);
                    } else {
                      goToPrevNode();
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 flex items-center gap-1"
                >
                  ◀ {allLeafNodes.findIndex((n: Chapter) => n.id === selectedChapter.id) === 0 ? '封面' : '上一知识点'}
                </button>
                <span className="text-xs text-gray-500">
                  {selectedChapter ? `${allLeafNodes.findIndex((n: Chapter) => n.id === selectedChapter.id) + 1} / ${allLeafNodes.length}` : ''}
                </span>
                <button onClick={goToNextNode} disabled={allLeafNodes.findIndex((n: Chapter) => n.id === selectedChapter.id) >= allLeafNodes.length - 1} className="px-3 py-1.5 text-xs font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-30 flex items-center gap-1">
                  下一知识点 ▶
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* AI助教面板 */}
      <AnimatePresence>
        {showChat && (
          <motion.aside initial={{ width: 0, opacity: 0 }} animate={{ width: 300, opacity: 1 }} exit={{ width: 0, opacity: 0 }} className="fixed right-0 top-14 bottom-0 bg-white border-l border-gray-200 flex flex-col z-30 shadow-xl">
            <div className="h-10 px-4 flex items-center border-b border-gray-200"><span className="text-xs font-bold text-gray-500">AI 助教</span></div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {chatMessages.length === 0 ? <div className="text-center py-8 text-gray-400 text-sm"><Sparkles className="w-8 h-8 mx-auto mb-2 text-gray-300" />有问题？随时问我</div> : chatMessages.map((msg, i) => <div key={i} className={cn('p-2 rounded-lg text-sm', msg.role === 'user' ? 'bg-green-50 text-green-800 ml-6' : 'bg-gray-100 text-gray-700 mr-6')}>{msg.content}</div>)}
              <div ref={chatEndRef} />
            </div>
            <div className="p-3 border-t border-gray-200">
              <div className="flex gap-2">
                <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sendChatMessage()} placeholder="输入问题..." className="flex-1 px-3 py-1.5 text-sm bg-gray-50 border border-gray-200 rounded-lg outline-none" />
                <button onClick={sendChatMessage} disabled={!chatInput.trim()} className="p-1.5 bg-green-500 text-white rounded-lg disabled:opacity-50"><Send className="w-4 h-4" /></button>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* 听书播放器 */}
      <AnimatePresence>
        {showAudiobook && audiobookSegments.length > 0 && (
          <AudiobookPlayer
            title={selectedChapter?.title || textbook?.title || '听书'}
            segments={audiobookSegments}
            onClose={() => setShowAudiobook(false)}
            onSegmentChange={(index) => {
              // 可选：切换段落时高亮对应内容
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
