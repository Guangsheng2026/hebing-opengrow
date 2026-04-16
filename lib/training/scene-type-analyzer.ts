/**
 * 场景类型判断器
 *
 * 核心问题：何时需要交互组件？何时不需要？
 *
 * OpenMAIC 规范：
 * - 每个课程限制 1-2 个交互场景
 * - 只用于需要"动手交互和可视化"的场景
 * - 纯文本/概念内容不要用交互
 *
 * 我们的"完成时"适配：
 * - 预先生成确定性内容
 * - 不依赖运行时 AI 生成
 * - 使用 Component Registry 白名单
 */

/**
 * 场景类型枚举
 */
export enum SceneType {
  /** 幻灯片 - 纯讲解内容 */
  SLIDE = 'slide',
  /** 测验 - 问答测试 */
  QUIZ = 'quiz',
  /** 交互式 - 需要动手操作的可视化 */
  INTERACTIVE = 'interactive',
  /** PBL - 项目制学习 */
  PBL = 'pbl',
}

/**
 * 场景复杂度评估
 */
export interface SceneComplexityAnalysis {
  /** 是否适合交互式 */
  needsInteractive: boolean;
  /** 是否适合测验 */
  needsQuiz: boolean;
  /** 是否适合 PBL */
  needsPBL: boolean;
  /** 理由 */
  reasons: string[];
  /** 建议的交互组件类型（如果有）*/
  suggestedComponents?: string[];
}

/**
 * 交互组件候选关键词
 * 如果场景描述中包含这些词，则可能需要交互组件
 */
const INTERACTIVE_KEYWORDS = {
  // 物理模拟
  physics: ['力', '运动', '速度', '加速度', '能量', '波动', '电磁', '电路', '力学', '热学', '光学', '力学分析', '受力分析', '运动轨迹', '振动', '干涉', '衍射'],
  // 数学可视化
  math: ['函数', '图形', '几何', '坐标', '概率', '统计', '分布', '回归', '微积分', '方程', '曲线', '变换', '矩阵', '向量', '空间'],
  // 化学
  chemistry: ['分子', '原子', '反应', '化学键', '平衡', '滴定', 'pH', '氧化还原', '有机', '结构式', '化学方程'],
  // 数据可视化
  data: ['数据', '图表', '分析', '统计', '采样', '拟合', '趋势', '对比', '可视化'],
  // 编程/算法
  code: ['算法', '排序', '查找', '遍历', '递归', '树', '图', '链表', '栈', '队列', '数据结构', '复杂度'],
  // 仿真/模拟
  simulation: ['仿真', '模拟', '建模', '系统', '流程', '控制', '反馈'],
};

/**
 * 不适合交互的关键词（纯概念/文本）
 */
const NON_INTERACTIVE_KEYWORDS = [
  '定义', '概念', '名词解释', '历史', '背景', '意义', '价值', '原则',
  '理论', '学派', '人物', '故事', '案例分析', '理论框架',
];

/**
 * PBL 候选关键词
 */
const PBL_KEYWORDS = [
  '项目', '设计', '开发', '研究', '分析', '调研', '规划', '实施',
  '解决方案', '产品', '系统', '原型', '报告', '论文',
];

/**
 * 分析场景是否需要交互组件
 */
