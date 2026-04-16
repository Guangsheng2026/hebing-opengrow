/**
 * 毕业要求初始化 API
 * POST /api/majors/[id]/graduate-requirements/init - 初始化标准12项工程认证毕业要求
 * 
 * 注意：兼容两种数据库 schema：
 * 1. 新 schema: 有 major_id, tenant_id, code, name, description 字段
 * 2. 旧 schema: 只有 code, name, description 字段（全局预设）
 */

import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

interface RouteParams {
  params: Promise<{ id: string }>;
}

// 标准12项工程认证毕业要求
const STANDARD_GRS = [
  { code: 'GR-1', name: '工程知识', description: '能够将数学、自然科学、工程基础和专业知识用于解决复杂工程问题。' },
  { code: 'GR-2', name: '问题分析', description: '能够应用数学、自然科学和工程科学的基本原理，识别、表达、并通过文献研究分析复杂工程问题，以获得有效结论。' },
  { code: 'GR-3', name: '设计/开发解决方案', description: '能够设计针对复杂工程问题的解决方案，设计满足特定需求的系统、单元或工艺流程，并能够在设计环节中体现创新意识，考虑社会、健康、安全、法律、文化及环境等因素。' },
  { code: 'GR-4', name: '研究', description: '能够基于科学原理并采用科学方法对复杂工程问题进行研究，包括设计实验、分析与解释数据、并通过信息综合得到合理有效的结论。' },
  { code: 'GR-5', name: '使用现代工具', description: '能够针对复杂工程问题，开发、选择与使用恰当的技术、资源、现代工程工具和信息技术工具，包括对复杂工程问题的预测与模拟，并能够理解其局限性。' },
  { code: 'GR-6', name: '工程与社会', description: '能够基于工程相关背景知识进行合理分析，评价专业工程实践和复杂工程问题解决方案对社会、健康、安全、法律、文化及环境的影响，并理解应承担的责任。' },
  { code: 'GR-7', name: '环境和可持续发展', description: '能够理解和评价针对复杂工程问题的专业工程实践对环境、社会可持续发展的影响。' },
  { code: 'GR-8', name: '职业规范', description: '具有人文社会科学素养、社会责任感，能够在工程实践中理解并遵守工程职业道德和规范，履行责任。' },
  { code: 'GR-9', name: '个人和团队', description: '能够在多学科背景下的团队中承担个体、团队成员以及负责人的角色。' },
  { code: 'GR-10', name: '沟通', description: '能够就复杂工程问题与业界同行及社会公众进行有效沟通和交流，包括撰写报告和设计文稿、陈述发言、清晰表达或回应指令。并具备一定的国际视野，能够在跨文化背景下进行沟通和交流。' },
  { code: 'GR-11', name: '项目管理', description: '理解并掌握工程管理原理与经济决策方法，并能在多学科环境中应用。' },
  { code: 'GR-12', name: '终身学习', description: '具有自主学习和终身学习的意识，有不断学习和适应发展的能力。' },
];

export async function POST(request: NextRequest, { params }: RouteParams) {
  const { id: majorId } = await params;
  const auth = await getAuthFromRequest(request);

  if (!auth.success) {
    return new Response(JSON.stringify({ error: auth.error }), {
      status: auth.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const client = getSupabaseClient();

  try {
    console.log('[init GR] majorId:', majorId, 'tenantId:', auth.tenantId);

    // 检查该专业是否已有毕业要求
    const { data: existing, error: checkError } = await client
      .from('graduate_requirements')
      .select('id')
      .eq('major_id', majorId);

    // 如果按 major_id 查询出错，可能是旧 schema 没有 major_id 字段
    // 此时尝试直接插入，让数据库报错来确定 schema
    if (checkError) {
      console.log('[init GR] 检查失败，可能缺少 major_id 字段:', checkError.message);
    }

    if (existing && existing.length > 0) {
      return new Response(JSON.stringify({ 
        error: '毕业要求已存在，无需重复初始化',
        count: existing.length 
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 获取专业的完整信息
    const { data: majorInfo } = await client
      .from('majors')
      .select('tenant_id, name')
      .eq('id', majorId)
      .single();

    console.log('[init GR] majorInfo:', majorInfo);

    // 获取最大 ID（用于生成新 ID）
    const { data: maxIdResult } = await client
      .from('graduate_requirements')
      .select('id')
      .order('id', { ascending: false })
      .limit(1);
    
    const maxId = maxIdResult?.[0]?.id;
    const startId = typeof maxId === 'number' ? maxId + 1 : Date.now();

    // 构建插入数据 - 只包含表中存在的字段
    const majorSuffix = majorId.slice(-4);
    const requirements = STANDARD_GRS.map((gr, i) => ({
      id: startId + i,
      major_id: majorId,
      tenant_id: majorInfo?.tenant_id || auth.tenantId,
      code: `G${i + 1}_${majorSuffix}`, // 简短格式：G1_abcx
      name: gr.name,
      description: gr.description,
      order_index: i + 1,
      weight: 1.0,
    }));

    console.log('[init GR] 准备插入', requirements.length, '条记录');

    // 尝试插入
    const { data: inserted, error: insertError } = await client
      .from('graduate_requirements')
      .insert(requirements)
      .select();

    if (insertError) {
      console.error('[init GR] 插入失败:', insertError);
      
      // 如果是因为字段不存在导致的错误，尝试不带 major_id/tenant_id 插入
      if (insertError.message.includes('major_id') || insertError.message.includes('tenant_id')) {
        console.log('[init GR] 尝试不带多租户字段插入');
        
        const simpleRequirements = STANDARD_GRS.map((gr, i) => ({
          id: startId + i + 100, // 使用不同的 ID
          code: `G${i + 1}_${majorSuffix}`,
          name: gr.name,
          description: gr.description,
          order_index: i + 1,
        }));

        const { data: inserted2, error: insertError2 } = await client
          .from('graduate_requirements')
          .insert(simpleRequirements)
          .select();

        if (insertError2) {
          console.error('[init GR] 二次插入失败:', insertError2);
          return new Response(JSON.stringify({ 
            error: '初始化毕业要求失败', 
            details: insertError2.message 
          }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        return new Response(JSON.stringify({
          success: true,
          message: `成功初始化 ${STANDARD_GRS.length} 项毕业要求（全局模式）`,
          count: STANDARD_GRS.length,
          requirements: inserted2,
        }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ 
        error: '初始化毕业要求失败', 
        details: insertError.message 
      }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    console.log('[init GR] 成功插入', inserted?.length || 0, '条记录');

    return new Response(JSON.stringify({
      success: true,
      message: `成功初始化 ${STANDARD_GRS.length} 项毕业要求`,
      count: STANDARD_GRS.length,
      requirements: inserted,
    }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('初始化毕业要求失败:', error);
    return new Response(JSON.stringify({
      error: '初始化毕业要求失败',
      details: error instanceof Error ? error.message : '未知错误'
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
