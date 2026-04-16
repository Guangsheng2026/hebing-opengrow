/**
 * 任务执行器注册
 * 
 * 将各类型的生成任务与执行器绑定
 */

import { registerExecutor } from './generation-job-scheduler';
import { runClassroomGenerationJob } from './classroom-job-runner';
import { generateClassroom } from './classroom-generation';
import {
  markClassroomGenerationJobRunning,
  updateClassroomGenerationJobProgress,
  markClassroomGenerationJobSucceeded,
  markClassroomGenerationJobFailed,
} from './classroom-job-store';
import { executeTrainingScenarioResumeJob } from './training-scenario-resume-executor';
import { executeTrainingScenarioPropResumeJob } from './training-scenario-prop-resume-executor';
import { executeTrainingScenarioJob } from './training-scenario-job-runner';
import { executePTCTrainingJob } from './ptc-job-runner';
import type { GenerationJob, JobProgress, JobResult } from './generation-job-types';
import { GenerationErrorCode } from './generation-job-types';
import { getSupabaseAdmin } from '@/storage/database';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { createLogger } from '@/lib/logger';
import { getQuickModelId } from '@/lib/server/model-config-service';

const log = createLogger('Executors');

// ============ 章节内容生成执行器 ============

async function executeChapterContent(
  job: GenerationJob,
  context: { baseUrl: string; onProgress: (progress: JobProgress) => Promise<void>; signal?: AbortSignal }
): Promise<JobResult> {
  try {
    const { textbookId, chapterId } = job.input;
    
    await context.onProgress({
      step: 'preparing',
      progress: 10,
      message: '正在准备章节内容生成',
    });
    
    const client_db = getSupabaseAdmin();
    
    // 获取章节信息
    const { data: chapter, error } = await client_db
      .from('chapters')
      .select('id, title, level, parent_id')
      .eq('id', chapterId)
      .single();
    
    if (error || !chapter) {
      return {
        success: false,
        error: {
          code: GenerationErrorCode.ENTITY_NOT_FOUND,
          message: '章节不存在',
          retryable: false,
        },
      };
    }
    
    // 获取教材风格
    const { data: textbook } = await client_db
      .from('textbooks')
      .select('title, metadata')
      .eq('id', textbookId)
      .single();
    
    const metadata = (textbook?.metadata as any) || {};
    const teachingStyle = metadata.teaching_style || 'traditional';
    const languageStyle = metadata.language_style || 'friendly';
    
    await context.onProgress({
      step: 'processing',
      progress: 20,
      message: '正在生成章节内容',
    });
    
    // 调用 LLM 生成内容
    const config = new Config();
    const llmClient = new LLMClient(config);
    
    const prompt = buildChapterContentPrompt(chapter.title, teachingStyle, languageStyle);
    
    const stream = await llmClient.stream(
      [{ role: 'user', content: prompt }],
      { model: await getQuickModelId('llm'), temperature: 0.7 }
    );
    
    let content = '';
    for await (const chunk of stream) {
      if (chunk.content) {
        content += chunk.content.toString();
      }
      
      // 检查是否取消
      if (context.signal?.aborted) {
        return {
          success: false,
          error: {
            code: GenerationErrorCode.INTERNAL_ERROR,
            message: '任务已取消',
            retryable: false,
          },
        };
      }
    }
    
    await context.onProgress({
      step: 'persisting',
      progress: 90,
      message: '正在保存内容',
    });
    
    // 保存到数据库
    const { error: updateError } = await client_db
      .from('chapters')
      .update({
        raw_text: content,
        content_status: 'ready',
        updated_at: new Date().toISOString(),
      })
      .eq('id', chapterId);
    
    if (updateError) {
      return {
        success: false,
        error: {
          code: GenerationErrorCode.DATABASE_ERROR,
          message: `保存失败: ${updateError.message}`,
          retryable: true,
        },
      };
    }
    
    return {
      success: true,
      data: { chapterId, contentLength: content.length },
    };
    
  } catch (error) {
    return {
      success: false,
      error: {
        code: GenerationErrorCode.LLM_ERROR,
        message: error instanceof Error ? error.message : '生成失败',
        retryable: true,
      },
    };
  }
}

