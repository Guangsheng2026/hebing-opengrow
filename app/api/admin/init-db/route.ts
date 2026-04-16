import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

// 初始化数据库表（仅开发环境使用）
export async function POST(request: NextRequest) {
  // 安全检查：只允许在开发环境调用
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: '此接口仅在开发环境可用' }, { status: 403 });
  }

  const client = getSupabaseClient();
  const results: { table: string; status: string; error?: string }[] = [];

  // 创建 classrooms 表
  try {
    const { error } = await client.rpc('exec_sql', {
      sql: `
        CREATE TABLE IF NOT EXISTS classrooms (
          id VARCHAR(100) PRIMARY KEY,
          textbook_id VARCHAR(36) REFERENCES textbooks(id) ON DELETE CASCADE,
          chapter_id VARCHAR(36),
          title VARCHAR(200) NOT NULL,
          description TEXT,
          scenes JSONB DEFAULT '[]'::jsonb,
          agents JSONB DEFAULT '[]'::jsonb,
          stage_config JSONB DEFAULT '{}'::jsonb,
          status VARCHAR(20) DEFAULT 'ready',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE
        );
        
        CREATE INDEX IF NOT EXISTS classrooms_textbook_id_idx ON classrooms(textbook_id);
        CREATE INDEX IF NOT EXISTS classrooms_chapter_id_idx ON classrooms(chapter_id);
        CREATE INDEX IF NOT EXISTS classrooms_status_idx ON classrooms(status);
      `
    });
    
    if (error) {
      results.push({ table: 'classrooms', status: 'error', error: error.message });
    } else {
      results.push({ table: 'classrooms', status: 'created' });
    }
  } catch (e) {
    results.push({ table: 'classrooms', status: 'error', error: String(e) });
  }

  // 添加 chapters.classroom_id 列
  try {
    const { error } = await client.rpc('exec_sql', {
      sql: `
        ALTER TABLE chapters 
        ADD COLUMN IF NOT EXISTS classroom_id VARCHAR(100);
        
        CREATE INDEX IF NOT EXISTS chapters_classroom_id_idx ON chapters(classroom_id);
      `
    });
    
    if (error) {
      results.push({ table: 'chapters.classroom_id', status: 'error', error: error.message });
    } else {
      results.push({ table: 'chapters.classroom_id', status: 'added' });
    }
  } catch (e) {
    results.push({ table: 'chapters.classroom_id', status: 'error', error: String(e) });
  }

  // 删除 textbooks.classroom_id 列（已移动到章节级别）
  try {
    const { error } = await client.rpc('exec_sql', {
      sql: `
        ALTER TABLE textbooks 
        DROP COLUMN IF EXISTS classroom_id;
      `
    });
    
    if (error) {
      results.push({ table: 'textbooks.classroom_id', status: 'error', error: error.message });
    } else {
      results.push({ table: 'textbooks.classroom_id', status: 'removed' });
    }
  } catch (e) {
    results.push({ table: 'textbooks.classroom_id', status: 'error', error: String(e) });
  }

  return NextResponse.json({ results });
}
