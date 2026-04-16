/**
 * 教材生成多智能体系统 - 生成管道
 * 
 * 核心流程：
 * 1. 学科分析 → 确定图片策略
 * 2. 章节设计 → 架构师生成设计稿（规划图片类型、位置、数量）
 * 3. 内容生成 → 作者根据设计稿编写内容，预留图片位置
 * 4. 图片生成 → 插画师根据需求生成图片
 * 5. 整合润色 → 编辑整合内容和图片
 */

import { nanoid } from 'nanoid';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';
import { getQuickModelId } from '@/lib/server/model-config-service';
import {
  type SubjectType,
  type ChapterDesign,
  type IllustrationRequirement,
  type PipelineState,
  type PipelinePhase,
  type ChapterState,
  type TextbookPipelineProgress,
  type TextbookAgent,
  type SubjectIllustrationStrategy,
  SUBJECT_KEYWORDS,
  DEFAULT_SUBJECT_STRATEGIES,
  ArchitectAgent,
  AuthorAgent,
  IllustratorAgent,
  EditorAgent,
} from './textbook-agents-types';

// 重新导出类型供外部使用
export type { SubjectType, SubjectIllustrationStrategy } from './textbook-agents-types';

const log = createLogger('TextbookPipeline');

// ==================== 学科检测 ====================

/**
 * 检测学科类型
 */
export function detectSubjectType(title: string, description?: string): SubjectType {
  const combined = `${title} ${description || ''}`.toLowerCase();
  
  for (const [subject, keywords] of Object.entries(SUBJECT_KEYWORDS)) {
    if (subject === 'general') continue;
    if (keywords.some(kw => combined.includes(kw.toLowerCase()))) {
      return subject as SubjectType;
    }
  }
  
  return 'general';
}

/**
 * 获取学科图片策略
 */
export function getSubjectStrategy(subjectType: SubjectType): SubjectIllustrationStrategy {
  return DEFAULT_SUBJECT_STRATEGIES[subjectType] || DEFAULT_SUBJECT_STRATEGIES.general;
}

// ==================== 智能体 Prompt 构建 ====================

/**
 * 架构师 Prompt：生成章节设计稿
 */
