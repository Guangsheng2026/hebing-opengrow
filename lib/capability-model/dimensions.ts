/**
 * 10维能力模型常量定义
 * 
 * 基于工程教育认证标准
 * 实训重点评估维度：实践操作、创新设计、团队协作、项目管理、沟通表达
 */

import type { 
  CapabilityDimension, 
  CapabilityDimensionId,
  CapabilityLevel 
} from './types';

/**
 * 能力等级描述模板
 */
const LEVEL_DESCRIPTIONS: Record<CapabilityLevel, { label: string; description: string }> = {
  1: { label: '入门', description: '初步了解，需要大量指导' },
  2: { label: '基础', description: '掌握基本方法，需要适度指导' },
  3: { label: '熟练', description: '能够独立完成，偶尔需要指导' },
  4: { label: '精通', description: '能够熟练运用，可以指导他人' },
  5: { label: '专家', description: '达到专家水平，可以创新和改进' },
};

/**
 * 10维能力模型定义
 */
export const CAPABILITY_DIMENSIONS: Record<CapabilityDimensionId, CapabilityDimension> = {
  // ============================================
  // 实训重点评估维度（权重较高）
  // ============================================
  
  /**
   * 实践操作能力
   * 实训权重：30%-40%
   */
  practical_operation: {
    id: 'practical_operation',
    name: '实践操作能力',
    description: '实验操作、工具使用、数据采集分析的能力',
    defaultWeightInTraining: 0.35,
    isTrainingFocus: true,
    
    indicators: [
      {
        id: 'experiment_operation',
        name: '实验操作',
        description: '能正确操作实验设备、软件工具，遵守操作规范',
        levelDescriptions: {
          1: '在指导下能完成简单操作',
          2: '能独立完成标准操作流程',
          3: '能熟练操作并处理常见问题',
          4: '能优化操作流程，提高效率',
          5: '能设计新实验方法，指导他人操作',
        },
      },
      {
        id: 'tool_proficiency',
        name: '工具熟练度',
        description: '能熟练使用专业工具和软件',
        levelDescriptions: {
          1: '了解工具的基本功能',
          2: '能使用工具完成基本任务',
          3: '能熟练使用大部分功能',
          4: '能灵活运用工具解决复杂问题',
          5: '精通工具，能进行定制和扩展',
        },
      },
      {
        id: 'data_analysis',
        name: '数据分析',
        description: '能采集、分析、解读实验数据',
        levelDescriptions: {
          1: '能记录基本数据',
          2: '能进行简单的数据处理',
          3: '能进行数据分析并得出结论',
          4: '能进行深入分析，发现数据规律',
          5: '能设计数据分析方案，建立分析模型',
        },
      },
    ],
    
    assessmentMethods: [
      '实验操作考核',
      '工具使用熟练度测试',
      '数据采集分析报告',
      '实际操作观察评估',
    ],
    
    levelDescriptions: {
      1: '需要全程指导才能完成基本操作，对工具功能了解有限',
      2: '能独立完成标准操作流程，熟练使用常用工具功能',
      3: '能熟练操作并处理常见问题，能进行基本数据分析',
      4: '能优化操作流程，深入分析数据，解决复杂问题',
      5: '能设计新实验方法，建立分析模型，指导他人操作',
    },
  },
  
  /**
   * 创新设计能力
   * 实训权重：25%-30%
   */
  innovation_design: {
    id: 'innovation_design',
    name: '创新设计能力',
    description: '设计方案、原型制作、创新点挖掘的能力',
    defaultWeightInTraining: 0.27,
    isTrainingFocus: true,
    
    indicators: [
      {
        id: 'solution_design',
        name: '方案设计',
        description: '能根据需求提出可行的解决方案',
        levelDescriptions: {
          1: '能理解现有方案',
          2: '能在指导下完成方案设计',
          3: '能独立设计完整方案',
          4: '能设计多种备选方案并择优',
          5: '能设计创新性方案，突破常规思维',
        },
      },
      {
        id: 'prototype_implementation',
        name: '原型制作',
        description: '能将设计方案转化为可用的原型',
        levelDescriptions: {
          1: '能理解原型的作用',
          2: '能制作简单原型',
          3: '能制作功能完整的原型',
          4: '能制作高质量原型，具备实用价值',
          5: '能制作创新性原型，具有推广价值',
        },
      },
      {
        id: 'innovation_ability',
        name: '创新能力',
        description: '能提出创新性想法或改进方案',
        levelDescriptions: {
          1: '能理解创新的含义',
          2: '能提出小的改进建议',
          3: '能提出有价值的创新点',
          4: '能系统性地提出创新方案',
          5: '能突破性创新，形成原创成果',
        },
      },
    ],
    
    assessmentMethods: [
      '设计方案评审',
      '原型制作评估',
      '创新点答辩',
      '设计文档评审',
    ],
    
    levelDescriptions: {
      1: '能理解现有方案，需要指导才能进行设计',
      2: '能完成基本方案设计，制作简单原型',
      3: '能独立设计完整方案，制作功能原型',
      4: '能设计多种方案并择优，原型具备实用价值',
      5: '能突破常规思维，产生原创性成果',
    },
  },
  
  /**
   * 团队协作能力
   * 实训权重：15%-20%
   */
  teamwork: {
    id: 'teamwork',
    name: '团队协作能力',
    description: '团队分工、成员协作、项目贡献的能力',
    defaultWeightInTraining: 0.18,
    isTrainingFocus: true,
    
    indicators: [
      {
        id: 'role_clarity',
        name: '角色分工',
        description: '明确自己的角色和职责，履行分工',
        levelDescriptions: {
          1: '了解自己的角色',
          2: '能完成分配的基本任务',
          3: '能主动承担并完成职责',
          4: '能协调团队分工，优化资源配置',
          5: '能带领团队，制定分工策略',
        },
      },
      {
        id: 'collaboration',
        name: '协作配合',
        description: '与他人有效协作，支持团队目标',
        levelDescriptions: {
          1: '能参与团队活动',
          2: '能配合他人完成任务',
          3: '能主动沟通协调，解决协作问题',
          4: '能有效协调冲突，促进团队合作',
          5: '能建立高效协作机制，提升团队能力',
        },
      },
      {
        id: 'contribution',
        name: '项目贡献',
        description: '对团队成果有实质性贡献',
        levelDescriptions: {
          1: '完成最小分配任务',
          2: '完成分配任务，质量达标',
          3: '超额完成任务，质量优秀',
          4: '主动承担额外任务，显著提升成果',
          5: '成为团队核心，决定项目成败',
        },
      },
    ],
    
    assessmentMethods: [
      '团队分工记录',
      '成员互评',
      '项目贡献度评估',
      '协作过程观察',
    ],
    
    levelDescriptions: {
      1: '能完成分配的基本任务，了解自己的角色',
      2: '能配合他人完成任务，贡献达标',
      3: '能主动承担责任，有效协作',
      4: '能协调团队分工，优化协作效率',
      5: '能带领团队，建立高效协作机制',
    },
  },
  
  /**
   * 项目管理能力
   * 实训权重：10%-15%
   */
  project_management: {
    id: 'project_management',
    name: '项目管理能力',
    description: '计划制定、进度跟踪、风险控制的能力',
    defaultWeightInTraining: 0.12,
    isTrainingFocus: true,
    
    indicators: [
      {
        id: 'planning',
        name: '计划制定',
        description: '能制定合理的工作计划和时间安排',
        levelDescriptions: {
          1: '能理解计划的重要性',
          2: '能制定简单的工作计划',
          3: '能制定完整的项目计划',
          4: '能制定优化计划，合理分配资源',
          5: '能制定战略级计划，应对复杂变化',
        },
      },
      {
        id: 'progress_tracking',
        name: '进度跟踪',
        description: '能跟踪和管理项目进度',
        levelDescriptions: {
          1: '能汇报当前进度',
          2: '能记录和跟踪进度',
          3: '能发现进度偏差并调整',
          4: '能建立进度管理机制',
          5: '能预测进度风险，提前调整',
        },
      },
      {
        id: 'risk_control',
        name: '风险控制',
        description: '能识别和应对项目风险',
        levelDescriptions: {
          1: '能理解风险的概念',
          2: '能识别明显的风险因素',
          3: '能制定风险应对措施',
          4: '能建立风险管理体系',
          5: '能预判潜在风险，提前防控',
        },
      },
    ],
    
    assessmentMethods: [
      '项目计划评审',
      '进度跟踪表评估',
      '成本控制报告',
      '风险管理文档',
    ],
    
    levelDescriptions: {
      1: '能理解项目管理的基本概念',
      2: '能制定简单计划，跟踪进度',
      3: '能独立管理小型项目',
      4: '能管理复杂项目，有效控制风险',
      5: '能建立项目管理体系，指导他人',
    },
  },
  
  /**
   * 沟通表达能力
   * 实训权重：10%-15%
   */
  communication: {
    id: 'communication',
    name: '沟通表达能力',
    description: '口头表达、文档撰写、成果展示的能力',
    defaultWeightInTraining: 0.08,
    isTrainingFocus: true,
    
    indicators: [
      {
        id: 'oral_expression',
        name: '口头表达',
        description: '能清晰、有条理地表达观点',
        levelDescriptions: {
          1: '能进行基本的口头交流',
          2: '能清楚表达简单观点',
          3: '能有条理地表达复杂观点',
          4: '能进行专业演讲，说服他人',
          5: '能进行高水平的公开演讲和辩论',
        },
      },
      {
        id: 'document_writing',
        name: '文档撰写',
        description: '能撰写规范、清晰的技术文档',
        levelDescriptions: {
          1: '能撰写简单记录',
          2: '能撰写基本文档',
          3: '能撰写完整规范文档',
          4: '能撰写高质量专业文档',
          5: '能撰写行业级标准文档',
        },
      },
      {
        id: 'presentation',
        name: '成果展示',
        description: '能有效地展示和汇报成果',
        levelDescriptions: {
          1: '能展示基本成果',
          2: '能进行简单汇报',
          3: '能进行完整的成果展示',
          4: '能进行专业演示，回答深度问题',
          5: '能进行高水平展示，产生广泛影响',
        },
      },
    ],
    
    assessmentMethods: [
      '项目答辩',
      '技术文档评审',
      '成果展示评估',
      '沟通能力测试',
    ],
    
    levelDescriptions: {
      1: '能进行基本的口头和书面交流',
      2: '能清楚表达观点，撰写基本文档',
      3: '能有条理地表达，撰写规范文档',
      4: '能进行专业演讲，撰写高质量文档',
      5: '能进行高水平展示，撰写行业级文档',
    },
  },
  
  // ============================================
  // 其他能力维度（全量模型，非实训重点）
  // ============================================
  
  /**
   * 工程认知能力
   * 实训权重：0%（理论课程重点评估）
   */
  engineering_cognition: {
    id: 'engineering_cognition',
    name: '工程认知能力',
    description: '工程知识理解与应用的能力',
    defaultWeightInTraining: 0,
    isTrainingFocus: false,
    
    indicators: [
      {
        id: 'knowledge_mastery',
        name: '知识掌握',
        description: '掌握专业基础知识和理论',
        levelDescriptions: {
          1: '了解基本概念',
          2: '理解核心知识',
          3: '掌握知识体系',
          4: '深入理解并能关联应用',
          5: '精通并能创新发展',
        },
      },
      {
        id: 'knowledge_application',
        name: '知识应用',
        description: '能将知识应用于实际问题',
        levelDescriptions: {
          1: '能在指导下应用知识',
          2: '能应用知识解决简单问题',
          3: '能灵活应用知识解决复杂问题',
          4: '能综合运用多领域知识',
          5: '能创造性地应用和扩展知识',
        },
      },
    ],
    
    assessmentMethods: [
      '理论知识测试',
      '案例分析报告',
      '知识应用考核',
    ],
    
    levelDescriptions: {
      1: '了解基本工程概念',
      2: '理解核心工程知识',
      3: '掌握工程知识体系',
      4: '深入理解并能综合应用',
      5: '精通并能创新发展',
    },
  },
  
  /**
   * 问题解决能力
   */
  problem_solving: {
    id: 'problem_solving',
    name: '问题解决能力',
    description: '问题分析、方案设计、实施解决的能力',
    defaultWeightInTraining: 0,
    isTrainingFocus: false,
    
    indicators: [
      {
        id: 'problem_analysis',
        name: '问题分析',
        description: '能准确分析和定义问题',
        levelDescriptions: {
          1: '能识别明显问题',
          2: '能分析简单问题',
          3: '能分析复杂问题',
          4: '能深入分析隐藏问题',
          5: '能系统性分析复杂问题体系',
        },
      },
      {
        id: 'solution_design',
        name: '解决方案',
        description: '能设计有效的解决方案',
        levelDescriptions: {
          1: '能提出简单方案',
          2: '能设计基本解决方案',
          3: '能设计完整解决方案',
          4: '能设计优化方案',
          5: '能设计创新性解决方案',
        },
      },
      {
        id: 'solution_implementation',
        name: '实施解决',
        description: '能实施方案并验证效果',
        levelDescriptions: {
          1: '能在指导下实施',
          2: '能独立实施方案',
          3: '能有效实施并验证',
          4: '能优化实施过程',
          5: '能创新实施方法',
        },
      },
    ],
    
    assessmentMethods: [
      '问题分析报告',
      '解决方案评审',
      '实施效果评估',
    ],
    
    levelDescriptions: {
      1: '能识别和描述问题',
      2: '能分析问题并提出基本方案',
      3: '能独立解决复杂问题',
      4: '能系统性解决问题并优化',
      5: '能创新性解决难题',
    },
  },
  
  /**
   * 工程伦理素养
   */
  engineering_ethics: {
    id: 'engineering_ethics',
    name: '工程伦理素养',
    description: '责任意识、诚信规范、职业操守',
    defaultWeightInTraining: 0,
    isTrainingFocus: false,
    
    indicators: [
      {
        id: 'responsibility',
        name: '责任意识',
        description: '有责任感和担当精神',
        levelDescriptions: {
          1: '了解基本责任',
          2: '能履行基本职责',
          3: '有较强的责任感',
          4: '能主动承担责任',
          5: '能成为责任典范',
        },
      },
      {
        id: 'integrity',
        name: '诚信规范',
        description: '遵守职业规范和伦理道德',
        levelDescriptions: {
          1: '了解基本规范',
          2: '能遵守基本规范',
          3: '严格遵守职业伦理',
          4: '能引导他人遵守规范',
          5: '能推动伦理规范建设',
        },
      },
    ],
    
    assessmentMethods: [
      '伦理案例分析',
      '职业行为评估',
      '诚信记录',
    ],
    
    levelDescriptions: {
      1: '了解基本伦理规范',
      2: '能遵守基本规范',
      3: '有良好的职业素养',
      4: '能成为行为典范',
      5: '能推动伦理建设',
    },
  },
  
  /**
   * 社会可持续意识
   */
  sustainability: {
    id: 'sustainability',
    name: '社会可持续意识',
    description: '安全、环境、法律意识',
    defaultWeightInTraining: 0,
    isTrainingFocus: false,
    
    indicators: [
      {
        id: 'safety_awareness',
        name: '安全意识',
        description: '注重安全规范和安全风险',
        levelDescriptions: {
          1: '了解基本安全知识',
          2: '能遵守安全规范',
          3: '能识别和规避安全风险',
          4: '能建立安全管理机制',
          5: '能推动安全文化建设',
        },
      },
      {
        id: 'environmental_awareness',
        name: '环境意识',
        description: '考虑工程对环境的影响',
        levelDescriptions: {
          1: '了解基本环境影响',
          2: '能考虑环境因素',
          3: '能采取措施减少环境影响',
          4: '能设计环境友好方案',
          5: '能推动绿色工程实践',
        },
      },
      {
        id: 'legal_awareness',
        name: '法律意识',
        description: '遵守相关法律法规',
        levelDescriptions: {
          1: '了解基本法律要求',
          2: '能遵守相关法规',
          3: '能识别法律风险',
          4: '能建立合规机制',
          5: '能推动合规体系建设',
        },
      },
    ],
    
    assessmentMethods: [
      '安全考核',
      '环境影响评估',
      '合规性检查',
    ],
    
    levelDescriptions: {
      1: '了解基本安全、环境、法律要求',
      2: '能遵守相关规范',
      3: '能主动考虑可持续因素',
      4: '能建立可持续实践机制',
      5: '能推动可持续发展',
    },
  },
  
  /**
   * 终身学习能力
   */
  lifelong_learning: {
    id: 'lifelong_learning',
    name: '终身学习能力',
    description: '自主学习、反思总结、适应变化的能力',
    defaultWeightInTraining: 0,
    isTrainingFocus: false,
    
    indicators: [
      {
        id: 'self_learning',
        name: '自主学习',
        description: '能主动学习新知识、新技能',
        levelDescriptions: {
          1: '有学习意愿',
          2: '能完成规定的学习任务',
          3: '能主动学习相关知识',
          4: '能系统规划学习路径',
          5: '能成为学习型组织的推动者',
        },
      },
      {
        id: 'reflection',
        name: '反思总结',
        description: '能反思和总结经验教训',
        levelDescriptions: {
          1: '能进行简单回顾',
          2: '能总结经验教训',
          3: '能深入反思并改进',
          4: '能建立反思改进机制',
          5: '能推动组织学习改进',
        },
      },
      {
        id: 'adaptation',
        name: '适应变化',
        description: '能适应新环境和变化',
        levelDescriptions: {
          1: '能接受变化',
          2: '能适应基本变化',
          3: '能快速适应新环境',
          4: '能帮助他人适应变化',
          5: '能引领变革创新',
        },
      },
    ],
    
    assessmentMethods: [
      '学习记录',
      '反思报告',
      '适应能力评估',
    ],
    
    levelDescriptions: {
      1: '有学习意愿，能接受变化',
      2: '能完成学习任务，适应基本变化',
      3: '能主动学习，快速适应',
      4: '能系统学习，建立改进机制',
      5: '能引领学习和变革',
    },
  },
};

