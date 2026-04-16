/**
 * R/G/C 三元维度体系
 * 
 * 核心设计：
 * - R (Relation): 立场关系 - 角色之间的立场
 * - G (Goal): 核心目标 - 场景要达成的目标
 * - C (Constraint): 规则约束 - 场景的规则强度
 * 
 * 文档参考: assets/多智能体实训系统 —— 需求AI解构与场景生成引擎（详细设计文档）.md
 */

// ============================================
// 类型重新导出（兼容 types.ts）
// ============================================

// 重新导出 types.ts 中的类型
export type {
  FactList,
  SceneBaseFacts,
  RoleFacts,
  InteractionBoundary,
  CoreInfo,
  ExtendRules,
  RGCConfig,
  RGCTriple,
  CharacterRelation,
} from './types';

// ============================================
// R (立场关系)
// ============================================

/**
 * 立场关系枚举
 */
export const RELATION_CODES = ['R1', 'R2', 'R3', 'R4'] as const;
export type RelationCode = typeof RELATION_CODES[number];

/**
 * 立场关系配置
 */
export const RELATION_CONFIG: Record<RelationCode, {
  name: string;
  description: string;
  applicableScenes: string[];
}> = {
  R1: {
    name: '协同（同盟）',
    description: '所有角色目标一致、利益一致，需分工配合完成任务',
    applicableScenes: ['手术', '工程施工', '设备维修', '救援', '团队协作'],
  },
  R2: {
    name: '对抗（对立）',
    description: '角色间目标互斥、利益冲突，需分出胜负/优劣',
    applicableScenes: ['法庭辩论', '辩论赛', '单对单竞标', '面试'],
  },
  R3: {
    name: '中立',
    description: '角色不站队，仅提供信息、执行规则、充当裁判',
    applicableScenes: ['法官', '考官', '面试官', '评估师', '裁判'],
  },
  R4: {
    name: '混合阵营',
    description: '存在多个阵营，队内协同、对外对抗，可搭配中立角色',
    applicableScenes: ['组队竞标', '团队对抗赛', '模拟法庭', '多方博弈'],
  },
};

// ============================================
// G (核心目标)
// ============================================

/**
 * 核心目标枚举
 */
export const GOAL_CODES = ['G1', 'G2', 'G3', 'G4', 'G5'] as const;
export type GoalCode = typeof GOAL_CODES[number];

/**
 * 核心目标配置
 */
export const GOAL_CONFIG: Record<GoalCode, {
  name: string;
  description: string;
  cognitiveLevel: CognitiveLevel; // 关联布鲁姆认知层次
  trainingFocus: string[];
}> = {
  G1: {
    name: '解决问题',
    description: '响应需求、处置困境、修复问题、提供解决方案',
    cognitiveLevel: '应用',
    trainingFocus: ['问题分析', '流程处置', '应急响应'],
  },
  G2: {
    name: '决策研判',
    description: '基于信息/证据，进行分析、评估、诊断、裁判',
    cognitiveLevel: '分析',
    trainingFocus: ['逻辑推理', '证据分析', '判断决策'],
  },
  G3: {
    name: '沟通影响',
    description: '通过表达、说服、教学，传递信息、改变他人认知/行为',
    cognitiveLevel: '应用',
    trainingFocus: ['语言表达', '说服能力', '教学传播'],
  },
  G4: {
    name: '协作执行',
    description: '多角色分工，按流程完成具体任务、落地目标',
    cognitiveLevel: '应用',
    trainingFocus: ['分工配合', '流程执行', '团队协作'],
  },
  G5: {
    name: '竞争取胜',
    description: '在对抗场景中，通过策略、能力争夺目标、赢得胜负',
    cognitiveLevel: '评价',
    trainingFocus: ['竞争策略', '抗压能力', '目标达成'],
  },
};

// ============================================
// C (规则约束)
// ============================================

/**
 * 规则约束枚举
 */
export const CONSTRAINT_CODES = ['C1', 'C2', 'C3'] as const;
export type ConstraintCode = typeof CONSTRAINT_CODES[number];

/**
 * 规则约束配置
 */
export const CONSTRAINT_CONFIG: Record<ConstraintCode, {
  name: string;
  description: string;
  requirements: string[];
}> = {
  C1: {
    name: '强流程',
    description: '有固定、不可跳过的操作步骤，步骤错误会导致任务失败',
    requirements: ['必须按预设流程执行', '记录每一步操作', '校验步骤合规性'],
  },
  C2: {
    name: '强规则',
    description: '有明确的胜负/达标标准，存在量化评分或判定依据',
    requirements: ['按规则判定胜负/达标情况', '禁止违规行为', '评分需量化'],
  },
  C3: {
    name: '弱约束',
    description: '无固定操作步骤，仅关注最终结果/效果，允许灵活互动',
    requirements: ['不限制互动方式', '仅校验结果是否符合目标', '允许专业知识的合理延展'],
  },
};

