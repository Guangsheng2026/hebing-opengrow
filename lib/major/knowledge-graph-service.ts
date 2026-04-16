/**
 * OBE工程认证专业建设系统 - 知识图谱可视化服务
 * 
 * 基于ECharts实现全链路关系可视化
 */

import type {
  Major,
  TrainingGoal,
  GraduateRequirement,
  Indicator,
  Course,
  CourseObjective,
  CoursePrerequisite,
  GoalGrMapping,
  CourseIndicatorSupport,
  GraphNode,
  GraphEdge,
  KnowledgeGraph,
} from './types';

// ==================== 节点颜色配置（统一黑色边框风格） ====================

const NODE_COLORS: Record<string, string> = {
  major: '#333333',      // 深灰（专业）
  goal: '#333333',       // 深灰（培养目标）
  gr: '#333333',         // 深灰（毕业要求）
  indicator: '#333333',  // 深灰（指标点）
  course: '#FFFFFF',     // 白色填充（课程）
  objective: '#333333',  // 深灰（课程目标）
  chapter: '#333333',    // 深灰
  assessment: '#333333', // 深灰
};

// 节点填充色（用于区分类型）
const NODE_FILL_COLORS: Record<string, string> = {
  major: '#FFE4C4',      // 浅橙
  goal: '#90EE90',       // 浅绿
  gr: '#DEB887',         // 浅棕
  indicator: '#ADD8E6',  // 浅蓝
  course: '#FFFFFF',     // 白色
  objective: '#FFB6C1',  // 浅粉
  chapter: '#D4A574',    // 木色
  assessment: '#B8860B', // 暗金色
};

const NODE_STYLES: Record<string, { size: number; symbol: string }> = {
  major: { size: 60, symbol: 'rect' },
  goal: { size: 50, symbol: 'circle' },
  gr: { size: 45, symbol: 'diamond' },
  indicator: { size: 35, symbol: 'circle' },
  course: { size: 55, symbol: 'rect' },
  objective: { size: 40, symbol: 'circle' },
  chapter: { size: 30, symbol: 'circle' },
  assessment: { size: 30, symbol: 'diamond' },
};

// ==================== 图谱生成器 ====================

export class KnowledgeGraphBuilder {
  /**
   * 构建完整知识图谱
   */
  buildFullGraph(params: {
    major: Major;
    goals: TrainingGoal[];
    grs: GraduateRequirement[];
    indicators: Indicator[];
    courses: Course[];
    objectives: CourseObjective[];
    goalGrMappings: GoalGrMapping[];
    courseIndicatorSupports: CourseIndicatorSupport[];
  }): KnowledgeGraph {
    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];

    const {
      major,
      goals,
      grs,
      indicators,
      courses,
      objectives,
      goalGrMappings,
      courseIndicatorSupports,
    } = params;

    // 1. 添加专业节点
    nodes.push({
      id: `major-${major.id}`,
      type: 'major',
      label: major.name,
      data: major as unknown as Record<string, unknown>,
    });

    // 2. 添加培养目标节点（显示概括性文字）
    for (let i = 0; i < goals.length; i++) {
      const goal = goals[i];
      // 提取目标内容的关键词作为概括
      const content = goal.content || '';
      let summary = content.substring(0, 30);
      if (content.length > 30) {
        // 尝试在句号、逗号处截断
        const breakPoint = content.search(/[，。；]/);
        if (breakPoint > 10 && breakPoint < 40) {
          summary = content.substring(0, breakPoint);
        }
        summary += '...';
      }
      
      nodes.push({
        id: `goal-${goal.id}`,
        type: 'goal',
        label: summary,
        data: goal as unknown as Record<string, unknown>,
      });

      // 专业 -> 培养目标
      edges.push({
        id: `edge-major-goal-${goal.id}`,
        source: `major-${major.id}`,
        target: `goal-${goal.id}`,
        type: 'include_goal',
        label: '',
      });
    }

    // 3. 添加毕业要求节点
    for (const gr of grs) {
      nodes.push({
        id: `gr-${gr.id}`,
        type: 'gr',
        label: `${gr.code}: ${gr.name}`,
        data: gr as unknown as Record<string, unknown>,
      });
    }

