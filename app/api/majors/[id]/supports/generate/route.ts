/**
 * 课程-指标点支撑关系生成 API
 * POST /api/majors/[id]/supports/generate - 为课程目标生成指标点支撑关系
 */

import { NextRequest, NextResponse } from 'next/server';
import { getMajorDbPool, courseService } from '@/lib/major/services';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { generateSupportRelations } from '@/lib/major/ai-service';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: majorId } = await params;
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const pool = getMajorDbPool();

    // 获取专业下的所有课程目标
    const objectivesResult = await pool.query(`
      SELECT co.id, co.content, co.weight, co.order_index,
             c.id as course_id, c.name as course_name, c.code as course_code, c.type as course_type
      FROM course_objectives co
      JOIN courses c ON c.id = co.course_id
      WHERE c.major_id = $1
      ORDER BY c.name, co.order_index
    `, [majorId]);
    
    const objectives = objectivesResult.rows;

    if (objectives.length === 0) {
      return NextResponse.json({ 
        success: false, 
        error: '请先生成课程目标' 
      }, { status: 400 });
    }

    // 获取毕业要求及指标点
    const grsResult = await pool.query(`
      SELECT gr.id, gr.code, gr.name, gr.order_index,
             json_agg(json_build_object(
               'id', i.id,
               'code', i.code,
               'content', i.name,
               'orderIndex', i.order_index
             ) ORDER BY i.order_index) as indicators
      FROM graduate_requirements gr
      LEFT JOIN indicators i ON i.gr_id = gr.id
      WHERE gr.major_id = $1
      GROUP BY gr.id, gr.code, gr.name, gr.order_index
      ORDER BY gr.order_index
    `, [majorId]);
    
    const graduateRequirements = grsResult.rows;

    // 获取所有指标点
    const allIndicators = graduateRequirements.flatMap(gr => 
      (gr.indicators || []).map((ind: any) => ({
        ...ind,
        grCode: gr.code,
        grName: gr.name,
      }))
    );

    if (allIndicators.length === 0) {
      return NextResponse.json({ 
        success: false, 
        error: '指标点不存在，请先完成毕业要求设置' 
      }, { status: 400 });
    }

    // 清除现有支撑关系
    await pool.query(`
      DELETE FROM course_indicator_supports
      WHERE objective_id IN (
        SELECT co.id FROM course_objectives co
        JOIN courses c ON c.id = co.course_id
        WHERE c.major_id = $1
      )
    `, [majorId]);

    let supportsCount = 0;
    const errors: string[] = [];

    // 按课程分组处理
    const courseMap = new Map<string, any[]>();
    for (const obj of objectives) {
      if (!courseMap.has(obj.course_id)) {
        courseMap.set(obj.course_id, []);
      }
      courseMap.get(obj.course_id)!.push(obj);
    }

    for (const [courseId, courseObjectives] of courseMap) {
      try {
        const courseInfo = {
          id: courseId,
          name: courseObjectives[0].course_name,
          code: courseObjectives[0].course_code,
          type: courseObjectives[0].course_type,
        };

        // 调用 AI 生成支撑关系
        const supports = await generateSupportRelations({
          course: courseInfo,
          objectives: courseObjectives.map(o => ({
            id: o.id,
            content: o.content,
            weight: o.weight,
          })),
          indicators: allIndicators,
          graduateRequirements,
        });

        if (!supports || supports.length === 0) {
          continue;
        }

        // 保存支撑关系
        for (const support of supports) {
          await pool.query(
            `INSERT INTO course_indicator_supports (objective_id, indicator_id, course_id, tenant_id, weight, level)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [
              support.objectiveId, 
              support.indicatorId,
              courseObjectives[0].course_id,
              auth.tenantId, 
              support.weight || 0.2,
              support.level || 'M'
            ]
          );
          supportsCount++;
        }
      } catch (err) {
        console.error(`生成课程 ${courseObjectives[0].course_name} 支撑关系失败:`, err);
        errors.push(`${courseObjectives[0].course_name}: ${err instanceof Error ? err.message : '生成失败'}`);
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        supportsCount,
        coursesProcessed: courseMap.size,
        errors: errors.length > 0 ? errors : undefined,
      },
    });
  } catch (error) {
    console.error('生成支撑关系失败:', error);
    return NextResponse.json({ 
      success: false, 
      error: '生成支撑关系失败' 
    }, { status: 500 });
  }
}
