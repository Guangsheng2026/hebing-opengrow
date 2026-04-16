import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { createLogger } from '@/lib/logger';
import { detectSubjectType as detectSubjectTypeForImages, type SubjectType } from '@/lib/server/textbook-agents-pipeline';
import { generateIllustrationPrompts, analyzeContentForIllustrations, suggestIllustrations } from '@/lib/illustration-strategy';
import { searchUserKnowledge } from '@/lib/knowledge/user-knowledge-service';
import { getQuickModelId } from '@/lib/server/model-config-service';

const log = createLogger('GenerateContent');

// 学科图片数量映射（简化版）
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

// 为章节生成图片
async function generateChapterImages(
  textbookId: string,
  chapterId: string,
  chapterTitle: string,
  content: string,
  subjectType: SubjectType,
  baseUrl: string,
  onProgress?: (current: number, total: number) => void
): Promise<{ imageUrls: string[]; imagePositions: { position: number; url: string; caption: string }[] }> {
  const imageCount = SUBJECT_IMAGE_COUNT[subjectType] || SUBJECT_IMAGE_COUNT.general;
  const targetCount = Math.min(imageCount.max, Math.max(imageCount.min, Math.floor(content.length / 800)));
  
  if (targetCount === 0) {
    return { imageUrls: [], imagePositions: [] };
  }

  const imageUrls: string[] = [];
  const imagePositions: { position: number; url: string; caption: string }[] = [];

  // 根据章节内容生成图片提示词
  const imagePrompts = await analyzeContentForImages(chapterTitle, content, targetCount, subjectType);
  
  // 导入 Coze 内置图片生成客户端
  const { Config, ImageGenerationClient } = await import('coze-coding-dev-sdk');
  const config = new Config();
  const imageClient = new ImageGenerationClient(config);
  
  for (let i = 0; i < imagePrompts.length; i++) {
    // 发送进度
    onProgress?.(i + 1, imagePrompts.length);
    
    try {
      const prompt = imagePrompts[i];
      let imageUrl: string | null = null;
      
      // 首先尝试使用配置的图片提供商
      try {
        const response = await fetch(`${baseUrl}/api/generate/image`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            width: 1024,
            height: 768,
          }),
        });

        if (response.ok) {
          const data = await response.json();
          if (data.result?.url) {
            imageUrl = data.result.url;
            log.info(`使用配置的图片提供商生成图片 ${i + 1}`);
          }
        }
      } catch (apiError) {
        log.warn(`配置的图片提供商不可用，尝试使用 Coze 内置图片生成: ${apiError}`);
      }
      
      // 如果配置的图片提供商不可用，使用 Coze 内置图片生成
      if (!imageUrl) {
        try {
          log.info(`使用 Coze 内置图片生成 ${i + 1}/${imagePrompts.length}`);
          const result = await imageClient.generate({
            prompt,
            size: '2K',
            watermark: false,
          });
          
          const helper = imageClient.getResponseHelper(result);
          if (helper.success && helper.imageUrls[0]) {
            imageUrl = helper.imageUrls[0];
            log.info(`Coze 内置图片生成成功 ${i + 1}`);
          } else {
            log.warn(`Coze 内置图片生成失败: ${helper.errorMessages.join('; ')}`);
          }
        } catch (cozeError) {
          log.error(`Coze 内置图片生成异常: ${cozeError}`);
        }
      }
      
      if (imageUrl) {
        imageUrls.push(imageUrl);
        // 计算图片插入位置（均匀分布）
        const position = Math.floor((content.length / (targetCount + 1)) * (i + 1));
        imagePositions.push({
          position,
          url: imageUrl,
          caption: `图 ${i + 1}`,
        });
      }
      
      // 避免请求过快
      if (i < imagePrompts.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    } catch (error) {
      log.warn(`生成图片失败 (章节: ${chapterTitle}, 图片 ${i + 1}):`, error);
    }
  }

  // 保存图片到数据库
  if (imageUrls.length > 0) {
    const client_db = getSupabaseClient();
    const { error: saveError } = await client_db
      .from('chapters')
      .update({ 
        images: imageUrls,
        images_status: 'ready',
        updated_at: new Date().toISOString(),
      })
      .eq('id', chapterId);
    
    if (saveError) {
      log.error(`保存章节图片失败 (章节: ${chapterTitle}):`, saveError);
      log.error(`错误详情: ${JSON.stringify(saveError)}`);
      // 不要继续执行，抛出错误
      throw new Error(`保存图片失败: ${saveError.message}`);
    } else {
      log.info(`章节图片已保存 (章节: ${chapterTitle}, 图片数: ${imageUrls.length})`);
      
      // 验证保存是否成功
      const { data: saved, error: verifyError } = await client_db
        .from('chapters')
        .select('images')
        .eq('id', chapterId)
        .single();
      
      if (verifyError || !saved?.images || saved.images.length === 0) {
        log.error(`图片保存验证失败: ${verifyError?.message || '数据为空'}`);
        throw new Error('图片保存验证失败，请检查数据库表结构');
      }
      
      log.info(`图片保存验证成功，保存了 ${saved.images.length} 张图片`);
    }
  }

  return { imageUrls, imagePositions };
}