function buildArchitectPrompt(params: {
  chapterTitle: string;
  chapterLevel: number;
  textbookTitle: string;
  subjectType: SubjectType;
  strategy: SubjectIllustrationStrategy;
  parentTitle?: string;
  targetAudience: string;
  teachingStyle: string;
  languageStyle: string;
  writingRequirements: Record<string, boolean>;
  fullOutline: string;
}): string {
  const { 
    chapterTitle, 
    chapterLevel, 
    textbookTitle, 
    subjectType,
    strategy,
    parentTitle,
    targetAudience,
    teachingStyle,
    languageStyle,
    writingRequirements,
    fullOutline,
  } = params;

  const levelGuidance = {
    1: { words: '300-500', focus: '章导言，概述本章内容框架' },
    2: { words: '2000-3000', focus: '详细讲解具体知识点' },
    3: { words: '800-1200', focus: '深入讲解单个知识点' },
  };
  const levelInfo = levelGuidance[chapterLevel as keyof typeof levelGuidance] || levelGuidance[2];

  // 构建写作要求
  const reqList: string[] = [];
  if (writingRequirements.use_examples) reqList.push('每个重要概念配具体实例');
  if (writingRequirements.use_stories) reqList.push('用故事引入知识点');
  if (writingRequirements.use_analogies) reqList.push('用生活类比解释抽象概念');
  if (writingRequirements.avoid_jargon) reqList.push('避免术语堆砌');
  if (writingRequirements.interactive_questions) reqList.push('设置思考题');
  if (writingRequirements.real_world_connections) reqList.push('联系实际应用');

  return `你是一位资深课程架构师，负责设计教材章节的内容和插图规划。

## 教材信息
- 教材名称：《${textbookTitle}》
- 学科类型：${subjectType}
- 目标读者：${targetAudience}
- 教学风格：${teachingStyle}
- 语言风格：${languageStyle}

## 当前章节
- 标题：${chapterTitle}
- 层级：${chapterLevel === 1 ? '章' : chapterLevel === 2 ? '节' : '知识点'}
- 预计字数：${levelInfo.words} 字
- 重点：${levelInfo.focus}
${parentTitle ? `- 所属上级：${parentTitle}` : ''}

## 完整目录
${fullOutline}

## 学科图片策略
- 建议图片数量：${strategy.defaultImagesPerChapter.min} - ${strategy.defaultImagesPerChapter.max} 张
- 推荐图片类型：${strategy.preferredTypes.join('、')}
- 指导原则：
${strategy.guidelines.map(g => `  - ${g}`).join('\n')}

## 写作要求
${reqList.length > 0 ? reqList.map((r, i) => `${i + 1}. ${r}`).join('\n') : '无特殊要求'}

## 你的任务

请分析这个章节，输出一个 JSON 格式的**章节设计稿**，包含：

1. **内容大纲** (contentOutline)：章节的各个部分，每部分包含：
   - section: 部分标题
   - keyPoints: 核心要点（数组）
   - estimatedWords: 预计字数
   - difficulty: 难度（basic/intermediate/advanced）

2. **插图规划** (illustrationPlan)：详细规划需要的图片，每张图片包含：
   - type: 图片类型（从推荐类型中选择）
   - position: 插入位置（after_intro/after_concept/after_example/after_summary/embedded）
   - context: 图片要说明的内容（引用正文内容）
   - description: 图片的具体描述（用于生成或搜索）
   - caption: 图片标题
   - priority: 重要性（essential/recommended/optional）

3. **设计理由** (designRationale)：简要说明为什么这样设计

## 图片规划原则

1. **必要性**：只在确实需要图片说明的地方添加，不为了凑数而加图
2. **位置准确**：图片应紧跟相关内容，方便读者理解
3. **类型匹配**：根据内容选择最合适的图片类型
4. **数量适中**：根据章节复杂度和学科特点确定数量

## 输出格式（严格 JSON）

\`\`\`json
{
  "contentOutline": [
    {
      "section": "引言",
      "keyPoints": ["背景介绍", "学习意义"],
      "estimatedWords": 200,
      "difficulty": "basic"
    },
    {
      "section": "核心概念",
      "keyPoints": ["定义", "性质", "特点"],
      "estimatedWords": 500,
      "difficulty": "intermediate"
    }
  ],
  "illustrationPlan": [
    {
      "type": "diagram",
      "position": "after_concept",
      "context": "核心概念的定义和性质",
      "description": "展示核心概念的工作原理示意图",
      "caption": "图1：核心概念示意图",
      "priority": "essential"
    }
  ],
  "designRationale": "设计理由..."
}
\`\`\`

请现在输出「${chapterTitle}」的章节设计稿：`;
}

/**
 * 作者 Prompt：根据设计稿生成内容
 */
