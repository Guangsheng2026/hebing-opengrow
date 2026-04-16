import type { ClassroomGenerationProgress } from './classroom-generation';

// 教材生成步骤
export type TextbookGenerationStep =
  | 'initializing'
  | 'generating_outline'
  | 'generating_content'
  | 'generating_images'
  | 'generating_exercises'
  | 'persisting'
  | 'completed';

// 教材生成进度
export interface TextbookGenerationProgress {
  step: TextbookGenerationStep;
  progress: number;
  message: string;
  chapterIndex: number;
  totalChapters: number;
  currentChapterTitle?: string;
}

// 教材生成输入
export interface GenerateTextbookInput {
  textbookId: string;
  generateOutline?: boolean;
  generateImages?: boolean;
  generateExercises?: boolean;
  enableWebSearch?: boolean;
}

// 教材生成结果
export interface GenerateTextbookResult {
  id: string;
  title: string;
  chaptersCount: number;
  pagesCount: number;
  exercisesCount: number;
  imagesCount: number;
  createdAt: string;
}

// 章节内容（分页）
export interface ChapterPage {
  id: string;
  chapterId: string;
  pageIndex: number;
  content: string;
  wordCount: number;
  imageUrl?: string;
  exercises?: Exercise[];
}

// 习题
export interface Exercise {
  id: string;
  type: 'choice' | 'fill' | 'short_answer' | 'calculation';
  question: string;
  options?: string[];
  answer: string;
  explanation?: string;
  difficulty: 'easy' | 'medium' | 'hard';
}

// 章节内容（含分页）
export interface ChapterContent {
  id: string;
  title: string;
  level: number;
  rawText: string;
  pages: ChapterPage[];
  images: string[];
  exercises: Exercise[];
}

// 教材生成任务状态
export type TextbookGenerationJobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

// 教材生成任务
export interface TextbookGenerationJob {
  id: string;
  textbookId: string;
  status: TextbookGenerationJobStatus;
  step: TextbookGenerationStep | 'queued' | 'failed';
  progress: number;
  message: string;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  inputSummary: {
    textbookId: string;
    generateOutline: boolean;
    generateImages: boolean;
    generateExercises: boolean;
  };
  chapterIndex: number;
  totalChapters: number;
  currentChapterTitle?: string;
  result?: {
    textbookId: string;
    title: string;
    chaptersCount: number;
    pagesCount: number;
    exercisesCount: number;
  };
  error?: string;
}