function buildChapterContentPrompt(title: string, teachingStyle: string, languageStyle: string): string {
  const styleGuide = {
    traditional: '采用传统严谨的学术风格，注重知识体系的完整性和逻辑性',
    case_based: '以案例为主线，通过实际案例引入概念和知识点',
    interactive: '采用互动式教学风格，设置思考问题和讨论环节',
    project_based: '以项目为导向，围绕实际项目展开教学内容',
  };
  
  const languageGuide = {
    formal: '使用正式的学术语言',
    friendly: '使用亲切自然的语言风格',
    concise: '使用简洁明了的表达方式',
    detailed: '使用详细丰富的描述方式',
  };
  
  return `请为教材章节《${title}》编写详细的教学内容。

要求：
1. ${styleGuide[teachingStyle as keyof typeof styleGuide] || styleGuide.traditional}
2. ${languageGuide[languageStyle as keyof typeof languageGuide] || languageGuide.friendly}
3. 内容要有深度，包含概念解释、原理分析、实例说明
4. 适当设置思考题和小结
5. 字数控制在 2000-4000 字

请直接输出章节内容，不要包含标题：`;
}

// ============ 互动课堂生成执行器 ============

async function executeChapterClassroom(
  job: GenerationJob,
  context: { baseUrl: string; onProgress: (progress: JobProgress) => Promise<void>; signal?: AbortSignal }
): Promise<JobResult> {
  try {
    const { textbookId, chapterId, enableTTS, enableImages } = job.input;
    
    await context.onProgress({
      step: 'preparing',
      progress: 10,
      message: '正在准备互动课堂生成',
    });
    
    const client_db = getSupabaseAdmin();
    
    // 获取章节内容
    const { data: chapter, error } = await client_db
      .from('chapters')
      .select('id, title, raw_text')
      .eq('id', chapterId)
      .single();
    
    if (error || !chapter) {
      return {
        success: false,
        error: {
          code: GenerationErrorCode.ENTITY_NOT_FOUND,
          message: '章节不存在',
          retryable: false,
        },
      };
    }
    
    if (!chapter.raw_text || chapter.raw_text.length < 100) {
      return {
        success: false,
        error: {
          code: GenerationErrorCode.CONTENT_TOO_SHORT,
          message: '章节内容不足，请先生成章节内容',
          retryable: false,
        },
      };
    }
    
    await context.onProgress({
      step: 'processing',
      progress: 20,
      message: '正在生成互动课堂',
    });
    
    // 获取教材标题
    let textbookTitle = '教材';
    if (textbookId) {
      const { data: textbook } = await client_db
        .from('textbooks')
        .select('title')
        .eq('id', textbookId)
        .single();
      textbookTitle = textbook?.title || '教材';
    }
    
    // 构建生成要求
    const requirement = `请根据以下教材内容创建一个互动课堂讲解。

## 教材：${textbookTitle}
## 章节：${chapter.title}

## 内容
${chapter.raw_text.substring(0, 10000)}`;
    
    // 调用课堂生成
    const result = await generateClassroom(
      {
        requirement,
        language: 'zh-CN',
        enableImageGeneration: enableImages !== false,
        enableTTS: enableTTS !== false,
        ttsProviderId: 'coze-tts',
        ttsVoice: 'zh_female_xiaohe_uranus_bigtts',
        textbook_id: textbookId,
        chapter_id: chapterId,
      },
      {
        baseUrl: context.baseUrl,
        onProgress: async (progress) => {
          await context.onProgress({
            step: mapClassroomStep(progress.step),
            progress: 20 + Math.floor(progress.progress * 0.7),
            message: progress.message,
          });
        },
      }
    );
    
    // 更新章节的 classroom_id（只有当课堂成功保存到数据库时才更新）
    await client_db
      .from('chapters')
      .update({
        classroom_id: result.id,
        classroom_status: 'ready',
        updated_at: new Date().toISOString(),
      })
      .eq('id', chapterId);
    
    // 验证课堂数据确实保存到了数据库
    const { data: verifyClassroom } = await client_db
      .from('classrooms')
      .select('id')
      .eq('id', result.id)
      .single();
    
    if (!verifyClassroom) {
      console.error('[executeChapterClassroom] Classroom not found in database after save:', result.id);
      // 清除章节的 classroom_id，因为课堂数据没有保存成功
      await client_db
        .from('chapters')
        .update({
          classroom_id: null,
          classroom_status: 'failed',
          updated_at: new Date().toISOString(),
        })
        .eq('id', chapterId);
      return {
        success: false,
        error: {
          code: GenerationErrorCode.PERSISTENCE_ERROR,
          message: '课堂数据保存失败，请重试',
          retryable: true,
        },
      };
    }
    
    log.info(`[executeChapterClassroom] Classroom saved successfully: ${result.id} for chapter: ${chapterId}`);
    
    return {
      success: true,
      data: {
        classroomId: result.id,
        url: result.url,
        scenesCount: result.scenesCount,
      },
    };
    
  } catch (error) {
    return {
      success: false,
      error: {
        code: GenerationErrorCode.LLM_ERROR,
        message: error instanceof Error ? error.message : '生成失败',
        retryable: true,
      },
    };
  }
}