export function analyzeSceneNeedsInteractive(
  topic: string,
  description: string,
  learningObjectives: string[] = []
): SceneComplexityAnalysis {
  const reasons: string[] = [];
  let needsInteractive = false;
  let needsQuiz = false;
  let needsPBL = false;
  const suggestedComponents: string[] = [];

  // 合并所有文本用于分析
  const fullText = [topic, description, ...learningObjectives].join('');

  // 检查是否适合交互
  for (const [category, keywords] of Object.entries(INTERACTIVE_KEYWORDS)) {
    const matched = keywords.filter(kw => fullText.includes(kw));
    if (matched.length >= 2) {
      needsInteractive = true;
      reasons.push(`包含 ${category} 相关概念：${matched.slice(0, 3).join('、')}`);

      // 根据类别建议组件
      switch (category) {
        case 'physics':
          suggestedComponents.push('circuit-sim', 'graph-plot');
          break;
        case 'math':
          suggestedComponents.push('graph-plot', 'formula');
          break;
        case 'data':
          suggestedComponents.push('chart', 'table');
          break;
        case 'code':
          suggestedComponents.push('code-display', 'flowchart');
          break;
        case 'simulation':
          suggestedComponents.push('flowchart', 'interactive-diagram');
          break;
      }
    }
  }

  // 检查是否包含不适合交互的关键词
  const nonInteractiveCount = NON_INTERACTIVE_KEYWORDS.filter(kw => fullText.includes(kw)).length;
  if (nonInteractiveCount >= 2 && !needsInteractive) {
    reasons.push('主要包含纯概念/文本内容，建议使用幻灯片');
  }

  // 检查是否需要测验
  if (
    fullText.includes('测试') ||
    fullText.includes('考核') ||
    fullText.includes('巩固') ||
    fullText.includes('练习')
  ) {
    needsQuiz = true;
    reasons.push('包含测试/练习需求');
  }

  // 检查是否适合 PBL
  const pblCount = PBL_KEYWORDS.filter(kw => fullText.includes(kw)).length;
  if (pblCount >= 2) {
    needsPBL = true;
    reasons.push('包含项目/设计类任务');
  }

  return {
    needsInteractive,
    needsQuiz,
    needsPBL,
    reasons,
    suggestedComponents: [...new Set(suggestedComponents)],
  };
}

/**
 * 决定场景类型
 */
export function decideSceneType(
  topic: string,
  description: string,
  learningObjectives: string[] = []
): SceneType {
  const analysis = analyzeSceneNeedsInteractive(topic, description, learningObjectives);

  if (analysis.needsPBL) {
    return SceneType.PBL;
  }

  if (analysis.needsInteractive) {
    return SceneType.INTERACTIVE;
  }

  if (analysis.needsQuiz) {
    return SceneType.QUIZ;
  }

  return SceneType.SLIDE;
}

/**
 * 判断是否需要生成道具/工具
 *
 * OpenMAIC 原则：
 * - 道具/工具是任务的附属，不是必须生成
 * - 只有当场景确实需要交互时才生成
 * - "完成时"模式：预先判断，避免运行时失败
 */
export function shouldGenerateProps(
  scenarioType: string,
  topic: string,
  tasks: Array<{ type: string; description: string }> = []
): { shouldGenerate: boolean; reason: string } {
  // 分析场景是否需要交互
  const analysis = analyzeSceneNeedsInteractive(topic, '');

  // 如果场景类型明确不需要交互
  if (scenarioType === 'lecture' || scenarioType === 'presentation') {
    return {
      shouldGenerate: false,
      reason: '讲座/演讲类场景不需要交互组件',
    };
  }

  // 如果明确需要交互
  if (analysis.needsInteractive) {
    return {
      shouldGenerate: true,
      reason: `场景分析显示需要交互组件（${analysis.reasons[0]}）`,
    };
  }

  // 检查任务是否需要交互
  const interactiveTasks = tasks.filter(t =>
    t.type === 'choice' ||
    t.type === 'discussion' ||
    t.type.includes('simulat')
  );

  if (interactiveTasks.length > 0) {
    return {
      shouldGenerate: true,
      reason: `有 ${interactiveTasks.length} 个任务需要交互`,
    };
  }

  // 默认不生成
  return {
    shouldGenerate: false,
    reason: '场景分析显示不需要交互组件',
  };
}

/**
 * 获取适合的组件列表（基于场景分析）
 */
export function getRecommendedComponents(
  scenarioType: string,
  topic: string
): string[] {
  const analysis = analyzeSceneNeedsInteractive(topic, '');

  // 根据场景类型返回推荐组件
  switch (scenarioType) {
    case 'physics':
      return ['circuit-sim', 'graph-plot', 'formula'];
    case 'math':
      return ['graph-plot', 'formula', 'calculator'];
    case 'chemistry':
      return ['molecule-viewer', 'equation-balancer'];
    case 'programming':
      return ['code-display', 'flowchart', 'debug-console'];
    case 'business':
      return ['chart', 'table', 'doc-viewer'];
    case 'data-analysis':
      return ['chart', 'table', 'compare-table'];
    default:
      // 如果分析结果显示需要交互，返回推荐
      if (analysis.needsInteractive) {
        return analysis.suggestedComponents || ['doc-viewer'];
      }
      // 默认返回文档组件
      return ['doc-viewer'];
  }
}
