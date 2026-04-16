/**
 * 实训发布到广场 API
 * POST: 发布实训到指定广场
 * GET: 获取实训已发布的广场列表
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getSupabaseClient } from '@/src/storage/database';
import { PlazaType } from '@/lib/modules/class/types';

// 广场名称映射
const PLAZA_NAMES: Record<PlazaType, string> = {
  platform: '平台广场',
  campus: '校园广场',
  college: '学院广场',
  class: '班级广场',
  personal: '我的创作',
};

// 获取实训已发布的广场列表
export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const trainingId = searchParams.get('training_id');

    if (!trainingId) {
      return NextResponse.json({ error: '缺少实训ID' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 查询已发布的广场
    const { data: publishes, error } = await client
      .from('training_plaza_publish')
      .select('id, training_id, plaza_type, target_ids, published_at, view_count, join_count, status')
      .eq('training_id', trainingId)
      .eq('status', 'active')
      .order('published_at', { ascending: false });

    if (error) {
      console.error('查询发布记录失败:', error);
      return NextResponse.json({ error: '查询失败' }, { status: 500 });
    }

    // 如果有班级广场发布，获取班级名称
    const result = (publishes || []).map(p => ({ ...p, plaza_name: PLAZA_NAMES[p.plaza_type as PlazaType] || p.plaza_type }));
    
    // 获取班级名称
    const classPublishes = result.filter(p => p.plaza_type === 'class' && p.target_ids && p.target_ids.length > 0);
    if (classPublishes.length > 0) {
      const allClassIds = classPublishes.flatMap(p => p.target_ids as string[]);
      const { data: classes } = await client
        .from('teaching_classes')
        .select('id, name')
        .in('id', allClassIds);
      
      const classMap = new Map((classes || []).map(c => [c.id, c.name]));
      result.forEach(p => {
        if (p.plaza_type === 'class' && p.target_ids) {
          (p as any).class_names = (p.target_ids as string[]).map(id => classMap.get(id) || id);
        }
      });
    }

    return NextResponse.json({ success: true, publishes: result });
  } catch (error) {
    console.error('获取发布记录失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}

// 发布实训到广场
export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const { training_id, plaza_type, target_ids } = body;

    if (!training_id || !plaza_type) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    // 验证广场类型
    const validPlazaTypes: PlazaType[] = ['platform', 'campus', 'college', 'class', 'personal'];
    if (!validPlazaTypes.includes(plaza_type)) {
      return NextResponse.json({ error: '无效的广场类型' }, { status: 400 });
    }

    // 班级广场必须指定目标班级
    if (plaza_type === 'class' && (!target_ids || target_ids.length === 0)) {
      return NextResponse.json({ error: '班级广场必须指定目标班级' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 验证实训存在
    const { data: training, error: trainingError } = await client
      .from('training_scenarios')
      .select('id, title, author_id, tenant_id')
      .eq('id', training_id)
      .single();

    if (trainingError || !training) {
      return NextResponse.json({ error: '实训不存在' }, { status: 404 });
    }

    // 检查是否已发布到此广场
    const { data: existing } = await client
      .from('training_plaza_publish')
      .select('id')
      .eq('training_id', training_id)
      .eq('plaza_type', plaza_type)
      .eq('status', 'active')
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ error: '该实训已发布到此广场' }, { status: 400 });
    }

    // 创建发布记录
    const publishRecord = {
      training_id,
      plaza_type,
      target_ids: plaza_type === 'class' ? target_ids : [],
      publisher_id: auth.userId,
      status: 'active',
    };

    const { data: inserted, error: insertError } = await client
      .from('training_plaza_publish')
      .insert(publishRecord)
      .select()
      .single();

    if (insertError) {
      console.error('发布失败:', insertError);
      return NextResponse.json({ error: '发布失败' }, { status: 500 });
    }

    // 更新 training_scenarios 表的 plaza_type 字段
    const isPublic = plaza_type !== 'personal';
    await client
      .from('training_scenarios')
      .update({ 
        plaza_type,
        publish_target_ids: plaza_type === 'class' ? target_ids : [],
        is_public: isPublic,
        status: 'published',
      })
      .eq('id', training_id);

    // 如果发布到班级，同时更新 class_contents 表
    if (plaza_type === 'class' && target_ids && target_ids.length > 0) {
      const classContents = target_ids.map((classId: string) => ({
        class_id: classId,
        content_type: 'training',
        content_id: training_id,
        publisher_id: auth.userId,
        status: 'active',
      }));

      // 使用 upsert 避免重复插入
      await client
        .from('class_contents')
        .upsert(classContents, { onConflict: 'class_id,content_type,content_id' });
    }

    return NextResponse.json({ 
      success: true, 
      message: `已成功发布到「${PLAZA_NAMES[plaza_type as PlazaType]}」`,
      publish: inserted 
    });
  } catch (error) {
    console.error('发布实训失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '发布失败' },
      { status: 500 }
    );
  }
}

// 取消发布
export async function DELETE(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const trainingId = searchParams.get('training_id');
    const plazaType = searchParams.get('plaza_type');

    if (!trainingId || !plazaType) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 更新发布记录状态
    await client
      .from('training_plaza_publish')
      .update({ status: 'archived' })
      .eq('training_id', trainingId)
      .eq('plaza_type', plazaType);

    // 更新实训状态
    await client
      .from('training_scenarios')
      .update({ 
        plaza_type: 'personal',
        is_public: false,
        status: 'draft',
      })
      .eq('id', trainingId);

    // 如果是班级广场，同时更新 class_contents 表
    if (plazaType === 'class') {
      await client
        .from('class_contents')
        .update({ status: 'archived' })
        .eq('content_type', 'training')
        .eq('content_id', trainingId);
    }

    return NextResponse.json({ success: true, message: '已取消发布' });
  } catch (error) {
    console.error('取消发布失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '取消失败' },
      { status: 500 }
    );
  }
}