function buildAuthorPrompt(params: {
  chapterTitle: string;
  chapterLevel: number;
  textbookTitle: string;
  design: ChapterDesign;
  targetAudience: string;
  teachingStyle: string;
  languageStyle: string;
  writingRequirements: Record<string, boolean>;
}): string {
  const { chapterTitle, chapterLevel, textbookTitle, design, targetAudience, teachingStyle, languageStyle, writingRequirements } = params;

  // 构建图片占位符
  const imagePlaceholders = design.illustrationPlan.map((img, index) => {
    return `\n\n[插图 ${index + 1}：${img.caption}]\n类型：${img.type}\n说明：${img.description}\n位置：${img.position}\n`;
  }).join('');

  const levelGuidance = {
    1: { words: '300-500', focus: '章导言' },
    2: { words: '2000-3000', focus: '详细讲解' },
    3: { words: '800-1200', focus: '深入讲解' },
  };
  const levelInfo = levelGuidance[chapterLevel as keyof typeof levelGuidance] || levelGuidance[2];

  return `你是一位资深教材作者，负责根据设计稿编写教材内容。

## 教材信息
- 教材名称：《${textbookTitle}》
- 目标读者：${targetAudience}
- 教学风格：${teachingStyle}
- 语言风格：${languageStyle}

## 当前章节
- 标题：${chapterTitle}
- 层级：${chapterLevel === 1 ? '章' : chapterLevel === 2 ? '节' : '知识点'}
- 预计字数：${levelInfo.words} 字

## 章节设计稿

### 内容大纲
${design.contentOutline.map(s => `- **${s.section}** (${s.estimatedWords}字，${s.difficulty})\n  要点：${s.keyPoints.join('、')}`).join('\n')}

### 插图规划
${design.illustrationPlan.map((img, i) => `[${i + 1}] ${img.type} - ${img.caption}（${img.priority}）`).join('\n') || '无需插图'}

### 设计理由
${design.designRationale}

## 写作要求
1. 严格按照设计稿的大纲结构编写
2. 在合适的位置插入图片占位符：\`\`\`[图X：标题]\`\`\`
3. 图片占位符后换行，写明图片应说明的内容
4. 使用 Markdown 格式，主标题用 ##

## 写作风格
- ${teachingStyle === 'traditional' ? '系统讲解，循序渐进' : teachingStyle === 'project_based' ? '以项目为主线，边做边学' : teachingStyle === 'inquiry_based' ? '问题驱动，引导思考' : '先学后教，重点讨论'}
- ${languageStyle === 'formal' ? '正式严谨，学术化表达' : languageStyle === 'friendly' ? '亲切友好，通俗易懂' : languageStyle === 'humorous' ? '幽默风趣，轻松有趣' : '故事化叙述，情景代入'}

---

请现在编写「${chapterTitle}」的内容（约 ${levelInfo.words} 字）：
`;
}

// ==================== 管道执行器 ====================

export interface TextbookPipelineOptions {
  textbookId: string;
  baseUrl: string;
  onProgress?: (progress: TextbookPipelineProgress) => Promise<void> | void;
  abortSignal?: AbortSignal;
}

/**
 * 教材生成管道
 */
export class TextbookPipeline {
  private state: PipelineState;
  private llmClient: LLMClient;
  private client_db: ReturnType<typeof getSupabaseClient>;
  private options: TextbookPipelineOptions;

  constructor(options: TextbookPipelineOptions) {
    this.options = options;
    this.llmClient = new LLMClient(new Config());
    this.client_db = getSupabaseClient();
    
    this.state = {
      textbookId: options.textbookId,
      phase: 'initializing',
      progress: 0,
      message: '初始化中...',
      chapters: [],
      currentChapterIndex: 0,
      stats: {
        chaptersDesigned: 0,
        chaptersAuthored: 0,
        illustrationsGenerated: 0,
        errors: 0,
      },
      isStopped: false,
    };
  }