function mapClassroomStep(step: string): 'preparing' | 'processing' | 'persisting' | 'completed' {
  const mapping: Record<string, 'preparing' | 'processing' | 'persisting' | 'completed'> = {
    initializing: 'preparing',
    researching: 'processing',
    generating_outlines: 'processing',
    generating_scenes: 'processing',
    generating_media: 'processing',
    generating_tts: 'processing',
    persisting: 'persisting',
    completed: 'completed',
  };
  return mapping[step] || 'processing';
}

// ============ 习题生成执行器 ============

async function executeChapterExercises(
  job: GenerationJob,
  context: { baseUrl: string; onProgress: (progress: JobProgress) => Promise<void>; signal?: AbortSignal }
): Promise<JobResult> {
  try {
    const { textbookId, chapterId, count = 5, types = ['choice', 'fill'], difficulty = 'medium' } = job.input;
    
    await context.onProgress({
      step: 'preparing',
      progress: 10,
      message: '正在准备习题生成',
    });
    
    const client_db = getSupabaseAdmin();
    
    // 获取章节内容
    const { data: chapter, error } = await client_db
      .from('chapters')
      .select('id, title, raw_text')
      .eq('id', chapterId)
      .single();
    
    if (error || !chapter || !chapter.raw_text) {
      return {
        success: false,
        error: {
          code: GenerationErrorCode.CONTENT_TOO_SHORT,
          message: '章节内容不足',
          retryable: false,
        },
      };
    }
    
    await context.onProgress({
      step: 'processing',
      progress: 30,
      message: '正在生成习题',
    });
    
    // 调用习题生成 API
    const response = await fetch(`${context.baseUrl}/api/textbooks/exercises`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chapter_id: chapterId,
        chapter_title: chapter.title,
        question_types: types,
        difficulty,
        count,
      }),
    });
    
    if (!response.ok) {
      return {
        success: false,
        error: {
          code: GenerationErrorCode.LLM_ERROR,
          message: '习题生成请求失败',
          retryable: true,
        },
      };
    }
    
    const data = await response.json();
    
    await context.onProgress({
      step: 'persisting',
      progress: 90,
      message: '正在保存习题',
    });
    
    // 习题已通过 API 保存到 exercises 表
    // 更新章节的习题状态
    await client_db
      .from('chapters')
      .update({
        exercises_status: 'ready',
        updated_at: new Date().toISOString(),
      })
      .eq('id', chapterId);
    
    return {
      success: true,
      data: { exercisesCount: data.exercises?.length || 0 },
    };
    
  } catch (error) {
    return {
      success: false,
      error: {
        code: GenerationErrorCode.LLM_ERROR,
        message: error instanceof Error ? error.message : '生成失败',
        retryable: true,
      },
    };
  }
}