    // 4. 添加指标点节点（显示"数字 + 名称"）
    for (const indicator of indicators) {
      // 获取指标点名称，优先使用 name 字段
      const indicatorName = indicator.name || indicator.description || '';
      const shortName = indicatorName.length > 15 
        ? indicatorName.substring(0, 15) + '...' 
        : indicatorName;
      
      nodes.push({
        id: `indicator-${indicator.id}`,
        type: 'indicator',
        label: `${indicator.code} ${shortName}`,
        data: indicator as unknown as Record<string, unknown>,
      });

      // 毕业要求 -> 指标点
      edges.push({
        id: `edge-gr-indicator-${indicator.id}`,
        source: `gr-${indicator.grId}`,
        target: `indicator-${indicator.id}`,
        type: 'decompose_to',
        label: '',
      });
    }

    // 5. 添加培养目标-毕业要求映射边
    for (const mapping of goalGrMappings) {
      edges.push({
        id: `edge-goal-gr-${mapping.id}`,
        source: `goal-${mapping.goalId}`,
        target: `gr-${mapping.grId}`,
        type: 'support_gr',
        label: mapping.level,
        weight: mapping.level === 'H' ? 1 : mapping.level === 'M' ? 0.5 : 0.2,
      });
    }

    // 6. 添加课程节点
    for (const course of courses) {
      nodes.push({
        id: `course-${course.id}`,
        type: 'course',
        label: course.name,
        data: course as unknown as Record<string, unknown>,
      });

      // 专业 -> 课程
      edges.push({
        id: `edge-major-course-${course.id}`,
        source: `major-${major.id}`,
        target: `course-${course.id}`,
        type: 'has_course',
        label: course.type,
      });
    }

    // 7. 添加课程目标节点（显示概括性文字）
    for (const objective of objectives) {
      // 提取目标内容的关键词
      const content = objective.content || '';
      let summary = content.substring(0, 25);
      if (content.length > 25) {
        // 尝试在句号、逗号处截断
        const breakPoint = content.search(/[，。；、]/);
        if (breakPoint > 8 && breakPoint < 30) {
          summary = content.substring(0, breakPoint);
        }
        summary += '...';
      }
      
      nodes.push({
        id: `objective-${objective.id}`,
        type: 'objective',
        label: summary,
        data: objective as unknown as Record<string, unknown>,
      });

      // 课程 -> 课程目标
      edges.push({
        id: `edge-course-objective-${objective.id}`,
        source: `course-${objective.courseId}`,
        target: `objective-${objective.id}`,
        type: 'has_objective',
        label: '',
      });
    }

    // 8. 添加课程目标-指标点支撑边（使用黑色深色连线）
    for (const support of courseIndicatorSupports) {
      edges.push({
        id: `edge-objective-indicator-${support.id}`,
        source: `objective-${support.objectiveId}`,
        target: `indicator-${support.indicatorId}`,
        type: 'support_indicator',
        label: support.level || 'M',  // 显示支撑强度 H/M/L
        weight: support.weight,
        color: '#000000',  // 黑色连线
      });
    }

