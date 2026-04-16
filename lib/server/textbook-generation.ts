import { nanoid } from 'nanoid';
import { getSupabaseClient } from '@/storage/database';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { createLogger } from '@/lib/logger';
import { getQuickModelId } from '@/lib/server/model-config-service';
import type {
  GenerateTextbookInput,
  GenerateTextbookResult,
  TextbookGenerationProgress,
  ChapterContent,
  ChapterPage,
  Exercise,
} from './textbook-generation-types';
import { splitContentIntoPages, extractExercisesFromContent, generateImagePrompt } from './textbook-content-utils';

const log = createLogger('TextbookGen');

// OpenMAIC 配置
const OPENMAIC_URL = process.env.OPENMAIC_URL || 'https://open.maic.chat';
const OPENMAIC_ACCESS_CODE = process.env.OPENMAIC_ACCESS_CODE || '';

/**
 * 教材生成主函数
 */
export async function generateTextbook(
  input: GenerateTextbookInput,
  options: {
    baseUrl: string;
    onProgress?: (progress: TextbookGenerationProgress) => Promise<void> | void;
  },
): Promise<GenerateTextbookResult> {
  const { textbookId, generateImages, generateExercises } = input;
  const client_db = getSupabaseClient();

  // 初始化
  await options.onProgress?.({
    step: 'initializing',
    progress: 5,
    message: '正在初始化教材生成',
    chapterIndex: 0,
    totalChapters: 0,
  });

  // 获取教材信息（包含 metadata）
  const { data: textbook, error: textbookError } = await client_db
    .from('textbooks')
    .select('id, title, description, metadata')
    .eq('id', textbookId)
    .single();

  if (textbookError || !textbook) {
    throw new Error(`教材不存在: ${textbookId}`);
  }

  // 从 metadata 中提取风格设置
  const metadata = (textbook.metadata as any) || {};
  const teachingStyle = metadata.teaching_style || 'traditional';
  const languageStyle = metadata.language_style || 'friendly';
  const writingRequirements = metadata.writing_requirements || {};

  // 获取章节列表
  const { data: chapters, error: chaptersError } = await client_db
    .from('chapters')
    .select('id, title, level, parent_id, order_index, raw_text')
    .eq('textbook_id', textbookId)
    .eq('type', 'content')
    .order('order_index');

  if (chaptersError) {
    throw new Error(`获取章节失败: ${chaptersError.message}`);
  }

  const chaptersToGenerate = chapters?.filter(ch => !ch.raw_text) || [];
  const totalChapters = chaptersToGenerate.length;

  if (totalChapters === 0) {
    await options.onProgress?.({
      step: 'completed',
      progress: 100,
      message: '所有章节已生成',
      chapterIndex: 0,
      totalChapters: 0,
    });

    return {
      id: textbookId,
      title: textbook.title,
      chaptersCount: chapters?.length || 0,
      pagesCount: 0,
      exercisesCount: 0,
      imagesCount: 0,
      createdAt: new Date().toISOString(),
    };
  }

  // 创建 LLM 客户端
  const config = new Config();
  const llmClient = new LLMClient(config);

  // 构建目录字符串
  const outlineString = buildOutlineString(chapters || []);

  let totalPages = 0;
  let totalExercises = 0;
  let totalImages = 0;

  // 逐章节生成
  for (let i = 0; i < chaptersToGenerate.length; i++) {
    const chapter = chaptersToGenerate[i];
    const progressBase = 10 + (i / totalChapters) * 70;

    await options.onProgress?.({
      step: 'generating_content',
      progress: Math.floor(progressBase),
      message: `正在生成章节 ${i + 1}/${totalChapters}: ${chapter.title}`,
      chapterIndex: i,
      totalChapters,
      currentChapterTitle: chapter.title,
    });

    // 获取父章节标题
    let parentTitle = '';
    if (chapter.parent_id) {
      const parent = chapters?.find(ch => ch?.id === chapter.parent_id);
      parentTitle = parent?.title || '';
    }

    // 构建生成提示词（融入风格设置）
    const prompt = buildChapterPrompt({
      textbookTitle: textbook.title,
      chapterTitle: chapter.title,
      chapterLevel: chapter.level || 1,
      parentTitle,
      fullOutline: outlineString,
      generateExercises,
      teachingStyle,
      languageStyle,
      writingRequirements,
    });

    try {
      // 生成章节内容
      const content = await generateChapterContent(llmClient, prompt, chapter.title, chapter.level || 1);

      // 内容分页
      const pages = splitContentIntoPages(content, chapter.id);
      totalPages += pages.length;

      // 提取习题
      const { exercises, contentWithoutExercises } = extractExercisesFromContent(content);

      // 生成配图
      let chapterImages: string[] = [];
      if (generateImages && pages.length > 0) {
        await options.onProgress?.({
          step: 'generating_images',
          progress: Math.floor(progressBase + 5),
          message: `正在为章节 "${chapter.title}" 生成配图`,
          chapterIndex: i,
          totalChapters,
          currentChapterTitle: chapter.title,
        });

        chapterImages = await generateChapterImages(
          chapter.title,
          pages,
          options.baseUrl
        );
        totalImages += chapterImages.length;
      }

      // 生成习题（调用 OpenMAIC）
      let chapterExercises: Exercise[] = exercises;
      if (generateExercises) {
        await options.onProgress?.({
          step: 'generating_exercises',
          progress: Math.floor(progressBase + 8),
          message: `正在为章节 "${chapter.title}" 生成习题`,
          chapterIndex: i,
          totalChapters,
          currentChapterTitle: chapter.title,
        });

        const openmaicExercises = await generateExercisesViaOpenMAIC(
          textbook.title,
          chapter.title,
          content
        );
        chapterExercises = [...exercises, ...openmaicExercises];
        totalExercises += chapterExercises.length;
      }

      // 保存章节内容
      const chapterContent: ChapterContent = {
        id: chapter.id,
        title: chapter.title,
        level: chapter.level || 1,
        rawText: content,
        pages,
        images: chapterImages,
        exercises: chapterExercises,
      };

      await saveChapterContent(client_db, chapter.id, chapterContent);

    } catch (error) {
      log.error(`生成章节 ${chapter.title} 失败:`, error);
      // 继续处理下一章节
    }
  }

  // 持久化
  await options.onProgress?.({
    step: 'persisting',
    progress: 95,
    message: '正在保存教材数据',
    chapterIndex: totalChapters,
    totalChapters,
  });

  // 完成
  await options.onProgress?.({
    step: 'completed',
    progress: 100,
    message: '教材生成完成',
    chapterIndex: totalChapters,
    totalChapters,
  });

  return {
    id: textbookId,
    title: textbook.title,
    chaptersCount: chapters?.length || 0,
    pagesCount: totalPages,
    exercisesCount: totalExercises,
    imagesCount: totalImages,
    createdAt: new Date().toISOString(),
  };
}