// ============================================
// 布鲁姆认知层次
// ============================================

export const COGNITIVE_LEVELS = ['记忆', '理解', '应用', '分析', '评价', '创造'] as const;
export type CognitiveLevel = typeof COGNITIVE_LEVELS[number];

/**
 * 认知层次到数值范围的映射（用于评分）
 */
export const COGNITIVE_SCORE_MAP: Record<CognitiveLevel, { min: number; max: number }> = {
  '记忆': { min: 0, max: 60 },
  '理解': { min: 40, max: 70 },
  '应用': { min: 60, max: 80 },
  '分析': { min: 70, max: 85 },
  '评价': { min: 80, max: 90 },
  '创造': { min: 85, max: 100 },
};

// ============================================
// R/G/C 组合约束规则
// ============================================

/**
 * R/G/C 组合校验结果
 */
export interface RGCValidationResult {
  valid: boolean;
  error?: string;
  adjustedCodes?: {
    rCode?: RelationCode;
    gCodes?: GoalCode[];
    cCode?: ConstraintCode;
  };
  warnings?: string[];
}

/**
 * 校验 R/G/C 组合是否合规
 * 
 * 组合约束规则（文档第3节）：
 * - C1（强流程）仅可与 R1、R4 绑定
 * - C2（强规则）仅可与 R2、R3、R4 绑定
 * - C3（弱约束）仅可与 R1、R2 绑定
 * - G5（竞争取胜）仅可与 R2、R4 绑定
 * - G4（协作执行）仅可与 R1、R4 绑定
 * - G2（决策研判）可与所有 R 绑定，但与 R3 绑定时必配 C2
 */
export function validateRGC(
  rCode: RelationCode,
  gCodes: GoalCode[],
  cCode: ConstraintCode
): RGCValidationResult {
  const warnings: string[] = [];
  let adjustedR = rCode;
  let adjustedG = [...gCodes];
  let adjustedC = cCode;
  let hasAdjustment = false;

  // 约束1: C1 仅可与 R1、R4 绑定
  if (cCode === 'C1' && !['R1', 'R4'].includes(rCode)) {
    // 自动调整为 R1
    adjustedR = 'R1';
    adjustedC = 'C1';
    hasAdjustment = true;
    warnings.push(`强流程场景不适合立场"${RELATION_CONFIG[rCode].name}"，已自动调整为"协同"立场`);
  }

  // 约束2: C2 仅可与 R2、R3、R4 绑定
  if (cCode === 'C2' && !['R2', 'R3', 'R4'].includes(rCode)) {
    if (rCode === 'R1') {
      // R1 + C2 → 调整为 C3
      adjustedC = 'C3';
      hasAdjustment = true;
      warnings.push(`协同场景已自动调整为"弱约束"规则`);
    } else {
      adjustedR = 'R2';
      adjustedC = 'C2';
      hasAdjustment = true;
      warnings.push(`强规则场景已自动调整为"对抗"立场`);
    }
  }

  // 约束3: C3 仅可与 R1、R2 绑定
  if (cCode === 'C3' && !['R1', 'R2'].includes(rCode)) {
    if (rCode === 'R3') {
      adjustedR = 'R2';
      adjustedC = 'C2';
      hasAdjustment = true;
      warnings.push(`中立场景已调整为"对抗"立场+"强规则"约束`);
    } else if (rCode === 'R4') {
      adjustedR = 'R1';
      adjustedC = 'C3';
      hasAdjustment = true;
      warnings.push(`混合阵营场景已调整为"协同"立场+"弱约束"规则`);
    }
  }

  // 约束4: G5 仅可与 R2、R4 绑定
  if (gCodes.includes('G5') && !['R2', 'R4'].includes(rCode)) {
    adjustedG = adjustedG.filter(g => g !== 'G5');
    if (adjustedG.length === 0) adjustedG.push('G1');
    hasAdjustment = true;
    warnings.push(`竞争取胜目标已移除（需要对抗或混合阵营立场）`);
  }

  // 约束5: G4 仅可与 R1、R4 绑定
  if (gCodes.includes('G4') && !['R1', 'R4'].includes(rCode)) {
    if (rCode === 'R2' || rCode === 'R3') {
      adjustedG = adjustedG.filter(g => g !== 'G4');
      if (adjustedG.length === 0) adjustedG.push('G3');
      hasAdjustment = true;
      warnings.push(`协作执行目标已调整为"沟通影响"目标`);
    }
  }

  // 约束6: G2 与 R3 绑定时必配 C2
  if (gCodes.includes('G2') && rCode === 'R3' && cCode !== 'C2') {
    adjustedC = 'C2';
    hasAdjustment = true;
    warnings.push(`中立立场+决策研判目标已强制调整为"强规则"约束`);
  }

  // G 目标数量限制（最多2个）
  if (adjustedG.length > 2) {
    adjustedG = adjustedG.slice(0, 2);
    hasAdjustment = true;
    warnings.push(`核心目标数量超过2个，已保留最贴合需求的目标`);
  }

  return {
    valid: !hasAdjustment,
    adjustedCodes: hasAdjustment ? {
      rCode: adjustedR,
      gCodes: adjustedG,
      cCode: adjustedC,
    } : undefined,
    warnings: warnings.length > 0 ? warnings : undefined,
  };
}

