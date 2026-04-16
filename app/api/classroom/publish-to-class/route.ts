import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';

const log = createLogger('ClassroomPublishAPI');

/**
 * POST /api/classroom/publish-to-class
 * 发布互动课堂到班级
 * 
 * Request body:
 * - classroom_id: 课堂ID
 * - class_ids: 班级ID数组
 * - title: 显示标题（可选）
 * - deadline: 截止时间（可选）
 * - is_required: 是否必做（默认 true）
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { classroom_id, class_ids, title, deadline, is_required = true, publisher_id } = body;

    if (!classroom_id || !class_ids || !Array.isArray(class_ids) || class_ids.length === 0) {
      return NextResponse.json(
        { success: false, error: '缺少必要参数：classroom_id, class_ids' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // 1. 检查课堂是否存在
    const { data: classroom, error: classroomError } = await client
      .from('classrooms')
      .select('id, title, description, status')
      .eq('id', classroom_id)
      .single();

    if (classroomError || !classroom) {
      return NextResponse.json(
        { success: false, error: '课堂不存在' },
        { status: 404 }
      );
    }

    // 2. 更新课堂状态为已发布
    await client
      .from('classrooms')
      .update({ 
        status: 'published',
        updated_at: new Date().toISOString(),
      })
      .eq('id', classroom_id);

    // 3. 发布到各个班级
    const publishResults = [];
    
    for (const classId of class_ids) {
      // 检查是否已经发布到该班级
      const { data: existing } = await client
        .from('class_contents')
        .select('id')
        .eq('class_id', classId)
        .eq('content_type', 'classroom')
        .eq('content_id', classroom_id)
        .single();

      if (existing) {
        // 更新现有记录
        const { error: updateError } = await client
          .from('class_contents')
          .update({
            title: title || classroom.title,
            deadline: deadline || null,
            is_required,
            status: 'active',
            updated_at: new Date().toISOString(),
          })
          .eq('id', existing.id);

        if (updateError) {
          log.error(`更新班级 ${classId} 关联失败:`, updateError);
          publishResults.push({ classId, success: false, error: updateError.message });
        } else {
          publishResults.push({ classId, success: true, action: 'updated' });
        }
      } else {
        // 创建新记录
        const { error: insertError } = await client
          .from('class_contents')
          .insert({
            class_id: classId,
            content_type: 'classroom',
            content_id: classroom_id,
            title: title || classroom.title,
            deadline: deadline || null,
            is_required,
            publisher_id: publisher_id || null,
            status: 'active',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });

        if (insertError) {
          log.error(`发布到班级 ${classId} 失败:`, insertError);
          publishResults.push({ classId, success: false, error: insertError.message });
        } else {
          publishResults.push({ classId, success: true, action: 'created' });
        }
      }
    }

    const successCount = publishResults.filter(r => r.success).length;
    const failCount = publishResults.filter(r => !r.success).length;

    log.info(`课堂 ${classroom_id} 发布完成: 成功 ${successCount}, 失败 ${failCount}`);

    return NextResponse.json({
      success: true,
      classroom_id,
      results: publishResults,
      summary: {
        total: class_ids.length,
        success: successCount,
        failed: failCount,
      },
    });

  } catch (error) {
    log.error('发布课堂到班级失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '发布失败' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/classroom/publish-to-class
 * 从班级移除互动课堂
 * 
 * Query params:
 * - classroom_id: 课堂ID
 * - class_id: 班级ID
 */
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const classroom_id = searchParams.get('classroom_id');
    const class_id = searchParams.get('class_id');

    if (!classroom_id || !class_id) {
      return NextResponse.json(
        { success: false, error: '缺少必要参数：classroom_id, class_id' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    const { error } = await client
      .from('class_contents')
      .delete()
      .eq('class_id', class_id)
      .eq('content_type', 'classroom')
      .eq('content_id', classroom_id);

    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });

  } catch (error) {
    log.error('移除课堂失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '移除失败' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/classroom/publish-to-class
 * 获取课堂发布的班级列表
 * 
 * Query params:
 * - classroom_id: 课堂ID
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const classroom_id = searchParams.get('classroom_id');

    if (!classroom_id) {
      return NextResponse.json(
        { success: false, error: '缺少必要参数：classroom_id' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // 查询发布记录
    const { data: publishRecords, error } = await client
      .from('class_contents')
      .select(`
        id,
        class_id,
        title,
        deadline,
        is_required,
        status,
        created_at,
        teaching_classes (
          id,
          name,
          code,
          teacher_id
        )
      `)
      .eq('content_type', 'classroom')
      .eq('content_id', classroom_id);

    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: publishRecords || [],
    });

  } catch (error) {
    log.error('获取发布列表失败:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '查询失败' },
      { status: 500 }
    );
  }
}
