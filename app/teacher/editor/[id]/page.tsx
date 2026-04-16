'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import {
  ArrowLeft,
  BookOpen,
  Sparkles,
  Loader2,
  FileText,
  ChevronRight,
  ChevronDown,
  Check,
  Edit3,
  Wand2,
  Plus,
  Trash2,
  X,
  Send,
  Menu,
  PanelLeftClose,
  PanelLeft,
  GripVertical,
  Square,
  Image,
  Video,
  Music,
  Upload,
  Search,
  AlertTriangle,
  ExternalLink,
  CheckCircle,
  TrendingUp,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { EmbeddedClassroomPlayer, EmbeddedClassroomPlayerRef } from '@/components/embedded-classroom-player';
import { KnowledgeGraphViewer } from '@/components/knowledge-graph-viewer';
import { ContentPageViewer } from '@/components/content-page-viewer';
import { ExerciseGeneratorPanel } from '@/components/exercise-generator-panel';
import { GenerationJobMonitor, useGenerationJob } from '@/components/generation-job-monitor';
import { GenerationProgressBar } from '@/components/generation-progress-bar';
import { ResourceUploader, UploadedResource } from '@/components/resource-uploader';
import CourseAnalyticsSidebar from '@/components/course-analytics-sidebar';
import { useBookwormContext } from '@/lib/bookworm-context';

// 动态导入
const MarkdownRenderer = dynamic(
  () => import('@/components/markdown-renderer').then((mod) => mod.MarkdownRenderer),
  { ssr: false, loading: () => <div className="animate-pulse bg-gray-100 h-32 rounded" /> }
);

interface Chapter {
  id: string;
  title: string;
  type: 'cover' | 'toc' | 'content';
  order_index: number;
  parent_id?: string | null;
  level?: number;
  raw_text?: string;
  images?: string[]; // 章节配图
  classroom_id?: string | null;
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
  status: 'draft' | 'published';
  metadata?: {
    subject?: string;
    grade?: string;
    target_audience?: string;
    teaching_style?: 'traditional' | 'project_based' | 'inquiry_based' | 'flipped';
    language_style?: 'formal' | 'friendly' | 'humorous' | 'storytelling';
    writing_requirements?: {
      use_examples?: boolean;
      use_stories?: boolean;
      use_analogies?: boolean;
      avoid_jargon?: boolean;
      interactive_questions?: boolean;
      real_world_connections?: boolean;
    };
    chapter_count?: number;
  };
}

// 章节同步状态机（发送章节到互动课堂）
// idle → syncing → synced
// synced → dirty (内容变更)
// dirty → syncing → synced
// syncing → error
// error → syncing (重试)
type ChapterSyncStatus = 'idle' | 'syncing' | 'synced' | 'dirty' | 'error';

// 课堂生成状态机
// idle: 未生成
// generating: 生成中（iframe 内部处理）
// completed: 已完成
type ClassroomStatus = 'idle' | 'generating' | 'completed';

type ContentMode = 'preview' | 'edit';

// 习题格式化为 Markdown
interface ExerciseData {
  id: string;
  question_type: 'choice' | 'fill' | 'short' | 'calculation' | 'proof';
  question: string;
  options?: string[];
  answer: string;
  explanation: string;
  difficulty: string;
  knowledge_points?: string[];
}

function formatExercisesToMarkdown(exercises: ExerciseData[]): string {
  const typeNames: Record<string, string> = {
    choice: '选择题',
    fill: '填空题',
    short: '简答题',
    calculation: '计算题',
    proof: '证明题'
  };

  // 按题型分组
  const groupedExercises: Record<string, ExerciseData[]> = {};
  exercises.forEach(ex => {
    const type = ex.question_type || 'choice';
    if (!groupedExercises[type]) {
      groupedExercises[type] = [];
    }
    groupedExercises[type].push(ex);
  });

  let markdown = '';
  let questionNum = 1;

  // 按题型顺序生成
  ['choice', 'fill', 'short', 'calculation', 'proof'].forEach(type => {
    const exercisesOfType = groupedExercises[type];
    if (!exercisesOfType || exercisesOfType.length === 0) return;

    markdown += `### ${typeNames[type]}\n\n`;

    exercisesOfType.forEach(ex => {
      markdown += `**${questionNum}.** ${ex.question}\n\n`;

      // 选择题添加选项
      if (type === 'choice' && ex.options) {
        ex.options.forEach(option => {
          markdown += `- ${option}\n`;
        });
        markdown += '\n';
      }

      questionNum++;
    });
  });

  // 添加答案和解析
  markdown += `---\n\n### 答案与解析\n\n`;
  questionNum = 1;
  exercises.forEach(ex => {
    markdown += `**${questionNum}.** 答案：**${ex.answer}**\n\n`;
    if (ex.explanation) {
      markdown += `> ${ex.explanation}\n\n`;
    }
    questionNum++;
  });

  return markdown;
}