// ============================================
// 8种固定范式组合
// ============================================

/**
 * 固定范式配置
 * 文档第3节表3
 */
export interface ParadigmConfig {
  id: number;
  rCode: RelationCode;
  gCodes: GoalCode[];
  cCode: ConstraintCode;
  applicableScenes: string[];
  factListFocus: string[]; // 事实清单重点
  /** 核心道具建议（OpenMAIC 两层架构） */
  coreTools: string[];
  /** 按需适配的道具 */
  optionalTools: string[];
}

/**
 * 8种固定范式
 * 道具选择遵循"以实训实用性为核心，杜绝玩具化"
 */
export const PARADIGM_CONFIGS: ParadigmConfig[] = [
  // 范式1: R1 + G4 + C1 - 协同 + 协作执行 + 强流程
  {
    id: 1,
    rCode: 'R1',
    gCodes: ['G4'],
    cCode: 'C1',
    applicableScenes: ['手术', '工程施工', '设备维修', '救援'],
    factListFocus: ['流程步骤事实', '角色分工事实', '操作规范事实', '专业参数'],
    coreTools: ['reference_card', 'flowchart', 'calculator'],
    optionalTools: ['interactive_html'],
  },
  // 范式2: R1 + G1 + C3 - 协同 + 解决问题 + 弱约束
  {
    id: 2,
    rCode: 'R1',
    gCodes: ['G1'],
    cCode: 'C3',
    applicableScenes: ['客服', '售后', '咨询', '答疑', '家校沟通'],
    factListFocus: ['问题事实', '解决方案边界事实', '用户需求事实', '专业答疑知识点'],
    coreTools: ['document', 'form', 'chat_window'],
    optionalTools: [],
  },
  // 范式3: R2 + G5 + C2 - 对抗 + 竞争取胜 + 强规则
  {
    id: 3,
    rCode: 'R2',
    gCodes: ['G5'],
    cCode: 'C2',
    applicableScenes: ['法庭辩论', '辩论赛', '单对单竞标'],
    factListFocus: ['胜负规则事实', '双方核心诉求事实', '证据/论据事实'],
    coreTools: ['document', 'comparison_table', 'whiteboard'],
    optionalTools: ['interactive_html'],
  },
  // 范式4: R2 + G3 + C3 - 对抗 + 沟通影响 + 弱约束
  {
    id: 4,
    rCode: 'R2',
    gCodes: ['G3'],
    cCode: 'C3',
    applicableScenes: ['商务谈判', '价格博弈', '异议处理'],
    factListFocus: ['利益底线事实', '谈判议题事实', '双方已知信息事实'],
    coreTools: ['document', 'comparison_table', 'form'],
    optionalTools: [],
  },
  // 范式5: R3 + G2 + C2 - 中立 + 决策研判 + 强规则
  {
    id: 5,
    rCode: 'R3',
    gCodes: ['G2'],
    cCode: 'C2',
    applicableScenes: ['面试', '考核', '裁判', '诊断', '评估'],
    factListFocus: ['评判标准事实', '被评估者信息事实', '核心研判依据事实'],
    coreTools: ['document', 'form', 'chart'],
    optionalTools: ['interactive_html'],
  },
  // 范式6: R1 + G3 + C1 - 协同 + 沟通影响 + 强流程
  {
    id: 6,
    rCode: 'R1',
    gCodes: ['G3'],
    cCode: 'C1',
    applicableScenes: ['授课', '教学', '宣讲', '汇报'],
    factListFocus: ['教学/宣讲内容事实', '流程步骤事实', '受众需求事实'],
    coreTools: ['document', 'chart', 'reference_card'],
    optionalTools: [],
  },
  // 范式7: R4 + G5 + G3 + C2 - 混合 + 竞争+沟通 + 强规则
  {
    id: 7,
    rCode: 'R4',
    gCodes: ['G5', 'G3'],
    cCode: 'C2',
    applicableScenes: ['组队竞标', '团队对抗赛', '多方博弈'],
    factListFocus: ['阵营分工事实', '胜负规则事实', '竞标/对抗议题事实'],
    coreTools: ['document', 'chart', 'comparison_table'],
    optionalTools: ['interactive_html'],
  },
  // 范式8: R4 + G4 + G5 + C1 - 混合 + 协作+竞争 + 强流程
  {
    id: 8,
    rCode: 'R4',
    gCodes: ['G4', 'G5'],
    cCode: 'C1',
    applicableScenes: ['团队工程对抗', '模拟经营对抗'],
    factListFocus: ['流程步骤事实', '阵营分工事实', '对抗评判事实'],
    coreTools: ['flowchart', 'chart', 'record_table'],
    optionalTools: ['interactive_html'],
  },
];