// 将图片插入到内容中的合适位置
function insertImagesIntoContent(
  content: string, 
  imagePositions: { position: number; url: string; caption: string }[]
): string {
  if (imagePositions.length === 0) return content;

  // 找到所有段落边界
  const paragraphs = content.split('\n\n');
  const paragraphPositions: number[] = [];
  let currentPos = 0;
  
  paragraphs.forEach((para, index) => {
    paragraphPositions.push(currentPos);
    currentPos += para.length + 2; // +2 for '\n\n'
  });

  // 根据图片位置找到最近的段落边界
  const imageInsertions: { paragraphIndex: number; imageMarkdown: string }[] = [];
  
  imagePositions.forEach((img, index) => {
    // 找到最接近的段落索引
    let bestParagraphIndex = 0;
    let minDistance = Infinity;
    
    paragraphPositions.forEach((pos, pIndex) => {
      const distance = Math.abs(pos - img.position);
      if (distance < minDistance) {
        minDistance = distance;
        bestParagraphIndex = pIndex;
      }
    });
    
    // 确保图片不在第一个段落（标题）之前
    if (bestParagraphIndex === 0) bestParagraphIndex = 1;
    
    // 创建图片 Markdown
    const imageMarkdown = `\n\n![${img.caption}](${img.url})\n\n`;
    
    imageInsertions.push({ paragraphIndex: bestParagraphIndex, imageMarkdown });
  });

  // 按段落索引降序排序，从后往前插入避免位置偏移
  imageInsertions.sort((a, b) => b.paragraphIndex - a.paragraphIndex);

  // 插入图片
  let result = content;
  imageInsertions.forEach(insertion => {
    const paragraphs = result.split('\n\n');
    if (insertion.paragraphIndex < paragraphs.length) {
      paragraphs.splice(insertion.paragraphIndex, 0, insertion.imageMarkdown.trim());
      result = paragraphs.join('\n\n');
    }
  });

  return result;
}

// 分析内容，生成图片提示词（基于教学设计策略）
async function analyzeContentForImages(
  chapterTitle: string,
  content: string,
  count: number,
  subjectType: SubjectType
): Promise<string[]> {
  // 使用新的教学插图策略
  const prompts = generateIllustrationPrompts(chapterTitle, content, subjectType, count);
  
  // 如果策略没有生成足够的提示词，使用默认提示词
  while (prompts.length < count) {
    prompts.push(`Educational illustration for "${chapterTitle}". Clean modern design, suitable for textbook. Professional aesthetic, no text or words.`);
  }
  
  return prompts;
}

// 为章节生成习题并保存到数据库
async function generateAndSaveExercises(
  textbookId: string,
  chapterId: string,
  chapterTitle: string,
  content: string,
  baseUrl: string
): Promise<number> {
  try {
    // 调用习题生成 API
    const response = await fetch(`${baseUrl}/api/textbooks/exercises`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chapter_id: chapterId,
        chapter_title: chapterTitle,
        question_types: ['choice', 'fill'],
        difficulty: 'medium',
        count: 5
      }),
    });

    if (!response.ok) {
      log.warn(`习题生成请求失败: ${response.status}`);
      return 0;
    }

    const data = await response.json();
    if (!data.exercises || data.exercises.length === 0) {
      log.warn(`习题生成返回为空`);
      return 0;
    }

    log.info(`习题生成成功，数量: ${data.exercises.length}`);
    return data.exercises.length;
  } catch (error) {
    log.error(`生成习题失败:`, error);
    return 0;
  }
}

