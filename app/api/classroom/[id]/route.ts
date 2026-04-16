import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/src/storage/database';

/**
 * GET /api/classroom/[id]
 * 获取课堂详情
 * 支持两种模式：
 * 1. 有 openmaic_id → 返回 embedUrl（外部 OpenMAIC 平台）
 * 2. 有 stage 数据 → 返回 stage + scenes（本地生成）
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

    // 构建返回数据
    const result: Record<string, any> = {
      id: classroom.id,
      name: classroom.name || classroom.title || '互动课堂',
      description: classroom.description,
      status: classroom.status,
      created_at: classroom.created_at,
    };

    // 优先使用 openmaic_id（外部 OpenMAIC 平台课堂）
    if (classroom.openmaic_id || classroom.openmaicId) {
      result.openmaicId = classroom.openmaic_id || classroom.openmaicId;
      result.embedUrl = classroom.embed_url || classroom.embedUrl ||
        `${process.env.NEXT_PUBLIC_OPENMAIC_URL || 'https://open.maic.chat'}/stage/${result.openmaicId}?embed=true`;
    }

    // 如果有本地 stage 数据，也返回
    if (classroom.stage) {
      result.stage = classroom.stage;
    }
    if (classroom.scenes) {
      result.scenes = classroom.scenes;
    }

    return NextResponse.json({
      success: true,
      classroom: result,
    });
  } catch (err: any) {
    console.error('[classroom/[id]] 获取课堂详情失败:', err);
    return NextResponse.json(
      { success: false, error: err.message || '获取课堂详情失败' },
      { status: 500 }
    );
  }
}