/**
 * 获取能力维度列表
 */
export function getCapabilityDimensions(): CapabilityDimension[] {
  return Object.values(CAPABILITY_DIMENSIONS);
}

/**
 * 获取实训重点评估维度
 */
export function getTrainingFocusDimensions(): CapabilityDimension[] {
  return Object.values(CAPABILITY_DIMENSIONS).filter(d => d.isTrainingFocus);
}

/**
 * 根据ID获取能力维度
 */
export function getCapabilityDimension(id: CapabilityDimensionId): CapabilityDimension | undefined {
  return CAPABILITY_DIMENSIONS[id];
}

/**
 * 根据分数计算能力等级
 */
export function calculateCapabilityLevel(score: number): CapabilityLevel {
  if (score >= 90) return 5;
  if (score >= 75) return 4;
  if (score >= 60) return 3;
  if (score >= 40) return 2;
  return 1;
}

/**
 * 根据等级获取等级描述
 */
export function getLevelDescription(level: CapabilityLevel): { label: string; description: string } {
  return LEVEL_DESCRIPTIONS[level];
}

/**
 * 计算综合得分（基于权重）
 */
export function calculateOverallScore(
  dimensionScores: Record<CapabilityDimensionId, number>,
  focusDimensions: Array<{ dimensionId: CapabilityDimensionId; weight: number }>
): number {
  let totalScore = 0;
  let totalWeight = 0;
  
  for (const { dimensionId, weight } of focusDimensions) {
    const score = dimensionScores[dimensionId];
    if (score !== undefined) {
      totalScore += score * weight;
      totalWeight += weight;
    }
  }
  
  if (totalWeight === 0) return 0;
  return Math.round(totalScore / totalWeight);
}

/**
 * 获取默认实训评估配置
 */
export function getDefaultTrainingEvaluationConfig(): {
  focusDimensions: Array<{ dimensionId: CapabilityDimensionId; weight: number }>;
  triggers: { minInteractionRounds: number; checkpointTasks: string[]; finalEvaluation: boolean };
  passingScore: number;
  gradeThresholds: { excellent: number; good: number; pass: number };
} {
  const focusDimensions = getTrainingFocusDimensions();
  const totalWeight = focusDimensions.reduce((sum, d) => sum + d.defaultWeightInTraining, 0);
  
  return {
    focusDimensions: focusDimensions.map(d => ({
      dimensionId: d.id,
      weight: Math.round(d.defaultWeightInTraining / totalWeight * 100) / 100,
    })),
    triggers: {
      minInteractionRounds: 1,  // ⭐ 降低门槛：学生发言1次即可触发评估
      checkpointTasks: [],
      finalEvaluation: true,
    },
    passingScore: 60,
    gradeThresholds: {
      excellent: 90,
      good: 75,
      pass: 60,
    },
  };
}
