/**
 * 课程目标生成 API (流式)
 * POST /api/majors/[id]/objectives/generate-stream - 流式生成课程目标
 */

import { NextRequest } from 'next/server';
import { courseService } from '@/lib/major/services';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { generateCourseObjectives } from '@/lib/major/ai-service';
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

  // 创建流式响应
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendProgress = (data: any) => {
        console.log('[课程目标生成] 发送进度:', data);
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      try {
        console.log('[课程目标生成] 开始处理, majorId:', majorId);
        
        // 获取专业下的所有课程
        const courses = await courseService.listByMajor(majorId);
        console.log('[课程目标生成] 获取到课程数量:', courses.length);
        
        if (courses.length === 0) {
          console.log('[课程目标生成] 没有课程，退出');
          sendProgress({ type: 'error', message: '请先生成课程体系' });
          controller.close();
          return;
        }

        sendProgress({ 
          type: 'start', 
          totalCourses: courses.length,
          message: `开始为 ${courses.length} 门课程生成目标...`
        });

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
              content: ind.name,
              orderIndex: ((ind.id - 1) % 3) + 1,
            })),
        }));

        let generatedCount = 0;
        const errors: string[] = [];

        // 为每门课程生成目标
        const supabase = getSupabaseClient();
        
        for (let i = 0; i < courses.length; i++) {
          const course = courses[i];
          console.log(`[课程目标生成] 处理课程 ${i + 1}/${courses.length}:`, course.name, 'id:', course.id);
          
          try {
            // 先删除该课程的旧目标（覆盖模式）
            const { error: deleteError } = await supabase
              .from('course_objectives')
              .delete()
              .eq('course_id', String(course.id));
            
            if (deleteError) {
              console.error(`[课程目标生成] 删除旧目标失败:`, deleteError);
            } else {
              console.log(`[课程目标生成] 已删除课程 ${course.name} 的旧目标`);
            }

            sendProgress({
              type: 'progress',
              current: i + 1,
              total: courses.length,
              courseName: course.name,
              status: 'generating',
              message: `正在为 ${course.name} 生成目标...`,
              progress: Math.round((i / courses.length) * 100),
            });

            // 调用 AI 生成课程目标
            console.log(`[课程目标生成] 调用 AI 生成目标, 课程:`, course.name);
            const objectives = await generateCourseObjectives({
              courseName: course.name,
              courseCode: course.code,
              courseType: course.type,
              credits: course.credits,
              description: course.description,
              graduateRequirements,
            });
            
            console.log(`[课程目标生成] AI 返回目标数:`, objectives?.length || 0);

            if (!objectives || objectives.length === 0) {
              errors.push(`${course.name}: AI 未生成目标`);
              sendProgress({
                type: 'progress',
                current: i + 1,
                total: courses.length,
                courseName: course.name,
                status: 'failed',
                message: `${course.name} 生成失败：AI 未返回目标`
              });
              continue;
            }

            // 保存课程目标
            console.log(`[课程目标生成] 开始保存课程目标到数据库, course_id: ${course.id}, tenant_id: ${auth.tenantId}`);
            const objectivesToInsert = objectives.map((obj, j) => ({
              course_id: String(course.id),
              tenant_id: String(auth.tenantId),
              content: String(obj.content),
              weight: Number(obj.weight) || 0.2,
              order_index: j + 1,
            }));
            
            console.log(`[课程目标生成] 准备插入 ${objectivesToInsert.length} 条目标`);
            
            const { data: insertData, error: insertError } = await supabase
              .from('course_objectives')
              .insert(objectivesToInsert)
              .select('id');
            
            if (insertError) {
              console.error(`[课程目标生成] 数据库插入失败:`, insertError);
              throw new Error(insertError.message || '数据库插入失败');
            }
            
            console.log(`[课程目标生成] 课程 ${course.name} 保存完成，插入结果:`, insertData?.length, '条');

            generatedCount++;
            sendProgress({
              type: 'progress',
              current: i + 1,
              total: courses.length,
              courseName: course.name,
              status: 'success',
              objectivesCount: objectives.length,
              message: `${course.name} 成功生成 ${objectives.length} 个目标`,
              progress: Math.round(((i + 1) / courses.length) * 100),
            });

          } catch (err) {
            console.error(`[课程目标生成] 课程 ${course.name} 处理异常:`, err);
            console.error(`[课程目标生成] 异常类型:`, typeof err);
            console.error(`[课程目标生成] 异常详情:`, JSON.stringify(err, null, 2));
            
            let errorMsg = '未知错误';
            if (err instanceof Error) {
              errorMsg = err.message;
            } else if (typeof err === 'object' && err !== null) {
              // Supabase 错误可能是对象
              errorMsg = (err as any).message || (err as any).error_description || JSON.stringify(err);
            } else if (typeof err === 'string') {
              errorMsg = err;
            }
            
            errors.push(`${course.name}: ${errorMsg}`);
            sendProgress({
              type: 'progress',
              current: i + 1,
              total: courses.length,
              courseName: course.name,
              status: 'failed',
              message: `${course.name} 生成失败：${errorMsg}`
            });
          }
        }

        sendProgress({
          type: 'complete',
          generatedCount,
          failedCount: errors.length,
          totalCourses: courses.length,
          errors: errors.length > 0 ? errors.slice(0, 5) : undefined, // 只显示前5个错误
          message: `完成！成功生成 ${generatedCount}/${courses.length} 门课程目标`,
          progress: 100,
        });

        controller.close();
      } catch (error) {
        console.error('生成课程目标失败:', error);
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
