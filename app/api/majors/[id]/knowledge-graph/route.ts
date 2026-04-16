/**
 * 知识图谱可视化 API
 * GET /api/majors/[id]/knowledge-graph - 获取知识图谱数据
 */

import { NextRequest, NextResponse } from 'next/server';
import { 
  majorService, 
  courseService,
  mappingService,
  indicatorService
} from '@/lib/major/services';
import { knowledgeGraphBuilder, echartsConfigBuilder } from '@/lib/major/knowledge-graph-service';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getSupabaseClient } from '@/storage/database';
import { STANDARD_GRADUATE_REQUIREMENTS, STANDARD_INDICATORS } from '@/lib/major/constants';

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/majors/[id]/knowledge-graph
 * 获取知识图谱数据
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: majorId } = await params;
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const client = getSupabaseClient();

    // 验证专业归属
    const major = await majorService.getById(majorId);
    if (!major) {
      return NextResponse.json({ error: '专业不存在' }, { status: 404 });
    }
    
    if (auth.userType !== 'platform_admin' && major.tenant_id !== auth.tenantId) {
      return NextResponse.json({ error: '无权访问' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'full';

    // 获取所有数据（使用修复后的服务）
    let goals: any[] = [];
    let grs: any[] = [];
    let mappings: any[] = [];
    let courses: any[] = [];
    let indicators: any[] = [];
    let objectivesCount = 0;
    let supportsCount = 0;

    try {
      const mappingResult = await mappingService.getMappingMatrix(majorId);
      goals = mappingResult.goals || [];
      grs = mappingResult.grs || [];
      mappings = mappingResult.mappings || [];
    } catch (error) {
      console.error('[知识图谱] 获取映射矩阵失败:', error);
    }

    // 如果数据库中没有毕业要求数据，使用固定常量
    if (grs.length === 0) {
      console.log('[知识图谱] 数据库无毕业要求数据，使用固定常量');
      grs = STANDARD_GRADUATE_REQUIREMENTS.map((gr, idx) => ({
        id: gr.id,
        code: gr.code,
        name: gr.name,
        order_index: idx + 1,
      }));
    }

    try {
      courses = await courseService.listByMajor(majorId);
    } catch (error) {
      console.error('[知识图谱] 获取课程失败:', error);
    }

    // 如果数据库中没有指标点数据，使用固定常量
    try {
      indicators = await indicatorService.listByMajor(majorId);
    } catch (error) {
      console.error('[知识图谱] 获取指标点失败:', error);
    }
    
    if (indicators.length === 0) {
      console.log('[知识图谱] 数据库无指标点数据，使用固定常量');
      indicators = STANDARD_INDICATORS.map(ind => ({
        id: ind.id,
        gr_id: ind.grId,
        code: ind.code,
        name: ind.name,
        description: ind.description,
        threshold: 0.65,
        order_index: ((ind.id - 1) % 3) + 1,
      }));
    }
    
    // 获取课程目标数和支撑关系数（使用 Supabase 客户端）
    const courseIds = courses.map(c => c.id);
    
    if (courseIds.length > 0) {
      try {
        const { count: objCount } = await client
          .from('course_objectives')
          .select('*', { count: 'exact', head: true })
          .in('course_id', courseIds);
        objectivesCount = objCount || 0;
      } catch (error) {
        console.error('[知识图谱] 获取课程目标数失败:', error);
      }

      try {
        const { count: supCount } = await client
          .from('course_indicator_supports')
          .select('*', { count: 'exact', head: true })
          .in('course_id', courseIds);
        supportsCount = supCount || 0;
      } catch (error) {
        console.error('[知识图谱] 获取支撑关系数失败:', error);
      }
    }

    console.log(`[知识图谱] majorId=${majorId}, goals=${goals.length}, grs=${grs.length}, mappings=${mappings.length}, courses=${courses.length}, indicators=${indicators.length}`);

    // 公共统计数据
    const baseStatistics = {
      goalsCount: goals.length,
      grsCount: grs.length,
      mappingsCount: mappings.length,
      coursesCount: courses.length,
      indicatorsCount: indicators.length,
      objectivesCount,
      supportsCount,
      coverage: calculateCoverage(mappings, grs),
    };

    switch (type) {
      case 'goal-gr': {
        // 培养目标-毕业要求映射图
        const graph = knowledgeGraphBuilder.buildGoalGrGraph({ goals, grs, mappings });
        const echartsConfig = echartsConfigBuilder.buildSankeyConfig({ goals, grs, mappings });
        
        return NextResponse.json({
          success: true,
          data: {
            graph,
            echartsConfig,
            statistics: baseStatistics,
            courses,
          },
        });
      }

      case 'course-indicator': {
        // 课程-指标点支撑图
        let objectives: any[] = [];
        let indicatorSupports: any[] = [];

        if (courseIds.length > 0) {
          const { data: objectivesData } = await client
            .from('course_objectives')
            .select('*')
            .in('course_id', courseIds);
          objectives = objectivesData || [];

          const { data: supportsData } = await client
            .from('course_indicator_supports')
            .select('*')
            .in('course_id', courseIds);
          indicatorSupports = supportsData || [];
        }

        // 转换数据库字段为接口格式
        const normalizedSupports = indicatorSupports.map(s => ({
          id: String(s.id),
          objectiveId: String(s.objective_id),
          indicatorId: String(s.indicator_id),
          tenantId: s.tenant_id,
          weight: s.weight,
          level: s.level,
          createdAt: s.created_at,
        }));

        const normalizedObjectives = objectives.map(o => ({
          id: String(o.id),
          courseId: o.course_id,
          tenantId: o.tenant_id,
          content: o.content,
          weight: o.weight,
          orderIndex: o.order_index,
          createdAt: o.created_at,
          updatedAt: o.updated_at,
        }));

        const normalizedIndicators = indicators.map(i => ({
          id: String(i.id),
          grId: String(i.gr_id),
          code: i.code,
          name: i.name,
          description: i.description,
          threshold: i.threshold,
          orderIndex: i.order_index,
          createdAt: i.created_at,
          tenantId: i.tenant_id,
        }));

        const graph = knowledgeGraphBuilder.buildCourseIndicatorGraph({ courses, indicators: normalizedIndicators, objectives: normalizedObjectives, supports: normalizedSupports });
        const echartsConfig = echartsConfigBuilder.buildCourseIndicatorConfig({ courses, indicators: normalizedIndicators, objectives: normalizedObjectives, supports: normalizedSupports });
        
        return NextResponse.json({
          success: true,
          data: {
            graph,
            echartsConfig,
            statistics: {
              ...baseStatistics,
              nodesCount: graph.nodes.length,
              edgesCount: graph.edges.length,
            },
            courses,
            indicators: normalizedIndicators,
            supports: normalizedSupports,
          },
        });
      }

      case 'prerequisite': {
        // 课程先修关系图
        let prerequisites: any[] = [];
        
        if (courseIds.length > 0) {
          const { data: prereqData } = await client
            .from('course_prerequisites')
            .select('*')
            .in('course_id', courseIds);
          prerequisites = prereqData || [];
        }

        const graph = knowledgeGraphBuilder.buildPrerequisiteGraph({ courses, prerequisites });
        const echartsConfig = echartsConfigBuilder.buildPrerequisiteConfig({ courses, prerequisites });
        
        return NextResponse.json({
          success: true,
          data: {
            graph,
            echartsConfig,
            statistics: baseStatistics,
          },
        });
      }

      case 'full':
      default: {
        // 完整知识图谱
        let objectives: any[] = [];
        let courseIndicatorSupports: any[] = [];

        if (courseIds.length > 0) {
          const { data: objectivesData } = await client
            .from('course_objectives')
            .select('*')
            .in('course_id', courseIds);
          objectives = objectivesData || [];

          const { data: supportsData } = await client
            .from('course_indicator_supports')
            .select('*')
            .in('course_id', courseIds);
          courseIndicatorSupports = supportsData || [];
        }

        // 转换数据库字段为接口格式
        const normalizedSupports = courseIndicatorSupports.map(s => ({
          id: String(s.id),
          objectiveId: String(s.objective_id),
          indicatorId: String(s.indicator_id),
          tenantId: s.tenant_id,
          weight: s.weight,
          level: s.level,
          createdAt: s.created_at,
        }));

        const normalizedObjectives = objectives.map(o => ({
          id: String(o.id),
          courseId: o.course_id,
          tenantId: o.tenant_id,
          content: o.content,
          weight: o.weight,
          orderIndex: o.order_index,
          createdAt: o.created_at,
          updatedAt: o.updated_at,
        }));

        const normalizedIndicators = indicators.map(i => ({
          id: String(i.id),
          grId: String(i.gr_id),
          code: i.code,
          name: i.name,
          description: i.description,
          threshold: i.threshold,
          orderIndex: i.order_index,
          createdAt: i.created_at,
          tenantId: i.tenant_id,
        }));

        const graph = knowledgeGraphBuilder.buildFullGraph({
          major,
          goals,
          grs,
          goalGrMappings: mappings,
          courses,
          indicators: normalizedIndicators,
          objectives: normalizedObjectives,
          courseIndicatorSupports: normalizedSupports,
        });
        
        const echartsConfig = echartsConfigBuilder.buildForceGraphConfig(graph);
        
        return NextResponse.json({
          success: true,
          data: {
            graph,
            echartsConfig,
            statistics: {
              ...baseStatistics,
              nodesCount: graph.nodes.length,
              edgesCount: graph.edges.length,
              byType: {
                goals: goals.length,
                grs: grs.length,
                indicators: indicators.length,
                courses: courses.length,
                objectives: objectives.length,
              },
            },
            goals,
            grs,
            indicators: normalizedIndicators,
            courses,
            mappings,
            supports: normalizedSupports,
          },
        });
      }
    }
  } catch (error) {
    console.error('获取知识图谱失败:', error);
    return NextResponse.json({ error: '获取知识图谱失败' }, { status: 500 });
  }
}

// 辅助函数：计算覆盖率
function calculateCoverage(mappings: any[], grs: any[]): number {
  if (grs.length === 0) return 0;
  const coveredGr = new Set(mappings.map(m => m.gr_id));
  return Math.round((coveredGr.size / grs.length) * 100);
}
