import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/src/storage/database';

/**
 * GET /api/classroom/[id]
 * 获取课堂详情（学生查看已发布的课堂）
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // 从 classrooms 表获取课堂信息
    const { data: classroom, error } = await db
      .from('classrooms')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !classroom) {
      return NextResponse.json(
        { success: false, error: '课堂不存在' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      classroom: {
        id: classroom.id,
        name: classroom.name || classroom.title || '互动课堂',
        openmaicId: classroom.openmaic_id || classroom.openmaicId,
        embedUrl: classroom.embed_url || classroom.embedUrl,
        description: classroom.description,
        created_at: classroom.created_at,
      },
    });
  } catch (err: any) {
    console.error('[classroom/[id]] 获取课堂详情失败:', err);
    return NextResponse.json(
      { success: false, error: err.message || '获取课堂详情失败' },
      { status: 500 }
    );
  }
}
