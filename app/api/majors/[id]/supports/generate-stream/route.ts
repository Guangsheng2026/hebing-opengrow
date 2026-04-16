/**
 * 支撑关系生成 API (流式)
 * POST /api/majors/[id]/supports/generate-stream - 流式生成支撑关系
 */

import { NextRequest } from 'next/server';
import { courseService } from '@/lib/major/services';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { generateSupportRelations } from '@/lib/major/ai-service';
import { STANDARD_GRADUATE_REQUIREMENTS, STANDARD_INDICATORS } from '@/lib/major/constants';
import { getSupabaseClient } from '@/storage/database';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  const { id: majorId } = await params;
  const auth = await getAuthFromRequest(request);
  
  if (!auth.success) {
    return new Response(JSON.stringify({ error: auth.error }), {
      status: auth.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabase = getSupabaseClient();

  // 创建流式响应
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendProgress = (data: any) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      try {
        console.log('[支撑关系生成] 开始, majorId:', majorId);
        
        // 获取课程
        const courses = await courseService.listByMajor(majorId);
        console.log('[支撑关系生成] 课程数量:', courses.length);
        
        if (courses.length === 0) {
          sendProgress({ type: 'error', message: '请先生成课程体系' });
          controller.close();
          return;
        }

        // 使用固定的毕业要求和指标点常量
        const graduateRequirements = STANDARD_GRADUATE_REQUIREMENTS.map((gr, idx) => ({
          id: gr.id,
          code: gr.code,
          name: gr.name,
          order_index: idx + 1,
          indicators: STANDARD_INDICATORS
            .filter(ind => ind.grId === gr.id)
            .map(ind => ({
              id: ind.id,
              code: ind.code,
              name: ind.name,
              orderIndex: ((ind.id - 1) % 3) + 1,
            })),
        }));

        const indicators = STANDARD_INDICATORS.map(ind => ({
          id: ind.id,
          code: ind.code,
          name: ind.name,
          gr_id: ind.grId,
          gr_code: ind.grCode,
          orderIndex: ((ind.id - 1) % 3) + 1,
        }));

        console.log('[支撑关系生成] 毕业要求数量:', graduateRequirements.length);
        console.log('[支撑关系生成] 指标点数量:', indicators.length);

        // 获取课程目标 - 使用 Supabase 客户端
        const courseIds = courses.map(c => c.id);
        console.log('[支撑关系生成] courseIds 数量:', courseIds.length);
        console.log('[支撑关系生成] courseIds 前3个:', courseIds.slice(0, 3));
        
        // 分批查询，避免 in 操作符的限制
        let allObjectives: any[] = [];
        const batchSize = 20;
        for (let i = 0; i < courseIds.length; i += batchSize) {
          const batchIds = courseIds.slice(i, i + batchSize);
          const { data: batchData, error: batchError } = await supabase
            .from('course_objectives')
            .select('id, course_id, content, weight, order_index')
            .in('course_id', batchIds)
            .order('order_index');
          
          if (batchError) {
            console.error('[支撑关系生成] 批量查询失败:', batchError);
            sendProgress({ type: 'error', message: `查询课程目标失败: ${batchError.message}` });
            controller.close();
            return;
          }
          
          if (batchData) {
            allObjectives = allObjectives.concat(batchData);
          }
        }

        console.log('[支撑关系生成] 课程目标数量:', allObjectives.length);

        console.log('[支撑关系生成] 课程目标数量:', allObjectives?.length || 0);

        if (!allObjectives || allObjectives.length === 0) {
          sendProgress({ type: 'error', message: '请先生成课程目标' });
          controller.close();
          return;
        }

        sendProgress({ 
          type: 'start', 
          totalCourses: courses.length,
          totalObjectives: allObjectives.length,
          message: `开始分析 ${allObjectives.length} 个课程目标与 ${indicators.length} 个指标点的支撑关系...`
        });

        // 按课程分组目标
        const courseObjectivesMap = new Map<string, any[]>();
        for (const obj of allObjectives) {
          if (!courseObjectivesMap.has(obj.course_id)) {
            courseObjectivesMap.set(obj.course_id, []);
          }
          courseObjectivesMap.get(obj.course_id)!.push(obj);
        }

        let supportsCount = 0;
        const errors: string[] = [];

        // 为每门课程生成支撑关系
        let processedCourses = 0;
        for (const [courseId, objectives] of courseObjectivesMap) {
          processedCourses++;
          const course = courses.find(c => c.id === courseId);
          const courseName = course?.name || courseId;

          try {
            // 先删除旧的支撑关系（覆盖模式）
            await supabase
              .from('course_indicator_supports')
              .delete()
              .eq('course_id', String(courseId));

            sendProgress({
              type: 'progress',
              current: processedCourses,
              total: courseObjectivesMap.size,
              courseName,
              status: 'generating',
              message: `正在分析 ${courseName} 的支撑关系...`
            });

            // 调用 AI 生成支撑关系
            const relations = await generateSupportRelations({
              course: { id: courseId, name: courseName, code: course?.code || '', type: course?.type || '' },
              objectives: objectives.map(o => ({
                id: o.id,
                content: o.content,
                weight: o.weight
              })),
              indicators,
              graduateRequirements,
            });

            console.log(`[支撑关系生成] ${courseName} AI返回 ${relations?.length || 0} 条关系`);

            if (!relations || relations.length === 0) {
              errors.push(`${courseName}: 未生成支撑关系`);
              sendProgress({
                type: 'progress',
                current: processedCourses,
                total: courseObjectivesMap.size,
                courseName,
                status: 'failed',
                message: `${courseName} 未生成支撑关系`
              });
              continue;
            }

            // 保存支撑关系
            const supportsToInsert = relations.map(rel => ({
              objective_id: String(rel.objectiveId),
              indicator_id: Number(rel.indicatorId),
              course_id: String(courseId),
              level: rel.level || 'M',
              tenant_id: String(auth.tenantId),
            }));

            const { error: insertError } = await supabase
              .from('course_indicator_supports')
              .insert(supportsToInsert);

            if (insertError) {
              console.error(`[支撑关系生成] ${courseName} 插入失败:`, insertError);
              throw new Error(insertError.message || '数据库插入失败');
            }

            supportsCount += relations.length;
            sendProgress({
              type: 'progress',
              current: processedCourses,
              total: courseObjectivesMap.size,
              courseName,
              status: 'success',
              relationsCount: relations.length,
              message: `${courseName} 成功生成 ${relations.length} 条支撑关系`
            });

          } catch (err) {
            console.error(`[支撑关系生成] ${courseName} 失败:`, err);
            const errorMsg = err instanceof Error ? err.message : String(err);
            errors.push(`${courseName}: ${errorMsg}`);
            sendProgress({
              type: 'progress',
              current: processedCourses,
              total: courseObjectivesMap.size,
              courseName,
              status: 'failed',
              message: `${courseName} 生成失败：${errorMsg}`
            });
          }
        }

        sendProgress({
          type: 'complete',
          supportsCount,
          totalCourses: courseObjectivesMap.size,
          failedCount: errors.length,
          errors: errors.length > 0 ? errors.slice(0, 5) : undefined,
          message: `完成！成功生成 ${supportsCount} 条支撑关系`
        });

        controller.close();
      } catch (error) {
        console.error('[支撑关系生成] 失败:', error);
        sendProgress({ 
          type: 'error', 
          message: `生成失败: ${error instanceof Error ? error.message : '未知错误'}` 
        });
        controller.close();
      }
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}