// 内容完整性检测：判断是否被截断
function isContentTruncated(content: string, chapterLevel: number): { truncated: boolean; reason: string } {
  if (!content || content.length < 100) {
    return { truncated: true, reason: 'content_too_short' };
  }

  // 检测明显的截断标志
  const truncatePatterns = [
    /\.\.\.\s*$/,           // 以 ... 结尾
    /等等[，。]?\s*$/i,     // 以"等等"结尾
    /等[，。]?\s*$/i,       // 以"等"结尾
    /如下[：:]\s*$/i,       // 以"如下："结尾但后面没内容
    /包括[：:]\s*$/i,       // 以"包括："结尾
    /例如[：:]\s*$/i,       // 以"例如："结尾
    /\d+\.\s*$/i,           // 以数字点结尾（列表未完成）
    /\(\d+\s*$/i,           // 以括号数字结尾
    /「[^」]*$/i,           // 引号未闭合
    /【[^】]*$/i,           // 方括号未闭合
  ];

  for (const pattern of truncatePatterns) {
    if (pattern.test(content.trim())) {
      return { truncated: true, reason: 'truncate_pattern_detected' };
    }
  }

  // 根据章节层级检查字数是否达标
  const minWords = chapterLevel === 1 ? 300 : chapterLevel === 2 ? 2000 : 600;
  if (content.length < minWords) {
    return { truncated: true, reason: 'below_expected_length' };
  }

  // 检查是否有正常的结尾
  const lastChars = content.trim().slice(-50);
  const hasProperEnding = /[\。！？\n][\s]*$/.test(lastChars) || 
                          /[\）】』"][\s]*$/.test(lastChars);
  
  if (!hasProperEnding) {
    // 可能被截断，但不确定
    log.warn('Content may be truncated, no proper ending detected');
  }

  return { truncated: false, reason: 'ok' };
}

// 续写 prompt
function buildContinuePrompt(originalContent: string, chapterTitle: string): string {
  return `继续编写「${chapterTitle}」的内容。

上一次生成的内容在末尾被截断了，请从以下内容的结尾处继续编写：

---
${originalContent.slice(-500)}
---

【重要要求】
1. 自然衔接上文，不要重复已写的内容
2. 完成当前段落/例题/知识点的讲解
3. 如果是节级别内容，确保有完整的本节小结
4. 控制续写长度在 300-800 字

请直接继续编写，不要有开头语：`;
}

// 生成单章节内容（带续写机制）
async function generateChapterContent(
  llmClient: LLMClient,
  prompt: string,
  chapterTitle: string,
  chapterLevel: number,
  modelId: string,
  maxContinuations: number = 3
): Promise<{ content: string; continued: number }> {
  let fullContent = '';
  let continued = 0;

  // 初始生成
  const stream = await llmClient.stream(
    [{ role: 'user', content: prompt }],
    { model: modelId, temperature: 0.7 }
  );

  for await (const chunk of stream) {
    if (chunk.content) {
      fullContent += chunk.content.toString();
    }
  }

  // 检测是否需要续写
  let checkResult = isContentTruncated(fullContent, chapterLevel);
  
  while (checkResult.truncated && continued < maxContinuations) {
    log.info(`Content truncated (${checkResult.reason}), continuing... (${continued + 1}/${maxContinuations})`);
    
    const continuePrompt = buildContinuePrompt(fullContent, chapterTitle);
    const continueStream = await llmClient.stream(
      [{ role: 'user', content: continuePrompt }],
      { model: modelId, temperature: 0.7 }
    );

    let continuation = '';
    for await (const chunk of continueStream) {
      if (chunk.content) {
        continuation += chunk.content.toString();
      }
    }

    if (continuation.trim()) {
      fullContent += '\n\n' + continuation;
      continued++;
    } else {
      break; // 续写为空，停止
    }

    checkResult = isContentTruncated(fullContent, chapterLevel);
  }

  return { content: fullContent, continued };
}

// AI 流式生成章节内容
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { chapter_id, textbook_id, generate_all, use_knowledge, user_id, book_ids } = body;

    const client_db = getSupabaseClient();
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const llmClient = new LLMClient(config, customHeaders);
    
    // 使用统一模型配置服务获取模型 ID
    const modelId = await getQuickModelId('llm');

    // 知识库搜索函数（在生成每个章节时使用）
    const searchKnowledge = async (query: string): Promise<string> => {
      if (!use_knowledge || !user_id) return '';
      
      const result = await searchUserKnowledge({
        userId: user_id,
        query,
        topK: 3,
        minScore: 0.3,
        customHeaders,
        bookIds: book_ids,
      });
      
      return result.success ? (result.context || '') : '';
    };

    // 获取教材信息（包含 metadata）
    let textbook: { 
      title: string; 
      description?: string; 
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
    } | null = null;
    if (textbook_id) {
      const { data } = await client_db
        .from('textbooks')
        .select('title, description, metadata')
        .eq('id', textbook_id)
        .single();
      textbook = data;
    }

    // 获取完整目录结构
    const { data: allChapters } = await client_db
      .from('chapters')
      .select('id, title, level, parent_id, order_index')
      .eq('textbook_id', textbook_id || '')
      .eq('type', 'content')
      .order('order_index');

    // 构建目录树字符串
    const buildOutlineString = (chapters: typeof allChapters, parentId: string | null = null, indent = 0): string => {
      if (!chapters) return '';
      const items = chapters.filter(ch => (ch?.parent_id || null) === parentId);
      let result = '';
      for (const item of items) {
        result += '  '.repeat(indent) + `- ${item?.title}\n`;
        result += buildOutlineString(chapters, item?.id || null, indent + 1);
      }
      return result;
    };
    const outlineString = buildOutlineString(allChapters);

    if (generate_all && textbook_id) {
      // 批量流式生成
      const { data: chaptersToGenerate } = await client_db
        .from('chapters')
        .select('id, title, level, parent_id')
        .eq('textbook_id', textbook_id)
        .eq('type', 'content')
        .is('raw_text', null)
        .order('order_index');

      if (!chaptersToGenerate || chaptersToGenerate.length === 0) {
        return new Response(JSON.stringify({ error: '没有需要生成的章节' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // 创建流式响应（带续写机制）
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          for (let i = 0; i < chaptersToGenerate.length; i++) {
            const chapter = chaptersToGenerate[i];
            
            // 发送开始信号
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
              type: 'chapter_start', 
              chapterId: chapter.id, 
              title: chapter.title,
              progress: { current: i + 1, total: chaptersToGenerate.length }
            })}\n\n`));

            // 获取父章节标题作为上下文
            let parentTitle = '';
            if (chapter.parent_id) {
              const parent = allChapters?.find(ch => ch?.id === chapter.parent_id);
              parentTitle = parent?.title || '';
            }

            // 知识库搜索（如果启用）
            // 改进：使用更丰富的搜索 query，提高检索准确度
            let knowledgeContext = '';
            if (use_knowledge && user_id) {
              try {
                // 从 allChapters 中找到相邻章节
                const currentChapterIndex = allChapters?.findIndex(ch => ch?.id === chapter.id) ?? -1;
                const prevChapterTitle = currentChapterIndex > 0 ? allChapters?.[currentChapterIndex - 1]?.title || '' : '';
                const nextChapterTitle = currentChapterIndex >= 0 && currentChapterIndex < (allChapters?.length || 0) - 1 
                  ? allChapters?.[currentChapterIndex + 1]?.title || '' 
                  : '';
                
                // 构建更详细的搜索 query，包含：
                // 1. 教材主题
                // 2. 章节标题
                // 3. 父章节标题（如果有）
                // 4. 相邻章节上下文
                const searchQuery = [
                  textbook?.title || '',
                  parentTitle,
                  chapter.title,
                  prevChapterTitle,
                  nextChapterTitle,
                ].filter(Boolean).join(' ');

                knowledgeContext = await searchKnowledge(searchQuery);
                
                if (knowledgeContext) {
                  log.info(`为章节「${chapter.title}」搜索到知识库内容，query: ${searchQuery.substring(0, 100)}...`);
                } else {
                  // 如果详细搜索没有结果，尝试只用章节标题
                  knowledgeContext = await searchKnowledge(chapter.title);
                  if (knowledgeContext) {
                    log.info(`为章节「${chapter.title}」通过简化搜索找到知识库内容`);
                  }
                }
              } catch (error) {
                log.warn(`知识库搜索失败: ${error}`);
              }
            }

            // 构建专业prompt
            const prompt = buildProfessionalPrompt({
              textbookTitle: textbook?.title || '',
              chapterTitle: chapter.title,
              chapterLevel: chapter.level || 1,
              parentTitle,
              fullOutline: outlineString,
              alreadyWritten: chaptersToGenerate.slice(0, i).map(ch => ch.title),
              metadata: textbook?.metadata,
              knowledgeContext,
            });

            try {
              let fullContent = '';
              let continued = 0;
              const maxContinuations = 3;

              // 初始生成
              const llmStream = llmClient.stream(
                [{ role: 'user', content: prompt }],
                { model: modelId, temperature: 0.7 }
              );

              for await (const chunk of llmStream) {
                if (chunk.content) {
                  const text = chunk.content.toString();
                  fullContent += text;
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                    type: 'content_chunk', 
                    chapterId: chapter.id,
                    content: text
                  })}\n\n`));
                }
              }

              // 检测是否需要续写
              let checkResult = isContentTruncated(fullContent, chapter.level || 1);
              
              while (checkResult.truncated && continued < maxContinuations) {
                log.info(`Content truncated (${checkResult.reason}), continuing... (${continued + 1}/${maxContinuations})`);
                
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                  type: 'continue', 
                  chapterId: chapter.id,
                  reason: checkResult.reason,
                  attempt: continued + 1
                })}\n\n`));

                const continuePrompt = buildContinuePrompt(fullContent, chapter.title);
                const continueStream = llmClient.stream(
                  [{ role: 'user', content: continuePrompt }],
                  { model: modelId, temperature: 0.7 }
                );

                let continuation = '';
                for await (const chunk of continueStream) {
                  if (chunk.content) {
                    const text = chunk.content.toString();
                    continuation += text;
                    fullContent += text;
                    controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                      type: 'content_chunk', 
                      chapterId: chapter.id,
                      content: text
                    })}\n\n`));
                  }
                }

                if (!continuation.trim()) break;
                continued++;
                checkResult = isContentTruncated(fullContent, chapter.level || 1);
              }

              // 保存到数据库
              const { error: saveError } = await client_db
                .from('chapters')
                .update({ raw_text: fullContent, updated_at: new Date().toISOString() })
                .eq('id', chapter.id);

              if (saveError) {
                log.error(`保存章节内容失败 (章节: ${chapter.title}):`, saveError);
                log.error(`错误详情: ${JSON.stringify(saveError)}`);
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                  type: 'error', 
                  chapterId: chapter.id,
                  error: `保存失败: ${saveError.message}`
                })}\n\n`));
              } else {
                log.info(`章节内容已保存 (章节: ${chapter.title}, 长度: ${fullContent.length})`);
                
                // 验证保存是否成功
                const { data: saved, error: verifyError } = await client_db
                  .from('chapters')
                  .select('raw_text')
                  .eq('id', chapter.id)
                  .single();
                
                if (verifyError || !saved?.raw_text || saved.raw_text.length === 0) {
                  log.error(`内容保存验证失败: ${verifyError?.message || '数据为空'}`);
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                    type: 'error', 
                    chapterId: chapter.id,
                    error: '内容保存验证失败'
                  })}\n\n`));
                } else {
                  log.info(`内容保存验证成功，长度: ${saved.raw_text.length}`);
                }
              }

              // 生成配图
              const subjectType = detectSubjectTypeForImages(textbook?.title || '', chapter.title);
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                type: 'generating_images', 
                chapterId: chapter.id,
                subjectType
              })}\n\n`));

              try {
                const { imageUrls, imagePositions } = await generateChapterImages(
                  textbook_id || '',
                  chapter.id,
                  chapter.title,
                  fullContent,
                  subjectType,
                  process.env.COZE_PROJECT_DOMAIN_DEFAULT || `http://localhost:5000`,
                  // 进度回调
                  (current, total) => {
                    controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                      type: 'image_generating', 
                      chapterId: chapter.id,
                      current,
                      total,
                      progress: Math.floor((current / total) * 100)
                    })}\n\n`));
                  }
                );
                
                if (imageUrls.length > 0) {
                  log.info(`为章节 "${chapter.title}" 生成了 ${imageUrls.length} 张配图`);
                  
                  // 将图片插入到内容中
                  const contentWithImages = insertImagesIntoContent(fullContent, imagePositions);
                  
                  // 更新数据库中的内容（包含图片）
                  await client_db
                    .from('chapters')
                    .update({ 
                      raw_text: contentWithImages,
                      updated_at: new Date().toISOString()
                    })
                    .eq('id', chapter.id);
                  
                  // 更新本地变量，供后续使用
                  fullContent = contentWithImages;
                  
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                    type: 'images_complete', 
                    chapterId: chapter.id,
                    imageCount: imageUrls.length
                  })}\n\n`));
                }
              } catch (imgError) {
                log.warn(`生成配图失败:`, imgError);
              }

              // 生成习题
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                type: 'generating_exercises', 
                chapterId: chapter.id
              })}\n\n`));

              try {
                const exerciseCount = await generateAndSaveExercises(
                  textbook_id || '',
                  chapter.id,
                  chapter.title,
                  fullContent,
                  process.env.COZE_PROJECT_DOMAIN_DEFAULT || `http://localhost:5000`
                );
                
                if (exerciseCount > 0) {
                  log.info(`为章节 "${chapter.title}" 生成了 ${exerciseCount} 道习题`);
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                    type: 'exercises_complete', 
                    chapterId: chapter.id,
                    exerciseCount
                  })}\n\n`));
                }
              } catch (exError) {
                log.warn(`生成习题失败:`, exError);
              }

              // 发送完成信号
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                type: 'chapter_complete', 
                chapterId: chapter.id,
                contentLength: fullContent.length,
                continued: continued
              })}\n\n`));

            } catch (error) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                type: 'error', 
                chapterId: chapter.id,
                error: error instanceof Error ? error.message : '生成失败'
              })}\n\n`));
            }
          }

          // 发送全部完成信号
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'all_complete' })}\n\n`));
          controller.close();
        }
      });

      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
        },
      });

    } else if (chapter_id) {
      // 单章节流式生成（带续写机制）
      const { data: chapter } = await client_db
        .from('chapters')
        .select('id, title, level, parent_id, textbook_id')
        .eq('id', chapter_id)
        .single();

      if (!chapter) {
        return new Response(JSON.stringify({ error: '章节不存在' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // 获取父章节标题
      let parentTitle = '';
      if (chapter.parent_id) {
        const parent = allChapters?.find(ch => ch?.id === chapter.parent_id);
        parentTitle = parent?.title || '';
      }

      // 获取已生成的章节标题
      const { data: writtenChapters } = await client_db
        .from('chapters')
        .select('title')
        .eq('textbook_id', chapter.textbook_id)
        .eq('type', 'content')
        .not('raw_text', 'is', null);

      // 知识库搜索（如果启用）
      let knowledgeContext = '';
      if (use_knowledge && user_id) {
        try {
          knowledgeContext = await searchKnowledge(chapter.title);
          if (knowledgeContext) {
            log.info(`为章节「${chapter.title}」搜索到知识库内容`);
          }
        } catch (error) {
          log.warn(`知识库搜索失败: ${error}`);
        }
      }

      const prompt = buildProfessionalPrompt({
        textbookTitle: textbook?.title || '',
        chapterTitle: chapter.title,
        chapterLevel: chapter.level || 1,
        parentTitle,
        fullOutline: outlineString,
        alreadyWritten: writtenChapters?.map(ch => ch.title) || [],
        metadata: textbook?.metadata,
        knowledgeContext,
      });

      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          let fullContent = '';
          let continued = 0;
          const maxContinuations = 3;

          try {
            // 初始生成
            const llmStream = llmClient.stream(
              [{ role: 'user', content: prompt }],
              { model: modelId, temperature: 0.7 }
            );

            for await (const chunk of llmStream) {
              if (chunk.content) {
                const text = chunk.content.toString();
                fullContent += text;
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                  type: 'content_chunk', 
                  content: text
                })}\n\n`));
              }
            }

            // 检测是否需要续写
            let checkResult = isContentTruncated(fullContent, chapter.level || 1);
            
            while (checkResult.truncated && continued < maxContinuations) {
              log.info(`Content truncated (${checkResult.reason}), continuing... (${continued + 1}/${maxContinuations})`);
              
              // 发送续写状态
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                type: 'continue', 
                reason: checkResult.reason,
                attempt: continued + 1
              })}\n\n`));

              const continuePrompt = buildContinuePrompt(fullContent, chapter.title);
              const continueStream = llmClient.stream(
                [{ role: 'user', content: continuePrompt }],
                { model: modelId, temperature: 0.7 }
              );

              let continuation = '';
              for await (const chunk of continueStream) {
                if (chunk.content) {
                  const text = chunk.content.toString();
                  continuation += text;
                  fullContent += text;
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                    type: 'content_chunk', 
                    content: text
                  })}\n\n`));
                }
              }

              if (!continuation.trim()) break;
              continued++;
              checkResult = isContentTruncated(fullContent, chapter.level || 1);
            }

            // 保存到数据库
            const { error: saveError } = await client_db
              .from('chapters')
              .update({ raw_text: fullContent, updated_at: new Date().toISOString() })
              .eq('id', chapter_id);

            if (saveError) {
              log.error(`保存章节内容失败 (章节ID: ${chapter_id}):`, saveError);
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                type: 'error', 
                error: `保存失败: ${saveError.message}`
              })}\n\n`));
            } else {
              log.info(`章节内容已保存 (章节ID: ${chapter_id}, 长度: ${fullContent.length})`);
            }

            // 生成配图
            const subjectType = detectSubjectTypeForImages(textbook?.title || '', chapter.title);
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
              type: 'generating_images', 
              chapterId: chapter_id,
              subjectType
            })}\n\n`));

            try {
              const { imageUrls, imagePositions } = await generateChapterImages(
                chapter.textbook_id || '',
                chapter_id,
                chapter.title,
                fullContent,
                subjectType,
                process.env.COZE_PROJECT_DOMAIN_DEFAULT || `http://localhost:5000`,
                // 进度回调
                (current, total) => {
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                    type: 'image_generating', 
                    chapterId: chapter_id,
                    current,
                    total,
                    progress: Math.floor((current / total) * 100)
                  })}\n\n`));
                }
              );
              
              if (imageUrls.length > 0) {
                log.info(`为章节 "${chapter.title}" 生成了 ${imageUrls.length} 张配图`);
                
                // 将图片插入到内容中
                const contentWithImages = insertImagesIntoContent(fullContent, imagePositions);
                
                // 更新数据库中的内容（包含图片）
                await client_db
                  .from('chapters')
                  .update({ 
                    raw_text: contentWithImages,
                    updated_at: new Date().toISOString()
                  })
                  .eq('id', chapter_id);
                
                // 更新本地变量
                fullContent = contentWithImages;
                
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                  type: 'images_complete', 
                  chapterId: chapter_id,
                  imageCount: imageUrls.length
                })}\n\n`));
              }
            } catch (imgError) {
              log.warn(`生成配图失败:`, imgError);
            }

            // 生成习题
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
              type: 'generating_exercises', 
              chapterId: chapter_id
            })}\n\n`));

            try {
              const exerciseCount = await generateAndSaveExercises(
                chapter.textbook_id || '',
                chapter_id,
                chapter.title,
                fullContent,
                process.env.COZE_PROJECT_DOMAIN_DEFAULT || `http://localhost:5000`
              );
              
              if (exerciseCount > 0) {
                log.info(`为章节 "${chapter.title}" 生成了 ${exerciseCount} 道习题`);
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
                  type: 'exercises_complete', 
                  chapterId: chapter_id,
                  exerciseCount
                })}\n\n`));
              }
            } catch (exError) {
              log.warn(`生成习题失败:`, exError);
            }

            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
              type: 'complete', 
              contentLength: fullContent.length,
              continued: continued
            })}\n\n`));
            controller.close();

          } catch (error) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
              type: 'error', 
              error: error instanceof Error ? error.message : '生成失败'
            })}\n\n`));
            controller.close();
          }
        }
      });

      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
        },
      });
    }

    return new Response(JSON.stringify({ error: '请提供chapter_id或textbook_id' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error('生成内容失败:', error);
    return new Response(JSON.stringify({ 
      error: error instanceof Error ? error.message : '生成失败' 
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

// 构建专业的教材编写prompt
function buildProfessionalPrompt(params: {
  textbookTitle: string;
  chapterTitle: string;
  chapterLevel: number;
  parentTitle: string;
  fullOutline: string;
  alreadyWritten: string[];
  knowledgeContext?: string;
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
}): string {
  const { textbookTitle, chapterTitle, chapterLevel, parentTitle, fullOutline, knowledgeContext, metadata } = params;

  // 根据章节层级确定内容深度
  const levelGuidance = {
    1: '这是章级别内容，需要提供该领域的概述和框架，为后续小节做铺垫，字数约800-1200字。',
    2: '这是节级别内容，需要详细讲解具体知识点，包含定义、定理、例题和总结，字数约1500-2500字。',
    3: '这是知识点级别内容，需要深入解析具体概念或方法，提供具体例题和应用，字数约800-1500字。'
  };

  // 判断学科类型
  const subjectType = detectSubjectType(textbookTitle, chapterTitle);
  const templateGuidance = getTemplateGuidance(subjectType);

  // 从目录中提取当前章节的前后章节作为上下文
  const outlineLines = fullOutline.split('\n').filter(line => line.trim());
  const currentLineIndex = outlineLines.findIndex(line => line.includes(chapterTitle));
  
  let prevChapter = '';
  let nextChapter = '';
  if (currentLineIndex > 0) {
    prevChapter = outlineLines[currentLineIndex - 1].replace(/^[\s-]+/, '');
  }
  if (currentLineIndex >= 0 && currentLineIndex < outlineLines.length - 1) {
    nextChapter = outlineLines[currentLineIndex + 1].replace(/^[\s-]+/, '');
  }

  // 根据层级定义详细的内容策略
  const levelStrategy = {
    1: {
      wordCount: '300-500字',
      focus: '导言与框架',
      content: `【章级别写作策略 - 导言概述】