    return { nodes, edges };
  }

  /**
   * 构建培养目标-毕业要求映射图
   */
  buildGoalGrGraph(params: {
    goals: TrainingGoal[];
    grs: GraduateRequirement[];
    mappings: GoalGrMapping[];
  }): KnowledgeGraph {
    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];

    const { goals, grs, mappings } = params;

    // 左侧：培养目标（显示概括性文字）
    for (let i = 0; i < goals.length; i++) {
      const content = goals[i].content || '';
      let summary = content.substring(0, 20);
      if (content.length > 20) {
        const breakPoint = content.search(/[，。；]/);
        if (breakPoint > 5 && breakPoint < 25) {
          summary = content.substring(0, breakPoint);
        }
        summary += '...';
      }
      
      nodes.push({
        id: `goal-${goals[i].id}`,
        type: 'goal',
        label: summary,
        data: goals[i] as unknown as Record<string, unknown>,
      });
    }

    // 右侧：毕业要求（显示"代码 + 名称"）
    for (const gr of grs) {
      nodes.push({
        id: `gr-${gr.id}`,
        type: 'gr',
        label: `${gr.code} ${gr.name || ''}`,
        data: gr as unknown as Record<string, unknown>,
      });
    }

    // 中间：映射关系（使用黑色连线）
    for (const mapping of mappings) {
      edges.push({
        id: `mapping-${mapping.id}`,
        source: `goal-${mapping.goalId}`,
        target: `gr-${mapping.grId}`,
        type: 'mapping',
        label: mapping.level,
        weight: mapping.level === 'H' ? 1 : mapping.level === 'M' ? 0.6 : 0.3,
        color: '#000000',  // 黑色连线
      });
    }

    return { nodes, edges };
  }

  /**
   * 构建课程-指标点支撑图
   */
  buildCourseIndicatorGraph(params: {
    courses: Course[];
    objectives: CourseObjective[];
    indicators: Indicator[];
    supports: CourseIndicatorSupport[];
  }): KnowledgeGraph {
    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];

    const { courses, objectives, indicators, supports } = params;

    // 课程节点
    for (const course of courses) {
      nodes.push({
        id: `course-${course.id}`,
        type: 'course',
        label: course.name,
        data: course as unknown as Record<string, unknown>,
      });
    }

    // 指标点节点
    for (const indicator of indicators) {
      nodes.push({
        id: `indicator-${indicator.id}`,
        type: 'indicator',
        label: indicator.code,
        data: indicator as unknown as Record<string, unknown>,
      });
    }

    // 支撑关系（使用黑色深色连线）
    for (const support of supports) {
      const objective = objectives.find(o => o.id === support.objectiveId);
      if (objective) {
        edges.push({
          id: `support-${support.id}`,
          source: `course-${objective.courseId}`,
          target: `indicator-${support.indicatorId}`,
          type: 'support',
          label: support.level || 'M',
          weight: support.weight,
          color: '#000000',  // 黑色连线
        });
      } else {
        // 调试：记录未找到的support
        if (process.env.NODE_ENV === 'development') {
          console.log(`[知识图谱] 未找到 objective，跳过边:`, {
            supportId: support.id,
            objectiveId: support.objectiveId,
            objectiveIdType: typeof support.objectiveId,
            indicatorId: support.indicatorId,
            indicatorIdType: typeof support.indicatorId,
            firstObjectiveId: objectives[0]?.id,
            firstObjectiveIdType: typeof objectives[0]?.id,
          });
        }
      }
    }

    return { nodes, edges };
  }

  /**
   * 构建先修课关系图
   */
  buildPrerequisiteGraph(params: {
    courses: Course[];
    prerequisites: Array<{ courseId: string; preCourseId: string; type: string }>;
  }): KnowledgeGraph {
    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];

    const { courses, prerequisites } = params;

    // 课程节点
    for (const course of courses) {
      nodes.push({
        id: `course-${course.id}`,
        type: 'course',
        label: course.name,
        data: course as unknown as Record<string, unknown>,
      });
    }

    // 先修关系（使用黑色连线 + 箭头）
    for (const prereq of prerequisites) {
      edges.push({
        id: `prereq-${prereq.courseId}-${prereq.preCourseId}`,
        source: `course-${prereq.preCourseId}`,
        target: `course-${prereq.courseId}`,
        type: 'prerequisite',
        label: prereq.type,
        color: '#000000',  // 黑色连线
        hasArrow: true,    // 添加箭头
      });
    }

    return { nodes, edges };
  }
}

// ==================== ECharts 配置生成器 ====================

