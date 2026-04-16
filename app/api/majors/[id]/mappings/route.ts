/**
 * 培养目标-毕业要求映射 API
 * 
 * 新版：先 AI 打分（0-10），再合规处理转 H/M/L
 * 毕业要求使用固定的12项标准（G1-G12）
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { majorAIService } from '@/lib/major/ai-service';
import { STANDARD_GRADUATE_REQUIREMENTS, getGrIdByCode, getGrCodeById } from '@/lib/major/constants';
import { processCompliance, convertToSaveFormat, calculateCoverage } from '@/lib/major/compliance-processor';

// GET /api/majors/[id]/mappings - 获取映射矩阵
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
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

    // 获取培养目标
    const { data: goals, error: goalsError } = await client
      .from('training_goals')
      .select('id, content, order_index')
      .eq('major_id', id)
      .order('order_index');

    if (goalsError) {
      console.error('[mappings GET] 查询培养目标失败:', goalsError);
    }

    // 毕业要求使用固定的12项标准
    const grs = STANDARD_GRADUATE_REQUIREMENTS;

    // 获取映射关系（通过 goal_id 列表过滤）
    const goalIds = (goals || []).map(g => g.id);
    let mappings: any[] = [];
    
    if (goalIds.length > 0) {
      const { data: mappingsData, error: mappingsError } = await client
        .from('goal_gr_mappings')
        .select('id, goal_id, gr_id, level, reason')
        .in('goal_id', goalIds);

      if (mappingsError) {
        console.error('[mappings GET] 查询映射关系失败:', mappingsError);
      } else {
        mappings = mappingsData || [];
      }
    }

    // 将 gr_id (数字) 转换为 code (G1, G2, ...)
    const formattedMappings = (mappings || []).map((m: any) => ({
      id: m.id,
      goalId: String(m.goal_id),
      grId: String(m.gr_id),
      grCode: getGrCodeById(Number(m.gr_id)),
      level: m.level,
      reason: m.reason,
    }));

    console.log('[mappings GET] 返回: goals=', goals?.length || 0, 'grs=', grs.length, 'mappings=', formattedMappings.length);

    return NextResponse.json({
      goals: goals || [],
      graduateRequirements: grs,
      mappings: formattedMappings,
    });
  } catch (error) {
    console.error('获取映射矩阵失败:', error);
    return NextResponse.json({ error: '获取映射矩阵失败' }, { status: 500 });
  }
}

// POST /api/majors/[id]/mappings - 自动生成映射（新版：先打分后转等级）
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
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
    
    const tenantId = major.tenant_id;
    
    if (auth.userType !== 'platform_admin' && tenantId !== auth.tenantId) {
      return NextResponse.json({ error: '无权访问' }, { status: 403 });
    }

    const body = await request.json();
    
    // 手动编辑单个映射
    if (body.goalId && body.grId && body.level !== undefined) {
      // 确保类型转换（前端可能传字符串）
      const goalIdNum = typeof body.goalId === 'string' ? parseInt(body.goalId, 10) : body.goalId;
      const grIdNum = typeof body.grId === 'string' ? parseInt(body.grId, 10) : body.grId;
      
      // 查找现有映射
      const { data: existing } = await client
        .from('goal_gr_mappings')
        .select('id')
        .eq('goal_id', goalIdNum)
        .eq('gr_id', grIdNum)
        .maybeSingle();
      
      if (body.level === '') {
        // 删除映射
        if (existing) {
          await client.from('goal_gr_mappings').delete().eq('id', existing.id);
        }
        return NextResponse.json({ success: true, message: '映射已删除' });
      }
      
      // 创建或更新映射
      if (existing) {
        await client
          .from('goal_gr_mappings')
          .update({ level: body.level, reason: body.reason || '手动设置' })
          .eq('id', existing.id);
      } else {
        // 使用时间戳作为 bigint ID
        const mappingId = Date.now() * 1000 + Math.floor(Math.random() * 1000);
        await client.from('goal_gr_mappings').insert({
          id: mappingId,
          goal_id: goalIdNum,
          gr_id: grIdNum,
          tenant_id: tenantId,
          level: body.level,
          reason: body.reason || '手动设置',
        });
      }
      
      return NextResponse.json({ success: true, message: '映射已保存' });
    }

    // 自动生成映射
    if (!body.autoGenerate) {
      console.log('[mappings POST] 缺少 autoGenerate 参数:', body);
      return NextResponse.json({ error: '缺少参数' }, { status: 400 });
    }

    // 获取培养目标
    const { data: goals, error: goalsError } = await client
      .from('training_goals')
      .select('id, content, order_index')
      .eq('major_id', id)
      .order('order_index');

    if (goalsError) {
      console.error('[mappings POST] 查询培养目标失败:', goalsError);
    }

    console.log('[mappings POST] majorId:', id, 'goals:', goals?.length || 0);
    
    if (!goals || goals.length === 0) {
      return NextResponse.json({ error: '请先添加培养目标' }, { status: 400 });
    }

    // 校验培养目标数量（4-6条）
    if (goals.length < 4 || goals.length > 6) {
      return NextResponse.json({ 
        error: `培养目标数量需要4-6条，当前为${goals.length}条` 
      }, { status: 400 });
    }

    // 清除旧的映射（通过 goal_id 列表删除）
    const goalIds = goals
      .map(g => typeof g.id === 'string' ? parseInt(g.id, 10) : g.id)
      .filter(id => !isNaN(id) && id > 0); // 过滤无效值

    console.log('[mappings POST] 准备删除旧映射, goalIds:', goalIds);
    
    if (goalIds.length > 0) {
      const { error: deleteError } = await client
        .from('goal_gr_mappings')
        .delete()
        .in('goal_id', goalIds);
      if (deleteError) {
        console.error('[mappings POST] 删除旧映射失败:', deleteError);
        // 不阻断流程，继续生成
      }
    }

    // 调用 AI 批量生成映射（打分模式）
    const aiResult = await majorAIService.generateGoalGrMappingBatch(
      goals.map(g => ({ id: String(g.id), content: g.content }))
    );

    if (!aiResult.success || !aiResult.data) {
      return NextResponse.json({ 
        error: aiResult.error || 'AI 生成失败' 
      }, { status: 500 });
    }

    // 合规处理（分数转等级 + 三条硬规则）
    const complianceResult = processCompliance(
      aiResult.data,
      goals.map(g => String(g.id))
    );

    console.log('[mappings POST] 合规处理完成，修复日志:', complianceResult.repairLog);

    // 转换为保存格式
    const saveData = convertToSaveFormat(
      complianceResult,
      goals.map(g => ({
        id: String(g.id),
        content: g.content,
        orderIndex: g.order_index,
      }))
    );

    // 保存到数据库
    for (const item of saveData) {
      const goalIdNum = parseInt(item.goalId, 10);
      
      for (const mapping of item.mappings) {
        const mappingId = Date.now() * 1000 + Math.floor(Math.random() * 1000);
        
        await client.from('goal_gr_mappings').insert({
          id: mappingId,
          goal_id: goalIdNum,
          gr_id: mapping.grId,
          tenant_id: tenantId,
          level: mapping.level,
          reason: mapping.reason,
        });
      }
    }

    // 计算统计信息
    const stats = calculateCoverage(complianceResult.finalMatrix);

    // 构建返回数据
    const explanations = saveData.map(item => ({
      goalId: item.goalId,
      goalIndex: item.goalIndex,
      goalContent: item.goalContent,
      mappings: item.mappings.map(m => {
        const gr = STANDARD_GRADUATE_REQUIREMENTS.find(g => g.id === m.grId);
        return {
          grCode: m.grCode,
          grName: gr?.name || '',
          level: m.level,
          reason: m.reason,
        };
      }),
    }));

    console.log('[mappings POST] 完成，总映射数:', stats.totalMappings, '覆盖率:', stats.coverage + '%');

    return NextResponse.json({
      success: true,
      message: `AI 成功生成映射矩阵，共 ${stats.totalMappings} 条映射关系，覆盖率 ${stats.coverage.toFixed(0)}%`,
      matrix: complianceResult.finalMatrix,
      explanations,
      coverage: stats.coverage,
      totalMappings: stats.totalMappings,
      repairLog: complianceResult.repairLog,
    });
  } catch (error) {
    console.error('生成映射失败:', error);
    return NextResponse.json({ 
      error: `生成映射失败: ${error instanceof Error ? error.message : String(error)}` 
    }, { status: 500 });
  }
}

// DELETE /api/majors/[id]/mappings - 删除映射
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { searchParams } = new URL(request.url);
    const mappingId = searchParams.get('mappingId');

    if (!mappingId) {
      return NextResponse.json({ error: '缺少映射ID' }, { status: 400 });
    }

    const client = getSupabaseClient();
    await client.from('goal_gr_mappings').delete().eq('id', mappingId);
    
    return NextResponse.json({ success: true, message: '删除成功' });
  } catch (error) {
    console.error('删除映射失败:', error);
    return NextResponse.json({ error: '删除映射失败' }, { status: 500 });
  }
}