- 简要介绍本章主题的背景和意义（100-150字）
- 列出本章学习目标（3-5个要点）
- 概述本章知识框架和各节要点
- 说明本章与前后章节的联系
- 给出学习建议
- 不要深入讲解具体知识点，那是各节的任务`,
      structure: `## ${chapterTitle}

### 本章学习目标
- 目标1
- 目标2
- 目标3

### 本章概述
（150-200字：介绍本章主题的重要性、研究内容概览）

### 知识框架
（简要描述本章包含的各节内容，每节一句话）

### 学习建议
（50-100字）`
    },
    2: {
      wordCount: '3000-5000字',
      focus: '详细讲解',
      content: `【节级别写作策略 - 完整教学单元】
这是教材的核心内容层级，需要完整、详细地展开：
- 引言：介绍本节主题，说明学习意义（200-300字）
- 核心概念：给出严格定义，解释几何/物理意义
- 重要定理/性质：完整表述，给出证明或证明思路
- 典型例题：3-5道例题，覆盖不同难度，每道题有详细解答过程
- 应用拓展：联系实际应用或相关领域
- 本节小结：总结要点，指出易错点
- 如果下级有知识点小节，只需简要提及，不深入展开`,
      structure: `## ${chapterTitle}

### 引言
（200-300字：介绍本节主题、学习意义、与本章其他内容的关系）