/**
 * 根据 R/G/C 组合查找对应的范式
 */
export function findParadigmByRGC(
  rCode: RelationCode,
  gCodes: GoalCode[],
  cCode: ConstraintCode
): ParadigmConfig | undefined {
  // 精确匹配
  const exact = PARADIGM_CONFIGS.find(p =>
    p.rCode === rCode &&
    p.cCode === cCode &&
    gCodes.length === p.gCodes.length &&
    gCodes.every(g => p.gCodes.includes(g))
  );
  if (exact) return exact;

  // 模糊匹配（相同 R + C）
  const sameRC = PARADIGM_CONFIGS.find(p =>
    p.rCode === rCode && p.cCode === cCode
  );
  return sameRC;
}

// ============================================
// 关键词匹配
// ============================================

/**
 * 立场关键词映射
 */
export const RELATION_KEYWORDS: Record<RelationCode, string[]> = {
  R1: ['组队', '协同', '配合', '协作', '合作', '共同', '一起'],
  R2: ['对抗', '辩论', '竞标', '竞争', '争夺', '比赛', 'pk'],
  R3: ['裁判', '考官', '面试', '评估', '考核', '评审', '诊断'],
  R4: ['阵营', '团队对抗', '分组', '多方', '联盟', '组队竞标'],
};

/**
 * 目标关键词映射
 */
export const GOAL_KEYWORDS: Record<GoalCode, string[]> = {
  G1: ['解决', '修复', '答疑', '处理', '应对', '解决', '排除'],
  G2: ['判断', '评估', '诊断', '决策', '分析', '鉴定', '判定'],
  G3: ['谈判', '说服', '授课', '宣讲', '沟通', '表达', '汇报'],
  G4: ['协作', '执行', '施工', '操作', '完成', '落地', '实施'],
  G5: ['竞争', '取胜', '争夺', '赢', '胜', '夺标', '中标'],
};

/**
 * 约束关键词映射
 */
export const CONSTRAINT_KEYWORDS: Record<ConstraintCode, string[]> = {
  C1: ['流程', '步骤', '顺序', '规范', '操作', '施工', '流程化'],
  C2: ['规则', '评分', '胜负', '考核', '评判', '标准', '达标'],
  C3: ['灵活', '自由', '发挥', '创意', '随意', '应变', '随机'],
};

/**
 * 从文本中提取关键词
 */
export function extractKeywords(text: string): string[] {
  const words = text.split(/[，、。！？；：""''（）【】\s,!?;:'"()\[\]\s]+/);
  return words.filter(w => w.length >= 2);
}

/**
 * 关键词匹配立场
 */
export function matchRelationByKeywords(keywords: string[]): RelationCode | undefined {
  for (const [rCode, kws] of Object.entries(RELATION_KEYWORDS)) {
    if (kws.some(kw => keywords.includes(kw))) {
      return rCode as RelationCode;
    }
  }
  return undefined;
}

/**
 * 关键词匹配目标
 */
export function matchGoalsByKeywords(keywords: string[]): GoalCode[] {
  const matched: GoalCode[] = [];
  for (const [gCode, kws] of Object.entries(GOAL_KEYWORDS)) {
    if (kws.some(kw => keywords.includes(kw))) {
      matched.push(gCode as GoalCode);
    }
  }
  // 最多返回2个
  return matched.slice(0, 2);
}

/**
 * 关键词匹配约束
 */
export function matchConstraintByKeywords(keywords: string[]): ConstraintCode {
  for (const [cCode, kws] of Object.entries(CONSTRAINT_KEYWORDS)) {
    if (kws.some(kw => keywords.includes(kw))) {
      return cCode as ConstraintCode;
    }
  }
  // 默认返回 C3（弱约束）
  return 'C3';
}

/**
 * 根据关键词推断 R/G/C
 */
export function inferRGCFromText(text: string): {
  rCode?: RelationCode;
  gCodes: GoalCode[];
  cCode: ConstraintCode;
} {
  const keywords = extractKeywords(text);
  return {
    rCode: matchRelationByKeywords(keywords),
    gCodes: matchGoalsByKeywords(keywords),
    cCode: matchConstraintByKeywords(keywords),
  };
}