export class EChartsConfigBuilder {
  /**
   * 生成力导向图配置
   */
  buildForceGraphConfig(graph: KnowledgeGraph): Record<string, unknown> {
    const nodes = graph.nodes.map(node => ({
      id: node.id,
      name: node.label,
      symbolSize: NODE_STYLES[node.type]?.size || 40,
      symbol: NODE_STYLES[node.type]?.symbol || 'circle',
      category: node.type,
      itemStyle: {
        color: NODE_FILL_COLORS[node.type] || '#FFFFFF',
        borderColor: '#000000',  // 统一黑色边框
        borderWidth: 2,
      },
      label: {
        show: true,
        fontSize: 11,
        color: '#000000',  // 统一黑色文字
        formatter: (params: any) => {
          // 截断过长的标签
          const name = params.name || '';
          return name.length > 12 ? name.substring(0, 12) + '...' : name;
        },
      },
      data: node.data,
    }));

    const edges = graph.edges.map(edge => ({
      source: edge.source,
      target: edge.target,
      value: edge.weight || 1,
      label: {
        show: !!edge.label,
        formatter: edge.label || '',
        fontSize: 10,
        color: '#000000',  // 统一黑色
      },
      lineStyle: {
        width: (edge.weight ? edge.weight * 2 : 1) + 1,
        color: (edge as any).color || '#000000',  // 使用边的颜色或默认黑色
        curveness: 0.2,
        opacity: 0.8,
      },
      // 先修课关系添加箭头
      symbol: (edge as any).hasArrow ? ['none', 'arrow'] : 'none',
      symbolSize: (edge as any).hasArrow ? [0, 8] : 0,
    }));

    // 类型名称映射
    const typeNames: Record<string, string> = {
      major: '专业',
      goal: '培养目标',
      gr: '毕业要求',
      indicator: '指标点',
      course: '课程',
      objective: '课程目标',
    };

    return {
      title: {
        text: '培养方案知识图谱',
        left: 'center',
        top: 10,
        textStyle: {
          color: '#000000',
          fontSize: 18,
          fontFamily: '"Songti SC", "SimSun", serif',
          fontWeight: 'bold',
        },
      },
      tooltip: {
        trigger: 'item',
        formatter: (params: { dataType: string; data: Record<string, unknown> }) => {
          if (params.dataType === 'node') {
            const data = params.data.data as Record<string, unknown> || {};
            const category = params.data.category as string;
            const typeName = typeNames[category] || category;
            
            // 根据不同类型显示不同的详情
            let details = '';
            if (category === 'goal' && data.content) {
              details = `<br/>内容: ${data.content}`;
            } else if (category === 'gr' && data.name) {
              details = `<br/>名称: ${data.name}`;
            } else if (category === 'indicator' && data.name) {
              details = `<br/>指标点: ${data.name}`;
              if (data.content) details += `<br/>内容: ${data.content}`;
            } else if (category === 'course') {
              if (data.code) details = `<br/>课程代码: ${data.code}`;
              if (data.type) details += `<br/>课程类型: ${data.type}`;
              if (data.credit) details += `<br/>学分: ${data.credit}`;
            } else if (category === 'objective' && data.content) {
              details = `<br/>目标内容: ${(data.content as string).substring(0, 100)}...`;
            }
            
            return `<div style="max-width: 300px;">
              <strong style="font-size: 14px; color: #000;">${params.data.name}</strong>
              <div style="color: #666; font-size: 12px;">类型: ${typeName}</div>
              <div style="font-size: 12px; margin-top: 4px; color: #333;">${details}</div>
            </div>`;
          } else if (params.dataType === 'edge') {
            return `<strong>关系</strong><br/>${params.data.source} → ${params.data.target}`;
          }
          return '';
        },
        confine: true,
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        borderColor: '#000000',
        borderWidth: 1,
        textStyle: {
          color: '#000000',
        },
      },
      legend: [{
        data: ['major', 'goal', 'gr', 'indicator', 'course', 'objective'],
        orient: 'vertical',
        right: 10,
        top: 50,
        textStyle: { color: '#000000' },
      }],
      series: [{
        type: 'graph',
        layout: 'force',
        data: nodes,
        links: edges,
        roam: true,
        draggable: true,
        force: {
          repulsion: 500,
          edgeLength: [100, 300],
          gravity: 0.1,
        },
        emphasis: {
          focus: 'adjacency',
          lineStyle: { width: 3, color: '#000000' },
        },
        categories: [
          { name: 'major', itemStyle: { color: NODE_FILL_COLORS.major } },
          { name: 'goal', itemStyle: { color: NODE_FILL_COLORS.goal } },
          { name: 'gr', itemStyle: { color: NODE_FILL_COLORS.gr } },
          { name: 'indicator', itemStyle: { color: NODE_FILL_COLORS.indicator } },
          { name: 'course', itemStyle: { color: NODE_FILL_COLORS.course } },
          { name: 'objective', itemStyle: { color: NODE_FILL_COLORS.objective } },
        ],
      }],
      color: ['#FFFFFF', '#E8F5E9', '#FFF3E0', '#E3F2FD', '#FFF8E1', '#FFEBEE'],
    };
  }