### 核心概念
（详细定义、几何/物理意义、相关概念辨析）

### 重要定理与性质
**定理1** [定理名称]
[定理内容]
*证明思路*：...

### 典型例题
**例1** [题目]
**分析**：...
**解答**：...

**例2** [题目]
...

**例3** [题目]
...

### 应用与拓展
（实际应用场景、与其他学科的联系）

### 本节小结
（要点归纳、易错点提示、学习方法建议）`
    },
    3: {
      wordCount: '800-1500字',
      focus: '聚焦深入',
      content: `【知识点级别写作策略 - 单点突破】
针对一个具体的知识点进行深入讲解：
- 精确定义和表述
- 关键性质（1-2个最重要的）
- 针对性例题（1-2道）
- 注意事项和常见误区
- 内容要精炼但完整，避免冗长`,
      structure: `## ${chapterTitle}

### 定义
（精确定义，必要时给出多种表述方式）

### 关键性质
（列出最重要的1-2个性质，简要说明）

### 典型例题
**例题** [针对性练习]
**解答**：...

### 常见误区
（指出学生容易犯的错误，给出正确理解）

### 要点总结
（用简短几句话概括本知识点核心）`
    }
  };

  const strategy = levelStrategy[chapterLevel as keyof typeof levelStrategy] || levelStrategy[2];

  // 构建教学风格指导
  const teachingStyleGuidance = buildTeachingStyleGuidance(metadata?.teaching_style);
  
  // 构建语言风格指导
  const languageStyleGuidance = buildLanguageStyleGuidance(metadata?.language_style);
  
  // 构建写作要求指导
  const writingRequirementsGuidance = buildWritingRequirementsGuidance(metadata?.writing_requirements);

  // 目标受众描述
  const audienceDesc = metadata?.target_audience || '大学生';

  return `你是一位资深的${subjectType}教材编写专家，拥有20年高等教育教学经验。你正在编写一本名为《${textbookTitle}》的专业教材。

