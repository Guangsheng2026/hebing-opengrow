/**
 * 流式课程生成 API
 * 使用 SSE (Server-Sent Events) 实现实时进度反馈
 */

import { NextRequest } from 'next/server';
import { createCozeModel } from '@/lib/ai/coze-adapter';
import { courseService, indicatorService, trainingGoalService, majorService } from '@/lib/major/services';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getQuickModelId } from '@/lib/server/model-config-service';

// SSE 编码器
function encodeSSE(data: object): string {
  return `data: ${JSON.stringify(data)}\n\n`;
}

// JSON 修复工具
interface RepairJSONResult {
  success: boolean;
  data: any;
  error?: string;
  logs?: string[];
}

function repairJSON(jsonStr: string): RepairJSONResult {
  let repaired = jsonStr.trim();
  const logs: string[] = [];

  // 1. 移除注释
  repaired = repaired.replace(/\/\/.*$/gm, '');
  repaired = repaired.replace(/\/\*[\s\S]*?\*\//g, '');
  if (repaired !== jsonStr) logs.push('移除注释');

  // 2. 修复尾随逗号
  const beforeTrailing = repaired;
  repaired = repaired.replace(/,(\s*[\]}])/g, '$1');
  if (repaired !== beforeTrailing) logs.push('修复尾随逗号');

  // 3. 修复未引用的键名
  const beforeKeys = repaired;
  repaired = repaired.replace(/(\{|\,)\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":');
  if (repaired !== beforeKeys) logs.push('修复键名引号');

  // 4. 修复单引号为双引号
  const beforeQuotes = repaired;
  repaired = repaired.replace(/'/g, '"');
  if (repaired !== beforeQuotes) logs.push('修复单引号');

  // 5. 修复多余的反斜杠
  const beforeBackslash = repaired;
  repaired = repaired.replace(/\\+/g, '\\');
  if (repaired !== beforeBackslash) logs.push('修复反斜杠');

  // 6. 提取 JSON 对象/数组
  const jsonMatch = repaired.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (jsonMatch) {
    repaired = jsonMatch[0];
    logs.push('提取JSON');
  }

  try {
    const data = JSON.parse(repaired);
    return { success: true, data, logs };
  } catch (error) {
    return {
      success: false,
      data: null,
      error: `解析失败: ${error instanceof Error ? error.message : String(error)}`,
      logs
    };
  }
}

// 课程类型定义
const COURSE_TYPES = [
  { type: '通识教育', minCredit: 35, maxCredit: 45, description: '思想政治、外语、体育、计算机基础等' },
  { type: '学科基础', minCredit: 30, maxCredit: 40, description: '数学、物理、程序设计基础等' },
  { type: '专业核心', minCredit: 40, maxCredit: 50, description: '专业核心课程' },
  { type: '专业选修', minCredit: 10, maxCredit: 15, description: '专业方向选修课程' },
  { type: '实践教学', minCredit: 25, maxCredit: 40, description: '实验、实习、毕业设计等' },
];

// POST /api/majors/[id]/courses/generate-stream
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: majorId } = await params;
  
  // 调试：打印请求头
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
  console.log('[generate-stream] Authorization header:', authHeader ? `${authHeader.substring(0, 20)}...` : 'null');
  console.log('[generate-stream] Cookies:', request.cookies.get('accessToken')?.value ? 'has accessToken cookie' : 'no accessToken cookie');
  
  const auth = await getAuthFromRequest(request);
  console.log('[generate-stream] Auth result:', auth.success ? `success, userId: ${auth.userId}` : `failed: ${auth.error}`);

  if (!auth.success) {
    console.error('[generate-stream] Auth failed:', auth.error);
    return new Response(encodeSSE({ type: 'error', message: auth.error }), {
      status: auth.status,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  }

  // 获取专业信息
  const major = await majorService.getById(majorId);
  if (!major) {
    return new Response(encodeSSE({ type: 'error', message: '专业不存在' }), {
      status: 404,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  }

  // 创建可读流
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (data: object) => {
        controller.enqueue(encoder.encode(encodeSSE(data)));
      };

      try {
        // 动态获取模型配置
        const modelId = await getQuickModelId('llm');
        const cozeModel = createCozeModel({ modelId });

        // 获取培养目标和指标点
        const goals = await trainingGoalService.listByMajor(majorId);
        const indicators = await indicatorService.listAll();

        if (goals.length === 0) {
          send({ type: 'error', message: '请先添加培养目标' });
          controller.close();
          return;
        }

        send({
          type: 'progress',
          stage: '初始化',
          progress: 5,
          message: `正在为 ${major.name} 生成课程体系...`,
        });

        // 先删除现有课程
        await courseService.deleteByMajor(majorId);
        send({
          type: 'progress',
          stage: '清理数据',
          progress: 10,
          message: '已清理现有课程数据',
        });

        // 第一阶段：生成课程规划
        send({
          type: 'progress',
          stage: '规划中',
          progress: 15,
          message: 'AI 正在规划课程体系...',
        });

        const planningPrompt = `你是工程教育认证专家，请为以下专业规划课程体系框架。

专业信息：
- 专业名称：${major.name}
- 专业层次：${major.level}
- 总学分要求：150

培养目标：
${goals.map((g, i) => `${i + 1}. ${g.content}`).join('\n')}

毕业要求指标点（共${indicators.length}个）：
${indicators.slice(0, 12).map(i => `${i.code}: ${i.name}`).join('\n')}

请规划每类课程的门数和学分分配，输出JSON格式：
{
  "plan": [
    {"type": "通识教育", "courseCount": 12, "totalCredit": 40, "courses": ["课程1", "课程2"]},
    {"type": "学科基础", "courseCount": 8, "totalCredit": 35, "courses": ["课程1", "课程2"]},
    {"type": "专业核心", "courseCount": 10, "totalCredit": 45, "courses": ["课程1", "课程2"]},
    {"type": "专业选修", "courseCount": 5, "totalCredit": 12, "courses": ["课程1", "课程2"]},
    {"type": "实践教学", "courseCount": 6, "totalCredit": 30, "courses": ["课程1", "课程2"]}
  ]
}

注意：实践教学学分需≥25%。`;

        const { generateText } = await import('ai');
        const planResult = await generateText({
          model: cozeModel,
          prompt: planningPrompt,
        });

        // 解析规划结果
        const planMatch = planResult.text.match(/\{[\s\S]*\}/);
        if (!planMatch) {
          console.error('[generate-stream] 未找到 JSON 对象，原始响应:', planResult.text.substring(0, 500));
          send({ type: 'error', message: '课程规划失败：AI 返回格式不正确' });
          controller.close();
          return;
        }

        let planData;
        try {
          const repairResult = repairJSON(planMatch[0]);
          if (repairResult.success) {
            planData = repairResult.data;
            console.log('[generate-stream] 规划数据解析成功 (修复:', repairResult.logs, '):', JSON.stringify(planData, null, 2));
          } else {
            throw new Error(repairResult.error || '解析失败');
          }
        } catch (parseError) {
          console.error('[generate-stream] 规划数据解析失败:', parseError);
          console.error('[generate-stream] 尝试解析的 JSON:', planMatch[0]);
          send({ type: 'error', message: `规划数据解析失败：${parseError instanceof Error ? parseError.message : '未知错误'}` });
          controller.close();
          return;
        }

        send({
          type: 'plan',
          plan: planData.plan,
          message: '课程规划完成，开始生成详细课程...',
        });

        // 第二阶段：分段生成课程
        const allCourses: any[] = [];
        const totalTypes = planData.plan?.length || COURSE_TYPES.length;
        let currentTypeIndex = 0;

        for (const typePlan of (planData.plan || COURSE_TYPES)) {
          currentTypeIndex++;
          const typeProgress = 20 + Math.floor((currentTypeIndex / totalTypes) * 60);

          send({
            type: 'progress',
            stage: typePlan.type,
            progress: typeProgress,
            message: `正在生成 ${typePlan.type} 课程（${currentTypeIndex}/${totalTypes}）...`,
          });

          // 为每类课程生成详细信息
          const coursePrompt = `你是工程教育认证专家，请为 ${major.name} 专业生成 ${typePlan.type} 类课程的详细信息。

要求：
- 课程类型：${typePlan.type}
- 课程数量：${typePlan.courseCount || 8} 门
- 总学分：约 ${typePlan.totalCredit || 30} 学分
- ${typePlan.type === '实践教学' ? '实践教学学分占比需≥25%' : ''}

培养目标（用于设计课程目标）：
${goals.map((g, i) => `${i + 1}. ${g.content}`).join('\n')}

请输出JSON数组格式的课程列表：
[
  {
    "name": "课程名称",
    "code": "COURSE001",
    "type": "${typePlan.type}",
    "credits": 3,
    "theoryHours": 48,
    "practiceHours": 0,
    "semester": 1,
    "description": "课程简介"
  }
]

注意：
1. 课程代码使用类型缩写+序号（如 GE001 表示通识教育）
2. 学时 = 学分 × 16
3. 理论学时 + 实践学时 = 总学时
4. 学期安排 1-8 学期均匀分布`;

          try {
            const courseResult = await generateText({
              model: cozeModel,
              prompt: coursePrompt,
            });

            // 解析课程数据
            const courseMatch = courseResult.text.match(/\[[\s\S]*\]/);
            if (!courseMatch) {
              console.error(`[generate-stream] ${typePlan.type} 未找到 JSON 数组，原始响应:`, courseResult.text.substring(0, 500));
              send({
                type: 'warning',
                message: `${typePlan.type} 课程数据格式不正确`,
              });
              continue;
            }

            try {
              const repairResult = repairJSON(courseMatch[0]);
              if (!repairResult.success) {
                throw new Error(repairResult.error || '解析失败');
              }

              const courses = repairResult.data;
              console.log(`[generate-stream] ${typePlan.type} 解析成功 (修复: ${repairResult.logs})，课程数:`, courses.length);

              if (!Array.isArray(courses)) {
                throw new Error('返回的不是数组');
              }

              // 保存课程到数据库
              for (const course of courses) {
                try {
                  if (!course.name || !course.code) {
                    console.warn(`[generate-stream] 课程缺少必要字段:`, course);
                    continue;
                  }

                  const created = await courseService.create({
                    tenantId: auth.tenantId,
                    majorId: majorId,
                    name: course.name,
                    code: course.code,
                    type: typePlan.type,
                    credits: course.credits || course.credit || 3,
                    theoryHours: course.theoryHours || course.theory_hours || 0,
                    practiceHours: course.practiceHours || course.practice_hours || 0,
                    semester: String(course.semester || 1),
                    description: course.description,
                  });

                  allCourses.push(created);

                  // 发送单个课程生成事件
                  send({
                    type: 'course',
                    course: {
                      ...created,
                      typeName: typePlan.type,
                    },
                  });

                  console.log(`[generate-stream] 成功创建课程:`, created.name);

                } catch (createError) {
                  console.error(`[generate-stream] 创建课程失败: ${course.name}`, createError);
                  send({
                    type: 'warning',
                    message: `创建课程 "${course.name}" 失败: ${createError instanceof Error ? createError.message : '未知错误'}`,
                  });
                }
              }
            } catch (parseError) {
              console.error(`[generate-stream] 解析 ${typePlan.type} 课程数据失败:`, parseError);
              console.error(`[generate-stream] 尝试解析的 JSON:`, courseMatch[0].substring(0, 500));
              send({
                type: 'warning',
                message: `${typePlan.type} 课程数据解析失败: ${parseError instanceof Error ? parseError.message : '未知错误'}`,
              });
            }

          } catch (genError) {
            console.error(`生成 ${typePlan.type} 课程失败:`, genError);
            send({
              type: 'warning',
              message: `${typePlan.type} 课程生成遇到问题，继续...`,
            });
          }
        }

        // 第三阶段：生成先修关系
        if (allCourses.length > 0) {
          send({
            type: 'progress',
            stage: '生成先修关系',
            progress: 92,
            message: '正在分析课程关系并生成先修课...',
          });

          try {
            // 按课程类型和学期分组
            const coursesByType = new Map<string, any[]>();
            const coursesBySemester = new Map<string, any[]>();

            for (const course of allCourses) {
              if (!coursesByType.has(course.type)) {
                coursesByType.set(course.type, []);
              }
              coursesByType.get(course.type)!.push(course);

              const semester = course.semester || '1';
              if (!coursesBySemester.has(semester)) {
                coursesBySemester.set(semester, []);
              }
              coursesBySemester.get(semester)!.push(course);
            }

            // 生成先修关系规则
            const prerequisites: Array<{ courseId: string; preCourseId: string; type: string }> = [];

            // 规则1：同一类型课程，先修低学期的课程
            for (const [type, courses] of coursesByType.entries()) {
              const sortedBySemester = courses
                .filter(c => c.semester)
                .sort((a, b) => parseInt(a.semester!) - parseInt(b.semester!));

              for (let i = 1; i < sortedBySemester.length; i++) {
                const currentCourse = sortedBySemester[i];
                const previousCourse = sortedBySemester[i - 1];
                const currentSemester = parseInt(currentCourse.semester!);
                const previousSemester = parseInt(previousCourse.semester!);

                // 只有当学期差≥1时才生成先修关系
                if (currentSemester > previousSemester) {
                  // 随机决定是否生成先修关系（不是所有课程都需要先修）
                  if (Math.random() > 0.4) {
                    prerequisites.push({
                      courseId: currentCourse.id,
                      preCourseId: previousCourse.id,
                      type: 'required',
                    });
                  }
                }
              }
            }

            // 规则2：学科基础课程是专业核心课程的先修
            const foundationCourses = coursesByType.get('学科基础') || [];
            const coreCourses = coursesByType.get('专业核心') || [];

            for (const coreCourse of coreCourses) {
              const coreSemester = parseInt(coreCourse.semester || '1');
              const availableFoundationCourses = foundationCourses.filter(
                fc => parseInt(fc.semester || '1') < coreSemester
              );

              // 每门专业核心课程可以有1-2门先修课
              const prerequisiteCount = Math.min(
                availableFoundationCourses.length,
                Math.floor(Math.random() * 2) + 1
              );

              const shuffled = availableFoundationCourses.sort(() => Math.random() - 0.5);
              for (let i = 0; i < prerequisiteCount; i++) {
                prerequisites.push({
                  courseId: coreCourse.id,
                  preCourseId: shuffled[i].id,
                  type: 'required',
                });
              }
            }

            // 规则3：实践教学课程建议修完相关理论课程
            const practicalCourses = coursesByType.get('实践教学') || [];
            const theoryTypes = ['学科基础', '专业核心', '专业选修'];

            for (const practicalCourse of practicalCourses) {
              const practicalSemester = parseInt(practicalCourse.semester || '1');

              // 从低学期的理论课程中选择
              const prerequisiteCourses = allCourses.filter(c =>
                theoryTypes.includes(c.type) &&
                parseInt(c.semester || '1') < practicalSemester
              );

              if (prerequisiteCourses.length > 0 && Math.random() > 0.3) {
                const randomCourse = prerequisiteCourses[Math.floor(Math.random() * prerequisiteCourses.length)];
                prerequisites.push({
                  courseId: practicalCourse.id,
                  preCourseId: randomCourse.id,
                  type: 'recommended',
                });
              }
            }

            // 保存先修关系到数据库
            let prerequisiteCount = 0;
            for (const prereq of prerequisites) {
              try {
                await courseService.createPrerequisite({
                  tenantId: auth.tenantId,
                  courseId: prereq.courseId,
                  preCourseId: prereq.preCourseId,
                  type: prereq.type as any,
                });
                prerequisiteCount++;
              } catch (error) {
                console.error('[generate-stream] 创建先修关系失败:', error);
              }
            }

            console.log(`[generate-stream] 生成 ${prerequisiteCount} 条先修关系`);

            send({
              type: 'progress',
              stage: '完成',
              progress: 95,
              message: `已生成 ${prerequisiteCount} 条先修关系`,
            });

          } catch (error) {
            console.error('[generate-stream] 生成先修关系失败:', error);
            send({
              type: 'warning',
              message: '先修关系生成失败，您可以手动添加',
            });
          }
        }

        // 第四阶段：完成
        send({
          type: 'progress',
          stage: '完成',
          progress: 90,
          message: `已生成 ${allCourses.length} 门课程，正在保存...`,
        });

        // 统计信息
        const stats = {
          totalCourses: allCourses.length,
          totalCredit: allCourses.reduce((sum, c) => sum + (c.credits || 0), 0),
          byType: allCourses.reduce((acc, c) => {
            acc[c.type] = (acc[c.type] || 0) + 1;
            return acc;
          }, {} as Record<string, number>),
        };

        send({
          type: 'complete',
          stats,
          message: `课程生成完成！共 ${allCourses.length} 门课程，${stats.totalCredit} 学分`,
        });

        controller.close();

      } catch (error) {
        console.error('流式生成课程失败:', error);
        send({
          type: 'error',
          message: `生成失败: ${error instanceof Error ? error.message : '未知错误'}`,
        });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}