  /**
   * 生成桑基图配置（用于映射矩阵可视化）
   */
  buildSankeyConfig(params: {
    goals: TrainingGoal[];
    grs: GraduateRequirement[];
    mappings: GoalGrMapping[];
  }): Record<string, unknown> {
    const { goals, grs, mappings } = params;

    const nodes = [
      ...goals.map((g, i) => ({
        name: `目标${i + 1}`,
        itemStyle: { color: NODE_COLORS.goal },
      })),
      ...grs.map(gr => ({
        name: `${gr.code}: ${gr.name}`,
        itemStyle: { color: NODE_COLORS.gr },
      })),
    ];

    const links = mappings.map(m => {
      const goal = goals.find(g => g.id === m.goalId);
      const gr = grs.find(g => g.id === m.grId);
      const value = m.level === 'H' ? 3 : m.level === 'M' ? 2 : 1;

      return {
        source: goal ? `目标${goals.indexOf(goal) + 1}` : '',
        target: gr ? `${gr.code}: ${gr.name}` : '',
        value,
        lineStyle: {
          color: m.level === 'H' ? '#FF8C42' : m.level === 'M' ? '#3CB371' : '#87CEEB',
          opacity: 0.6,
        },
      };
    });

    return {
      title: {
        text: '培养目标-毕业要求映射矩阵',
        left: 'center',
        textStyle: { color: '#8B6914', fontSize: 18, fontFamily: 'Noto Serif SC' },
      },
      tooltip: {
        trigger: 'item',
        formatter: (params: any) => {
          if (params.dataType === 'node') {
            return `<strong>${params.name}</strong>`;
          } else if (params.dataType === 'edge') {
            const levelText = params.data.value === 3 ? '强支撑(H)' : 
                              params.data.value === 2 ? '中等支撑(M)' : '弱支撑(L)';
            return `<strong>${params.data.source}</strong> → <strong>${params.data.target}</strong><br/>支撑强度: ${levelText}`;
          }
          return '';
        },
      },
      series: [{
        type: 'sankey',
        layout: 'none',
        emphasis: { focus: 'adjacency' },
        data: nodes,
        links,
        lineStyle: {
          color: 'gradient',
          curveness: 0.5,
        },
        label: {
          color: '#8B6914',
          fontSize: 12,
          position: 'right',
        },
        left: '10%',
        right: '10%',
        top: '10%',
        bottom: '10%',
      }],
    };
  }

  /**
   * 生成课程-指标点关系图配置
   */
  buildCourseIndicatorConfig(params: {
    courses: Course[];
    indicators: Indicator[];
    objectives: CourseObjective[];
    supports: CourseIndicatorSupport[];
  }): Record<string, unknown> {
    const graph = knowledgeGraphBuilder.buildCourseIndicatorGraph(params);
    return this.buildForceGraphConfig(graph);
  }

  /**
   * 生成课程先修关系图配置
   */
  buildPrerequisiteConfig(params: {
    courses: Course[];
    prerequisites: CoursePrerequisite[];
  }): Record<string, unknown> {
    const graph = knowledgeGraphBuilder.buildPrerequisiteGraph(params);
    return this.buildForceGraphConfig(graph);
  }
}

// ==================== 导出服务实例 ====================

export const knowledgeGraphBuilder = new KnowledgeGraphBuilder();
export const echartsConfigBuilder = new EChartsConfigBuilder();