## 🎯 重要：你当前要编写的章节

**你必须且只能编写以下这一个章节的内容：**
### ${chapterTitle}
- **层级**：${chapterLevel === 1 ? '章（顶级）' : chapterLevel === 2 ? '节（中级）' : '知识点（基础）'}
- **字数要求**：${strategy.wordCount}
- **写作重点**：${strategy.focus}
- **目标读者**：${audienceDesc}
${parentTitle ? `- **所属上级**：${parentTitle}` : ''}

## 📚 完整目录结构（供参考上下文）
${fullOutline}
${knowledgeContext ? `
## 📖 知识库参考资料（核心参考，必须参考）

以下是与你正在编写的章节相关的知识库内容，来自已导入的专业书籍或OBE配置：

${knowledgeContext}

### 🔑 知识库使用规则（必须遵守）

1. **内容准确性保障**：
   - 知识库中的定义、概念、定理是权威参考，必须体现在你的内容中
   - 如果知识库包含该章节主题的专业解释，优先采用知识库的表述方式
   - 专业术语和概念名称应与知识库保持一致

2. **内容组织方式**：
   - 不要直接复制知识库内容，要根据章节结构重新组织
   - 可以适当扩展知识库内容，但核心知识点不能遗漏
   - 如果知识库内容较简略，可以添加例题、应用案例等

3. **冲突处理原则**：
   - 如果知识库内容与你的专业知识有冲突，以知识库为准
   - 如果知识库内容有明显错误（如公式错误），可以修正但需注明
   - 始终确保内容的科学性和准确性

4. **内容边界**：
   - 知识库内容可能包含超出本章节范围的内容，只选取相关部分
   - 如果知识库缺少本章节需要的内容，可以补充但要保持风格一致
` : ''}
## 📍 当前章节位置
${prevChapter ? `- 前一章节：${prevChapter}` : '- 这是第一个章节'}
${nextChapter ? `- 后一章节：${nextChapter}` : '- 这是最后一个章节'}

