import { promises as fs } from 'fs';
import path from 'path';
import type { NextRequest } from 'next/server';
import type { Scene, Stage } from '@/lib/types/stage';
import { getSupabaseAdmin } from '@/storage/database';

export const CLASSROOMS_DIR = path.join(process.cwd(), 'data', 'classrooms');
export const CLASSROOM_JOBS_DIR = path.join(process.cwd(), 'data', 'classroom-jobs');

async function ensureDir(dir: string) {
  await fs.mkdir(dir, { recursive: true });
}

export async function ensureClassroomsDir() {
  await ensureDir(CLASSROOMS_DIR);
}

export async function ensureClassroomJobsDir() {
  await ensureDir(CLASSROOM_JOBS_DIR);
}

export async function writeJsonFileAtomic(filePath: string, data: unknown) {
  const dir = path.dirname(filePath);
  await ensureDir(dir);

  const tempFilePath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  const content = JSON.stringify(data, null, 2);
  await fs.writeFile(tempFilePath, content, 'utf-8');
  await fs.rename(tempFilePath, filePath);
}

export function buildRequestOrigin(req: NextRequest): string {
  return req.headers.get('x-forwarded-host')
    ? `${req.headers.get('x-forwarded-proto') || 'http'}://${req.headers.get('x-forwarded-host')}`
    : req.nextUrl.origin;
}

export interface PersistedClassroomData {
  id: string;
  stage: Stage;
  scenes: Scene[];
  createdAt: string;
}

export function isValidClassroomId(id: string): boolean {
  return /^[a-zA-Z0-9_-]+$/.test(id);
}

export async function readClassroom(id: string): Promise<PersistedClassroomData | null> {
  // 优先从数据库读取
  try {
    const client = getSupabaseAdmin();
    const { data: classroom, error } = await client
      .from('classrooms')
      .select('id, stage, scenes, created_at')
      .eq('id', id)
      .single();

    if (!error && classroom && classroom.stage && classroom.scenes) {
      return {
        id: classroom.id,
        stage: classroom.stage as Stage,
        scenes: classroom.scenes as Scene[],
        createdAt: classroom.created_at,
      };
    }
  } catch (dbError) {
    console.warn('Failed to read classroom from database, falling back to file:', dbError);
  }

  // 回退到本地文件
  const filePath = path.join(CLASSROOMS_DIR, `${id}.json`);
  try {
    const content = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(content) as PersistedClassroomData;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

/**
 * 保存课堂数据到数据库
 */
export async function saveClassroomToDatabase(data: {
  id: string;
  stage: Stage;
  scenes: Scene[];
  textbook_id?: string;
  chapter_id?: string;
  title?: string;
  description?: string;
}): Promise<void> {
  const client = getSupabaseAdmin();
  
  // 截断 title 到数据库限制长度（200 字符）
  const rawTitle = data.title || data.stage.name || '互动课堂';
  const truncatedTitle = rawTitle.length > 200 ? rawTitle.substring(0, 197) + '...' : rawTitle;
  
  const classroomData = {
    id: data.id,
    textbook_id: data.textbook_id || null,
    chapter_id: data.chapter_id || null,
    title: truncatedTitle,
    description: data.description || `包含 ${data.scenes.length} 个场景的互动课堂`,
    stage: data.stage,
    scenes: data.scenes,
    status: 'ready',
    updated_at: new Date().toISOString(),
  };

  // 使用 upsert 来处理插入或更新
  const { error } = await client
    .from('classrooms')
    .upsert(classroomData, { onConflict: 'id' });

  if (error) {
    console.error('Failed to save classroom to database:', error);
    throw new Error(`Failed to save classroom to database: ${error.message}`);
  }
}

export async function persistClassroom(
  data: {
    id: string;
    stage: Stage;
    scenes: Scene[];
    textbook_id?: string;
    chapter_id?: string;
  },
  baseUrl: string,
): Promise<PersistedClassroomData & { url: string }> {
  const classroomData: PersistedClassroomData = {
    id: data.id,
    stage: data.stage,
    scenes: data.scenes,
    createdAt: new Date().toISOString(),
  };

  // 1. 保存到本地文件（作为备份）
  try {
    await ensureClassroomsDir();
    const filePath = path.join(CLASSROOMS_DIR, `${data.id}.json`);
    await writeJsonFileAtomic(filePath, classroomData);
  } catch (fileError) {
    console.warn('Failed to save classroom to file (non-critical):', fileError);
  }

  // 2. 保存到数据库（主要存储）
  try {
    await saveClassroomToDatabase({
      id: data.id,
      stage: data.stage,
      scenes: data.scenes,
      textbook_id: data.textbook_id,
      chapter_id: data.chapter_id,
      title: data.stage.name,
    });
  } catch (dbError) {
    console.error('Failed to save classroom to database:', dbError);
    // 抛出错误，让上层知道保存失败
    throw new Error(`Failed to save classroom to database: ${dbError instanceof Error ? dbError.message : 'Unknown error'}`);
  }

  return {
    ...classroomData,
    url: `${baseUrl}/classroom/${data.id}`,
  };
}
