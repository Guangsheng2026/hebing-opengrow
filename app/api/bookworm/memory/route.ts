import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

// 获取书虫记忆
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get('student_id');

    if (!studentId) {
      return NextResponse.json({ error: '缺少学生ID' }, { status: 400 });
    }

    const client = getSupabaseClient();
    
    let { data: memory, error } = await client
      .from('bookworm_memory')
      .select('*')
      .eq('student_id', studentId)
      .single();

    // 如果不存在，创建新记忆
    if (!memory && error?.code === 'PGRST116') {
      const { data: newMemory, error: createError } = await client
        .from('bookworm_memory')
        .insert({ student_id: studentId })
        .select()
        .single();
      
      if (createError) throw createError;
      memory = newMemory;
    } else if (error) {
      throw error;
    }

    return NextResponse.json({ memory });
  } catch (error) {
    console.error('[Bookworm] Get memory error:', error);
    return NextResponse.json({ error: '获取记忆失败' }, { status: 500 });
  }
}