## ⚠️ 严格的写作边界（必须遵守）

${strategy.content}

## 📝 推荐的文章结构

${strategy.structure}

${templateGuidance}

## 格式要求
1. 使用Markdown格式，主标题用##，子标题用###
2. 数学公式使用LaTeX语法，行内公式用$...$，独立公式用$$...$$
3. 定义、定理等使用加粗标注
4. 例题使用编号，如：**例1**
5. 重要概念用>引用块突出

${teachingStyleGuidance}

${languageStyleGuidance}

${writingRequirementsGuidance}

## 🖊️ 重要：人类化写作风格（降低AI检测风险）

**禁止使用的"AI味"表达**：
- ❌ "首先、其次、最后、综上所述、值得注意的是、需要指出的是"
- ❌ 模板化的过渡句、过于规整的段落结构

**必须使用的人类化表达**（每段至少1-2个）：
- ✅ 口语化："简单来说"、"举个例子"、"换句话说"、"打个比方"
- ✅ 互动式："你是否想过"、"试想一下"、"让我们一起来看"、"你可能会问"
- ✅ 情感表达："有趣的是"、"让人印象深刻的是"、"不得不说"
- ✅ 不确定性："可能是"、"大概是"、"从某种程度上说"

**写作要求**：
1. 长短句穿插使用，避免句子长度过于均匀
2. 像一位有经验的老教师和学生面对面交流一样自然
3. 可以融入教学心得和实际案例
4. 段落长度有变化（3-8行不等）

---

**请现在开始编写「${chapterTitle}」的内容，严格控制在${strategy.wordCount}左右。记住：写出来要像真人写的教材，而不是AI生成的模板！**`;
}

// 构建教学风格指导
function buildTeachingStyleGuidance(style?: 'traditional' | 'project_based' | 'inquiry_based' | 'flipped'): string {
  const styles = {
    traditional: `## 📖 教学风格：传统讲授式
- 采用循序渐进的讲解方式，从定义到定理再到例题
- 知识点组织清晰，逻辑严密
- 每个概念都有明确的定义和解释
- 例题选择典型，解答过程详细规范`,
    
    project_based: `## 🎯 教学风格：项目驱动式
- 以实际问题或项目为切入点引入知识点
- 强调知识的应用价值和实践意义
- 设计完整的项目案例贯穿章节
- 引导读者在实践中理解和掌握知识`,
    
    inquiry_based: `## 🔍 教学风格：探究式
