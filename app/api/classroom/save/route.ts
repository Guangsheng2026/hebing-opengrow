import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';

const log = createLogger('ClassroomSaveAPI');

/**
 * POST /api/classroom/save
 * Save classroom data from frontend to database
 * 
 * Request body:
 * - id: Classroom ID
 * - stage: Stage data (metadata)
 * - scenes: Scene array (slides, whiteboards, etc.)
 * - textbook_id: Optional textbook ID
 * - chapter_id: Optional chapter ID
 * - author_id: Optional author ID (will be set as active for students to see)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, stage, scenes, textbook_id, chapter_id, author_id } = body;

    if (!id || !stage || !scenes) {
      return NextResponse.json(
        { success: false, error: '缺少必要参数：id, stage, scenes' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // 截断标题到190字符（留10字符余量）
    const title = (stage.name || '互动课堂').slice(0, 190);

    const classroomData = {
      id,
      textbook_id: textbook_id || null,
      chapter_id: chapter_id || null,
      author_id: author_id || null,
      title,
      description: stage.description || `包含 ${scenes.length} 个场景的互动课堂`,
      stage,
      scenes,
      status: 'active', // 设置为 active，让学生可以看到
      updated_at: new Date().toISOString(),
    };

    // Use upsert to handle both insert and update
    const { error } = await client
      .from('classrooms')
      .upsert(classroomData, { onConflict: 'id' });

    if (error) {
      log.error('Failed to save classroom to database:', error);
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    log.info(`Saved classroom to database: ${id}, scenes: ${scenes.length}`);

    // 如果有关联章节，同时更新章节的 classroom_id
    if (chapter_id) {
      const { error: chapterUpdateError } = await client
        .from('chapters')
        .update({ 
          classroom_id: id,
          updated_at: new Date().toISOString()
        })
        .eq('id', chapter_id);
      
      if (chapterUpdateError) {
        log.error('Failed to update chapter classroom_id:', chapterUpdateError);
      } else {
        log.info(`Updated chapter ${chapter_id} with classroom_id=${id}`);
      }
    }

    return NextResponse.json({
      success: true,
      id,
    });
  } catch (error) {
    log.error('Save classroom failed:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '保存失败' },
      { status: 500 }
    );
  }
}