  /**
   * 运行生成管道
   */
  async run(): Promise<PipelineState> {
    try {
      // Phase 1: 初始化
      await this.updatePhase('initializing', 5, '正在初始化...');
      const { textbook, chapters, metadata } = await this.initialize();

      // Phase 2: 学科分析
      await this.updatePhase('analyzing_subject', 10, '正在分析学科特点...');
      const subjectAnalysis = this.analyzeSubject(textbook.title, textbook.description);
      this.state.subjectAnalysis = subjectAnalysis;

      // 初始化章节状态
      this.state.chapters = chapters.map(ch => ({
        chapterId: ch.id,
        phase: 'pending',
      }));
      this.state.currentChapterIndex = 0;

      // 构建目录字符串
      const outlineString = this.buildOutlineString(chapters);

      // Phase 3: 设计阶段（所有章节）
      await this.updatePhase('designing_chapters', 15, '正在设计章节内容...');
      for (let i = 0; i < chapters.length; i++) {
        if (this.state.isStopped) break;
        
        this.state.currentChapterIndex = i;
        const chapter = chapters[i];
        
        await this.designChapter(chapter, {
          textbookTitle: textbook.title,
          subjectAnalysis,
          metadata,
          outlineString,
          allChapters: chapters,
        });
      }

      // Phase 4: 内容生成阶段（所有章节）
      await this.updatePhase('generating_content', 40, '正在生成章节内容...');
      for (let i = 0; i < chapters.length; i++) {
        if (this.state.isStopped) break;
        
        this.state.currentChapterIndex = i;
        const chapter = chapters[i];
        const chapterState = this.state.chapters[i];
        
        if (chapterState.design) {
          await this.authorChapter(chapter, chapterState.design, metadata);
        }
      }

      // Phase 5: 图片生成阶段
      await this.updatePhase('generating_illustrations', 75, '正在生成插图...');
      // TODO: 实现图片生成

      // Phase 6: 整合阶段
      await this.updatePhase('integrating', 90, '正在整合内容...');
      await this.integrateAndSave();

      // 完成
      await this.updatePhase('completed', 100, '生成完成');
      return this.state;

    } catch (error) {
      log.error('Pipeline failed:', error);
      throw error;
    }
  }

  /**
   * 停止生成
   */
  stop() {
    this.state.isStopped = true;
    this.state.message = '已停止';
  }

  /**
   * 更新阶段
   */
  private async updatePhase(phase: PipelinePhase, progress: number, message: string) {
    this.state.phase = phase;
    this.state.progress = progress;
    this.state.message = message;

    await this.options.onProgress?.({
      step: phase,
      progress,
      message,
      chapterIndex: this.state.currentChapterIndex,
      totalChapters: this.state.chapters.length,
      stats: this.state.stats,
    });
  }

  /**
   * 初始化：获取教材和章节信息
   */
  private async initialize() {
    const { data: textbook, error } = await this.client_db
      .from('textbooks')
      .select('id, title, description, metadata')
      .eq('id', this.state.textbookId)
      .single();

    if (error || !textbook) {
      throw new Error(`教材不存在: ${this.state.textbookId}`);
    }

    const { data: chapters } = await this.client_db
      .from('chapters')
      .select('id, title, level, parent_id, order_index')
      .eq('textbook_id', this.state.textbookId)
      .eq('type', 'content')
      .order('order_index');

    const metadata = (textbook.metadata as any) || {};

    return { textbook, chapters: chapters || [], metadata };
  }

  /**
   * 分析学科
   */
  private analyzeSubject(title: string, description?: string) {
    const detectedType = detectSubjectType(title, description);
    const strategy = getSubjectStrategy(detectedType);
    
    log.info(`Detected subject: ${detectedType}, strategy: ${strategy.defaultImagesPerChapter.min}-${strategy.defaultImagesPerChapter.max} images`);
    
    return { detectedType, strategy };
  }

