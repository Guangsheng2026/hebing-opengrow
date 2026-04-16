/**
 * 课程目标生成 API
 * POST /api/majors/[id]/objectives/generate - 为专业下所有课程生成课程目标
 */

import { NextRequest, NextResponse } from 'next/server';
import { courseService, getMajorDbPool } from '@/lib/major/services';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { generateCourseObjectives } from '@/lib/major/ai-service';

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

    // 获取专业下的所有课程
    const courses = await courseService.listByMajor(majorId);
    
    if (courses.length === 0) {
      return NextResponse.json({ 
        success: false, 
        error: '请先生成课程体系' 
      }, { status: 400 });
    }

    // 获取毕业要求及其指标点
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

    if (graduateRequirements.length === 0) {
      return NextResponse.json({ 
        success: false, 
        error: '毕业要求不存在，请先完成毕业要求设置' 
      }, { status: 400 });
    }

    let generatedCount = 0;
    const errors: string[] = [];

    // 为每门课程生成目标
    for (const course of courses) {
      try {
        // 检查是否已有目标
        const existingResult = await pool.query(
          `SELECT COUNT(*) as count FROM course_objectives WHERE course_id = $1`,
          [course.id]
        );
        
        if (parseInt(existingResult.rows[0].count) > 0) {
          continue; // 已有目标，跳过
        }

        // 调用 AI 生成课程目标
        const objectives = await generateCourseObjectives({
          courseName: course.name,
          courseCode: course.code,
          courseType: course.type,
          credits: course.credits,
          description: course.description,
          graduateRequirements,
        });

        if (!objectives || objectives.length === 0) {
          errors.push(`${course.name}: AI 未生成目标`);
          continue;
        }

        // 保存课程目标
        for (let i = 0; i < objectives.length; i++) {
          await pool.query(
            `INSERT INTO course_objectives (course_id, tenant_id, content, weight, order_index)
             VALUES ($1, $2, $3, $4, $5)`,
            [course.id, auth.tenantId, objectives[i].content, objectives[i].weight || 0.2, i + 1]
          );
        }

        generatedCount++;
      } catch (err) {
        console.error(`生成课程 ${course.name} 目标失败:`, err);
        errors.push(`${course.name}: ${err instanceof Error ? err.message : '生成失败'}`);
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        generatedCount,
        totalCourses: courses.length,
        errors: errors.length > 0 ? errors : undefined,
      },
    });
  } catch (error) {
    console.error('生成课程目标失败:', error);
    return NextResponse.json({ 
      success: false, 
      error: '生成课程目标失败' 
    }, { status: 500 });
  }
}
