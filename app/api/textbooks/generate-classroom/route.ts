import { after, type NextRequest } from 'next/server';
import { nanoid } from 'nanoid';
import { getSupabaseClient } from '@/storage/database';
import { type GenerateClassroomInput } from '@/lib/server/classroom-generation';
import { runClassroomGenerationJob } from '@/lib/server/classroom-job-runner';
import { createClassroomGenerationJob } from '@/lib/server/classroom-job-store';
import { buildRequestOrigin } from '@/lib/server/classroom-storage';

export const maxDuration = 30;

// 根据章节内容生成互动课堂（异步模式，调用 OpenMAIC 生成逻辑）
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { chapter_id, textbook_id } = body;

    if (!chapter_id) {
      return Response.json({ error: '缺少章节ID' }, { status: 400 });
    }

    const client_db = getSupabaseClient();

    // 获取章节内容
    let chapterContent = '';
    let chapterTitle = '';
    
    const { data: chapter } = await client_db
      .from('chapters')
      .select('id, title, raw_text, level, parent_id')
      .eq('id', chapter_id)
      .single();
    
    if (!chapter) {
      return Response.json({ error: '章节不存在' }, { status: 404 });
    }
    
    chapterContent = chapter.raw_text || '';
    chapterTitle = chapter.title || '';
    
    // 如果是章级别，获取所有子节的内容
    if (chapter.level === 1) {
      const { data: subChapters } = await client_db
        .from('chapters')
        .select('title, raw_text')
        .eq('parent_id', chapter_id)
        .eq('type', 'content')
        .order('order_index');
      
      if (subChapters && subChapters.length > 0) {
        chapterContent = subChapters
          .filter(ch => ch.raw_text)
          .map(ch => `## ${ch.title}\n\n${ch.raw_text}`)
          .join('\n\n---\n\n');
      }
    }

    if (!chapterContent || chapterContent.length < 100) {
      return Response.json({ 
        error: '章节内容不足，请先生成章节内容' 
      }, { status: 400 });
    }

    // 获取教材标题
    let textbookTitle = '教材';
    if (textbook_id) {
      const { data: textbook } = await client_db
        .from('textbooks')
        .select('title')
        .eq('id', textbook_id)
        .single();
      textbookTitle = textbook?.title || '教材';
    }

    // 构建生成要求
    const requirement = `请根据以下教材内容创建一个互动课堂讲解。

## 教材：${textbookTitle}
## 章节：${chapterTitle}

## 内容
${chapterContent.substring(0, 10000)}`;

    // 调用 OpenMAIC 的异步生成流程
    // 使用扣子内置优质 TTS（coze-tts）生成语音
    const input: GenerateClassroomInput = {
      requirement,
      language: 'zh-CN',
      enableImageGeneration: true,
      enableTTS: true, // 启用 TTS 生成，使用扣子内置优质语音
      ttsProviderId: 'coze-tts', // 使用扣子内置 TTS
      ttsVoice: 'zh_female_xiaohe_uranus_bigtts', // 默认使用小何（女声）
      textbook_id,
      chapter_id,
    };

    const baseUrl = buildRequestOrigin(request);
    const jobId = nanoid(10);
    
    // 创建生成任务
    const job = await createClassroomGenerationJob(jobId, input);
    const pollUrl = `${baseUrl}/api/generate-classroom/${jobId}`;

    // 在后台运行生成任务
    after(async () => {
      try {
        await runClassroomGenerationJob(jobId, input, baseUrl);
        
        // 生成完成后，从 job store 获取结果
        const { readClassroomGenerationJob } = await import('@/lib/server/classroom-job-store');
        const completedJob = await readClassroomGenerationJob(jobId);
        
        if (completedJob?.status === 'succeeded' && completedJob.result) {
          const result = completedJob.result;
          const classroomId = result.classroomId;
          
          // persistClassroom 已经保存了完整数据到数据库
          // 这里只需要更新 classroom 记录的 textbook_id 和 chapter_id
          // 以及更新章节的 classroom_id
          // 注意：after() 在请求作用域外执行，需要重新获取数据库客户端
          try {
            const { getSupabaseClient: getDbClient } = await import('@/storage/database/supabase-client');
            const dbClient = getDbClient();
            
            // 更新 classroom 记录，添加关联信息
            const { error: classroomUpdateError } = await dbClient
              .from('classrooms')
              .update({ 
                textbook_id: textbook_id,
                chapter_id: chapter_id,
                updated_at: new Date().toISOString()
              })
              .eq('id', classroomId);
              
            if (classroomUpdateError) {
              console.error('[generate-classroom] Failed to update classroom:', classroomUpdateError);
            }

            // 更新章节的 classroom_id
            const { error: chapterUpdateError } = await dbClient
              .from('chapters')
              .update({ 
                classroom_id: classroomId,
                updated_at: new Date().toISOString()
              })
              .eq('id', chapter_id);
              
            if (chapterUpdateError) {
              console.error('[generate-classroom] Failed to update chapter:', chapterUpdateError);
            } else {
              console.log(`[generate-classroom] Updated classroom ${classroomId} with textbook_id=${textbook_id}, chapter_id=${chapter_id}`);
            }
          } catch (updateErr) {
            console.error('[generate-classroom] Failed to update classroom/chapter relations:', updateErr);
          }
        }
      } catch (err) {
        console.error('Classroom generation job error:', err);
      }
    });

    return Response.json({
      success: true,
      jobId,
      status: job.status,
      step: job.step,
      message: job.message,
      pollUrl,
      pollIntervalMs: 5000,
      chapter_id,
    }, { status: 202 });

  } catch (error) {
    console.error('生成互动课堂失败:', error);
    return Response.json(
      { error: error instanceof Error ? error.message : '生成失败' },
      { status: 500 }
    );
  }
}