  /**
   * 设计章节
   */
  private async designChapter(
    chapter: { id: string; title: string; level: number; parent_id?: string },
    context: {
      textbookTitle: string;
      subjectAnalysis: NonNullable<PipelineState['subjectAnalysis']>;
      metadata: Record<string, any>;
      outlineString: string;
      allChapters: Array<{ id: string; title: string; level: number; parent_id?: string }>;
    }
  ) {
    const chapterState = this.state.chapters.find(c => c.chapterId === chapter.id);
    if (!chapterState) return;

    chapterState.phase = 'designing';

    try {
      // 获取父章节标题
      const parent = context.allChapters.find(ch => ch.id === chapter.parent_id);
      
      const prompt = buildArchitectPrompt({
        chapterTitle: chapter.title,
        chapterLevel: chapter.level,
        textbookTitle: context.textbookTitle,
        subjectType: context.subjectAnalysis.detectedType,
        strategy: context.subjectAnalysis.strategy,
        parentTitle: parent?.title,
        targetAudience: context.metadata.target_audience || '大学生',
        teachingStyle: context.metadata.teaching_style || 'traditional',
        languageStyle: context.metadata.language_style || 'friendly',
        writingRequirements: context.metadata.writing_requirements || {},
        fullOutline: context.outlineString,
      });

      const stream = await this.llmClient.stream(
        [{ role: 'user', content: prompt }],
        { model: await getQuickModelId('llm'), temperature: 0.7 }
      );

      let responseText = '';
      for await (const chunk of stream) {
        if (chunk.content) {
          responseText += chunk.content.toString();
        }
      }

      // 解析 JSON
      const jsonMatch = responseText.match(/```json\s*([\s\S]*?)\s*```/);
      if (jsonMatch) {
        const design: ChapterDesign = JSON.parse(jsonMatch[1]);
        design.chapterId = chapter.id;
        design.chapterTitle = chapter.title;
        design.chapterLevel = chapter.level;
        
        chapterState.design = design;
        chapterState.phase = 'designed';
        this.state.stats.chaptersDesigned++;

        log.info(`Chapter designed: ${chapter.title}, ${design.illustrationPlan.length} illustrations planned`);
      }
    } catch (error) {
      log.error(`Failed to design chapter ${chapter.title}:`, error);
      chapterState.phase = 'failed';
      chapterState.error = String(error);
      this.state.stats.errors++;
    }
  }

  /**
   * 编写章节内容
   */
  private async authorChapter(
    chapter: { id: string; title: string; level: number },
    design: ChapterDesign,
    metadata: Record<string, any>
  ) {
    const chapterState = this.state.chapters.find(c => c.chapterId === chapter.id);
    if (!chapterState) return;

    chapterState.phase = 'authoring';

    try {
      const prompt = buildAuthorPrompt({
        chapterTitle: chapter.title,
        chapterLevel: chapter.level,
        textbookTitle: this.state.textbookId, // TODO: 获取实际的教材标题
        design,
        targetAudience: metadata.target_audience || '大学生',
        teachingStyle: metadata.teaching_style || 'traditional',
        languageStyle: metadata.language_style || 'friendly',
        writingRequirements: metadata.writing_requirements || {},
      });

      const stream = await this.llmClient.stream(
        [{ role: 'user', content: prompt }],
        { model: await getQuickModelId('llm'), temperature: 0.7 }
      );

      let content = '';
      for await (const chunk of stream) {
        if (chunk.content) {
          content += chunk.content.toString();
        }
      }

      chapterState.content = content;
      chapterState.phase = 'authored';
      this.state.stats.chaptersAuthored++;

      // 保存到数据库
      await this.client_db
        .from('chapters')
        .update({ raw_text: chapterState.content })
        .eq('id', chapter.id);

      log.info(`Chapter authored: ${chapter.title}, ${chapterState.content.length} chars`);
    } catch (error) {
      log.error(`Failed to author chapter ${chapter.title}:`, error);
      chapterState.phase = 'failed';
      chapterState.error = String(error);
      this.state.stats.errors++;
    }
  }

  /**
   * 整合并保存
   */
  private async integrateAndSave() {
    // 标记所有完成的章节为 completed
    for (const chapterState of this.state.chapters) {
      if (chapterState.phase === 'authored') {
        chapterState.phase = 'completed';
      }
    }
  }

  /**
   * 构建目录字符串
   */
  private buildOutlineString(
    chapters: Array<{ id: string; title: string; level: number; parent_id?: string }>,
    parentId?: string,
    indent = 0
  ): string {
    const items = chapters.filter(ch => (ch.parent_id || undefined) === parentId);
    let result = '';

    for (const item of items) {
      result += '  '.repeat(indent) + `- ${item.title}\n`;
      result += this.buildOutlineString(chapters, item.id, indent + 1);
    }

    return result;
  }
}

/**
 * 创建并运行教材生成管道
 */
export async function runTextbookPipeline(
  options: TextbookPipelineOptions
): Promise<PipelineState> {
  const pipeline = new TextbookPipeline(options);
  return pipeline.run();
}