- 以问题为导向，激发读者的好奇心
- 通过提问引导读者主动思考
- 知识点的呈现遵循"发现问题-分析问题-解决问题"的路径
- 鼓励读者提出假设并验证`,
    
    flipped: `## 🔄 教学风格：翻转课堂式
- 假设读者已经预习过基础知识
- 重点讲解难点和易错点
- 提供丰富的练习和思考题
- 引导读者深入理解和拓展应用`
  };

  return styles[style || 'traditional'];
}

// 构建语言风格指导
function buildLanguageStyleGuidance(style?: 'formal' | 'friendly' | 'humorous' | 'storytelling'): string {
  const styles = {
    formal: `## 📝 语言风格：正式学术
- 使用规范的学术语言，表达准确严谨
- 避免口语化表达和网络用语
- 专业术语使用准确，必要时给出英文对照
- 语句结构完整，逻辑清晰`,
    
    friendly: `## 💬 语言风格：亲切友好
- 使用"我们"拉近距离，像朋友一样交流
- 可以使用恰当的比喻让抽象概念更易懂
- 鼓励性的话语，如"让我们来探索..."
- 避免过于生硬的表达，保持温暖`,
    
    humorous: `## 😄 语言风格：幽默风趣
- 可以使用恰当的幽默让学习更轻松
- 用有趣的方式解释枯燥的概念
- 偶尔的俏皮话让读者会心一笑
- 但注意不要影响知识的准确传达`,
    
    storytelling: `## 📚 语言风格：故事化叙述
- 将知识点融入故事或场景中
- 用生动的案例和背景故事吸引读者
- 创造连贯的叙事体验
- 让读者像读故事一样学习知识`
  };

  return styles[style || 'formal'];
}

// 构建写作要求指导
function buildWritingRequirementsGuidance(requirements?: {
  use_examples?: boolean;
  use_stories?: boolean;
  use_analogies?: boolean;
  avoid_jargon?: boolean;
  interactive_questions?: boolean;
  real_world_connections?: boolean;
}): string {
  if (!requirements || Object.keys(requirements).length === 0) {
    return '';
  }

  const items: string[] = [];
  
  if (requirements.use_examples) {
    items.push('- **多举例子**：每个重要概念都配以具体实例，帮助理解抽象概念');
  }
  if (requirements.use_stories) {
    items.push('- **使用故事**：将知识点融入有趣的故事或场景，增强代入感');
  }
  if (requirements.use_analogies) {
    items.push('- **善用类比**：用生活中的例子类比抽象概念，降低理解难度');
  }
  if (requirements.avoid_jargon) {
    items.push('- **避免术语堆砌**：尽量用通俗语言解释专业术语，避免过度使用生僻词汇');
  }
  if (requirements.interactive_questions) {
    items.push('- **加入互动问题**：在关键处设置思考题，引导读者主动思考');
  }
  if (requirements.real_world_connections) {
    items.push('- **联系实际应用**：说明知识的实际应用场景，增强学习动力');
  }

  if (items.length === 0) return '';

  return `## ✨ 写作要求（必须遵守）
${items.join('\n')}`;
}

// 检测学科类型
function detectSubjectType(title: string, chapter: string): string {
  const keywords: Record<string, string[]> = {
    '数学': ['微积分', '线性代数', '概率', '统计', '函数', '极限', '导数', '积分', '矩阵'],
    '物理': ['力学', '电磁', '光学', '热学', '量子', '相对论'],
    '化学': ['有机化学', '无机化学', '物理化学', '分析化学'],
    '计算机': ['算法', '数据结构', '编程', '软件', '网络', '数据库'],
    '经济学': ['微观', '宏观', '金融', '投资', '市场'],
    '工程': ['机械', '电子', '土木', '材料']
  };

  const combined = `${title} ${chapter}`.toLowerCase();
  
  for (const [subject, words] of Object.entries(keywords)) {
    if (words.some(w => combined.includes(w))) {
      return subject;
    }
  }
  
  return '综合学科';
}

// 获取学科模板指导
function getTemplateGuidance(subject: string): string {
  const templates: Record<string, string> = {
    '数学': `
## 数学教材模板
1. **引入**：从问题或实例引入，说明学习本节的意义
2. **定义**：给出严格的数学定义，必要时提供几何解释
3. **性质/定理**：列出主要性质和定理，简要说明证明思路
4. **例题**：提供2-3道典型例题，逐步分析解答过程
5. **小结**：总结本节要点，指出易错点`,
    
    '物理': `
## 物理教材模板
1. **现象引入**：描述物理现象，提出问题
2. **基本概念**：定义物理量，说明单位和量纲
3. **定律/原理**：表述物理定律，解释物理意义
4. **应用实例**：结合实际问题，展示解题方法
5. **拓展思考**：联系现代科技或前沿研究`,
    
    '计算机': `
## 计算机教材模板
1. **问题背景**：说明技术产生背景和应用场景
2. **核心概念**：定义关键术语，解释原理
3. **算法/方法**：给出伪代码或流程，分析复杂度
4. **代码示例**：提供典型代码实现
5. **实践练习**：设计编程练习题`,
    
    '经济学': `
## 经济学教材模板
1. **经济现象**：描述现实经济问题
2. **理论模型**：构建经济模型，说明假设条件
3. **分析推导**：进行数学或图形分析
4. **政策含义**：讨论理论对政策的指导意义
5. **案例分析**：结合实际案例加深理解`
  };

  return templates[subject] || templates['数学'];
}
