/**
 * 培养目标 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { majorAIService } from '@/lib/major/ai-service';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

// GET /api/majors/[id]/goals - 获取培养目标列表
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    console.log('[goals GET] majorId:', id);
    
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const client = getSupabaseClient();

    // 验证专业归属
    const { data: major, error: majorError } = await client
      .from('majors')
      .select('id, tenant_id')
      .eq('id', id)
      .single();

    if (majorError || !major) {
      console.error('[goals GET] 专业不存在:', majorError);
      return NextResponse.json({ error: '专业不存在' }, { status: 404 });
    }
    
    if (auth.userType !== 'platform_admin' && major.tenant_id !== auth.tenantId) {
      return NextResponse.json({ error: '无权访问' }, { status: 403 });
    }

    // 直接查询培养目标
    const { data: goals, error: goalsError } = await client
      .from('training_goals')
      .select('*')
      .eq('major_id', id)
      .order('order_index');

    if (goalsError) {
      console.error('[goals GET] 查询培养目标失败:', goalsError);
      return NextResponse.json({ error: '获取培养目标失败', details: goalsError.message }, { status: 500 });
    }

    console.log('[goals GET] 查询到', goals?.length || 0, '条培养目标');
    
    return NextResponse.json({ goals: goals || [] });
  } catch (error) {
    console.error('获取培养目标失败:', error);
    return NextResponse.json({ error: '获取培养目标失败' }, { status: 500 });
  }
}

// POST /api/majors/[id]/goals - 创建培养目标
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    console.log('[goals POST] majorId:', id);
    
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const client = getSupabaseClient();

    // 验证专业归属
    const { data: major, error: majorError } = await client
      .from('majors')
      .select('id, tenant_id')
      .eq('id', id)
      .single();

    if (majorError || !major) {
      return NextResponse.json({ error: '专业不存在' }, { status: 404 });
    }
    
    if (auth.userType !== 'platform_admin' && major.tenant_id !== auth.tenantId) {
      return NextResponse.json({ error: '无权访问' }, { status: 403 });
    }

    const body = await request.json();
    const { content, version, useAI } = body;

    if (!content) {
      return NextResponse.json({ error: '内容不能为空' }, { status: 400 });
    }

    // 如果使用 AI 解析
    if (useAI) {
      const parseResult = await majorAIService.parseGoals(content);
      
      if (parseResult.goals.length > 0) {
        // 获取专业的 tenant_id
        const { data: majorInfo } = await client
          .from('majors')
          .select('tenant_id')
          .eq('id', id)
          .single();

        // 批量创建 - 只包含表中存在的字段
        const goals = [];
        for (let i = 0; i < parseResult.goals.length; i++) {
          const { data: newGoal, error: insertError } = await client
            .from('training_goals')
            .insert({
              major_id: id,
              tenant_id: majorInfo?.tenant_id || auth.tenantId,
              content: parseResult.goals[i],
              version: version || 'v1.0',
              order_index: i + 1,
              is_active: true,
            })
            .select()
            .single();
          
          if (insertError) {
            console.error('[goals POST] 插入培养目标失败:', insertError);
          } else if (newGoal) {
            goals.push(newGoal);
          }
        }
        
        console.log('[goals POST] 批量创建了', goals.length, '条培养目标');
        
        return NextResponse.json({ 
          goals, 
          thinking: parseResult.thinking,
          suggestions: parseResult.suggestions 
        }, { status: 201 });
      }

      return NextResponse.json({ 
        goals: [], 
        thinking: parseResult.thinking,
        suggestions: parseResult.suggestions,
        message: '未能解析出培养目标' 
      });
    }

    // 手动创建单条
    // 先获取当前最大的 order_index
    const { data: existingGoals } = await client
      .from('training_goals')
      .select('order_index')
      .eq('major_id', id)
      .order('order_index', { ascending: false })
      .limit(1);
    
    const nextOrderIndex = (existingGoals?.[0]?.order_index || 0) + 1;

    // 获取专业的 tenant_id
    const { data: majorInfo } = await client
      .from('majors')
      .select('tenant_id')
      .eq('id', id)
      .single();

    const { data: goal, error: insertError } = await client
      .from('training_goals')
      .insert({
        major_id: id,
        tenant_id: majorInfo?.tenant_id || auth.tenantId,
        content: content,
        version: version || 'v1.0',
        order_index: nextOrderIndex,
        is_active: true,
      })
      .select()
      .single();

    if (insertError) {
      console.error('[goals POST] 插入培养目标失败:', insertError);
      return NextResponse.json({ error: '创建失败', details: insertError.message }, { status: 500 });
    }

    console.log('[goals POST] 创建了 1 条培养目标:', goal?.id);
    
    return NextResponse.json({ goal }, { status: 201 });
  } catch (error) {
    console.error('创建培养目标失败:', error);
    return NextResponse.json({ error: '创建培养目标失败' }, { status: 500 });
  }
}
