import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';

const log = createLogger('ClassroomLearningAPI');

/**
 * POST /api/classroom/learning-record
 * 记录学生学习进度
 * 
 * Request body:
 * - classroom_id: 课堂ID
 * - class_id: 班级ID（可选）
 * - student_id: 学生ID
 * - scene_index: 当前场景索引
 * - scene_id: 当前场景ID
 * - learning_time: 学习时长（秒）
 * - completed: 是否完成
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { 
      classroom_id, 
      class_id, 
      student_id, 
      scene_index, 
      scene_id, 
      learning_time,
      completed 
    } = body;

    if (!classroom_id || !student_id) {
      return NextResponse.json(
        { success: false, error: '缺少必要参数：classroom_id, student_id' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // 查找或创建学习记录
    const { data: existingRecord } = await client
      .from('classroom_learning_records')
      .select('*')
      .eq('classroom_id', classroom_id)
      .eq('student_id', student_id)
      .single();

    if (existingRecord) {
      // 更新现有记录
      const updateData: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };

      if (scene_index !== undefined) updateData.scene_index = scene_index;
      if (scene_id) updateData.scene_id = scene_id;
      if (learning_time !== undefined) {
        updateData.learning_time = (existingRecord.learning_time || 0) + learning_time;
      }
      if (completed !== undefined) updateData.completed = completed;
      if (class_id) updateData.class_id = class_id;

      const { error } = await client
        .from('classroom_learning_records')
        .update(updateData)
        .eq('id', existingRecord.id);

      if (error) {
        log.error('更新学习记录失败:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, recordId: existingRecord.id });
    } else {
      // 创建新记录
      const { data, error } = await client
        .from('classroom_learning_records')
        .insert({
          classroom_id,
          class_id: class_id || null,
          student_id,
          scene_index: scene_index || 0,
          scene_id: scene_id || null,
          learning_time: learning_time || 0,
          completed: completed || false,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select('id')
        .single();

      if (error) {
        log.error('创建学习记录失败:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, recordId: data.id });
    }

  } catch (error) {
    log.error('记录学习进度失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '记录失败' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/classroom/learning-record
 * 获取学生学习记录
 * 
 * Query params:
 * - classroom_id: 课堂ID
 * - student_id: 学生ID
 * - class_id: 班级ID（可选，用于获取班级学习统计）
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const classroom_id = searchParams.get('classroom_id');
    const student_id = searchParams.get('student_id');
    const class_id = searchParams.get('class_id');

    if (!classroom_id) {
      return NextResponse.json(
        { success: false, error: '缺少必要参数：classroom_id' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // 获取单个学生的学习记录
    if (student_id) {
      const { data, error } = await client
        .from('classroom_learning_records')
        .select('*')
        .eq('classroom_id', classroom_id)
        .eq('student_id', student_id)
        .single();

      if (error && error.code !== 'PGRST116') {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, data: data || null });
    }

    // 获取班级学习统计
    if (class_id) {
      const { data, error } = await client
        .from('classroom_learning_records')
        .select(`
          *,
          users (id, nickname, avatar)
        `)
        .eq('classroom_id', classroom_id)
        .eq('class_id', class_id);

      if (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, data: data || [] });
    }

    // 获取课堂所有学习记录（教师查看）
    const { data, error } = await client
      .from('classroom_learning_records')
      .select(`
        *,
        users (id, nickname, avatar)
      `)
      .eq('classroom_id', classroom_id);

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: data || [] });

  } catch (error) {
    log.error('获取学习记录失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '查询失败' },
      { status: 500 }
    );
  }
}
