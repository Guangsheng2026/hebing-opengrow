/**
 * 课程大纲编辑保存 API
 * GET /api/majors/courses/[id]/syllabus - 获取课程大纲
 * PUT /api/majors/courses/[id]/syllabus - 保存编辑后的课程大纲
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

interface RouteParams {
  params: Promise<{ id: string }>;
}

interface SyllabusUpdate {
  tenantId: string;
  teachingMethods: string;
  textbook: string;
  references: string[];
  objectives: Array<{
    id?: number;
    content: string;
    weight: number;
    orderIndex: number;
  }>;
  chapters: Array<{
    id?: number;
    title: string;
    hours: number;
    orderIndex: number;
  }>;
  assessments: Array<{
    id?: number;
    name: string;
    ratio: number;
    orderIndex: number;
  }>;
}

/**
 * GET /api/majors/courses/[id]/syllabus
 * 获取课程大纲数据
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: courseId } = await params;
    const { searchParams } = new URL(request.url);
    const tenantId = searchParams.get('tenantId');
    
    // 认证检查
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const client = getSupabaseClient();

    // 获取课程大纲基本信息
    const { data: syllabusData } = await client
      .from('course_syllabus')
      .select('*')
      .eq('course_id', courseId)
      .maybeSingle();

    // 获取课程目标
    const { data: objectivesData } = await client
      .from('course_objectives')
      .select('id, content, weight, order_index')
      .eq('course_id', courseId)
      .order('order_index');

    // 获取教学章节
    const { data: chaptersData } = await client
      .from('teaching_chapters')
      .select('id, name, hour, order_index')
      .eq('course_id', courseId)
      .order('order_index');

    // 获取考核方式
    const { data: assessmentsData } = await client
      .from('assessment_methods')
      .select('id, name, ratio, order_index')
      .eq('course_id', courseId)
      .order('order_index');

    return NextResponse.json({
      success: true,
      data: {
        teachingMethods: syllabusData?.teaching_methods || '',
        textbook: syllabusData?.textbook || '',
        references: syllabusData?.references || [],
        objectives: (objectivesData || []).map(obj => ({
          id: obj.id,
          content: obj.content,
          weight: obj.weight,
          orderIndex: obj.order_index,
        })),
        chapters: (chaptersData || []).map(ch => ({
          id: ch.id,
          title: ch.name,
          hours: ch.hour,
          orderIndex: ch.order_index,
        })),
        assessments: (assessmentsData || []).map(a => ({
          id: a.id,
          name: a.name,
          ratio: a.ratio,
          orderIndex: a.order_index,
        })),
      },
    });
  } catch (error) {
    console.error('获取课程大纲失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/majors/courses/[id]/syllabus
 * 保存编辑后的课程大纲
 */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: courseId } = await params;
    const body = await request.json() as SyllabusUpdate;

    const { tenantId, teachingMethods, textbook, references, objectives, chapters, assessments } = body;

    if (!tenantId) {
      return NextResponse.json({ error: '缺少租户ID' }, { status: 400 });
    }

    // 认证检查
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const client = getSupabaseClient();

    try {
      // 1. 保存课程大纲基本信息 (upsert)
      const { error: syllabusError } = await client
        .from('course_syllabus')
        .upsert({
          course_id: courseId,
          tenant_id: tenantId,
          teaching_methods: teachingMethods || '',
          textbook: textbook || '',
          references: references || [],
          updated_at: new Date().toISOString(),
        }, { onConflict: 'course_id' });

      if (syllabusError) {
        console.error('保存大纲基本信息失败:', syllabusError);
      }

      // 2. 保存课程目标 - 先删除旧的，再插入新的
      await client.from('course_objectives').delete().eq('course_id', courseId);
      
      if (objectives.length > 0) {
        const objectivesToInsert = objectives.map((obj, i) => ({
          course_id: courseId,
          tenant_id: tenantId,
          content: obj.content,
          weight: obj.weight,
          order_index: i + 1,
        }));
        await client.from('course_objectives').insert(objectivesToInsert);
      }

      // 3. 保存教学章节 - 先删除旧的，再插入新的
      await client.from('teaching_chapters').delete().eq('course_id', courseId);
      
      if (chapters.length > 0) {
        const chaptersToInsert = chapters.map((ch, i) => ({
          course_id: courseId,
          tenant_id: tenantId,
          name: ch.title,
          hour: ch.hours || 0,
          order_index: i + 1,
        }));
        await client.from('teaching_chapters').insert(chaptersToInsert);
      }

      // 4. 保存考核方式 - 先删除旧的，再插入新的
      await client.from('assessment_methods').delete().eq('course_id', courseId);
      
      if (assessments.length > 0) {
        const assessmentsToInsert = assessments.map((a, i) => ({
          course_id: courseId,
          tenant_id: tenantId,
          name: a.name,
          ratio: a.ratio || 0,
          order_index: i + 1,
        }));
        await client.from('assessment_methods').insert(assessmentsToInsert);
      }

      return NextResponse.json({
        success: true,
        message: '教学大纲保存成功',
        data: {
          courseId,
          objectiveCount: objectives.length,
          chapterCount: chapters.length,
          assessmentCount: assessments.length,
        },
      });
    } catch (error) {
      throw error;
    }
  } catch (error) {
    console.error('保存课程大纲失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '保存失败' },
      { status: 500 }
    );
  }
}