// ============ 图谱生成执行器 ============

async function executeChapterGraphs(
  job: GenerationJob,
  context: { baseUrl: string; onProgress: (progress: JobProgress) => Promise<void>; signal?: AbortSignal }
): Promise<JobResult> {
  try {
    const { textbookId, chapterId } = job.input;
    
    await context.onProgress({
      step: 'preparing',
      progress: 10,
      message: '正在准备图谱生成',
    });
    
    const client_db = getSupabaseAdmin();
    
    // 获取章节内容
    const { data: chapter, error } = await client_db
      .from('chapters')
      .select('id, raw_text')
      .eq('id', chapterId)
      .single();
    
    if (error || !chapter || !chapter.raw_text) {
      return {
        success: false,
        error: {
          code: GenerationErrorCode.CONTENT_TOO_SHORT,
          message: '章节内容不足',
          retryable: false,
        },
      };
    }
    
    await context.onProgress({
      step: 'processing',
      progress: 30,
      message: '正在生成图谱',
    });
    
    // 调用图谱生成 API
    const response = await fetch(`${context.baseUrl}/api/textbooks/generate-graphs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chapter_id: chapterId,
        content: chapter.raw_text,
      }),
    });
    
    if (!response.ok) {
      return {
        success: false,
        error: {
          code: GenerationErrorCode.LLM_ERROR,
          message: '图谱生成请求失败',
          retryable: true,
        },
      };
    }
    
    await client_db
      .from('chapters')
      .update({
        graphs_status: 'ready',
        updated_at: new Date().toISOString(),
      })
      .eq('id', chapterId);
    
    return {
      success: true,
      data: { generated: true },
    };
    
  } catch (error) {
    return {
      success: false,
      error: {
        code: GenerationErrorCode.LLM_ERROR,
        message: error instanceof Error ? error.message : '生成失败',
        retryable: true,
      },
    };
  }
}

// ============ 章节配图生成执行器 ============

// 学科类型
type SubjectType = 'mathematics' | 'physics' | 'chemistry' | 'mechanics' | 'engineering' | 
                   'art' | 'music' | 'literature' | 'history' | 'geography' | 
                   'biology' | 'computer_science' | 'economics' | 'medicine' | 'general';

// 学科图片数量映射
const SUBJECT_IMAGE_COUNT: Record<SubjectType, { min: number; max: number }> = {
  mathematics: { min: 2, max: 4 },
  physics: { min: 3, max: 6 },
  chemistry: { min: 3, max: 6 },
  mechanics: { min: 4, max: 8 },
  engineering: { min: 4, max: 8 },
  art: { min: 6, max: 12 },
  music: { min: 2, max: 4 },
  literature: { min: 1, max: 3 },
  history: { min: 3, max: 6 },
  geography: { min: 4, max: 8 },
  biology: { min: 4, max: 8 },
  computer_science: { min: 2, max: 5 },
  economics: { min: 2, max: 4 },
  medicine: { min: 4, max: 8 },
  general: { min: 2, max: 4 },
};

// 检测学科类型
function detectSubjectType(textbookTitle: string, chapterTitle: string): SubjectType {
  const text = `${textbookTitle} ${chapterTitle}`.toLowerCase();
  
  if (/数学|几何|代数|微积分|概率|统计/.test(text)) return 'mathematics';
  if (/物理|力学|电学|光学|热学|量子/.test(text)) return 'physics';
  if (/化学|分子|反应|有机|无机/.test(text)) return 'chemistry';
  if (/机械|设计|结构|制造/.test(text)) return 'mechanics';
  if (/工程|建筑|土木/.test(text)) return 'engineering';
  if (/美术|绘画|艺术|设计/.test(text)) return 'art';
  if (/音乐|乐理|乐器/.test(text)) return 'music';
  if (/文学|语文|诗歌|小说/.test(text)) return 'literature';
  if (/历史|古代|近代|现代史/.test(text)) return 'history';
  if (/地理|地貌|气候|地质/.test(text)) return 'geography';
  if (/生物|细胞|遗传|生态/.test(text)) return 'biology';
  if (/计算机|编程|算法|数据结构/.test(text)) return 'computer_science';
  if (/经济|金融|市场|贸易/.test(text)) return 'economics';
  if (/医学|解剖|病理|临床/.test(text)) return 'medicine';
  
  return 'general';
}

// 分析内容生成图片提示词
async function analyzeContentForImages(
  chapterTitle: string,
  content: string,
  count: number,
  subjectType: SubjectType
): Promise<string[]> {
  const styleMap: Record<SubjectType, string> = {
    mathematics: '数学教学插图，清晰的几何图形，简洁的线条，专业教材风格',
    physics: '物理教学插图，科学示意图，清晰的标注，教育风格',
    chemistry: '化学教学插图，分子结构，反应示意图，清晰标注',
    mechanics: '机械设计插图，结构图，工程图纸风格，清晰标注尺寸',
    engineering: '工程教学插图，技术图纸风格，清晰的流程图和结构图',
    art: '艺术教学插图，高质量美术作品，色彩丰富，艺术感强',
    music: '音乐教学插图，乐理图解，五线谱，简洁风格',
    literature: '文学教学插图，古典风格插图，意境深远',
    history: '历史教学插图，历史场景再现，古典风格',
    geography: '地理教学插图，地图，地形剖面图，清晰标注',
    biology: '生物教学插图，解剖图，生态图，科学插图风格',
    computer_science: '计算机教学插图，流程图，数据结构图，现代简约风格',
    economics: '经济教学插图，数据图表，趋势图，商务风格',
    medicine: '医学教学插图，解剖图，病理图，专业医学风格',
    general: '教学插图，清晰易懂，专业教材风格',
  };

  const style = styleMap[subjectType] || styleMap.general;

  // 从内容中提取关键段落
  const paragraphs = content.split('\n\n').filter(p => p.length > 100);
  const prompts: string[] = [];

  for (let i = 0; i < count && i < paragraphs.length; i++) {
    const paraIndex = Math.floor((paragraphs.length / count) * i);
    const para = paragraphs[paraIndex] || paragraphs[0];
    
    // 提取关键词作为图片主题
    const keyPhrase = para.slice(0, 100).replace(/[#\*\[\]]/g, '').trim();
    
    prompts.push(`${chapterTitle} - ${keyPhrase}。${style}。适合教材使用，清晰美观。`);
  }

  return prompts;
}

async function executeChapterImages(
  job: GenerationJob,
  context: { baseUrl: string; onProgress: (progress: JobProgress) => Promise<void>; signal?: AbortSignal }
): Promise<JobResult> {
  try {
    const { textbookId, chapterId } = job.input;
    
    await context.onProgress({
      step: 'preparing',
      progress: 10,
      message: '正在准备章节配图生成',
    });
    
    const client_db = getSupabaseAdmin();
    
    // 获取章节信息
    const { data: chapter, error } = await client_db
      .from('chapters')
      .select('id, title, raw_text')
      .eq('id', chapterId)
      .single();
    
    if (error || !chapter || !chapter.raw_text) {
      return {
        success: false,
        error: {
          code: GenerationErrorCode.CONTENT_TOO_SHORT,
          message: '章节内容不足，请先生成章节内容',
          retryable: false,
        },
      };
    }
    
    // 获取教材标题
    let textbookTitle = '';
    if (textbookId) {
      const { data: textbook } = await client_db
        .from('textbooks')
        .select('title')
        .eq('id', textbookId)
        .single();
      textbookTitle = textbook?.title || '';
    }
    
    await context.onProgress({
      step: 'processing',
      progress: 20,
      message: '正在分析内容，确定图片主题',
    });
    
    // 检测学科类型
    const subjectType = detectSubjectType(textbookTitle, chapter.title);
    const imageCount = SUBJECT_IMAGE_COUNT[subjectType] || SUBJECT_IMAGE_COUNT.general;
    const targetCount = Math.min(imageCount.max, Math.max(imageCount.min, Math.floor(chapter.raw_text.length / 800)));
    
    if (targetCount === 0) {
      return {
        success: true,
        data: { imageCount: 0, message: '内容较短，无需生成配图' },
      };
    }
    
    // 生成图片提示词
    const prompts = await analyzeContentForImages(chapter.title, chapter.raw_text, targetCount, subjectType);
    
    const imageUrls: string[] = [];
    
    for (let i = 0; i < prompts.length; i++) {
      if (context.signal?.aborted) {
        return {
          success: false,
          error: {
            code: GenerationErrorCode.INTERNAL_ERROR,
            message: '任务已取消',
            retryable: false,
          },
        };
      }
      
      await context.onProgress({
        step: 'processing',
        progress: 20 + Math.floor((i / prompts.length) * 60),
        message: `正在生成配图 ${i + 1}/${prompts.length}`,
      });
      
      try {
        const response = await fetch(`${context.baseUrl}/api/generate/image`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: prompts[i],
            width: 1024,
            height: 768,
          }),
        });
        
        if (response.ok) {
          const data = await response.json();
          if (data.result?.url) {
            imageUrls.push(data.result.url);
          }
        }
        
        // 避免请求过快
        if (i < prompts.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      } catch (imgError) {
        log.warn(`生成图片失败 (${i + 1}/${prompts.length}):`, imgError);
      }
    }
    
    await context.onProgress({
      step: 'persisting',
      progress: 90,
      message: '正在保存配图信息',
    });
    
    // 保存图片到数据库
    if (imageUrls.length > 0) {
      const { error: saveError } = await client_db
        .from('chapters')
        .update({
          images: imageUrls,
          images_status: 'ready',
          updated_at: new Date().toISOString(),
        })
        .eq('id', chapterId);
      
      if (saveError) {
        return {
          success: false,
          error: {
            code: GenerationErrorCode.DATABASE_ERROR,
            message: `保存配图失败: ${saveError.message}`,
            retryable: true,
          },
        };
      }
    }
    
    return {
      success: true,
      data: { imageCount: imageUrls.length },
    };
    
  } catch (error) {
    return {
      success: false,
      error: {
        code: GenerationErrorCode.IMAGE_GEN_ERROR,
        message: error instanceof Error ? error.message : '生成配图失败',
        retryable: true,
      },
    };
  }
}

// ============ 注册执行器 ============

export function initializeExecutors() {
  registerExecutor('chapter_content', executeChapterContent);
  registerExecutor('chapter_images', executeChapterImages);
  registerExecutor('chapter_classroom', executeChapterClassroom);
  registerExecutor('chapter_exercises', executeChapterExercises);
  registerExecutor('chapter_graphs', executeChapterGraphs);
  registerExecutor('training_scenario', executeTrainingScenarioJob);
  registerExecutor('training_scenario_ptc', executePTCTrainingJob);
  registerExecutor('training_scenario_resume', executeTrainingScenarioResumeJob);
  registerExecutor('training_scenario_prop_resume', executeTrainingScenarioPropResumeJob);

  log.info('All executors initialized');
}