export default function TextbookEditorPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const textbookId = params.id as string;
  const autoGenerate = searchParams.get('autoGenerate') === 'true';
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { setContext } = useBookwormContext();

  // 数据状态
  const [textbook, setTextbook] = useState<Textbook | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // 更新书虫上下文
  useEffect(() => {
    if (textbookId) {
      setContext({
        textbookId,
        textbookTitle: textbook?.title,
        currentChapter: selectedChapter ? {
          id: selectedChapter.id,
          title: selectedChapter.title,
          content: selectedChapter.raw_text,
        } : undefined,
      });
    }
  }, [textbookId, textbook?.title, selectedChapter, setContext]);

  // 布局状态
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(220);
  const [mainSplitRatio, setMainSplitRatio] = useState(0.38); // 左侧面板占比
  const [classroomHeight, setClassroomHeight] = useState(0.65); // 课堂区域占左侧比例
  const isDraggingSidebar = useRef(false);
  const isDraggingMain = useRef(false);
  const isDraggingClassroom = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // 目录状态
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [showAddChapter, setShowAddChapter] = useState<string | null>(null);
  const [newChapterTitle, setNewChapterTitle] = useState('');

  // AI 生成状态
  const [isGeneratingContent, setIsGeneratingContent] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [outlineForm, setOutlineForm] = useState({
    topic: '',
    target_audience: '大学本科生',
    chapter_count: 8,
    // 新增：课程相关字段
    course_id: '',
    major_id: '',
  });
  const [showOutlineDialog, setShowOutlineDialog] = useState(false);
  const [isGeneratingOutline, setIsGeneratingOutline] = useState(false);

  // 新增：课程列表（用于选择课程参考大纲）
  const [courses, setCourses] = useState<any[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(false);
  
  // 生成阶段状态：idle | content | images | exercises | complete
  const [generationPhase, setGenerationPhase] = useState<'idle' | 'content' | 'images' | 'exercises' | 'complete'>('idle');
  const [generationProgress, setGenerationProgress] = useState<{ phase: string; progress: number; message: string } | null>(null);
  
  // 图片和习题生成进度状态
  const [generatingImages, setGeneratingImages] = useState<{ chapterId: string; subjectType?: string } | null>(null);
  const [generatingExercises, setGeneratingExercises] = useState<{ chapterId: string } | null>(null);
  const [generatedImageCount, setGeneratedImageCount] = useState<Record<string, number>>({});
  const [generatedExerciseCount, setGeneratedExerciseCount] = useState<Record<string, number>>({});

  // 内容模式
  const [contentMode, setContentMode] = useState<ContentMode>('preview');

  // AI助教
  const [showChat, setShowChat] = useState(false);
  const [chatMessages, setChatMessages] = useState<{ role: string; content: string }[]>([]);
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  // 课堂和图谱生成
  const [isGeneratingClassroom, setIsGeneratingClassroom] = useState(false);
  const [isGeneratingGraph, setIsGeneratingGraph] = useState(false);

  // 查重功能
  const [isCheckingPlagiarism, setIsCheckingPlagiarism] = useState(false);
  const [plagiarismReport, setPlagiarismReport] = useState<any>(null);
  const [showPlagiarismReport, setShowPlagiarismReport] = useState(false);

  // 章节同步状态机（发送章节到互动课堂）
  const classroomIframeRef = useRef<EmbeddedClassroomPlayerRef>(null);
  const [chapterSyncStatus, setChapterSyncStatus] = useState<ChapterSyncStatus>('idle');
  const [syncedContentHash, setSyncedContentHash] = useState<string>('');

  // 课堂生成状态机
  const [classroomStatus, setClassroomStatus] = useState<ClassroomStatus>('idle');
  
  // 记录正在生成课堂的章节 ID（避免用户切换章节后错误关联）
  const generatingChapterIdRef = useRef<string | null>(null);
  
  // 统一生成任务状态机
  const { createJob, currentJob, isPolling } = useGenerationJob();
  const [showJobMonitor, setShowJobMonitor] = useState(false);

  // 监听来自 iframe 的消息（课堂生成完成）
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OPENMAIC_CLASSROOM_READY') {
        const { classroomId } = event.data.payload;
        console.log('[TextbookEditor] Classroom ready:', classroomId);
        
        // 更新课堂状态
        setClassroomStatus('completed');
        
        // 使用记录的章节 ID（而不是当前选中的章节）
        const targetChapterId = generatingChapterIdRef.current;
        
        if (targetChapterId && classroomId) {
          console.log('[TextbookEditor] Associating classroom with chapter:', targetChapterId);
          
          // 更新章节的 classroom_id
          setChapters(prev => prev.map(ch => 
            ch.id === targetChapterId 
              ? { ...ch, classroom_id: classroomId }
              : ch
          ));
          
          // 如果当前选中的就是这个章节，也更新 selectedChapter
          if (selectedChapter?.id === targetChapterId) {
            setSelectedChapter(prev => prev ? { ...prev, classroom_id: classroomId } : null);
          }
          
          // 保存到数据库
          fetch('/api/chapters', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
              id: targetChapterId, 
              classroom_id: classroomId 
            }),
          }).catch(err => console.error('保存 classroom_id 失败:', err));
          
          // 清除记录
          generatingChapterIdRef.current = null;
        } else {
          console.warn('[TextbookEditor] No target chapter ID found for classroom association');
        }
        
        // 自动切换到预览模式
        setContentMode('preview');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [selectedChapter]);

  // 切换章节时，根据 classroom_id 重置课堂状态
  useEffect(() => {
    if (selectedChapter?.classroom_id) {
      setClassroomStatus('completed');
    } else {
      setClassroomStatus('idle');
    }
  }, [selectedChapter?.id, selectedChapter?.classroom_id]);

  // 检测内容变更，自动标记为 dirty
  useEffect(() => {
    if (chapterSyncStatus === 'synced' && selectedChapter) {
      const currentHash = selectedChapter.raw_text?.slice(0, 100) || '';
      if (currentHash !== syncedContentHash) {
        setChapterSyncStatus('dirty');
      }
    }
  }, [selectedChapter?.raw_text, chapterSyncStatus, syncedContentHash]);

  // 选择章节变更时，重置同步状态
  useEffect(() => {
    setChapterSyncStatus('idle');
    setSyncedContentHash('');
  }, [selectedChapter?.id]);

  // 发送章节内容到互动课堂（状态机驱动）
  const handleSendToClassroom = useCallback(async () => {
    if (!selectedChapter || !classroomIframeRef.current) return;
    if (!selectedChapter.raw_text || selectedChapter.raw_text.length < 50) return;

    setChapterSyncStatus('syncing');
    
    try {
      classroomIframeRef.current.sendChapterContext({
        id: selectedChapter.id,
        title: selectedChapter.title,
        raw_text: selectedChapter.raw_text,
      });
      
      // 记录已同步的内容指纹
      setSyncedContentHash(selectedChapter.raw_text.slice(0, 100) || '');
      setChapterSyncStatus('synced');
    } catch (error) {
      console.error('发送失败:', error);
      setChapterSyncStatus('error');
    }
  }, [selectedChapter]);

  // 重试
  const handleRetrySync = useCallback(() => {
    handleSendToClassroom();
  }, [handleSendToClassroom]);

  // 资源面板和习题
  const [showResourcePanel, setShowResourcePanel] = useState(false);
  const [showExercisePanel, setShowExercisePanel] = useState(false);
  const [showAnalyticsSidebar, setShowAnalyticsSidebar] = useState(false);
  const [showImageDialog, setShowImageDialog] = useState(false);
  const [resources, setResources] = useState<any[]>([]);
  const [isLoadingResources, setIsLoadingResources] = useState(false);
  const [imagePrompt, setImagePrompt] = useState('');
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  
  // 资源面板模式：'list' 显示资源列表，'upload' 显示上传界面
  const [resourcePanelMode, setResourcePanelMode] = useState<'list' | 'upload'>('list');
  // 资源类型筛选
  const [resourceTypeFilter, setResourceTypeFilter] = useState<'all' | 'image' | 'video' | 'audio'>('all');

  // 全屏状态
  const [isClassroomFullscreen, setIsClassroomFullscreen] = useState(false);
  const [isContentFullscreen, setIsContentFullscreen] = useState(false);

  // 当前显示内容
  const displayContent = useMemo(() => {
    if (isGeneratingContent && streamingContent) return streamingContent;
    const chapter = chapters.find(ch => ch.id === selectedChapter?.id);
    return chapter?.raw_text || '';
  }, [isGeneratingContent, streamingContent, selectedChapter?.id, chapters]);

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

  // 获取所有知识点（最小单元）列表用于翻页
  const allLeafNodes = useMemo(() => {
    const leaves: Chapter[] = [];
    const traverse = (nodes: TreeNode[]) => {
      for (const node of nodes) {
        if (node.children.length === 0) {
          leaves.push(node);
        } else {
          traverse(node.children);
        }
      }
    };
    traverse(chapterTree);
    return leaves;
  }, [chapterTree]);

  // 进度
  const progress = useMemo(() => {
    const contentChapters = chapters.filter(ch => ch.type === 'content');
    const completed = contentChapters.filter(ch => ch.raw_text && ch.raw_text.length > 50).length;
    return { total: contentChapters.length, completed };
  }, [chapters]);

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
        const leftPanel = containerRect.width * mainSplitRatio;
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
    loadData();
  }, [textbookId]);

  // 自动生成大纲
  useEffect(() => {
    if (autoGenerate && textbook && !isGeneratingOutline) {
      // 检查是否已有内容章节
      const hasContentChapters = chapters.some(ch => ch.type === 'content');
      if (!hasContentChapters) {
        // 自动触发大纲生成
        handleAutoGenerateOutline();
      }
    }
  }, [autoGenerate, textbook, chapters.length]);

  // 自动生成大纲处理函数
  const handleAutoGenerateOutline = async () => {
    if (!textbook || isGeneratingOutline) return;
    
    setIsGeneratingOutline(true);
    try {
      const metadata = textbook.metadata as any || {};
      
      const response = await fetch('/api/textbooks/generate-outline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          textbook_id: textbookId,
          topic: textbook.title,
          target_audience: metadata.target_audience || '大学本科生',
          chapter_count: metadata.chapter_count || 8,
          teaching_style: metadata.teaching_style || 'traditional',
          language_style: metadata.language_style || 'friendly',
          writing_requirements: metadata.writing_requirements || {},
        }),
      });
      
      const data = await response.json();
      if (response.ok && data.chapters) {
        setChapters(prev => [...prev, ...data.chapters]);
        setExpandedNodes(new Set(data.chapters.map((ch: Chapter) => ch.id)));
        if (data.chapters.length > 0) {
          setSelectedChapter(data.chapters.find((ch: Chapter) => ch.level === 1) || data.chapters[0]);
        }
        console.log('[TextbookEditor] 自动生成大纲成功:', data.chapters.length, '章');
        // 清除 URL 参数，避免重复生成
        router.replace(`/teacher/editor/${textbookId}`);
      }
    } catch (error) {
      console.error('[TextbookEditor] 自动生成大纲失败:', error);
    } finally {
      setIsGeneratingOutline(false);
    }
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [textbookRes, chaptersRes] = await Promise.all([
        fetch(`/api/textbooks?id=${textbookId}`),
        fetch(`/api/chapters?textbook_id=${textbookId}&full=true`)
      ]);

      if (textbookRes.ok) {
        const data = await textbookRes.json();
        setTextbook(data.textbook);
        setOutlineForm(prev => ({ ...prev, topic: data.textbook?.title || '' }));
        console.log('[TextbookEditor] Loaded textbook:', data.textbook?.title, data.textbook?.id);
      }

      if (chaptersRes.ok) {
        const data = await chaptersRes.json();
        const chaptersData = data.chapters || [];
        setChapters(chaptersData);
        
        // 调试：检查加载的章节是否有内容和图片
        const chaptersWithContent = chaptersData.filter((ch: Chapter) => ch.raw_text && ch.raw_text.length > 0);
        const chaptersWithImages = chaptersData.filter((ch: Chapter) => ch.images && ch.images.length > 0);
        
        console.log('[TextbookEditor] ========== 数据加载统计 ==========');
        console.log('[TextbookEditor] 总章节数:', chaptersData.length);
        console.log('[TextbookEditor] 有内容的章节:', chaptersWithContent.length);
        console.log('[TextbookEditor] 有图片的章节:', chaptersWithImages.length);
        
        // 检查数据完整性
        const emptyChapters = chaptersData.filter((ch: Chapter) => !ch.raw_text || ch.raw_text.length === 0);
        if (emptyChapters.length > 0) {
          console.warn('[TextbookEditor] ⚠️ 发现空章节:', emptyChapters.map((ch: Chapter) => ch.title).join(', '));
        }
        
        const chaptersWithoutImages = chaptersData.filter((ch: Chapter) => !ch.images || ch.images.length === 0);
        if (chaptersWithoutImages.length > 0 && chaptersWithContent.length > 0) {
          console.warn('[TextbookEditor] ⚠️ 有内容但无图片的章节:', chaptersWithoutImages.filter((ch: Chapter) => ch.raw_text).map((ch: Chapter) => ch.title).join(', '));
        }
        
        chaptersWithImages.forEach((ch: Chapter) => {
          console.log('[TextbookEditor] 章节 "' + ch.title + '" 有 ' + ch.images?.length + ' 张图片');
        });
        console.log('[TextbookEditor] ====================================');
        
        const contentChapters = chaptersData.filter((ch: Chapter) => ch.type === 'content');
        if (contentChapters.length > 0) {
          const firstChapter = contentChapters.find((ch: Chapter) => ch.level === 1) || contentChapters[0];
          setSelectedChapter(firstChapter);
          setExpandedNodes(new Set(contentChapters.map((ch: Chapter) => ch.id)));
        }
      }
    } catch (error) {
      console.error('加载数据失败:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadResources = async () => {
    setIsLoadingResources(true);
    try {
      const res = await fetch(`/api/resources?textbook_id=${textbookId}`);
      const data = await res.json();
      setResources(data.resources || []);
    } catch (error) {
      console.error('加载资源失败:', error);
    } finally {
      setIsLoadingResources(false);
    }
  };

  // 新增：加载课程列表
  const loadCourses = async () => {
    setLoadingCourses(true);
    try {
      const res = await fetch('/api/courses');
      const data = await res.json();
      if (data.success && data.courses) {
        setCourses(data.courses);
      }
    } catch (error) {
      console.error('加载课程列表失败:', error);
    } finally {
      setLoadingCourses(false);
    }
  };

  // 章节操作
  const handleAddChapter = async (parentId: string | null, level: number) => {
    if (!newChapterTitle.trim()) return;
    try {
      const response = await fetch('/api/chapters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ textbook_id: textbookId, title: newChapterTitle, type: 'content', parent_id: parentId, level }),
      });
      const data = await response.json();
      if (response.ok) {
        setChapters(prev => [...prev, data.chapter]);
        setNewChapterTitle('');
        setShowAddChapter(null);
        setExpandedNodes(prev => new Set([...prev, data.chapter.id]));
      }
    } catch (error) {
      console.error('添加章节失败:', error);
    }
  };

  const handleUpdateChapterTitle = async (chapterId: string) => {
    if (!editingTitle.trim()) return;
    try {
      await fetch('/api/chapters', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: chapterId, title: editingTitle }) });
      setChapters(prev => prev.map(ch => ch.id === chapterId ? { ...ch, title: editingTitle } : ch));
      setEditingChapterId(null);
      setEditingTitle('');
    } catch (error) {
      console.error('更新失败:', error);
    }
  };

  const handleDeleteChapter = async (chapterId: string) => {
    if (!confirm('确定要删除这个章节吗？子章节也会被删除。')) return;
    try {
      await fetch(`/api/chapters?id=${chapterId}`, { method: 'DELETE' });
      const deleteRecursive = (id: string) => {
        chapters.filter(ch => ch.parent_id === id).forEach(child => deleteRecursive(child.id));
        setChapters(prev => prev.filter(ch => ch.id !== id));
      };
      deleteRecursive(chapterId);
      if (selectedChapter?.id === chapterId) setSelectedChapter(null);
    } catch (error) {
      console.error('删除失败:', error);
    }
  };

  // AI 生成大纲
  const handleGenerateOutline = async () => {
    if (!outlineForm.topic.trim()) { alert('请输入教材主题'); return; }
    setIsGeneratingOutline(true);
    try {
      const response = await fetch('/api/textbooks/generate-outline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ textbook_id: textbookId, ...outlineForm, depth: 3 }),
      });
      const data = await response.json();
      if (response.ok) {
        setChapters(prev => [...prev, ...data.chapters]);
        setExpandedNodes(new Set(data.chapters.map((ch: Chapter) => ch.id)));
        setShowOutlineDialog(false);
        if (data.chapters.length > 0) {
          setSelectedChapter(data.chapters.find((ch: Chapter) => ch.level === 1) || data.chapters[0]);
        }
      } else { alert(data.error || '生成大纲失败'); }
    } catch (error) {
      console.error('生成大纲失败:', error);
      alert('生成大纲失败，请重试');
    } finally {
      setIsGeneratingOutline(false);
    }
  };

  // 流式生成内容
  const handleGenerateContent = async (chapterId?: string) => {
    const targetId = chapterId || selectedChapter?.id;
    if (!targetId) return;
    
    // 初始化生成状态
    setStreamingContent('');
    setContentMode('preview');
    setIsGeneratingContent(true);
    setGenerationPhase('content');
    setGenerationProgress({ phase: 'content', progress: 0, message: '正在初始化...' });
    
    try {
      const response = await fetch('/api/textbooks/generate-content-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chapter_id: targetId, textbook_id: textbookId }),
      });
      if (!response.ok) throw new Error('生成请求失败');
      const reader = response.body?.getReader();
      if (!reader) throw new Error('无法读取响应流');
      const decoder = new TextDecoder();
      let fullContent = '';
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value);
        for (const line of chunk.split('\n')) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              switch (data.type) {
                case 'content_chunk':
                  // 内容生成中
                  fullContent += data.content;
                  setStreamingContent(fullContent);
                  setGenerationPhase('content');
                  setGenerationProgress({ 
                    phase: 'content', 
                    progress: Math.min(90, Math.floor(fullContent.length / 50)), 
                    message: `正在生成内容... (${fullContent.length} 字)` 
                  });
                  break;
                  
                case 'continue':
                  // 续写中
                  setGenerationProgress({ 
                    phase: 'content', 
                    progress: 90, 
                    message: `检测到内容截断，正在续写 (${data.attempt}/3)...` 
                  });
                  break;
                  
                case 'generating_images':
                  // 图片生成中
                  setGenerationPhase('images');
                  setGeneratingImages({ chapterId: data.chapterId, subjectType: data.subjectType });
                  setGenerationProgress({ 
                    phase: 'images', 
                    progress: 0, 
                    message: `正在分析内容，准备生成配图 (${data.subjectType || '通用'}类型)...` 
                  });
                  break;
                  
                case 'image_generating':
                  // 单张图片生成进度
                  setGenerationProgress({ 
                    phase: 'images', 
                    progress: data.progress || 50, 
                    message: `正在生成配图 ${data.current}/${data.total}...` 
                  });
                  break;
                  
                case 'images_complete':
                  // 图片生成完成
                  setGeneratingImages(null);
                  setGeneratedImageCount(prev => ({ ...prev, [targetId]: data.imageCount }));
                  setGenerationProgress({ 
                    phase: 'images', 
                    progress: 100, 
                    message: `配图生成完成 (${data.imageCount} 张)` 
                  });
                  // 重新获取章节图片
                  fetch(`/api/chapters?id=${targetId}`)
                    .then(res => res.json())
                    .then(response => {
                      const chapterData = response.chapter;
                      if (chapterData?.images && Array.isArray(chapterData.images)) {
                        setChapters(prev => prev.map(ch => ch.id === targetId ? { ...ch, images: chapterData.images } : ch));
                        // 更新当前选中的章节
                        if (selectedChapter?.id === targetId) {
                          setSelectedChapter(prev => prev ? { ...prev, images: chapterData.images } : null);
                        }
                        console.log(`[图片加载] 章节 ${targetId} 加载了 ${chapterData.images.length} 张图片`);
                      }
                    })
                    .catch(err => console.error('获取章节图片失败:', err));
                  break;
                  
                case 'generating_exercises':
                  // 习题生成中
                  setGenerationPhase('exercises');
                  setGeneratingExercises({ chapterId: data.chapterId });
                  setGenerationProgress({ 
                    phase: 'exercises', 
                    progress: 0, 
                    message: '正在分析内容，准备生成习题...' 
                  });
                  break;
                  
                case 'exercises_complete':
                  // 习题生成完成
                  setGeneratingExercises(null);
                  setGeneratedExerciseCount(prev => ({ ...prev, [targetId]: data.exerciseCount }));
                  setGenerationProgress({ 
                    phase: 'exercises', 
                    progress: 100, 
                    message: `习题生成完成 (${data.exerciseCount} 道)` 
                  });
                  break;
                  
                case 'complete':
                  // 全部完成
                  setChapters(prev => prev.map(ch => ch.id === targetId ? { ...ch, raw_text: fullContent } : ch));
                  setGenerationPhase('complete');
                  setGenerationProgress({ 
                    phase: 'complete', 
                    progress: 100, 
                    message: '生成完成！' 
                  });
                  setGeneratingImages(null);
                  setGeneratingExercises(null);
                  break;
                  
                case 'error':
                  throw new Error(data.error || '生成失败');
              }
            } catch (e) { 
              if (e instanceof Error) throw e;
              /* ignore parse errors */
            }
          }
        }
      }
    } catch (error) {
      console.error('生成内容失败:', error);
      alert(error instanceof Error ? error.message : '生成内容失败');
      setGenerationPhase('idle');
      setGenerationProgress(null);
      setGeneratingImages(null);
      setGeneratingExercises(null);
    } finally {
      setIsGeneratingContent(false);
      // 保持 streamingContent 一段时间让用户看到结果
      setTimeout(() => {
        setStreamingContent('');
        setGenerationPhase('idle');
        setGenerationProgress(null);
      }, 2000);
    }
  };

  // 停止生成
  const handleStopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsGeneratingContent(false);
    setBatchProgress(null);
    setStreamingContent('');
    setGeneratingImages(null);
    setGeneratingExercises(null);
  }, []);

  // 批量生成
  const handleGenerateAllContent = async () => {
    const contentChapters = chapters.filter(ch => ch.type === 'content' && (!ch.raw_text || ch.raw_text.length < 50));
    if (contentChapters.length === 0) { alert('所有章节已有内容'); return; }
    
    // 创建新的 AbortController
    abortControllerRef.current = new AbortController();
    setIsGeneratingContent(true);
    setBatchProgress({ current: 0, total: contentChapters.length });
    
    try {
      const response = await fetch('/api/textbooks/generate-content-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ textbook_id: textbookId, generate_all: true }),
        signal: abortControllerRef.current.signal,
      });
      if (!response.ok) throw new Error('生成请求失败');
      const reader = response.body?.getReader();
      if (!reader) throw new Error('无法读取响应流');
      const decoder = new TextDecoder();
      let currentContent = '';
      let currentChapterId = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value);
        for (const line of chunk.split('\n')) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.type === 'chapter_start') {
                setBatchProgress(data.progress);
                currentChapterId = data.chapterId;
                const chapter = chapters.find(ch => ch.id === data.chapterId);
                if (chapter) setSelectedChapter(chapter);
                currentContent = '';
              } else if (data.type === 'content_chunk') {
                currentContent += data.content;
                setStreamingContent(currentContent);
              } else if (data.type === 'chapter_complete') {
                // 使用事件中的 chapterId 而不是闭包变量
                const chapterId = data.chapterId || currentChapterId;
                setChapters(prev => prev.map(ch => ch.id === chapterId ? { ...ch, raw_text: currentContent } : ch));
                console.log(`[TextbookEditor] 章节生成完成: ${chapterId}, 内容长度: ${currentContent.length}`);
              } else if (data.type === 'error') {
                console.error('[TextbookEditor] 生成错误:', data.error);
              } else if (data.type === 'generating_images') {
                // 开始生成图片
                setGeneratingImages({ chapterId: data.chapterId, subjectType: data.subjectType });
              } else if (data.type === 'images_complete') {
                // 图片生成完成
                setGeneratingImages(null);
                setGeneratedImageCount(prev => ({ ...prev, [data.chapterId]: data.imageCount }));
                // 重新获取章节图片
                fetch(`/api/chapters?id=${data.chapterId}`)
                  .then(res => res.json())
                  .then(response => {
                    const chapterData = response.chapter;
                    if (chapterData?.images && Array.isArray(chapterData.images)) {
                      setChapters(prev => prev.map(ch => ch.id === data.chapterId ? { ...ch, images: chapterData.images } : ch));
                      // 更新当前选中的章节
                      if (selectedChapter?.id === data.chapterId) {
                        setSelectedChapter(prev => prev ? { ...prev, images: chapterData.images } : null);
                      }
                      console.log(`[图片加载] 章节 ${data.chapterId} 加载了 ${chapterData.images.length} 张图片`);
                    }
                  })
                  .catch(err => console.error('获取章节图片失败:', err));
              } else if (data.type === 'generating_exercises') {
                // 开始生成习题
                setGeneratingExercises({ chapterId: data.chapterId });
              } else if (data.type === 'exercises_complete') {
                // 习题生成完成
                setGeneratingExercises(null);
                setGeneratedExerciseCount(prev => ({ ...prev, [data.chapterId]: data.exerciseCount }));
              } else if (data.type === 'all_complete') {
                // 全部生成完成，重新加载数据确保与数据库同步
                console.log('[TextbookEditor] 全部章节生成完成，重新加载数据...');
                loadData();
              }
            } catch (e) { /* ignore */ }
          }
        }
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        console.log('生成已取消');
      } else {
        console.error('批量生成失败:', error);
      }
    } finally {
      abortControllerRef.current = null;
      setIsGeneratingContent(false);
      setBatchProgress(null);
      setStreamingContent('');
      setGeneratingImages(null);
      setGeneratingExercises(null);
    }
  };

  // 使用状态机的一键生成（后台执行）
  const handleGenerateAllWithStateMachine = async () => {
    try {
      setShowJobMonitor(true);
      
      // 调用新的状态机 API
      const response = await fetch('/api/textbooks/generate-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          textbookId,
          options: {
            content: true,
            images: true,
            exercises: true,
            graphs: true,
            classroom: false, // 课堂需要内容先生成完成
          },
        }),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || '创建任务失败');
      }
      
      console.log('[TextbookEditor] Created generation jobs:', data);
      
      // 如果有任务，自动打开监控面板
      if (data.totalJobs > 0) {
        setShowJobMonitor(true);
      }
      
    } catch (error) {
      console.error('创建生成任务失败:', error);
      alert(error instanceof Error ? error.message : '创建任务失败');
    }
  };

  // 生成互动课堂（使用状态机）
  const handleGenerateClassroom = useCallback(async () => {
    if (!selectedChapter) { alert('请先选择一个章节'); return; }
    const chapter = chapters.find(ch => ch.id === selectedChapter.id);
    if (!chapter?.raw_text || chapter.raw_text.length < 100) { alert('章节内容不足，请先生成章节内容'); return; }
    if (chapter.classroom_id) {
      const confirmed = confirm('该章节已生成互动课堂，是否要重新生成？');
      if (!confirmed) return;
    }
    
    // 记录正在生成课堂的章节 ID（避免用户切换章节后错误关联）
    generatingChapterIdRef.current = selectedChapter.id;
    console.log('[TextbookEditor] Starting classroom generation for chapter:', selectedChapter.id);
    
    setShowJobMonitor(true);
    setIsGeneratingClassroom(true);
    
    try {
      // 使用新的状态机 API 创建任务
      const response = await fetch('/api/generation/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'chapter_classroom',
          entityType: 'chapter',
          entityId: selectedChapter.id,
          input: {
            textbookId,
            chapterId: selectedChapter.id,
            enableTTS: true,
            enableImages: true,
          },
        }),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || '创建任务失败');
      }
      
      console.log('[TextbookEditor] Created classroom job:', data.job);
      
      // 任务会在后台执行，通过 GenerationJobMonitor 监控进度
      
    } catch (error) {
      console.error('创建课堂任务失败:', error);
      alert(error instanceof Error ? error.message : '创建任务失败');
      setIsGeneratingClassroom(false);
    }
  }, [selectedChapter, chapters, textbookId]);

  // 生成图谱
  const handleGenerateGraphs = async () => {
    if (!selectedChapter || selectedChapter.type !== 'content') return;
    setIsGeneratingGraph(true);
    try {
      const response = await fetch('/api/textbooks/generate-graphs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chapter_id: selectedChapter.id, content: selectedChapter.raw_text }),
      });
      const data = await response.json();
      if (response.ok) {
        setSelectedChapter(prev => prev ? { ...prev, knowledge_graph: data.knowledge_graph, problem_graph: data.problem_graph, ability_graph: data.ability_graph } : null);
        setChapters(prev => prev.map(ch => ch.id === selectedChapter.id ? { ...ch, knowledge_graph: data.knowledge_graph, problem_graph: data.problem_graph, ability_graph: data.ability_graph } : ch));
      }
    } catch (error) {
      console.error('生成图谱失败:', error);
    } finally {
      setIsGeneratingGraph(false);
    }
  };

  // 查重检测
  const handlePlagiarismCheck = async (chapterOnly: boolean = false) => {
    if (!textbookId) return;
    
    // 检查是否有内容
    const chaptersWithContent = chapters.filter(ch => ch.raw_text && ch.raw_text.length > 100);
    if (chaptersWithContent.length === 0) {
      alert('教材内容不足，请先生成内容');
      return;
    }
    
    setIsCheckingPlagiarism(true);
    setPlagiarismReport(null);
    
    try {
      const response = await fetch('/api/textbooks/plagiarism-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          textbook_id: textbookId,
          chapter_id: chapterOnly ? selectedChapter?.id : undefined,
          threshold: 0.3,
          max_segments: 20,
        }),
      });
      
      const data = await response.json();
      
      if (response.ok && data.success) {
        setPlagiarismReport(data.report);
        setShowPlagiarismReport(true);
      } else {
        throw new Error(data.error || '查重失败');
      }
    } catch (error) {
      console.error('查重失败:', error);
      alert(error instanceof Error ? error.message : '查重失败');
    } finally {
      setIsCheckingPlagiarism(false);
    }
  };

  // 保存章节
  const saveChapter = async (chapter: Chapter) => {
    setIsSaving(true);
    try {
      await fetch('/api/chapters', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: chapter.id, title: chapter.title, raw_text: chapter.raw_text }) });
    } catch (error) {
      console.error('保存失败:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const updateContent = (content: string) => {
    if (!selectedChapter) return;
    setChapters(prev => {
      const updated = prev.map(ch => ch.id === selectedChapter.id ? { ...ch, raw_text: content } : ch);
      const updatedChapter = updated.find(ch => ch.id === selectedChapter.id);
      if (updatedChapter) setSelectedChapter(updatedChapter);
      return updated;
    });
    clearTimeout((window as any).autoSaveTimeout);
    (window as any).autoSaveTimeout = setTimeout(() => {
      const chapter = chapters.find(ch => ch.id === selectedChapter.id);
      if (chapter) saveChapter({ ...chapter, raw_text: content });
    }, 1500);
  };

  // 插入图片
  const insertImage = (url: string, alt: string = '图片') => {
    const markdown = `![${alt}](${url})\n`;
    updateContent(displayContent + '\n' + markdown);
    setShowResourcePanel(false);
  };

  // 插入视频
  const insertVideo = (url: string, title: string = '视频') => {
    const markdown = `\n<video controls style="max-width: 100%; border-radius: 8px;">\n  <source src="${url}" type="video/mp4">\n  您的浏览器不支持视频播放\n</video>\n\n**${title}**\n`;
    updateContent(displayContent + '\n' + markdown);
    setShowResourcePanel(false);
  };

  // 插入音频
  const insertAudio = (url: string, title: string = '音频') => {
    const markdown = `\n<audio controls style="width: 100%;">\n  <source src="${url}" type="audio/mpeg">\n  您的浏览器不支持音频播放\n</audio>\n\n**${title}**\n`;
    updateContent(displayContent + '\n' + markdown);
    setShowResourcePanel(false);
  };

  // 根据资源类型插入内容
  const insertResource = (resource: { file_url: string; title: string; type: string }) => {
    switch (resource.type) {
      case 'image':
        insertImage(resource.file_url, resource.title);
        break;
      case 'video':
        insertVideo(resource.file_url, resource.title);
        break;
      case 'audio':
        insertAudio(resource.file_url, resource.title);
        break;
      default:
        // 默认作为链接插入
        updateContent(displayContent + `\n[${resource.title}](${resource.file_url})\n`);
        setShowResourcePanel(false);
    }
  };

  // 处理资源上传完成
  const handleResourceUploadComplete = (resource: UploadedResource) => {
    // 刷新资源列表
    loadResources();
    // 自动插入到内容中
    insertResource(resource);
  };

  // AI生成图片
  const handleGenerateImage = async () => {
    if (!imagePrompt.trim()) return;
    setIsGeneratingImage(true);
    try {
      const response = await fetch('/api/resources/ai-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: imagePrompt, textbook_id: textbookId, chapter_id: selectedChapter?.id, title: imagePrompt.substring(0, 50), category: '插图' }),
      });
      const data = await response.json();
      if (response.ok) {
        insertImage(data.imageUrl, imagePrompt.substring(0, 30));
        setShowImageDialog(false);
        setImagePrompt('');
        loadResources();
      } else { alert(data.error || '生成失败'); }
    } catch (error) {
      console.error('AI生成图片失败:', error);
      alert('生成失败');
    } finally {
      setIsGeneratingImage(false);
    }
  };

  // AI助教
  const sendChatMessage = async () => {
    if (!chatInput.trim()) return;
    const userMessage = chatInput.trim();
    setChatMessages([...chatMessages, { role: 'user', content: userMessage }]);
    setChatInput('');
    try {
      const response = await fetch('/api/textbooks/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ textbook_id: textbookId, student_id: 'teacher', message: userMessage }),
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
    const hasContent = node.raw_text && node.raw_text.length > 50;
    const hasClassroom = !!node.classroom_id;
    const hasImages = (node.images && node.images.length > 0) || generatedImageCount[node.id] > 0;
    const hasExercises = generatedExerciseCount[node.id] > 0;
    const isGeneratingImg = generatingImages?.chapterId === node.id;
    const isGeneratingEx = generatingExercises?.chapterId === node.id;
    const level = node.level || 1;
    const isEditing = editingChapterId === node.id;
    const isAddingChild = showAddChapter === node.id;

    return (
      <div key={node.id}>
        <div onClick={() => !isEditing && setSelectedChapter(node)} className={cn('group flex items-center gap-1.5 py-1.5 px-2 rounded-lg cursor-pointer transition-all', isSelected ? 'bg-indigo-100 border-l-2 border-indigo-500' : 'hover:bg-gray-100')} style={{ paddingLeft: `${depth * 12 + 8}px` }}>
          {hasChildren ? (
            <button onClick={(e) => { e.stopPropagation(); toggleExpand(node.id); }} className="p-0.5">
              {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-gray-400" /> : <ChevronRight className="w-3.5 h-3.5 text-gray-400" />}
            </button>
          ) : <span className="w-4" />}
          <span className={cn('text-[9px] font-bold px-1 py-0.5 rounded', level === 1 && 'bg-indigo-100 text-indigo-700', level === 2 && 'bg-blue-100 text-blue-700', level === 3 && 'bg-gray-100 text-gray-600')}>
            {level === 1 ? '章' : level === 2 ? '节' : '点'}
          </span>
          {isEditing ? (
            <input autoFocus value={editingTitle} onChange={(e) => setEditingTitle(e.target.value)} onBlur={() => handleUpdateChapterTitle(node.id)} onKeyDown={(e) => { if (e.key === 'Enter') handleUpdateChapterTitle(node.id); if (e.key === 'Escape') { setEditingChapterId(null); setEditingTitle(''); } }} onClick={(e) => e.stopPropagation()} className="flex-1 px-1.5 py-0.5 text-xs border border-indigo-300 rounded outline-none" />
          ) : (
            <span className="flex-1 text-xs text-gray-700 line-clamp-2 hover:line-clamp-none transition-all" title={node.title}>{node.title}</span>
          )}
          <div className="hidden group-hover:flex items-center gap-0.5">
            {level < 3 && <button onClick={(e) => { e.stopPropagation(); setShowAddChapter(node.id); }} className="p-0.5 hover:bg-indigo-100 rounded"><Plus className="w-3 h-3 text-indigo-500" /></button>}
            <button onClick={(e) => { e.stopPropagation(); setEditingChapterId(node.id); setEditingTitle(node.title); }} className="p-0.5 hover:bg-blue-100 rounded"><Edit3 className="w-3 h-3 text-blue-500" /></button>
            <button onClick={(e) => { e.stopPropagation(); handleDeleteChapter(node.id); }} className="p-0.5 hover:bg-red-100 rounded"><Trash2 className="w-3 h-3 text-red-500" /></button>
          </div>
          <div className="flex items-center gap-0.5">
            {/* 图片状态 */}
            {isGeneratingImg && <span title="生成图片中..."><Loader2 className="w-3 h-3 text-amber-500 animate-spin" /></span>}
            {hasImages && !isGeneratingImg && <span className="w-3 h-3 text-amber-500" title={`已生成${generatedImageCount[node.id] || node.images?.length || 0}张图片`}>🖼</span>}
            {/* 习题状态 */}
            {isGeneratingEx && <span title="生成习题中..."><Loader2 className="w-3 h-3 text-green-500 animate-spin" /></span>}
            {hasExercises && !isGeneratingEx && <span className="w-3 h-3 text-green-500" title={`已生成${generatedExerciseCount[node.id]}道习题`}>📝</span>}
            {/* 课堂状态 */}
            {hasClassroom && <span className="w-3 h-3 text-purple-500" title="已生成课堂">📹</span>}
            {/* 内容状态 */}
            {hasContent ? <span title="已生成内容"><Check className="w-3 h-3 text-green-500" /></span> : <span className="w-3 h-3 rounded-full border border-gray-300" title="待生成内容" />}
          </div>
        </div>
        {isAddingChild && (
          <div className="flex items-center gap-1 py-1.5 px-2 bg-indigo-50" style={{ paddingLeft: `${(depth + 1) * 12 + 8}px` }}>
            <input autoFocus value={newChapterTitle} onChange={(e) => setNewChapterTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') handleAddChapter(node.id, level + 1); if (e.key === 'Escape') { setShowAddChapter(null); setNewChapterTitle(''); } }} placeholder="标题..." className="flex-1 px-1.5 py-0.5 text-xs border border-indigo-300 rounded" />
            <button onClick={() => handleAddChapter(node.id, level + 1)} className="p-0.5 bg-indigo-500 text-white rounded"><Check className="w-3 h-3" /></button>
            <button onClick={() => { setShowAddChapter(null); setNewChapterTitle(''); }} className="p-0.5 bg-gray-200 rounded"><X className="w-3 h-3" /></button>
          </div>
        )}
        {hasChildren && isExpanded && <div>{node.children.map(child => renderNode(child, depth + 1))}</div>}
      </div>
    );
  };

  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-indigo-500" /></div>;
  }

  return (
    <div ref={containerRef} className="h-screen flex flex-col bg-gray-50 overflow-hidden">
      {/* Header */}
      <header className="h-14 px-4 flex items-center justify-between bg-white border-b border-gray-200 shrink-0 z-20">
        <div className="flex items-center gap-3">
          <button onClick={() => setSidebarCollapsed(!sidebarCollapsed)} className="p-2 rounded-lg hover:bg-gray-100" title={sidebarCollapsed ? '展开目录' : '收起目录'}>
            {sidebarCollapsed ? <PanelLeft className="w-5 h-5 text-gray-500" /> : <PanelLeftClose className="w-5 h-5 text-gray-500" />}
          </button>
          <button onClick={() => router.push('/teacher')} className="p-2 rounded-lg hover:bg-gray-100">
            <ArrowLeft className="w-5 h-5 text-gray-500" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
              <BookOpen className="w-4 h-4 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-gray-800">{textbook?.title || '教学资源编辑'}</h1>
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500">进度: {progress.completed}/{progress.total}</span>
                {isSaving && <span className="text-xs text-indigo-500">保存中...</span>}
              </div>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowOutlineDialog(true)} className="px-3 py-1.5 text-xs font-bold text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100">大纲</button>
          
          {/* 任务监控按钮 */}
          {(currentJob || showJobMonitor) && (
            <button 
              onClick={() => setShowJobMonitor(!showJobMonitor)} 
              className={cn(
                "px-3 py-1.5 text-xs font-bold rounded-lg flex items-center gap-1",
                showJobMonitor ? "text-blue-600 bg-blue-50" : "text-gray-600 bg-gray-50 hover:bg-gray-100"
              )}
            >
              {isPolling && <Loader2 className="w-3 h-3 animate-spin" />}
              任务状态
            </button>
          )}
          
          {isGeneratingContent ? (
            <button 
              onClick={handleStopGeneration} 
              className="px-3 py-1.5 text-xs font-bold text-red-600 bg-red-50 rounded-lg hover:bg-red-100 flex items-center gap-1 animate-pulse"
            >
              <Square className="w-3 h-3" /> 停止 {batchProgress && <span className="ml-1">({batchProgress.current}/{batchProgress.total})</span>}
            </button>
          ) : (
            <>
              <button onClick={handleGenerateAllContent} className="px-3 py-1.5 text-xs font-bold text-purple-600 bg-purple-50 rounded-lg hover:bg-purple-100 flex items-center gap-1">
                <Wand2 className="w-3 h-3" /> 一键生成
              </button>
              <button onClick={handleGenerateAllWithStateMachine} className="px-3 py-1.5 text-xs font-bold text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 flex items-center gap-1" title="后台生成，可关闭页面">
                <Sparkles className="w-3 h-3" /> 后台生成
              </button>
            </>
          )}
          
          {/* 查重按钮 */}
          <button 
            onClick={() => handlePlagiarismCheck(false)} 
            disabled={isCheckingPlagiarism}
            className="px-3 py-1.5 text-xs font-bold text-orange-600 bg-orange-50 rounded-lg hover:bg-orange-100 flex items-center gap-1 disabled:opacity-50"
            title="基于互联网搜索的查重检测"
          >
            {isCheckingPlagiarism ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin" /> 查重中...
              </>
            ) : (
              <>
                <Search className="w-3 h-3" /> 查重
              </>
            )}
          </button>
          
          {/* 课程分析按钮 */}
          <button 
            onClick={() => setShowAnalyticsSidebar(!showAnalyticsSidebar)} 
            className={cn(
              "px-3 py-1.5 text-xs font-bold rounded-lg flex items-center gap-1",
              showAnalyticsSidebar 
                ? "text-green-600 bg-green-50" 
                : "text-green-700 bg-green-50 hover:bg-green-100"
            )}
            title="查看课程数据分析"
          >
            <TrendingUp className="w-3 h-3" />
            课程分析
          </button>
          
          <button onClick={() => router.push(`/teacher/publish/${textbookId}`)} className="px-4 py-1.5 text-xs font-bold bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-full">发布</button>
        </div>
      </header>

      {/* 任务监控面板 */}
      {showJobMonitor && (
        <div className="border-b bg-gray-50 p-3">
          <GenerationJobMonitor 
            textbookId={textbookId}
            onJobComplete={async (job) => {
              console.log('[TextbookEditor] Job completed:', job);
              // 刷新数据
              loadData();
              
              // 如果是互动课堂生成任务，保存 classroom_id 到章节
              if (job.job_type === 'chapter_classroom' && job.entity_id) {
                try {
                  // 从互动课堂任务获取 classroom_id
                  const jobRes = await fetch(`/api/generate-classroom/${job.id}`);
                  if (jobRes.ok) {
                    const jobData = await jobRes.json();
                    if (jobData.result?.classroomId) {
                      await fetch('/api/chapters', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ 
                          id: job.entity_id, 
                          classroom_id: jobData.result.classroomId 
                        }),
                      });
                      console.log('[TextbookEditor] Saved classroom_id to chapter:', job.entity_id);
                    }
                  }
                } catch (error) {
                  console.error('[TextbookEditor] Failed to save classroom_id:', error);
                }
              }
            }}
            onJobFailed={(job) => {
              console.error('[TextbookEditor] Job failed:', job);
            }}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <AnimatePresence>
          {!sidebarCollapsed && (
            <motion.aside initial={{ width: 0 }} animate={{ width: sidebarWidth }} exit={{ width: 0 }} className="bg-white border-r border-gray-200 flex flex-col shrink-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto py-2">{chapterTree.map(node => renderNode(node))}</div>
              <div className="p-2 border-t border-gray-200">
                <button onClick={() => setShowAddChapter('root')} className="w-full py-1.5 text-xs text-indigo-500 hover:bg-indigo-50 rounded flex items-center justify-center gap-1">
                  <Plus className="w-3 h-3" /> 添加章
                </button>
              </div>
              {/* 拖动手柄 */}
              <div onMouseDown={startDraggingSidebar} className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-indigo-400 transition-colors" />
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Left Panel: Classroom + Graph */}
        <div style={{ width: sidebarCollapsed ? `${mainSplitRatio * 100}%` : `calc(${mainSplitRatio * 100}% - ${sidebarWidth}px)` }} className="flex flex-col shrink-0 min-w-[300px]">
          {/* 互动课堂 - 16:9 比例区域 */}
          <div style={{ height: `${classroomHeight * 100}%` }} className="p-2 shrink-0">
            <div className="h-full bg-white rounded-xl shadow-sm overflow-hidden">
              <EmbeddedClassroomPlayer 
                ref={classroomIframeRef}
                classroomId={selectedChapter?.classroom_id || null}
                mode={contentMode}
                onGenerate={handleGenerateClassroom} 
                isGenerating={isGeneratingClassroom} 
              />
            </div>
          </div>
          
          {/* 拖动分割线 */}
          <div onMouseDown={startDraggingClassroom} className="h-1.5 cursor-row-resize hover:bg-indigo-400 transition-colors mx-2 rounded-full bg-gray-200 shrink-0" />
          
          {/* 知识图谱 */}
          <div className="flex-1 p-2 overflow-hidden">
            <KnowledgeGraphViewer knowledgeGraph={selectedChapter?.knowledge_graph} problemGraph={selectedChapter?.problem_graph} abilityGraph={selectedChapter?.ability_graph} onGenerate={handleGenerateGraphs} isGenerating={isGeneratingGraph} />
          </div>
        </div>

        {/* 拖动分割线 */}
        <div onMouseDown={startDraggingMain} className="w-1.5 cursor-col-resize hover:bg-indigo-400 transition-colors shrink-0 bg-gray-200 z-10" />

        {/* Right Panel: Content */}
        <div className="flex-1 flex flex-col overflow-hidden bg-white">
          {/* 发送至互动课堂工具栏 - 预览和编辑模式都可用 */}
          {selectedChapter && selectedChapter.raw_text && selectedChapter.raw_text.length >= 50 && (
            <div className="px-4 py-2 border-b border-gray-100 bg-gray-50/80 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500">当前章节：</span>
                <span className="text-xs font-medium text-gray-700 truncate max-w-[200px]">{selectedChapter.title}</span>
              </div>
              <div className="flex items-center gap-2">
                {/* 状态机驱动的状态指示 */}
                {chapterSyncStatus === 'idle' && (
                  <span className="text-xs text-gray-400">未同步</span>
                )}
                {chapterSyncStatus === 'syncing' && (
                  <span className="text-xs text-blue-600 flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    同步中...
                  </span>
                )}
                {chapterSyncStatus === 'synced' && (
                  <span className="text-xs text-green-600 flex items-center gap-1">
                    <Check className="w-3 h-3" />
                    已同步至互动课堂
                  </span>
                )}
                {chapterSyncStatus === 'dirty' && (
                  <span className="text-xs text-amber-600">内容已变更，需重新发送</span>
                )}
                {chapterSyncStatus === 'error' && (
                  <span className="text-xs text-red-600">同步失败</span>
                )}
                
                {/* 按钮 */}
                {chapterSyncStatus === 'error' ? (
                  <button
                    onClick={handleRetrySync}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg flex items-center gap-1.5 bg-red-500 text-white hover:bg-red-600 shadow-sm"
                  >
                    <Send className="w-3 h-3" />
                    重试
                  </button>
                ) : (
                  <button
                    onClick={handleSendToClassroom}
                    disabled={chapterSyncStatus === 'syncing'}
                    className={cn(
                      "px-3 py-1.5 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-all",
                      chapterSyncStatus !== 'syncing'
                        ? chapterSyncStatus === 'dirty' 
                          ? "bg-amber-500 text-white hover:bg-amber-600 shadow-sm"
                          : "bg-indigo-500 text-white hover:bg-indigo-600 shadow-sm"
                        : "bg-gray-200 text-gray-400 cursor-not-allowed"
                    )}
                    title="发送到互动课堂"
                  >
                    <Send className="w-3 h-3" />
                    发送至互动课堂
                  </button>
                )}
              </div>
            </div>
          )}
          <ContentPageViewer
            content={displayContent}
            mode={contentMode}
            onModeChange={setContentMode}
            onContentChange={updateContent}
            onGenerate={() => handleGenerateContent()}
            isGenerating={isGeneratingContent}
            showEditToolbar={true}
            onOpenImageDialog={() => { setImagePrompt(''); setShowImageDialog(true); }}
            onOpenResourcePanel={() => { loadResources(); setShowResourcePanel(true); setResourcePanelMode('list'); setResourceTypeFilter('all'); }}
            onOpenExercisePanel={() => setShowExercisePanel(true)}
            showFullscreen={isContentFullscreen}
            onToggleFullscreen={() => setIsContentFullscreen(!isContentFullscreen)}
            isTeacherPreview={true}
            chapterId={selectedChapter?.id}
            images={selectedChapter?.images || []}
            isGeneratingImages={generatingImages?.chapterId === selectedChapter?.id}
            isGeneratingExercises={generatingExercises?.chapterId === selectedChapter?.id}
          />
          
          {/* 生成进度条 */}
          {generationPhase !== 'idle' && (
            <div className="px-4 py-2 border-t border-gray-100 bg-gray-50 shrink-0">
              <GenerationProgressBar 
                phase={generationPhase} 
                progress={generationProgress || undefined}
                compact={true}
              />
            </div>
          )}
          
          {/* 节点翻页控制 */}
          <div className="h-12 px-4 flex items-center justify-between border-t border-gray-100 bg-gray-50 shrink-0">
            <button onClick={goToPrevNode} disabled={!selectedChapter || allLeafNodes.findIndex((n: Chapter) => n.id === selectedChapter.id) === 0} className="px-3 py-1.5 text-xs font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-30 flex items-center gap-1">
              ◀ 上一知识点
            </button>
            <span className="text-xs text-gray-500">
              {selectedChapter ? `${allLeafNodes.findIndex((n: Chapter) => n.id === selectedChapter.id) + 1} / ${allLeafNodes.length}` : ''}
            </span>
            <button onClick={goToNextNode} disabled={!selectedChapter || allLeafNodes.findIndex((n: Chapter) => n.id === selectedChapter.id) >= allLeafNodes.length - 1} className="px-3 py-1.5 text-xs font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-30 flex items-center gap-1">
              下一知识点 ▶
            </button>
          </div>
        </div>
      </div>

      {/* AI助教按钮 */}
      <button onClick={() => setShowChat(!showChat)} className={cn('fixed bottom-4 right-4 p-3 rounded-full shadow-lg z-30', showChat ? 'bg-green-500 text-white' : 'bg-white text-gray-600 hover:bg-gray-100')}>
        <Send className="w-5 h-5" />
      </button>

      {/* AI助教面板 */}
      <AnimatePresence>
        {showChat && (
          <motion.aside initial={{ width: 0, opacity: 0 }} animate={{ width: 300, opacity: 1 }} exit={{ width: 0, opacity: 0 }} className="fixed right-0 top-14 bottom-0 bg-white border-l border-gray-200 flex flex-col z-30 shadow-xl">
            <div className="h-10 px-4 flex items-center border-b border-gray-200"><span className="text-xs font-bold text-gray-500">AI 助教</span></div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {chatMessages.length === 0 ? <div className="text-center py-8 text-gray-400 text-sm">有问题？随时问我</div> : chatMessages.map((msg, i) => <div key={i} className={cn('p-2 rounded-lg text-sm', msg.role === 'user' ? 'bg-green-50 text-green-800 ml-6' : 'bg-gray-100 text-gray-700 mr-6')}>{msg.content}</div>)}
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

      {/* 大纲对话框 */}
      <AnimatePresence>
        {showOutlineDialog && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowOutlineDialog(false)}>
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }} className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold">AI 生成大纲</h3>
                <button onClick={() => setShowOutlineDialog(false)} className="p-1 hover:bg-gray-100 rounded"><X className="w-4 h-4" /></button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium mb-1">教学资源主题 *</label>
                  <input value={outlineForm.topic} onChange={(e) => setOutlineForm(prev => ({ ...prev, topic: e.target.value }))} className="w-full px-3 py-2 border border-gray-200 rounded-lg outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">适用对象</label>
                  <input value={outlineForm.target_audience} onChange={(e) => setOutlineForm(prev => ({ ...prev, target_audience: e.target.value }))} className="w-full px-3 py-2 border border-gray-200 rounded-lg outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">章节数量</label>
                  <input type="number" value={outlineForm.chapter_count} onChange={(e) => setOutlineForm(prev => ({ ...prev, chapter_count: parseInt(e.target.value) || 8 }))} className="w-full px-3 py-2 border border-gray-200 rounded-lg outline-none" />
                </div>
                {/* 新增：课程选择器 */}
                <div>
                  <label className="block text-sm font-medium mb-1">参考课程大纲（可选）</label>
                  <select
                    value={outlineForm.course_id}
                    onChange={(e) => {
                      const selectedCourse = courses.find(c => c.id === e.target.value);
                      setOutlineForm(prev => ({
                        ...prev,
                        course_id: e.target.value,
                        major_id: selectedCourse?.major_id || '',
                      }));
                    }}
                    onClick={() => {
                      // 首次点击时加载课程列表
                      if (courses.length === 0 && !loadingCourses) {
                        loadCourses();
                      }
                    }}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg outline-none"
                  >
                    <option value="">不参考课程大纲</option>
                    {loadingCourses ? (
                      <option value="" disabled>加载中...</option>
                    ) : (
                      courses.map((course) => (
                        <option key={course.id} value={course.id}>
                          {course.name} ({course.code})
                        </option>
                      ))
                    )}
                  </select>
                  <p className="text-xs text-gray-500 mt-1">选择课程后，教学资源大纲将参考该课程的教学大纲生成</p>
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button onClick={() => setShowOutlineDialog(false)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">取消</button>
                <button onClick={handleGenerateOutline} disabled={isGeneratingOutline} className="px-4 py-2 text-sm bg-indigo-500 text-white rounded-lg disabled:opacity-50">{isGeneratingOutline ? '生成中...' : '生成大纲'}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI生图对话框 */}
      <AnimatePresence>
        {showImageDialog && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowImageDialog(false)}>
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }} className="bg-white rounded-xl shadow-xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-4"><h3 className="text-lg font-bold">AI 生成图片</h3><button onClick={() => setShowImageDialog(false)} className="p-1 hover:bg-gray-100 rounded"><X className="w-4 h-4" /></button></div>
              <div><label className="block text-sm font-medium mb-1">图片描述</label><textarea value={imagePrompt} onChange={(e) => setImagePrompt(e.target.value)} placeholder="描述你想要生成的图片..." rows={3} className="w-full px-3 py-2 border border-gray-200 rounded-lg outline-none" /></div>
              <div className="mt-4 flex justify-end gap-2">
                <button onClick={() => setShowImageDialog(false)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">取消</button>
                <button onClick={handleGenerateImage} disabled={isGeneratingImage || !imagePrompt.trim()} className="px-4 py-2 text-sm bg-indigo-500 text-white rounded-lg disabled:opacity-50">{isGeneratingImage ? '生成中...' : '生成图片'}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 资源库面板 */}
      <AnimatePresence>
        {showResourcePanel && (
          <motion.aside initial={{ x: 300 }} animate={{ x: 0 }} exit={{ x: 300 }} className="fixed right-0 top-14 bottom-0 w-80 bg-background border-l border-border z-40 shadow-xl flex flex-col">
            {/* 头部 */}
            <div className="h-12 px-4 flex items-center justify-between border-b border-border shrink-0">
              <span className="text-sm font-bold">资源库</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setResourcePanelMode(resourcePanelMode === 'upload' ? 'list' : 'upload')}
                  className={cn(
                    "p-1.5 rounded transition-colors",
                    resourcePanelMode === 'upload' 
                      ? "bg-primary text-primary-foreground" 
                      : "hover:bg-muted"
                  )}
                  title={resourcePanelMode === 'upload' ? '返回资源列表' : '上传资源'}
                >
                  {resourcePanelMode === 'upload' ? <X className="w-4 h-4" /> : <Upload className="w-4 h-4" />}
                </button>
                <button onClick={() => { setShowResourcePanel(false); setResourcePanelMode('list'); }} className="p-1 hover:bg-muted rounded">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {resourcePanelMode === 'upload' ? (
              /* 上传界面 */
              <ResourceUploader
                textbookId={textbookId}
                chapterId={selectedChapter?.id}
                acceptedTypes={['image', 'video', 'audio']}
                onUploadComplete={handleResourceUploadComplete}
                onClose={() => setResourcePanelMode('list')}
              />
            ) : (
              <>
                {/* 类型筛选 */}
                <div className="px-3 py-2 border-b border-border shrink-0">
                  <div className="flex gap-1">
                    {[
                      { type: 'all' as const, label: '全部', icon: null },
                      { type: 'image' as const, label: '', icon: Image },
                      { type: 'video' as const, label: '', icon: Video },
                      { type: 'audio' as const, label: '', icon: Music },
                    ].map(item => (
                      <button
                        key={item.type}
                        onClick={() => setResourceTypeFilter(item.type)}
                        className={cn(
                          "flex-1 flex items-center justify-center gap-1 px-2 py-1.5 text-xs rounded transition-colors",
                          resourceTypeFilter === item.type
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted hover:bg-muted/80"
                        )}
                      >
                        {item.icon && <item.icon className="w-3 h-3" />}
                        {item.label || item.type === 'all' ? item.label || '全部' : null}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 资源列表 */}
                <div className="flex-1 overflow-y-auto p-3">
                  {isLoadingResources ? (
                    <div className="flex justify-center py-8">
                      <Loader2 className="w-6 h-6 animate-spin text-primary" />
                    </div>
                  ) : resources.length === 0 ? (
                    <div className="text-center py-8">
                      <div className="text-muted-foreground text-sm mb-3">暂无资源</div>
                      <button
                        onClick={() => setResourcePanelMode('upload')}
                        className="text-xs text-primary hover:underline"
                      >
                        上传第一个资源
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {resources
                        .filter(r => resourceTypeFilter === 'all' || r.type === resourceTypeFilter)
                        .map(r => (
                          <div
                            key={r.id}
                            onClick={() => insertResource(r)}
                            className="cursor-pointer rounded-lg overflow-hidden border border-border hover:border-primary transition-colors bg-card"
                          >
                            {r.type === 'image' && (
                              <img src={r.file_url} className="w-full h-24 object-cover" alt={r.title} />
                            )}
                            {r.type === 'video' && (
                              <div className="w-full h-24 bg-muted flex items-center justify-center">
                                <Video className="w-8 h-8 text-muted-foreground" />
                              </div>
                            )}
                            {r.type === 'audio' && (
                              <div className="w-full h-24 bg-muted flex items-center justify-center">
                                <Music className="w-8 h-8 text-muted-foreground" />
                              </div>
                            )}
                            <div className="p-2">
                              <p className="text-xs font-medium truncate">{r.title}</p>
                              <p className="text-xs text-muted-foreground">
                                {r.type === 'image' ? '图片' : r.type === 'video' ? '视频' : r.type === 'audio' ? '音频' : '文件'}
                                {r.file_size && ` · ${(r.file_size / 1024).toFixed(0)}KB`}
                              </p>
                            </div>
                          </div>
                        ))}
                      {resources.filter(r => resourceTypeFilter === 'all' || r.type === resourceTypeFilter).length === 0 && (
                        <div className="text-center py-4 text-muted-foreground text-sm">
                          暂无{resourceTypeFilter === 'image' ? '图片' : resourceTypeFilter === 'video' ? '视频' : resourceTypeFilter === 'audio' ? '音频' : ''}资源
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* 习题生成面板 */}
      {showExercisePanel && selectedChapter && (
        <ExerciseGeneratorPanel
          chapterId={selectedChapter.id}
          textbookId={textbookId}
          chapterTitle={selectedChapter.title}
          onClose={() => setShowExercisePanel(false)}
          onInsert={(exercises) => {
            // 将习题格式化为 Markdown 并插入到教材内容末尾
            const exerciseMarkdown = formatExercisesToMarkdown(exercises);
            const newContent = displayContent + '\n\n---\n\n## 练习题\n\n' + exerciseMarkdown;
            updateContent(newContent);
            // 保存更新
            saveChapter({ ...selectedChapter, raw_text: newContent } as Chapter);
            // 更新习题计数
            setGeneratedExerciseCount(prev => ({
              ...prev,
              [selectedChapter.id]: (prev[selectedChapter.id] || 0) + exercises.length
            }));
          }}
        />
      )}

      {/* 查重结果弹窗 */}
      {showPlagiarismReport && plagiarismReport && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[80vh] overflow-hidden flex flex-col">
            {/* 头部 */}
            <div className="p-4 border-b border-gray-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={cn(
                  "w-10 h-10 rounded-full flex items-center justify-center",
                  plagiarismReport.overallSimilarity < 30 
                    ? "bg-green-100 text-green-600" 
                    : plagiarismReport.overallSimilarity < 50 
                    ? "bg-yellow-100 text-yellow-600"
                    : "bg-red-100 text-red-600"
                )}>
                  {plagiarismReport.overallSimilarity < 30 ? (
                    <CheckCircle className="w-5 h-5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-gray-800">查重报告</h2>
                  <p className="text-sm text-gray-500">
                    检查了 {plagiarismReport.checkedSegments}/{plagiarismReport.totalSegments} 个段落
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowPlagiarismReport(false)}
                className="p-2 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            
            {/* 总体结果 */}
            <div className="p-4 bg-gray-50 border-b border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600">整体相似度</span>
                <span className={cn(
                  "text-2xl font-bold",
                  plagiarismReport.overallSimilarity < 30 
                    ? "text-green-600" 
                    : plagiarismReport.overallSimilarity < 50 
                    ? "text-yellow-600"
                    : "text-red-600"
                )}>
                  {plagiarismReport.overallSimilarity}%
                </span>
              </div>
              <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                <div 
                  className={cn(
                    "h-full rounded-full transition-all",
                    plagiarismReport.overallSimilarity < 30 
                      ? "bg-green-500" 
                      : plagiarismReport.overallSimilarity < 50 
                      ? "bg-yellow-500"
                      : "bg-red-500"
                  )}
                  style={{ width: `${plagiarismReport.overallSimilarity}%` }}
                />
              </div>
              <p className="mt-3 text-sm text-gray-700">{plagiarismReport.summary}</p>
            </div>
            
            {/* 建议区域 */}
            {plagiarismReport.recommendations?.length > 0 && (
              <div className="p-4 border-b border-gray-200">
                <h3 className="text-sm font-bold text-gray-700 mb-2">修改建议</h3>
                <ul className="space-y-1">
                  {plagiarismReport.recommendations.map((rec: string, i: number) => (
                    <li key={i} className="text-sm text-gray-600 flex items-start gap-2">
                      <span className="text-indigo-500 mt-1">•</span>
                      {rec}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            
            {/* 详细结果 */}
            <div className="flex-1 overflow-y-auto p-4">
              <h3 className="text-sm font-bold text-gray-700 mb-3">详细结果</h3>
              <div className="space-y-3">
                {plagiarismReport.results
                  .filter((r: any) => r.matches?.length > 0)
                  .map((result: any, i: number) => (
                    <div key={i} className="border border-gray-200 rounded-lg p-3">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <p className="text-sm text-gray-700 line-clamp-2 flex-1">
                          {result.segmentContent}
                        </p>
                        <span className={cn(
                          "text-xs font-bold px-2 py-1 rounded shrink-0",
                          result.maxSimilarity >= 0.5 
                            ? "bg-red-100 text-red-700"
                            : result.maxSimilarity >= 0.3
                            ? "bg-yellow-100 text-yellow-700"
                            : "bg-green-100 text-green-700"
                        )}>
                          {Math.round(result.maxSimilarity * 100)}% 相似
                        </span>
                      </div>
                      <div className="space-y-1">
                        {result.matches.map((match: any, j: number) => (
                          <div key={j} className="text-xs text-gray-500 flex items-center gap-2 bg-gray-50 rounded px-2 py-1">
                            <span className="font-medium">{match.source}</span>
                            <span className="text-gray-400">|</span>
                            <a 
                              href={match.url} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="text-indigo-500 hover:underline truncate flex items-center gap-1"
                            >
                              {match.title}
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                
                {plagiarismReport.results.filter((r: any) => r.matches?.length > 0).length === 0 && (
                  <div className="text-center py-8 text-gray-500">
                    <CheckCircle className="w-12 h-12 mx-auto mb-2 text-green-500" />
                    <p>未发现相似度超过阈值的内容</p>
                  </div>
                )}
              </div>
            </div>
            
            {/* 底部按钮 */}
            <div className="p-4 border-t border-gray-200 flex justify-end gap-2">
              <button 
                onClick={() => setShowPlagiarismReport(false)}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
              >
                关闭
              </button>
              <button 
                onClick={() => {
                  // 导出报告（可以后续实现）
                  const blob = new Blob([JSON.stringify(plagiarismReport, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `查重报告_${new Date().toISOString().split('T')[0]}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
              >
                导出报告
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 课程分析侧边栏 */}
      {showAnalyticsSidebar && (
        <CourseAnalyticsSidebar 
          textbookId={textbookId}
          collapsed={!showAnalyticsSidebar}
          onToggleCollapse={() => setShowAnalyticsSidebar(false)}
        />
      )}
    </div>
  );
}
