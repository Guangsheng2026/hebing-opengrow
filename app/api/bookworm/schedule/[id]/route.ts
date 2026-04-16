import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

/**
 * 更新/删除推送计划
 */

// 更新推送计划
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, userId, name, description, scheduleType, scheduleTime, scheduleDays, contentType, contentConfig, channels, enabled } = body;
    
    if (!id || !userId) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const client = getSupabaseClient();
    
    // 构建更新对象
    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (name !== undefined) updates.name = name;
    if (description !== undefined) updates.description = description;
    if (scheduleType !== undefined) updates.schedule_type = scheduleType;
    if (scheduleTime !== undefined) updates.schedule_time = scheduleTime;
    if (scheduleDays !== undefined) updates.schedule_days = scheduleDays;
    if (contentType !== undefined) updates.content_type = contentType;
    if (contentConfig !== undefined) updates.content_config = contentConfig;
    if (channels !== undefined) updates.channels = channels;
    if (enabled !== undefined) updates.enabled = enabled;
    
    // 如果更新了时间相关字段，重新计算下次执行时间
    if (scheduleType || scheduleTime || scheduleDays) {
      const { data: current } = await client
        .from('bookworm_schedules')
        .select('schedule_type, schedule_time, schedule_days')
        .eq('id', id)
        .single();
      
      if (current) {
        const nextRunAt = calculateNextRun(
          scheduleType || current.schedule_type,
          scheduleTime || current.schedule_time,
          scheduleDays || current.schedule_days
        );
        updates.next_run_at = nextRunAt.toISOString();
      }
    }
    
    const { data: schedule, error } = await client
      .from('bookworm_schedules')
      .update(updates)
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) {
      console.error('[Schedule] Update error:', error);
      return NextResponse.json({ error: '更新推送计划失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, schedule });
  } catch (error) {
    console.error('[Schedule] Update error:', error);
    return NextResponse.json({ error: '更新推送计划失败' }, { status: 500 });
  }
}

// 删除推送计划
export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  const userId = searchParams.get('userId');
  
  if (!id || !userId) {
    return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
  }

  const client = getSupabaseClient();
  
  const { error } = await client
    .from('bookworm_schedules')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) {
    console.error('[Schedule] Delete error:', error);
    return NextResponse.json({ error: '删除推送计划失败' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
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
    if (next <= now) {
      next.setDate(next.getDate() + 1);
    }
  } else if (scheduleType === 'weekly') {
    const currentDay = now.getDay();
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
      const firstDay = scheduleDays.sort((a, b) => a - b)[0];
      const daysUntilFirst = (firstDay - currentDay + 7) % 7 || 7;
      next.setDate(next.getDate() + daysUntilFirst);
    }
  }
  
  return next;
}