/**
 * 生成章节内容
 */
async function generateChapterContent(
  llmClient: LLMClient,
  prompt: string,
  chapterTitle: string,
  chapterLevel: number,
  maxRetries: number = 3
): Promise<string> {
  let content = '';
  let attempts = 0;

  while (attempts < maxRetries) {
    try {
      const stream = await llmClient.stream(
        [{ role: 'user', content: prompt }],
        { model: await getQuickModelId('llm'), temperature: 0.7 }
      );

      for await (const chunk of stream) {
        if (chunk.content) {
          content += chunk.content.toString();
        }
      }

      // 检查内容是否完整
      if (content.length > 300) {
        return content;
      }

      log.warn(`内容过短 (${content.length}字符)，重试...`);
      content = '';
      attempts++;

    } catch (error) {
      log.error(`生成失败 (尝试 ${attempts + 1}/${maxRetries}):`, error);
      attempts++;
      if (attempts >= maxRetries) {
        throw error;
      }
    }
  }

  return content;
}

/**
 * 生成章节配图（增强版）
 * 为每个重要段落生成配图，并返回配图位置建议
 */
async function generateChapterImages(
  chapterTitle: string,
  pages: ChapterPage[],
  baseUrl: string
): Promise<string[]> {
  const images: string[] = [];

  if (pages.length === 0) return images;

  // 为每个重要段落生成配图（最多3张）
  const maxImages = Math.min(pages.length, 3);
  
  for (let i = 0; i < maxImages; i++) {
    try {
      const page = pages[i];
      const prompt = generateImagePrompt(chapterTitle, page.content, i);

      const response = await fetch(`${baseUrl}/api/generate/image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          size: { width: 1024, height: 768 },
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.url) {
          images.push(data.url);
          log.info(`生成配图 ${i + 1}/${maxImages}: ${chapterTitle}`);
        }
      }
      
      // 避免请求过快
      if (i < maxImages - 1) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    } catch (error) {
      log.warn(`生成配图失败 (页 ${i}):`, error);
    }
  }

  return images;
}

/**
 * 通过 OpenMAIC 生成习题
 */
async function generateExercisesViaOpenMAIC(
  textbookTitle: string,
  chapterTitle: string,
  content: string
): Promise<Exercise[]> {
  const exercises: Exercise[] = [];

  try {
    const response = await fetch(`${OPENMAIC_URL}/api/generate-exercises`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(OPENMAIC_ACCESS_CODE && { Authorization: `Bearer ${OPENMAIC_ACCESS_CODE}` }),
      },
      body: JSON.stringify({
        subject: textbookTitle,
        topic: chapterTitle,
        content: content.slice(0, 2000), // 截取前2000字作为上下文
        count: 3, // 生成3道题
        types: ['choice', 'fill'],
        difficulty: 'medium',
      }),
    });

    if (response.ok) {
      const data = await response.json();
      if (data.exercises && Array.isArray(data.exercises)) {
        for (let i = 0; i < data.exercises.length; i++) {
          const ex = data.exercises[i];
          exercises.push({
            id: `openmaic-${nanoid(6)}`,
            type: ex.type || 'choice',
            question: ex.question,
            options: ex.options,
            answer: ex.answer,
            explanation: ex.explanation,
            difficulty: ex.difficulty || 'medium',
          });
        }
      }
    }
  } catch (error) {
    log.warn('OpenMAIC 习题生成失败:', error);
  }

  return exercises;
}

/**
 * 保存章节内容到数据库
 */
async function saveChapterContent(
  client_db: ReturnType<typeof getSupabaseClient>,
  chapterId: string,
  content: ChapterContent
): Promise<void> {
  // 更新章节原始文本
  await client_db
    .from('chapters')
    .update({ raw_text: content.rawText })
    .eq('id', chapterId);

  // 保存分页内容（将配图分配到各页面）
  if (content.pages.length > 0) {
    // 先删除旧的分页
    await client_db
      .from('chapter_pages')
      .delete()
      .eq('chapter_id', chapterId);

    // 将章节配图分配到各页面
    const pagesWithImages = content.pages.map((page, index) => ({
      ...page,
      // 将图片分配到对应页面（每页最多一张图）
      imageUrl: content.images?.[index] || undefined,
    }));

    // 插入新的分页
    const pageRecords = pagesWithImages.map(page => ({
      chapter_id: chapterId,
      page_index: page.pageIndex,
      content: page.content,
      word_count: page.wordCount,
      image_url: page.imageUrl,
    }));

    await client_db
      .from('chapter_pages')
      .insert(pageRecords);
  }

  // 保存习题
  if (content.exercises.length > 0) {
    // 先删除旧习题
    await client_db
      .from('chapter_exercises')
      .delete()
      .eq('chapter_id', chapterId);

    // 插入新习题
    const exerciseRecords = content.exercises.map(ex => ({
      chapter_id: chapterId,
      type: ex.type,
      question: ex.question,
      options: ex.options,
      answer: ex.answer,
      explanation: ex.explanation,
      difficulty: ex.difficulty,
    }));

    await client_db
      .from('chapter_exercises')
      .insert(exerciseRecords);
  }
}

/**
 * 构建目录字符串
 */
function buildOutlineString(
  chapters: Array<{ id?: string; title: string; level: number; parent_id: string | null }>,
  parentId: string | null = null,
  indent: number = 0
): string {
  const items = chapters.filter(ch => (ch.parent_id || null) === parentId);
  let result = '';

  for (const item of items) {
    result += '  '.repeat(indent) + `- ${item.title}\n`;
    const itemId = chapters.find(ch => ch.title === item.title)?.id || null;
    result += buildOutlineString(chapters, itemId, indent + 1);
  }

  return result;
}

/**
 * 教学风格描述
 */
const TEACHING_STYLE_GUIDANCE: Record<string, string> = {
  traditional: `教学风格：传统教学
- 系统讲解知识点，循序渐进
- 每个概念先定义，再举例，最后总结
- 注重知识体系的完整性和逻辑性`,
  project_based: `教学风格：项目化教学
- 以实际项目为主线串联知识点
- 强调动手实践，边做边学
- 每个知识点都关联具体应用场景`,
  inquiry_based: `教学风格：探究式教学
- 以问题驱动学习，引导思考
- 先提出问题，再逐步探索解决方案
- 鼓励读者主动发现规律和结论`,
  flipped: `教学风格：翻转课堂
- 基础知识简洁呈现，留出思考空间
- 重点放在讨论和深度理解
- 每节设置预习问题和课后讨论题`,
};

/**
 * 语言风格描述
 */
const LANGUAGE_STYLE_GUIDANCE: Record<string, string> = {
  formal: `语言风格：正式严谨
- 使用规范的学术化表达
- 术语准确，逻辑严密
- 避免口语化和网络用语`,
  friendly: `语言风格：亲切友好
- 像朋友一样娓娓道来
- 通俗易懂，深入浅出
- 适当使用日常表达`,
  humorous: `语言风格：幽默风趣
- 适当使用比喻、调侃
- 让学习过程更轻松有趣
- 避免过于严肃的说教`,
  storytelling: `语言风格：故事化
- 用故事和案例串联知识点
- 设置情境，增强代入感
- 让读者在故事中学习`,
};

/**
 * 构建章节生成提示词
 */
function buildChapterPrompt(params: {
  textbookTitle: string;
  chapterTitle: string;
  chapterLevel: number;
  parentTitle: string;
  fullOutline: string;
  generateExercises?: boolean;
  teachingStyle?: string;
  languageStyle?: string;
  writingRequirements?: {
    use_examples?: boolean;
    use_stories?: boolean;
    use_analogies?: boolean;
    avoid_jargon?: boolean;
    interactive_questions?: boolean;
    real_world_connections?: boolean;
  };
}): string {
  const { 
    textbookTitle, 
    chapterTitle, 
    chapterLevel, 
    parentTitle, 
    fullOutline, 
    generateExercises,
    teachingStyle = 'traditional',
    languageStyle = 'friendly',
    writingRequirements = {},
  } = params;

  const levelGuidance = {
    1: { words: '500-800字', focus: '概述与框架' },
    2: { words: '2000-3000字', focus: '详细讲解' },
    3: { words: '800-1200字', focus: '聚焦深入' },
  };

  const guidance = levelGuidance[chapterLevel as keyof typeof levelGuidance] || levelGuidance[2];

  // 构建写作要求
  const requirements: string[] = [];
  if (writingRequirements.use_examples) {
    requirements.push('每个重要概念必须配至少一个具体实例');
  }
  if (writingRequirements.use_stories) {
    requirements.push('用故事或案例引入知识点');
  }
  if (writingRequirements.use_analogies) {
    requirements.push('用生活类比解释抽象概念');
  }
  if (writingRequirements.avoid_jargon) {
    requirements.push('避免术语堆砌，用通俗语言解释专业术语');
  }
  if (writingRequirements.interactive_questions) {
    requirements.push('在关键处设置思考题引导读者思考');
  }
  if (writingRequirements.real_world_connections) {
    requirements.push('展示知识在现实生活和工作中的应用');
  }

  // 确保至少有基本的写作要求
  if (requirements.length === 0) {
    requirements.push('每个重要概念配具体实例');
    requirements.push('用通俗易懂的语言解释');
    requirements.push('避免无趣的照本宣科');
  }

  // 获取风格指导
  const teachingGuidance = TEACHING_STYLE_GUIDANCE[teachingStyle] || TEACHING_STYLE_GUIDANCE.traditional;
  const languageGuidance = LANGUAGE_STYLE_GUIDANCE[languageStyle] || LANGUAGE_STYLE_GUIDANCE.friendly;

  return `你是一位资深教材编写专家，正在编写《${textbookTitle}》教材。

## 当前任务
编写章节：「${chapterTitle}」
- 层级：${chapterLevel === 1 ? '章' : chapterLevel === 2 ? '节' : '知识点'}
- 字数：${guidance.words}
- 重点：${guidance.focus}
${parentTitle ? `- 所属上级：${parentTitle}` : ''}

## 目录上下文
${fullOutline}

## 风格要求
${teachingGuidance}

${languageGuidance}

## 写作要求
1. 使用 Markdown 格式，主标题用 ##
2. 数学公式使用 LaTeX: $行内$ 或 $$独立$$
3. 重要概念加粗，定义用引用块
4. 提供 2-3 个典型例题（带详细解答）
${generateExercises ? '5. 在末尾添加 3-5 道练习题（含答案）' : ''}

## 特别强调（必须遵守）
${requirements.map((r, i) => `${i + 1}. ${r}`).join('\n')}

**核心原则：拒绝无聊！写生动有趣的内容，让读者愿意读下去！**

## 结构建议
### 引言（说明本节意义）
### 核心概念（定义与解释）
### 重要定理/方法
### 典型例题
### 本节小结
${generateExercises ? '### 练习题' : ''}

请开始编写「${chapterTitle}」的内容：`;
}
