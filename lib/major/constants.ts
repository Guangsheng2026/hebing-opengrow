/**
 * 专业建设常量定义
 * 基于《中国工程教育专业认证标准》
 */

/**
 * 标准12项毕业要求（工程教育认证通用标准）
 * 内容固定，每个专业通用
 * id: 用于数据库存储（数字 1-12）
 * code: 用于显示（G1-G12）
 */
export const STANDARD_GRADUATE_REQUIREMENTS = [
  { id: 1, code: 'G1', name: '工程知识', description: '能够将数学、自然科学、工程基础和专业知识用于解决复杂工程问题。' },
  { id: 2, code: 'G2', name: '问题分析', description: '能够应用数学、自然科学和工程科学的基本原理，识别、表达、并通过文献研究分析复杂工程问题，以获得有效结论。' },
  { id: 3, code: 'G3', name: '设计/开发解决方案', description: '能够设计针对复杂工程问题的解决方案，设计满足特定需求的系统、单元（部件）或工艺流程，并能够在设计环节中体现创新意识，考虑社会、健康、安全、法律、文化以及环境等因素。' },
  { id: 4, code: 'G4', name: '研究', description: '能够基于科学原理并采用科学方法对复杂工程问题进行研究，包括设计实验、分析与解释数据、并通过信息综合得到合理有效的结论。' },
  { id: 5, code: 'G5', name: '使用现代工具', description: '能够针对复杂工程问题，开发、选择与使用恰当的技术、资源、现代工程工具和信息技术工具，包括对复杂工程问题的预测与模拟，并能够理解其局限性。' },
  { id: 6, code: 'G6', name: '工程与社会', description: '能够基于工程相关背景知识进行合理分析，评价专业工程实践和复杂工程问题解决方案对社会、健康、安全、法律以及文化的影响，并理解应承担的责任。' },
  { id: 7, code: 'G7', name: '环境和可持续发展', description: '能够理解和评价针对复杂工程问题的工程实践对环境、社会可持续发展的影响。' },
  { id: 8, code: 'G8', name: '职业规范', description: '具有人文社会科学素养、社会责任感，能够在工程实践中理解并遵守工程职业道德和规范，履行责任。' },
  { id: 9, code: 'G9', name: '个人和团队', description: '能够在多学科背景下的团队中承担个体、团队成员以及负责人的角色。' },
  { id: 10, code: 'G10', name: '沟通', description: '能够就复杂工程问题与业界同行及社会公众进行有效沟通和交流，包括撰写报告和设计文稿、陈述发言、清晰表达或回应指令。并具备一定的国际视野，能够在跨文化背景下进行沟通和交流。' },
  { id: 11, code: 'G11', name: '项目管理', description: '理解并掌握工程管理原理与经济决策方法，并能在多学科环境中应用。' },
  { id: 12, code: 'G12', name: '终身学习', description: '具有自主学习和终身学习的意识，有不断学习和适应发展的能力。' },
] as const;

export type GraduateRequirementCode = typeof STANDARD_GRADUATE_REQUIREMENTS[number]['code'];

/**
 * 根据 code 获取 id
 */
export function getGrIdByCode(code: string): number {
  const gr = STANDARD_GRADUATE_REQUIREMENTS.find(g => g.code === code);
  return gr?.id || 0;
}

/**
 * 根据 id 获取 code
 */
export function getGrCodeById(id: number): string {
  const gr = STANDARD_GRADUATE_REQUIREMENTS.find(g => g.id === id);
  return gr?.code || '';
}

/**
 * 毕业要求简称映射（用于表格显示）
 */
export const GR_SHORT_NAMES: Record<string, string> = {
  'G1': '工程知识',
  'G2': '问题分析',
  'G3': '设计/开发',
  'G4': '研究',
  'G5': '现代工具',
  'G6': '工程与社会',
  'G7': '环境发展',
  'G8': '职业规范',
  'G9': '个人团队',
  'G10': '沟通',
  'G11': '项目管理',
  'G12': '终身学习',
};

/**
 * 映射等级定义
 */
export const MAPPING_LEVELS = ['H', 'M', 'L'] as const;
export type MappingLevel = typeof MAPPING_LEVELS[number];

export const MAPPING_LEVEL_LABELS: Record<MappingLevel, string> = {
  H: '高',
  M: '中',
  L: '低',
};

/**
 * 标准36个指标点（每项毕业要求分解为3个指标点）
 * 基于工程教育认证通用标准
 * id: 用于数据库存储（数字 1-36）
 * grId: 关联的毕业要求 id（1-12）
 */
