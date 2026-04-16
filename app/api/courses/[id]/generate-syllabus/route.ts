/**
 * AI生成课程大纲 API
 * POST /api/courses/[id]/generate-syllabus - AI生成课程大纲（章节+目标）
 * 
 * 改进：优先从知识库获取专业 OBE 配置，提供完整上下文给 AI
 */

import { NextRequest, NextResponse } from 'next/server';
import { generateText } from 'ai';
import { getSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { createCozeModel } from '@/lib/ai/coze-adapter';
import { searchUserKnowledge } from '@/lib/knowledge/user-knowledge-service';
import { getQuickModelId } from '@/lib/server/model-config-service';

interface RouteParams {
  params: Promise<{ id: string }>;
}

// 从知识库搜索专业 OBE 配置
async function getOBEContextFromKnowledge(params: {
  userId: string;
  tenantId: string;
  userRole: string;
  majorId: string;
  courseId: string;
  customHeaders: Record<string, string>;
}): Promise<string | null> {
  try {
    // 搜索该专业的 OBE 配置
    const searchResult = await searchUserKnowledge({
      userId: params.userId,
      tenantId: params.tenantId,
      userRole: params.userRole,
      query: `专业建设信息 培养目标 毕业要求 课程目标 支撑关系 ${params.majorId}`,
      topK: 10,
      minScore: 0.3,
      customHeaders: params.customHeaders,
    });

    if (searchResult.success && searchResult.context) {
      console.log('[AI生成大纲] 从知识库获取到 OBE 上下文，长度:', searchResult.context.length);
      return searchResult.context;
    }
    
    return null;
  } catch (error) {
    console.error('[AI生成大纲] 知识库搜索失败:', error);
    return null;
  }
}

// 从数据库获取完整的 OBE 配置
async function getOBEContextFromDatabase(params: {
  majorId: string;
  courseId: string;
}): Promise<string> {
  const client = getSupabaseClient();
  let context = '';

  // 1. 获取专业培养目标
  const { data: goals } = await client
    .from('training_goals')
    .select('content, order_index')
    .eq('major_id', params.majorId)
    .eq('is_active', true)
    .order('order_index');

  if (goals && goals.length > 0) {
    context += `\n【专业培养目标】\n`;
    goals.forEach((g: any, i: number) => {
      context += `${i + 1}. ${g.content}\n`;
    });
  }

  // 2. 获取课程目标支撑的毕业要求指标点
  const { data: supports } = await client
    .from('course_indicator_supports')
    .select(`
      level,
      weight,
      indicator_id,
      objective_id,
      objective:course_objectives!inner(content, order_index)
    `)
    .eq('course_id', params.courseId);

  if (supports && supports.length > 0) {
    context += `\n【本课程支撑的毕业要求指标点】\n`;
    
    // 按课程目标分组
    const byObjective = new Map<number, any[]>();
    for (const s of supports) {
      const objId = s.objective_id;
      if (!byObjective.has(objId)) {
        byObjective.set(objId, []);
      }
      byObjective.get(objId)!.push(s);
    }

    // 获取指标点详情
    const indicatorIds = [...new Set(supports.map((s: any) => s.indicator_id))];
    const { data: indicators } = await client
      .from('indicators')
      .select('id, code, name, gr_id')
      .in('id', indicatorIds);

    const grIds = [...new Set((indicators || []).map((i: any) => i.gr_id))];
    const { data: grs } = await client
      .from('graduate_requirements')
      .select('id, code, name')
      .in('id', grIds);

    const grMap = new Map((grs || []).map((gr: any) => [gr.id, gr]));
    const indicatorMap = new Map((indicators || []).map((ind: any) => [ind.id, ind]));

    // 输出支撑关系
    for (const [objId, supportList] of byObjective) {
      const obj = supportList[0].objective;
      context += `\n课程目标${obj.order_index}：${obj.content}\n`;
      
      for (const s of supportList) {
        const ind = indicatorMap.get(s.indicator_id);
        if (ind) {
          const gr = grMap.get(ind.gr_id);
          const levelText = s.level === 'H' ? '强支撑' : s.level === 'M' ? '中支撑' : '低支撑';
          context += `  → ${gr?.code || ''}.${ind.code} ${ind.name} (${levelText})\n`;
        }
      }
    }
  }

  // 3. 获取专业其他课程
  const { data: otherCourses } = await client
    .from('courses')
    .select('id, name, code, type, credits, semester')
    .eq('major_id', params.majorId)
    .neq('id', params.courseId)
    .order('semester')
    .limit(20);

  if (otherCourses && otherCourses.length > 0) {
    context += `\n【专业其他相关课程】（避免内容重复）\n`;
    otherCourses.forEach((c: any) => {
      context += `- ${c.name} (${c.type || ''}, 第${c.semester || '?'}学期)\n`;
    });
  }

  return context;
}

// AI生成章节大纲
async function generateSyllabusWithAI(params: {
  courseName: string;
  courseCode: string;
  courseType: string;
  credits: number;
  theoryHours: number;
  practiceHours: number;
  description: string;
  objectives: Array<{ id: number | string; content: string; weight: number }>;
  existingChapters: Array<{ title: string }>;
  obeContext?: string;
}): Promise<Array<{
  title: string;
  description: string;
  hours: number;
  objectives: Array<{ content: string; weight: number; linkedObjectiveIds: number[] }>;
}>> {
  const modelId = await getQuickModelId('llm');
  const cozeModel = createCozeModel({ modelId });

  // 构建课程目标映射（编号 -> ID）
  const objectiveMap = new Map<number, number | string>();
  params.objectives.forEach((obj, i) => {
    objectiveMap.set(i + 1, obj.id);
  });

  const objectivesDesc = params.objectives.map((obj, i) => 
    `[${i + 1}] ${obj.content}`
  ).join('\n');

  // 构建完整的提示词
  let prompt = `你是一位经验丰富的教学设计师，请为以下课程设计完整的教学大纲。

## 课程基本信息
- 课程名称：${params.courseName}
- 课程代码：${params.courseCode}
- 课程类型：${params.courseType || '专业课'}
- 学分：${params.credits}
- 理论学时：${params.theoryHours || 0}
- 实践学时：${params.practiceHours || 0}
- 总学时：${(params.theoryHours || 0) + (params.practiceHours || 0)}
- 课程简介：${params.description || '暂无'}

## 课程目标（共${params.objectives.length}个）
${objectivesDesc}`;

  // 如果有 OBE 上下文，添加到提示词
  if (params.obeContext) {
    prompt += `\n
## 专业背景信息
${params.obeContext}`;
  }

  prompt += `
${params.existingChapters.length > 0 ? `\n## 已有章节\n${params.existingChapters.map(c => `- ${c.title}`).join('\n')}\n\n请在已有章节基础上补充完善，不要删除已有章节。` : ''}

## 设计要求
1. 根据总学时规划章节数量（每章节 2-4 学时）
2. 理论学时用于知识讲解，实践学时用于实验/实训/项目
3. 每个章节需要设置章节学习目标（2-4个）
4. 每个章节目标必须关联至少一个课程目标（linkedObjectiveIds 使用课程目标编号数组）
5. 章节目标要具体、可衡量，使用"掌握"、"理解"、"能够"等行为动词
6. 章节设计要支撑上述课程目标对毕业要求指标点的支撑
${params.obeContext ? '7. 避免与专业其他课程内容重复' : ''}

请直接返回 JSON 格式（不要添加任何代码块标记）：
{
  "chapters": [
    {
      "title": "第一章 章节名称",
      "description": "章节简介",
      "hours": 4,
      "objectives": [
        {
          "content": "章节目标内容",
          "weight": 0.5,
          "linkedObjectiveIds": [1, 2]
        }
      ]
    }
  ]
}`;

  console.log('[AI生成大纲] 提示词长度:', prompt.length);

  const { text } = await generateText({
    model: cozeModel,
    prompt,
  });

  console.log('[AI生成大纲] AI 返回结果长度:', text.length);
  console.log('[AI生成大纲] AI 原始返回:', text.substring(0, 500));

  // 解析 JSON
  let jsonStr = text.trim();
  
  // 清理可能的 markdown 代码块标记
  if (jsonStr.startsWith('```')) {
    jsonStr = jsonStr.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
  }

  const parsed = JSON.parse(jsonStr);
  const chapters = parsed.chapters || [];
  
  console.log('[AI生成大纲] 解析后章节数量:', chapters.length);
  if (chapters.length > 0) {
    console.log('[AI生成大纲] 第一章节目标数量:', chapters[0].objectives?.length || 0);
    console.log('[AI生成大纲] 第一章节数据:', JSON.stringify(chapters[0]).substring(0, 300));
  }

  // 验证和处理数据
  const validChapters = chapters.map((chapter: any) => ({
    title: String(chapter.title || ''),
    description: String(chapter.description || ''),
    hours: Number(chapter.hours) || 2,
    objectives: (chapter.objectives || []).map((obj: any) => {
      // 处理 linkedObjectiveIds
      let linkedIds: number[] = Array.isArray(obj.linkedObjectiveIds) 
        ? obj.linkedObjectiveIds.map((id: any) => {
            const numId = typeof id === 'string' ? parseInt(id, 10) : id;
            if (typeof numId === 'number' && !isNaN(numId) && numId >= 1 && numId <= params.objectives.length) {
              return numId;
            }
            console.warn(`[AI生成大纲] 无效的目标编号: ${id}，已忽略`);
            return null;
          }).filter((id: number | null): id is number => id !== null)
        : [];
      
      if (linkedIds.length === 0) {
        linkedIds = [1];
        console.warn(`[AI生成大纲] 章节"${chapter.title}"的目标未关联课程目标，已默认关联目标1`);
      }
      
      return {
        ...obj,
        linkedObjectiveIds: linkedIds,
      };
    }),
  }));
  
  return validChapters;
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: courseId } = await params;
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const client = getSupabaseClient();

    // 获取课程信息
    const { data: course, error: courseError } = await client
      .from('courses')
      .select('*')
      .eq('id', courseId)
      .single();

    if (courseError || !course) {
      return NextResponse.json({ error: '课程不存在' }, { status: 404 });
    }

    // 获取课程目标
    const { data: objectives, error: objectivesError } = await client
      .from('course_objectives')
      .select('id, content, weight, order_index')
      .eq('course_id', courseId)
      .order('order_index');

    if (!objectives || objectives.length === 0) {
      return NextResponse.json({ 
        error: '请先设置课程目标。课程目标由专业负责人在专业建设中设置。' 
      }, { status: 400 });
    }

    // 获取已有章节
    const { data: existingChapters } = await client
      .from('course_chapters')
      .select('title')
      .eq('course_id', courseId)
      .order('order_index');

    // 尝试从知识库获取 OBE 上下文
    const customHeaders: Record<string, string> = {};
    request.headers.forEach((value, key) => {
      if (key.startsWith('x-') || key === 'authorization') {
        customHeaders[key] = value;
      }
    });

    let obeContext = '';
    
    // 1. 先尝试从知识库搜索
    console.log('[AI生成大纲] 尝试从知识库获取 OBE 上下文...');
    const knowledgeContext = await getOBEContextFromKnowledge({
      userId: auth.userId!,
      tenantId: auth.tenantId!,
      userRole: auth.role || '',
      majorId: course.major_id,
      courseId: courseId,
      customHeaders,
    });

    if (knowledgeContext) {
      obeContext = knowledgeContext;
      console.log('[AI生成大纲] 使用知识库上下文');
    } else {
      // 2. 回退到数据库查询
      console.log('[AI生成大纲] 知识库未找到，从数据库查询...');
      obeContext = await getOBEContextFromDatabase({
        majorId: course.major_id,
        courseId: courseId,
      });
      console.log('[AI生成大纲] 数据库查询完成，上下文长度:', obeContext.length);
    }

    // AI生成大纲
    const chapters = await generateSyllabusWithAI({
      courseName: course.name,
      courseCode: course.code,
      courseType: course.type,
      credits: course.credits,
      theoryHours: course.theory_hours || 0,
      practiceHours: course.practice_hours || 0,
      description: course.description,
      objectives: objectives.map(o => ({
        id: o.id,
        content: o.content,
        weight: o.weight,
      })),
      existingChapters: (existingChapters || []).map(c => ({ title: c.title })),
      obeContext,
    });

    // 保存到数据库
    let addedCount = 0;
    let skippedCount = 0;

    console.log('[AI生成大纲] 准备保存章节，总数:', chapters.length);

    for (let i = 0; i < chapters.length; i++) {
      const chapter = chapters[i];
      console.log(`[AI生成大纲] 处理章节 ${i + 1}:`, chapter.title);
      
      // 检查章节是否已存在
      const { data: existing } = await client
        .from('course_chapters')
        .select('id')
        .eq('course_id', courseId)
        .eq('title', chapter.title)
        .maybeSingle();

      if (existing) {
        console.log(`[AI生成大纲] 章节已存在，跳过:`, chapter.title);
        skippedCount++;
        continue;
      }

      // 插入章节
      const { data: newChapter, error: insertError } = await client
        .from('course_chapters')
        .insert({
          course_id: courseId,
          title: chapter.title,
          description: chapter.description || '',
          hours: chapter.hours || 0,
          order_index: i + 1,
          tenant_id: auth.tenantId,
        })
        .select('id')
        .single();

      if (insertError) {
        console.error('[AI生成大纲] 插入章节失败:', insertError);
        continue;
      }
      
      if (!newChapter) {
        console.error('[AI生成大纲] 插入章节返回空');
        continue;
      }

      console.log('[AI生成大纲] 章节插入成功，ID:', newChapter.id);
      console.log('[AI生成大纲] 章节目标数量:', chapter.objectives?.length || 0, '目标数据:', JSON.stringify(chapter.objectives || []));
      const chapterId = newChapter.id;
      addedCount++;

      // 插入章节目标
      if (chapter.objectives && chapter.objectives.length > 0) {
        console.log('[AI生成大纲] 开始插入章节目标...');
        for (let j = 0; j < chapter.objectives.length; j++) {
          const obj = chapter.objectives[j];
          console.log('[AI生成大纲] 插入目标', j + 1, ':', obj.content?.substring(0, 50));
          
          const { data: newObjective, error: objError } = await client
            .from('chapter_objectives')
            .insert({
              chapter_id: chapterId,
              content: obj.content,
              weight: obj.weight || 0.25,
              order_index: j + 1,
            })
            .select('id')
            .single();

          if (objError) {
            console.error('[AI生成大纲] 插入章节目标失败:', objError);
            continue;
          }
          
          if (!newObjective) {
            console.error('[AI生成大纲] 插入章节目标返回空');
            continue;
          }
          
          console.log('[AI生成大纲] 章节目标插入成功，ID:', newObjective.id);
          const chapterObjectiveId = newObjective.id;

          // 关联课程目标
          if (obj.linkedObjectiveIds && obj.linkedObjectiveIds.length > 0) {
            for (const linkedId of obj.linkedObjectiveIds) {
              const targetObjective = objectives.find((o: any, idx: number) => 
                o.order_index === linkedId || idx === linkedId - 1
              );
              
              if (targetObjective) {
                await client
                  .from('chapter_objective_supports')
                  .insert({
                    chapter_objective_id: chapterObjectiveId,
                    course_objective_id: targetObjective.id,
                    weight: 0.5,
                  });
              }
            }
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: `AI大纲生成完成，新增 ${addedCount} 个章节，跳过 ${skippedCount} 个已存在章节`,
      data: {
        addedCount,
        skippedCount,
        totalChapters: chapters.length,
      },
    });
  } catch (error) {
    console.error('[AI生成大纲] 失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '生成失败' },
      { status: 500 }
    );
  }
}
