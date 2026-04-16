/**
 * 毕业要求 API
 * 
 * 注意：graduate_requirements 表的 schema 可能有两种情况：
 * 1. 旧 schema: 没有 major_id 字段（全局预设数据）
 * 2. 新 schema: 有 major_id 字段（专业独立数据）
 * API 需要兼容两种情况
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

// GET /api/majors/graduate-requirements - 获取毕业要求和指标点
export async function GET(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const { searchParams } = new URL(request.url);
    const majorId = searchParams.get('majorId');
    
    console.log('[graduate-requirements GET] majorId:', majorId);
    
    // 获取毕业要求 - 兼容多种 schema 情况
    let grs: any[] = [];
    
    if (majorId) {
      // 只按 major_id 过滤，不再兜底获取其他专业的数据
      const { data: majorGrs, error: majorGrsError } = await client
        .from('graduate_requirements')
        .select('id, code, name, description, weight, order_index, major_id')
        .eq('major_id', majorId)
        .order('order_index');

      if (!majorGrsError && majorGrs) {
        grs = majorGrs;
        console.log('[graduate-requirements GET] 按 major_id 找到:', grs.length);
      } else {
        console.log('[graduate-requirements GET] 该专业暂无毕业要求');
        grs = [];
      }
    } else {
      // 没有 majorId，返回空数组（避免返回错误数据）
      grs = [];
    }

    // 获取指标点
    let indQuery = client
      .from('indicators')
      .select('id, code, name, description, gr_id, order_index')
      .order('order_index');
    
    // 如果有 grs，只获取相关的指标点
    if (grs.length > 0) {
      const grIds = grs.map(gr => gr.id);
      indQuery = indQuery.in('gr_id', grIds) as any;
    }
    
    const { data: indicators, error: indError } = await indQuery;

    if (indError) {
      console.error('[graduate-requirements GET] 获取指标点失败:', indError);
    }

    // 为指标点添加 gr_code 和 gr_name
    const grMap = new Map((grs || []).map(gr => [gr.id, gr]));
    const enrichedIndicators = (indicators || []).map(ind => ({
      ...ind,
      grCode: grMap.get(ind.gr_id)?.code || '',
      grName: grMap.get(ind.gr_id)?.name || '',
    }));

    // 按毕业要求分组指标点
    const groupedIndicators = (grs || []).map(gr => ({
      ...gr,
      indicators: enrichedIndicators.filter(i => i.gr_id === gr.id),
    }));

    console.log('[graduate-requirements GET] 返回 grs:', grs.length, 'indicators:', enrichedIndicators.length);

    return NextResponse.json({ 
      graduateRequirements: grs,
      indicators: enrichedIndicators,
      groupedIndicators 
    });
  } catch (error) {
    console.error('获取毕业要求失败:', error);
    return NextResponse.json({ error: '获取毕业要求失败' }, { status: 500 });
  }
}
