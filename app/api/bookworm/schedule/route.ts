import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

/**
 * 获取用户的推送计划列表
 * POST 创建推送计划
 */

// 获取列表
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get('userId');
  
  if (!userId) {
    return NextResponse.json({ error: '缺少用户ID' }, { status: 400 });
  }

  const client = getSupabaseClient();
  
  const { data: schedules, error } = await client
    .from('bookworm_schedules')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[Schedule] Get error:', error);
    return NextResponse.json({ error: '获取推送计划失败' }, { status: 500 });
  }

  return NextResponse.json({ schedules });
}

// 创建推送计划
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, name, description, scheduleType, scheduleTime, scheduleDays, contentType, contentConfig, channels } = body;
    
    if (!userId || !name || !contentType || !channels?.length) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const client = getSupabaseClient();
    
    // 计算下次执行时间
    const nextRunAt = calculateNextRun(scheduleType, scheduleTime, scheduleDays);
    
    const { data: schedule, error } = await client
      .from('bookworm_schedules')
      .insert({
        user_id: userId,
        name,
        description,
        schedule_type: scheduleType || 'daily',
        schedule_time: scheduleTime || '08:00:00',
        schedule_days: scheduleDays || [0, 1, 2, 3, 4, 5, 6],
        content_type: contentType,
        content_config: contentConfig || {},
        channels,
        next_run_at: nextRunAt.toISOString(),
      })
      .select()
      .single();

    if (error) {
      console.error('[Schedule] Create error:', error);
      return NextResponse.json({ error: '创建推送计划失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, schedule });
  } catch (error) {
    console.error('[Schedule] Create error:', error);
    return NextResponse.json({ error: '创建推送计划失败' }, { status: 500 });
  }
}

// 计算下次执行时间
function calculateNextRun(
  scheduleType: string, 
  scheduleTime: string, 
  scheduleDays: number[]
): Date {
  const now = new Date();
  const [hours, minutes] = scheduleTime.split(':').map(Number);
  
  const next = new Date();
  next.setHours(hours, minutes, 0, 0);
  
  if (scheduleType === 'daily') {
    // 每天执行，如果今天的时间已过，就设为明天
    if (next <= now) {
      next.setDate(next.getDate() + 1);
    }
  } else if (scheduleType === 'weekly') {
    // 每周特定几天执行
    const currentDay = now.getDay();
    
    // 找到下一个符合条件的日期
    let daysToAdd = 0;
    let found = false;
    
    for (let i = 0; i <= 7; i++) {
      const checkDay = (currentDay + i) % 7;
      if (scheduleDays.includes(checkDay)) {
        const candidate = new Date(next);
        candidate.setDate(candidate.getDate() + i);
        
        if (candidate > now) {
          next.setDate(next.getDate() + i);
          found = true;
          break;
        }
      }
    }
    
    if (!found) {
      // 找不到，设为下周的第一天
      const firstDay = scheduleDays.sort((a, b) => a - b)[0];
      const daysUntilFirst = (firstDay - currentDay + 7) % 7 || 7;
      next.setDate(next.getDate() + daysUntilFirst);
    }
  }
  
  return next;
}