export const STANDARD_INDICATORS = [
  // G1 工程知识
  { id: 1, code: 'G1-1', name: '数学知识应用', description: '能够运用数学知识解决工程问题', grId: 1, grCode: 'G1' },
  { id: 2, code: 'G1-2', name: '自然科学知识应用', description: '能够运用自然科学知识解决工程问题', grId: 1, grCode: 'G1' },
  { id: 3, code: 'G1-3', name: '工程基础知识应用', description: '能够运用工程基础知识解决工程问题', grId: 1, grCode: 'G1' },
  
  // G2 问题分析
  { id: 4, code: 'G2-1', name: '问题识别', description: '能够识别工程问题的关键要素', grId: 2, grCode: 'G2' },
  { id: 5, code: 'G2-2', name: '问题建模', description: '能够建立问题的数学或物理模型', grId: 2, grCode: 'G2' },
  { id: 6, code: 'G2-3', name: '文献研究', description: '能够通过文献研究分析问题并获得结论', grId: 2, grCode: 'G2' },
  
  // G3 设计/开发解决方案
  { id: 7, code: 'G3-1', name: '需求分析', description: '能够分析复杂工程问题的需求', grId: 3, grCode: 'G3' },
  { id: 8, code: 'G3-2', name: '方案设计', description: '能够设计满足需求的系统或部件方案', grId: 3, grCode: 'G3' },
  { id: 9, code: 'G3-3', name: '创新优化', description: '能够在设计中体现创新意识并优化方案', grId: 3, grCode: 'G3' },
  
  // G4 研究
  { id: 10, code: 'G4-1', name: '实验设计', description: '能够设计实验方案', grId: 4, grCode: 'G4' },
  { id: 11, code: 'G4-2', name: '数据分析', description: '能够分析和解释实验数据', grId: 4, grCode: 'G4' },
  { id: 12, code: 'G4-3', name: '结论推断', description: '能够通过信息综合得到合理有效的结论', grId: 4, grCode: 'G4' },
  
  // G5 使用现代工具
  { id: 13, code: 'G5-1', name: '工具选择', description: '能够选择恰当的技术和工具', grId: 5, grCode: 'G5' },
  { id: 14, code: 'G5-2', name: '工具应用', description: '能够使用现代工程工具解决工程问题', grId: 5, grCode: 'G5' },
  { id: 15, code: 'G5-3', name: '工具开发', description: '能够开发或改进工程工具', grId: 5, grCode: 'G5' },
  
  // G6 工程与社会
  { id: 16, code: 'G6-1', name: '社会影响评价', description: '能够评价工程实践对社会的影响', grId: 6, grCode: 'G6' },
  { id: 17, code: 'G6-2', name: '法律法规认知', description: '能够理解工程实践中的法律法规要求', grId: 6, grCode: 'G6' },
  { id: 18, code: 'G6-3', name: '社会责任', description: '能够理解工程师应承担的社会责任', grId: 6, grCode: 'G6' },
  
  // G7 环境和可持续发展
  { id: 19, code: 'G7-1', name: '环境影响评价', description: '能够评价工程实践对环境的影响', grId: 7, grCode: 'G7' },
  { id: 20, code: 'G7-2', name: '可持续发展意识', description: '能够理解可持续发展的理念和要求', grId: 7, grCode: 'G7' },
  { id: 21, code: 'G7-3', name: '环保措施设计', description: '能够在工程实践中考虑环境保护措施', grId: 7, grCode: 'G7' },
  
  // G8 职业规范
  { id: 22, code: 'G8-1', name: '人文素养', description: '具有人文社会科学素养', grId: 8, grCode: 'G8' },
  { id: 23, code: 'G8-2', name: '职业道德', description: '能够遵守工程职业道德和规范', grId: 8, grCode: 'G8' },
  { id: 24, code: 'G8-3', name: '责任意识', description: '具有社会责任感，能够履行职责', grId: 8, grCode: 'G8' },
  
  // G9 个人和团队
  { id: 25, code: 'G9-1', name: '个人工作能力', description: '能够独立完成分配的工作任务', grId: 9, grCode: 'G9' },
  { id: 26, code: 'G9-2', name: '团队协作能力', description: '能够在团队中与他人协作', grId: 9, grCode: 'G9' },
  { id: 27, code: 'G9-3', name: '团队领导能力', description: '能够作为负责人组织团队工作', grId: 9, grCode: 'G9' },
  
  // G10 沟通
  { id: 28, code: 'G10-1', name: '书面表达', description: '能够撰写规范的工程文档', grId: 10, grCode: 'G10' },
  { id: 29, code: 'G10-2', name: '口头表达', description: '能够清晰陈述和表达工程观点', grId: 10, grCode: 'G10' },
  { id: 30, code: 'G10-3', name: '跨文化交流', description: '具备国际视野，能够跨文化沟通', grId: 10, grCode: 'G10' },
  
  // G11 项目管理
  { id: 31, code: 'G11-1', name: '项目计划', description: '能够制定合理的项目计划', grId: 11, grCode: 'G11' },
  { id: 32, code: 'G11-2', name: '进度控制', description: '能够控制项目进度和资源', grId: 11, grCode: 'G11' },
  { id: 33, code: 'G11-3', name: '经济决策', description: '能够进行工程经济分析和决策', grId: 11, grCode: 'G11' },
  
  // G12 终身学习
  { id: 34, code: 'G12-1', name: '学习意识', description: '具有自主学习和终身学习的意识', grId: 12, grCode: 'G12' },
  { id: 35, code: 'G12-2', name: '学习方法', description: '掌握有效的学习方法', grId: 12, grCode: 'G12' },
  { id: 36, code: 'G12-3', name: '适应发展', description: '能够适应技术和行业发展变化', grId: 12, grCode: 'G12' },
] as const;

export type IndicatorCode = typeof STANDARD_INDICATORS[number]['code'];

/**
 * 根据 id 获取指标点
 */
export function getIndicatorById(id: number) {
  return STANDARD_INDICATORS.find(i => i.id === id);
}

/**
 * 根据 code 获取指标点 id
 */
export function getIndicatorIdByCode(code: string): number {
  const indicator = STANDARD_INDICATORS.find(i => i.code === code);
  return indicator?.id || 0;
}

/**
 * 根据毕业要求 id 获取指标点列表
 */
export function getIndicatorsByGrId(grId: number) {
  return STANDARD_INDICATORS.filter(i => i.grId === grId);
}
