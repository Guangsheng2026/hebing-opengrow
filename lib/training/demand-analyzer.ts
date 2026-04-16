/**
 * 需求 AI 解构服务
 * 
 * 文档参考: assets/多智能体实训系统 —— 需求AI解构与场景生成引擎（详细设计文档）.md
 * 第4节：需求AI解构模块详细设计
 * 
 * 6步解构流程：
 * 1. 关键词提取
 * 2. 语义匹配 R/G/C
 * 3. 组合校验
 * 4. 教学适配（布鲁姆认知层次）
 * 5. 道具建议（OpenMAIC 两层架构）
 * 6. 框架生成（事实清单）
 * 
 * 增强功能：
 * - 对话意图解析：从用户对话提取场景类型、学生角色、NPC角色
 * - 基于学生角色的 RGC 适配：不同角色有不同的默认 RGC
 */

import { createLogger } from '@/lib/logger';
import type { FactList } from './types';
import { 
  type RelationCode,
  type GoalCode, 
  type ConstraintCode,
  type CognitiveLevel,
  RELATION_CONFIG,
  GOAL_CONFIG,
  CONSTRAINT_CONFIG,
  COGNITIVE_LEVELS,
  validateRGC,
  findParadigmByRGC,
  extractKeywords,
  matchRelationByKeywords,
  matchGoalsByKeywords,
  matchConstraintByKeywords,
  PARADIGM_CONFIGS,
} from './rgc-types';
import { 
  type MajorTag, 
  inferMajorTag,
  MAJOR_TAGS,
} from './types';
import { getToolSuggestByParadigm } from './task-tool-mapping';

const log = createLogger('DemandAnalyzer');

// ============================================
// 新增：对话意图解析
// ============================================

/**
 * 解析后的用户意图
 */
export interface ParsedIntent {
  /** 场景类型关键词 */
  sceneKeywords: string[];
  
  /** 场景类型（推断） */
  sceneType: string;
  
  /** 学生角色关键词 */
  studentRoleKeywords: string[];
  
  /** 学生角色（推断） */
  studentRole: string;
  
  /** NPC 角色关键词 */
  npcRoleKeywords: string[];
  
  /** NPC 角色列表（推断） */
  npcRoles: string[];
  
  /** 难度关键词 */
  difficultyKeywords: string[];
  
  /** 推断的难度 */
  difficulty: 'easy' | 'medium' | 'hard';
  
  /** 隐含的 RGC（从对话推断） */
  impliedRGC?: {
    rCode?: RelationCode;
    gCodes?: GoalCode[];
    cCode?: ConstraintCode;
  };
  
  /** 解析置信度 */
  confidence: number;
}

// 场景类型识别
const SCENE_TYPES: Record<string, string[]> = {
  '商务谈判': ['谈判', '商务', '销售', '采购', '议价', '合同'],
  '客户服务': ['客服', '售后', '服务', '投诉', '接待'],
  '面试招聘': ['面试', '招聘', '应聘', '考核', '面谈'],
  '医疗问诊': ['医生', '护士', '问诊', '诊断', '治疗', '医疗'],
  '团队协作': ['团队', '协作', '配合', '分工', '协同'],
  '法庭辩论': ['法庭', '辩论', '诉讼', '辩护', '法官', '律师'],
  '教学培训': ['授课', '教学', '培训', '讲解', '演示'],
  '故障处理': ['故障', '维修', '检修', '排查', '修复'],
};

// 学生角色识别
const STUDENT_ROLES: Record<string, string[]> = {
  '销售员': ['销售', '推销', '业务员', '销售员'],
  '客户经理': ['客户经理', '客户代表', '业务经理'],
  '客服专员': ['客服', '客服专员', '客服人员', '服务人员'],
  '售后工程师': ['售后', '维修', '检修'],
  '面试官': ['面试官', '招聘', '考官'],
  '应聘者': ['应聘', '求职者', '候选人'],
  '医生': ['医生', '医师', '主治'],
  '护士': ['护士', '护理'],
  '教师': ['教师', '讲师', '老师'],
  '项目经理': ['项目', '经理', '负责人'],
  '团队成员': ['成员', '同事', '员工'],
};

// NPC 角色识别（与学生角色对应的对手/同伴）
// ⭐ 注意：这里定义的是角色类型/职能，AI 会基于这些创建具体姓名和人物
const NPC_ROLES_BY_STUDENT: Record<string, string[]> = {
  '销售员': ['采购经理', '采购助理'],
  '客户经理': ['客户代表', '合作方负责人'],
  '客服专员': ['客户', '投诉者'],
  '售后工程师': ['客户', '设备使用者'],
  '面试官': ['应聘者', '求职者'],
  '应聘者': ['面试官', 'HR经理'],
  '医生': ['患者', '家属', '护士'],
  '护士': ['患者', '医生', '家属'],
  '教师': ['学生', '学员'],
  '项目经理': ['团队成员', '客户', '领导'],
  '团队成员': ['项目经理', '同事', '领导'],
};

// 场景 → 默认 RGC 映射（考虑学生角色）
const SCENE_RGC_DEFAULTS: Record<string, { r: RelationCode; g: GoalCode[]; c: ConstraintCode }> = {
  '商务谈判': { r: 'R2', g: ['G3', 'G5'], c: 'C2' },
  '客户服务': { r: 'R1', g: ['G1', 'G3'], c: 'C3' },
  '面试招聘': { r: 'R3', g: ['G2'], c: 'C2' },
  '医疗问诊': { r: 'R1', g: ['G4', 'G1'], c: 'C1' },
  '团队协作': { r: 'R1', g: ['G4'], c: 'C1' },
  '法庭辩论': { r: 'R2', g: ['G5', 'G3'], c: 'C2' },
  '教学培训': { r: 'R1', g: ['G3'], c: 'C3' },
  '故障处理': { r: 'R1', g: ['G1'], c: 'C1' },
};

// 学生角色 → 默认 RGC 映射（优先级高于场景）
const ROLE_RGC_DEFAULTS: Record<string, { r: RelationCode; g: GoalCode[]; c: ConstraintCode }> = {
  '销售员': { r: 'R2', g: ['G3', 'G5'], c: 'C3' },
  '客户经理': { r: 'R2', g: ['G3', 'G5'], c: 'C3' },
  '客服专员': { r: 'R1', g: ['G1', 'G3'], c: 'C3' },
  '售后工程师': { r: 'R1', g: ['G1'], c: 'C1' },
  '面试官': { r: 'R3', g: ['G2'], c: 'C2' },
  '应聘者': { r: 'R2', g: ['G3', 'G2'], c: 'C2' },
  '医生': { r: 'R1', g: ['G4', 'G1'], c: 'C1' },
  '护士': { r: 'R1', g: ['G4'], c: 'C1' },
  '教师': { r: 'R1', g: ['G3'], c: 'C3' },
  '项目经理': { r: 'R4', g: ['G4', 'G5'], c: 'C1' },
  '团队成员': { r: 'R1', g: ['G4'], c: 'C1' },
};

// ============================================
// 原有类型扩展
// ============================================

/**
 * 需求解构输入
 */
export interface DemandAnalysisInput {
  /** 用户自然语言需求 */
  userDemand: string;
  
  /** 用户在实训中扮演的角色 */
  userRole: string;
  
  /** 专业标签（可选） */
  majorTag?: string;
  
  /** 布鲁姆认知层次（可选） */
  cognitiveLevel?: string;
  
  /** 解析后的意图（可选，用于传递已解析的意图） */
  parsedIntent?: ParsedIntent;
}

/**
 * 需求解构输出
 */
export interface DemandAnalysisResult {
  /** 解构出的立场关系枚举值 */
  rCode: RelationCode;
  
  /** 解构出的核心目标枚举值列表（1~2个） */
  gCodes: GoalCode[];
  
  /** 解构出的规则约束枚举值 */
  cCode: ConstraintCode;
  
  /** 专业标签 */
  majorTag: MajorTag;
  
  /** 布鲁姆认知层次 */
  cognitiveLevel: CognitiveLevel;
  
  /** 基本事实清单基础框架 */
  factListFrame: Partial<FactList>;
  
  /** 适配的道具组件建议列表 */
  toolSuggest: string[];
  
  /** 解构结果是否合规 */
  isValid: boolean;
  
  /** 不合规时的错误提示 */
  errorMsg?: string;
  
  /** 警告信息 */
  warnings?: string[];
  
  /** 对应的范式ID */
  paradigmId?: number;
  
  /** 解析后的意图（新增） */
  parsedIntent?: ParsedIntent;
  
  /** 学生角色 */
  studentRole: string;
  
  /** NPC 角色列表 */
  npcRoles: string[];
  
  /** RGC 分析依据 */
  rgcReasons: {
    rReason: string;
    gReasons: string[];
    cReason: string;
  };
}

/**
 * 需求 AI 解构服务
 */
export class DemandAnalyzerService {
  
  // ============================================
  // 新增：对话意图解析
  // ============================================
  
  /**
   * 解析用户对话，提取场景、角色等信息
   */
  parseUserIntent(userInput: string): ParsedIntent {
    log.info('[parseUserIntent] 开始解析用户对话:', userInput);
    
    const text = userInput;
    const allWords = text.split(/[，。、！？、\s\n,!?]+/).filter(Boolean);
    
    // 1. 提取场景关键词，识别场景类型
    const sceneKeywords: string[] = [];
    let sceneType = '通用场景';
    let maxSceneMatch = 0;
    
    for (const [type, keywords] of Object.entries(SCENE_TYPES)) {
      const matches = keywords.filter(kw => text.includes(kw));
      if (matches.length > maxSceneMatch) {
        maxSceneMatch = matches.length;
        sceneType = type;
        sceneKeywords.push(...matches);
      }
    }
    
    // 2. 提取学生角色关键词，识别学生角色
    const studentRoleKeywords: string[] = [];
    let studentRole = '学员';
    let maxRoleMatch = 0;
    
    for (const [role, keywords] of Object.entries(STUDENT_ROLES)) {
      const matches = keywords.filter(kw => text.includes(kw));
      if (matches.length > maxRoleMatch) {
        maxRoleMatch = matches.length;
        studentRole = role;
        studentRoleKeywords.push(...matches);
      }
    }
    
    // 3. 根据学生角色推断 NPC 角色
    const npcRoles = NPC_ROLES_BY_STUDENT[studentRole] || ['相关角色'];
    
    // 4. 提取难度关键词
    const difficultyKeywords: string[] = [];
    let difficulty: 'easy' | 'medium' | 'hard' = 'medium';
    
    if (/新手|入门|初级|练习|演练/.test(text)) {
      difficulty = 'easy';
      difficultyKeywords.push('新手', '入门');
    } else if (/高级|资深|专家|考核|实战/.test(text)) {
      difficulty = 'hard';
      difficultyKeywords.push('高级', '考核');
    }
    
    // 5. 从对话中提取隐含的 RGC
    const impliedRGC = this.extractImpliedRGC(text);
    
    // 6. 计算置信度
    let confidence = 0.3;
    if (maxSceneMatch > 0) confidence += 0.2;
    if (maxRoleMatch > 0) confidence += 0.2;
    if (impliedRGC?.rCode || impliedRGC?.gCodes?.length || impliedRGC?.cCode) confidence += 0.3;
    
    const result: ParsedIntent = {
      sceneKeywords: [...new Set(sceneKeywords)],
      sceneType,
      studentRoleKeywords: [...new Set(studentRoleKeywords)],
      studentRole,
      npcRoleKeywords: npcRoles,
      npcRoles,
      difficultyKeywords,
      difficulty,
      impliedRGC,
      confidence: Math.min(confidence, 1),
    };
    
    log.info('[parseUserIntent] 解析结果:', result);
    return result;
  }
  
  /**
   * 从对话中提取隐含的 RGC
   */
  private extractImpliedRGC(text: string): ParsedIntent['impliedRGC'] {
    const implied: ParsedIntent['impliedRGC'] = {};
    
    // R 关键词
    if (/对抗|竞争|辩论|pk|挑战/.test(text)) implied.rCode = 'R2';
    else if (/配合|协作|团队|合作/.test(text)) implied.rCode = 'R1';
    else if (/面试|裁判|评估|考核/.test(text)) implied.rCode = 'R3';
    else if (/多方|阵营|联盟|对抗赛/.test(text)) implied.rCode = 'R4';
    
    // G 关键词
    const gCodes: GoalCode[] = [];
    if (/说服|沟通|谈判/.test(text)) gCodes.push('G3');
    if (/竞争|取胜|赢/.test(text)) gCodes.push('G5');
    if (/解决|修复|处理/.test(text)) gCodes.push('G1');
    if (/判断|决策|分析/.test(text)) gCodes.push('G2');
    if (/协作|配合|分工/.test(text)) gCodes.push('G4');
    if (gCodes.length > 0) implied.gCodes = gCodes;
    
    // C 关键词
    if (/流程|步骤|规范/.test(text)) implied.cCode = 'C1';
    else if (/考核|评分|胜负/.test(text)) implied.cCode = 'C2';
    
    return implied;
  }
  
  // ============================================
  // 原有方法（增强版）
  // ============================================
  
  /**
   * 分析需求（同步版本 - 增强版）
   */
  analyze(input: DemandAnalysisInput): DemandAnalysisResult {
    log.info('[DemandAnalyzer] 开始分析需求:', input);
    
    // 0. 解析意图（新增）
    const parsedIntent = input.parsedIntent || this.parseUserIntent(input.userDemand);
    log.info('[Step 0] 意图解析:', {
      sceneType: parsedIntent.sceneType,
      studentRole: parsedIntent.studentRole,
      npcRoles: parsedIntent.npcRoles,
    });
    
    // ========== Step 1: 关键词提取 ==========
    const keywords = extractKeywords(input.userDemand + ' ' + input.userRole);
    log.info('[Step 1] 提取关键词:', keywords);
    
    // ========== Step 2: 语义匹配 R/G/C（增强：考虑学生角色）==========
    const rCode = this.matchRelation(input, keywords, parsedIntent);
    const gCodes = this.matchGoals(input, keywords, parsedIntent);
    const cCode = this.matchConstraint(input, keywords, parsedIntent);
    log.info('[Step 2] R/G/C 匹配:', { rCode, gCodes, cCode });
    
    // 生成 RGC 分析依据（新增）
    const rgcReasons = {
      rReason: this.generateRReason(rCode, parsedIntent),
      gReasons: this.generateGReasons(gCodes, parsedIntent),
      cReason: this.generateCReason(cCode, parsedIntent),
    };
    
    // ========== Step 3: 组合校验 ==========
    const validation = validateRGC(rCode, gCodes, cCode);
    if (!validation.valid && !validation.adjustedCodes) {
      return {
        rCode,
        gCodes,
        cCode,
        majorTag: '通用',
        cognitiveLevel: '应用',
        factListFrame: {},
        toolSuggest: [],
        isValid: false,
        errorMsg: validation.error || 'R/G/C 组合不合规',
        parsedIntent,
        studentRole: parsedIntent.studentRole,
        npcRoles: parsedIntent.npcRoles,
        rgcReasons,
      };
    }
    
    // 应用调整后的代码
    const adjustedR = validation.adjustedCodes?.rCode || rCode;
    const adjustedG = validation.adjustedCodes?.gCodes || gCodes;
    const adjustedC = validation.adjustedCodes?.cCode || cCode;
    log.info('[Step 3] 组合校验:', { adjustedR, adjustedG, adjustedC, warnings: validation.warnings });
    
    // ========== Step 4: 教学适配 ==========
    const majorTag = this.adaptMajorTag(input, keywords);
    const cognitiveLevel = this.adaptCognitiveLevel(input, adjustedG, majorTag);
    log.info('[Step 4] 教学适配:', { majorTag, cognitiveLevel });
    
    // ========== Step 5: 道具建议 ==========
    const toolSuggestResult = getToolSuggestByParadigm(adjustedR, adjustedG[0], adjustedC, majorTag);
    const toolSuggest: string[] = toolSuggestResult.components || [];
    log.info('[Step 5] 道具建议:', toolSuggest);
    
    // ========== Step 6: 框架生成 ==========
    const factListFrame = this.generateFactListFrame(input, adjustedR, adjustedG, adjustedC, majorTag, parsedIntent);
    log.info('[Step 6] 事实清单框架生成完成');
    
    // 查找对应的范式
    const paradigm = findParadigmByRGC(adjustedR, adjustedG, adjustedC);
    
    return {
      rCode: adjustedR,
      gCodes: adjustedG,
      cCode: adjustedC,
      majorTag,
      cognitiveLevel,
      factListFrame,
      toolSuggest,
      isValid: true,
      warnings: validation.warnings,
      paradigmId: paradigm?.id,
      parsedIntent,
      studentRole: parsedIntent.studentRole,
      npcRoles: parsedIntent.npcRoles,
      rgcReasons,
    };
  }
  
  // ============================================
  // 新增：RGC 理由生成
  // ============================================
  
  private generateRReason(rCode: RelationCode, intent: ParsedIntent): string {
    const reasons: string[] = [];
    
    // 基于场景类型
    if (intent.sceneType !== '通用场景') {
      reasons.push(`场景"${intent.sceneType}"通常采用${RELATION_CONFIG[rCode].name}的互动模式`);
    }
    
    // 基于学生角色
    const roleDefault = ROLE_RGC_DEFAULTS[intent.studentRole];
    if (roleDefault?.r === rCode) {
      reasons.push(`角色"${intent.studentRole}"的默认立场是${RELATION_CONFIG[rCode].name}`);
    }
    
    // 基于隐含信息
    if (intent.impliedRGC?.rCode === rCode) {
      reasons.push('从对话关键词推断');
    }
    
    // 基于 NPC 角色
    if (intent.npcRoles.length > 0) {
      reasons.push(`与 NPC（${intent.npcRoles.join('、')}）的关系`);
    }
    
    return reasons.join('；') || `系统判定为${RELATION_CONFIG[rCode].name}`;
  }
  
  private generateGReasons(gCodes: GoalCode[], intent: ParsedIntent): string[] {
    return gCodes.map(gCode => {
      const goalConfig = GOAL_CONFIG[gCode];
      const reasons: string[] = [];
      
      // 基于场景
      if (intent.sceneType !== '通用场景') {
        reasons.push(`"${intent.sceneType}"场景的核心目标`);
      }
      
      // 基于角色
      const roleDefault = ROLE_RGC_DEFAULTS[intent.studentRole];
      if (roleDefault?.g.includes(gCode)) {
        reasons.push(`角色"${intent.studentRole}"需要培养${goalConfig?.name}`);
      }
      
      // 基于隐含
      if (intent.impliedRGC?.gCodes?.includes(gCode)) {
        reasons.push('从对话意图推断');
      }
      
      return reasons.join('；') || goalConfig?.description || `目标 ${gCode}`;
    });
  }
  
  private generateCReason(cCode: ConstraintCode, intent: ParsedIntent): string {
    const reasons: string[] = [];
    
    // 基于难度
    if (intent.difficulty === 'easy') {
      reasons.push('新手练习场景采用灵活规则');
    } else if (intent.difficulty === 'hard') {
      reasons.push('考核场景需要明确规则评判');
    }
    
    // 基于场景
    if (/流程|操作|手术/.test(intent.sceneType)) {
      reasons.push('需要严格遵循操作规范');
    }
    
    return reasons.join('；') || CONSTRAINT_CONFIG[cCode].description;
  }
  
  // ============================================
  // 增强版匹配方法
  // ============================================
  
  /**
   * 匹配立场关系（增强：考虑学生角色）
   */
  private matchRelation(input: DemandAnalysisInput, keywords: string[], intent: ParsedIntent): RelationCode {
    // 1. 优先从用户角色推断（新增）
    const roleDefault = ROLE_RGC_DEFAULTS[input.userRole] || ROLE_RGC_DEFAULTS[intent.studentRole];
    if (roleDefault) {
      log.info('[matchRelation] 基于角色默认值:', roleDefault.r);
      return roleDefault.r;
    }
    
    // 2. 优先从对话关键词匹配
    const sceneTypeKeywords: Record<string, RelationCode> = {
      '手术': 'R1', '协同': 'R1', '配合': 'R1', '协作': 'R1', '团队': 'R1',
      '对抗': 'R2', '辩论': 'R2', '竞标': 'R2', '竞争': 'R2',
      '面试': 'R3', '考核': 'R3', '裁判': 'R3', '评估': 'R3', '诊断': 'R3',
      '阵营': 'R4', '多方': 'R4', '联盟': 'R4',
    };
    
    for (const [keyword, rCode] of Object.entries(sceneTypeKeywords)) {
      if (input.userDemand.includes(keyword) || input.userRole.includes(keyword)) {
        return rCode;
      }
    }
    
    // 3. 使用关键词匹配
    const matched = matchRelationByKeywords(keywords);
    if (matched) return matched;
    
    // 4. 默认返回 R1（协同）
    return 'R1';
  }
  
  /**
   * 匹配核心目标（增强：考虑学生角色）
   */
  private matchGoals(input: DemandAnalysisInput, keywords: string[], intent: ParsedIntent): GoalCode[] {
    // 1. 优先从用户角色推断（新增）
    const roleDefault = ROLE_RGC_DEFAULTS[input.userRole] || ROLE_RGC_DEFAULTS[intent.studentRole];
    if (roleDefault?.g) {
      log.info('[matchGoals] 基于角色默认值:', roleDefault.g);
      return roleDefault.g as GoalCode[];
    }
    
    // 2. 优先使用场景默认值（新增）
    const sceneDefault = SCENE_RGC_DEFAULTS[intent.sceneType];
    if (sceneDefault?.g) {
      log.info('[matchGoals] 基于场景默认值:', sceneDefault.g);
      return sceneDefault.g as GoalCode[];
    }
    
    // 3. 优先使用场景类型关键词
    const sceneGoalKeywords: Record<string, GoalCode[]> = {
      '解决': ['G1'], '修复': ['G1'], '答疑': ['G1'],
      '判断': ['G2'], '评估': ['G2'], '诊断': ['G2'], '决策': ['G2'],
      '谈判': ['G3', 'G5'], '说服': ['G3'], '授课': ['G3'], '沟通': ['G3'],
      '协作': ['G4'], '执行': ['G4'], '施工': ['G4'], '完成': ['G4'],
      '竞争': ['G5'], '取胜': ['G5'], '争夺': ['G5'], '竞标': ['G2', 'G5'],
    };
    
    for (const [keyword, gCodes] of Object.entries(sceneGoalKeywords)) {
      if (input.userDemand.includes(keyword) || input.userRole.includes(keyword)) {
        return gCodes as GoalCode[];
      }
    }
    
    // 4. 使用关键词匹配
    const matched = matchGoalsByKeywords(keywords);
    if (matched.length > 0) return matched;
    
    // 5. 默认返回 G1（解决问题）
    return ['G1'];
  }
  
  /**
   * 匹配规则约束（增强：考虑学生角色）
   */
  private matchConstraint(input: DemandAnalysisInput, keywords: string[], intent: ParsedIntent): ConstraintCode {
    // 1. 优先从用户角色推断（新增）
    const roleDefault = ROLE_RGC_DEFAULTS[input.userRole] || ROLE_RGC_DEFAULTS[intent.studentRole];
    if (roleDefault?.c) {
      log.info('[matchConstraint] 基于角色默认值:', roleDefault.c);
      return roleDefault.c;
    }
    
    // 2. 优先使用场景默认值（新增）
    const sceneDefault = SCENE_RGC_DEFAULTS[intent.sceneType];
    if (sceneDefault?.c) {
      log.info('[matchConstraint] 基于场景默认值:', sceneDefault.c);
      return sceneDefault.c;
    }
    
    // 3. 优先使用场景类型关键词
    const sceneConstraintKeywords: Record<string, ConstraintCode> = {
      '流程': 'C1', '步骤': 'C1', '规范': 'C1', '操作': 'C1',
      '规则': 'C2', '评分': 'C2', '胜负': 'C2', '考核': 'C2',
    };
    
    for (const [keyword, cCode] of Object.entries(sceneConstraintKeywords)) {
      if (input.userDemand.includes(keyword) || input.userRole.includes(keyword)) {
        return cCode;
      }
    }
    
    // 4. 使用关键词匹配
    const matched = matchConstraintByKeywords(keywords);
    if (matched) return matched;
    
    // 5. 默认返回 C3（弱约束）
    return 'C3';
  }
  
  /**
   * 适配专业标签
   */
  private adaptMajorTag(input: DemandAnalysisInput, keywords: string[]): MajorTag {
    // 1. 优先使用用户指定的标签
    if (input.majorTag && MAJOR_TAGS.includes(input.majorTag as MajorTag)) {
      return input.majorTag as MajorTag;
    }
    
    // 2. 从解析的意图中获取
    if (input.parsedIntent?.difficulty) {
      // 从意图中推断专业标签（如果有的话）
    }
    
    // 3. 从用户角色中推断
    const allText = [input.userDemand, input.userRole, ...keywords].join(' ');
    const inferred = inferMajorTag([...new Set(allText.split(/[，。、！？\s]+/))]);
    if (inferred !== '通用') return inferred;
    
    // 4. 从关键词中推断
    return inferMajorTag(keywords);
  }
  
  /**
   * 适配布鲁姆认知层次
   */
  private adaptCognitiveLevel(
    input: DemandAnalysisInput, 
    gCodes: GoalCode[],
    majorTag: MajorTag
  ): CognitiveLevel {
    // 1. 优先使用用户指定的层次
    if (input.cognitiveLevel && COGNITIVE_LEVELS.includes(input.cognitiveLevel as CognitiveLevel)) {
      return input.cognitiveLevel as CognitiveLevel;
    }
    
    // 2. 从解析的意图中获取难度
    if (input.parsedIntent?.difficulty) {
      const difficultyMap: Record<string, CognitiveLevel> = {
        'easy': '记忆',
        'medium': '应用',
        'hard': '分析',
      };
      return difficultyMap[input.parsedIntent.difficulty] || '应用';
    }
    
    // 3. 根据目标自动匹配
    const primaryGoal = gCodes[0];
    const goalConfig = GOAL_CONFIG[primaryGoal];
    if (goalConfig?.cognitiveLevel) {
      return goalConfig.cognitiveLevel;
    }
    
    // 4. 根据专业标签和场景调整
    if (majorTag === '医学') {
      return '应用'; // 医学实训偏应用
    } else if (majorTag === '法学') {
      return '分析'; // 法律实训偏分析
    }
    
    // 5. 默认返回应用层次
    return '应用';
  }
  
  /**
   * 生成基本事实清单框架（增强：包含学生角色和 NPC 角色信息）
   */
  private generateFactListFrame(
    input: DemandAnalysisInput,
    rCode: RelationCode,
    gCodes: GoalCode[],
    cCode: ConstraintCode,
    majorTag: MajorTag,
    parsedIntent?: ParsedIntent
  ): Partial<FactList> {
    const relationConfig = RELATION_CONFIG[rCode];
    const goalNames = gCodes.map(g => GOAL_CONFIG[g]?.name || g).join('、');
    const constraintConfig = CONSTRAINT_CONFIG[cCode];
    
    // 获取学生角色和 NPC 角色（新增）
    const studentRole = parsedIntent?.studentRole || input.userRole;
    const npcRoles = parsedIntent?.npcRoles || [];
    
    // 构建角色事实列表
    const roleFacts: FactList['roleFacts'] = [
      {
        characterId: 'student',
        characterName: studentRole,
        roleName: studentRole,
        position: rCode,
        coreDemand: `完成${goalNames}目标`,
        knownInfo: [],
        unknownInfo: [],
        selfInterest: '提升专业能力和实训成绩',
      },
      // 添加 NPC 角色
      ...npcRoles.map((npcRole, index) => ({
        characterId: `npc-${index + 1}`,
        characterName: npcRole,
        roleName: npcRole,
        position: this.getNPCPosition(npcRole, rCode),
        coreDemand: this.getNPCCoreDemand(npcRole, gCodes),
        knownInfo: [],
        unknownInfo: [],
        selfInterest: this.getNPCSelfInterest(npcRole),
      })),
    ];
    
    return {
      sceneBase: {
        background: `这是一个${relationConfig.name}场景，目标为${goalNames}，规则为${constraintConfig.name}`,
        time: new Date().toLocaleString('zh-CN'),
        location: '待补充',
        purpose: input.userDemand,
        sceneType: `${rCode}+${gCodes.join('')}+${cCode}`,
        coreEvent: `用户扮演${studentRole}参与实训，NPC角色包括${npcRoles.join('、')}`,
      },
      roleFacts,
      interactionBoundary: {
        forbiddenContent: [
          '禁止提及实训、AI、系统、训练、模拟、角色扮演等词语',
          '禁止跳出角色设定',
          '禁止透露自己是AI或虚拟角色',
        ],
        bottomLines: [
          '专业问题必须基于事实清单回答',
          '不得偏离场景核心目的',
        ],
        interactionRules: [
          '所有角色只能知晓自身专属事实和场景基础事实',
          '不得透露其他角色的专属信息',
          // 基于 RGC 的对话规则（新增）
          ...this.getRGCDialogueRules(rCode, gCodes),
        ],
        extendBoundary: `可基于${majorTag}专业知识进行合理延展，禁止偏离核心事实`,
      },
      coreInfo: {
        professionalKnowledge: [],
        keyData: {},
      },
      extendRules: {
        extendRange: '专业知识点的合理推导、场景细节的补充完善',
        extendBasis: `基于${majorTag}专业教材、行业规范`,
        checkStandard: '贴合核心事实、符合专业规范',
      },
    };
  }
  
  /**
   * 获取 NPC 的立场位置（新增）
   */
  private getNPCPosition(npcRole: string, rCode: RelationCode): RelationCode {
    // 根据场景的 RGC 确定 NPC 的立场
    switch (rCode) {
      case 'R1': // 协同关系，NPC 立场一致
        return 'R1';
      case 'R2': // 对抗关系，NPC 立场对立
        return 'R2';
      case 'R3': // 评估关系，NPC 立场中立
        return 'R3';
      case 'R4': // 多方关系，NPC 根据角色定
      default:
        return 'R4';
    }
  }
  
  /**
   * 获取 NPC 的核心需求（新增）
   */
  private getNPCCoreDemand(npcRole: string, gCodes: GoalCode[]): string {
    const goalNames = gCodes.map(g => GOAL_CONFIG[g]?.name || g).join('、');
    
    // 根据角色类型返回不同的需求
    if (/客户|患者|应聘者|对方/.test(npcRole)) {
      return '获得满意的服务或答复';
    } else if (/面试官|评估|裁判|领导/.test(npcRole)) {
      return '做出准确评估或决策';
    } else if (/团队|同事|合作/.test(npcRole)) {
      return `协作完成${goalNames}`;
    }
    
    return '推进实训场景进行';
  }
  
  /**
   * 获取 NPC 的自身利益（新增）
   */
  private getNPCSelfInterest(npcRole: string): string {
    if (/客户|患者|应聘者/.test(npcRole)) {
      return '获得专业服务或机会';
    } else if (/面试官|评估|裁判/.test(npcRole)) {
      return '选拔合适人才';
    } else if (/销售|经理|代表/.test(npcRole)) {
      return '达成交易或目标';
    }
    
    return '保证场景顺利进行';
  }
  
  /**
   * 获取基于 RGC 的对话规则（新增）
   */
  private getRGCDialogueRules(rCode: RelationCode, gCodes: GoalCode[]): string[] {
    const rules: string[] = [];
    
    // R2 对抗场景规则
    if (rCode === 'R2') {
      rules.push('NPC 可以质疑、反驳学生的方案或观点');
      rules.push('NPC 应主动施压，增加对抗强度');
    }
    
    // R3 评估场景规则
    if (rCode === 'R3') {
      rules.push('NPC 应提出考察性问题，测试学生能力');
      rules.push('NPC 需要收集足够信息后才能做出评价');
    }
    
    // G3 说服场景规则
    if (gCodes.includes('G3')) {
      rules.push('NPC 初始立场可能与学生不一致');
      rules.push('学生需要通过沟通改变 NPC 的认知或行为');
    }
    
    // G5 竞争场景规则
    if (gCodes.includes('G5')) {
      rules.push('存在胜负评判标准');
      rules.push('NPC 应尽可能争取优势');
    }
    
    return rules;
  }
}

/**
 * 内涵生成器（v2.0 新增）
 * 
 * 负责生成实训开场介绍的完整内涵数据：
 * 1. 场景设定：时间、地点、事件、氛围
 * 2. 学生角色：身份、职责、背景故事
 * 3. NPC角色：姓名、角色、诉求、情绪
 * 4. 任务动机：业务背景、个人影响、长远价值
 * 5. 学习目标：核心能力、评估标准、知识要点
 * 6. 任务分解：分阶段任务
 */
import type { ScenarioIntroduction, TrainingTask } from './types';

/**
 * 场景类型 → 氛围配置映射
 */
const ATMOSPHERE_CONFIG: Record<string, { visual: string; emotional: string }> = {
  '商务谈判': { visual: '高档会议室，落地窗外是城市天际线', emotional: '紧张而专业，双方都在博弈' },
  '客户服务': { visual: '客服大厅，电话铃声此起彼伏', emotional: '忙碌但有序，需要快速响应' },
  '面试招聘': { visual: '简洁的面试室，一张桌子两把椅子', emotional: '略带紧张，需要展现最佳状态' },
  '医疗问诊': { visual: '明亮的诊室，墙上挂着人体解剖图', emotional: '需要冷静专业，同时给予患者信心' },
  '团队协作': { visual: '开放式办公区，白板上写满了任务', emotional: '需要积极沟通，协调各方资源' },
  '法庭辩论': { visual: '庄严的法庭，原告被告分坐两侧', emotional: '严肃紧张，需要严谨的逻辑' },
  '教学培训': { visual: '多媒体教室，投影仪正在播放课件', emotional: '轻松活跃，鼓励互动提问' },
  '故障处理': { visual: '设备间，各种仪表盘指示灯闪烁', emotional: '紧张专注，需要快速定位问题' },
};

/**
 * 角色类型 → 默认情绪映射
 */
const ROLE_EMOTION_MAP: Record<string, string> = {
  '客户': '焦急、期待',
  '患者': '不安、担忧',
  '面试官': '审视、期待',
  '应聘者': '紧张、希望',
  '经理': '严肃、考核',
  '主管': '严格、观察',
  '同事': '友好、协作',
  '领导': '威严、评判',
};

/**
 * 内涵生成器类
 */

// ============================================
// 便捷导出
// ============================================

/** 需求分析服务实例 */
export const demandAnalyzer = new DemandAnalyzerService();

/**
 * 分析需求的便捷函数
 */
export function analyzeDemand(input: DemandAnalysisInput): DemandAnalysisResult {
  return demandAnalyzer.analyze(input);
}

export class ContextGenerator {
  
  /**
   * 生成完整的开场介绍数据
   */
  generateIntroduction(demandResult: DemandAnalysisResult): ScenarioIntroduction {
    const { parsedIntent, rCode, gCodes, cCode, majorTag, studentRole, npcRoles } = demandResult;
    
    // 生成场景设定
    const sceneContext = this.generateSceneContext(demandResult);
    
    // 生成学生角色
    const studentProfile = this.generateStudentProfile(demandResult);
    
    // 生成NPC角色
    const npcProfiles = this.generateNPCProfiles(demandResult);
    
    // 生成任务动机
    const taskMotivation = this.generateTaskMotivation(demandResult);
    
    // 生成学习目标
    const learningObjectives = this.generateLearningObjectives(demandResult);
    
    // 生成任务分解
    const taskBreakdown = this.generateTaskBreakdown(demandResult);
    
    // 生成引导配置
    const guidance = this.generateGuidanceConfig(demandResult);
    
    // 组合开场文本（兼容旧版）
    const text = this.buildIntroductionText({
      sceneContext,
      studentProfile,
      npcProfiles,
      taskMotivation,
      learningObjectives,
    });
    
    return {
      played: false,
      text,
      sceneContext,
      studentProfile,
      npcProfiles,
      taskMotivation,
      learningObjectives,
      taskBreakdown,
      guidance,
    };
  }
  
  /**
   * 生成场景设定
   */
  private generateSceneContext(demandResult: DemandAnalysisResult) {
    const { rCode, gCodes, studentRole, parsedIntent } = demandResult;
    
    // 获取氛围配置
    const sceneType = parsedIntent?.sceneType || '通用场景';
    const atmosphere = ATMOSPHERE_CONFIG[sceneType] || {
      visual: '实训场景布置',
      emotional: '专注投入，认真练习'
    };
    
    // 生成时间
    const timeLabel = this.generateTimeLabel(demandResult);
    
    // 生成地点
    const locationLabel = this.generateLocationLabel(demandResult);
    
    // 生成事件
    const event = this.generateEvent(demandResult);
    
    return {
      time: {
        label: timeLabel,
        description: `这是${studentRole}经常遇到的场景时段`,
      },
      location: {
        label: locationLabel,
        description: atmosphere.visual,
      },
      event,
      atmosphere: {
        visual: atmosphere.visual,
        emotional: atmosphere.emotional,
      },
    };
  }
  
  /**
   * 生成时间标签
   */
  private generateTimeLabel(demandResult: DemandAnalysisResult): string {
    const { rCode, gCodes, parsedIntent } = demandResult;
    
    // 根据场景类型生成时间
    const timeMap: Record<string, string> = {
      '商务谈判': '工作日下午3点',
      '客户服务': '周一上午10点',
      '面试招聘': '周三下午2点',
      '医疗问诊': '周四上午9点',
      '团队协作': '周一早上9点半',
      '法庭辩论': '周五上午10点',
      '教学培训': '周二下午2点',
      '故障处理': '紧急随时',
    };
    
    const sceneType = parsedIntent?.sceneType || '通用场景';
    return timeMap[sceneType] || '普通工作日';
  }
  
  /**
   * 生成地点标签
   */
  private generateLocationLabel(demandResult: DemandAnalysisResult): string {
    const { rCode, gCodes, studentRole, majorTag, parsedIntent } = demandResult;
    
    // 根据学生角色生成地点
    if (/客服|销售/.test(studentRole)) {
      return 'XX公司客户服务中心';
    } else if (/医生|护士|医疗/.test(studentRole)) {
      return '市中心医院门诊部';
    } else if (/教师|讲师|培训/.test(studentRole)) {
      return 'XX培训中心教室';
    } else if (/面试官|招聘/.test(studentRole)) {
      return 'XX公司会议室';
    } else if (/工程师|技术|运维/.test(studentRole)) {
      return 'XX公司技术部';
    } else if (/经理|管理|项目/.test(studentRole)) {
      return 'XX公司办公室';
    }
    
    return `${majorTag}实训基地`;
  }
  
  /**
   * 生成事件
   */
  private generateEvent(demandResult: DemandAnalysisResult) {
    const { parsedIntent, studentRole, npcRoles } = demandResult;
    const npcName = npcRoles[0] || '相关人员';
    
    // 根据场景类型生成事件
    const eventTemplates: Record<string, { trigger: string; summary: string; background: string }> = {
      '商务谈判': {
        trigger: '对方代表到达会议室',
        summary: `${npcName}前来商谈合作事宜`,
        background: `双方已经过初步沟通，今天是正式谈判环节`,
      },
      '客户服务': {
        trigger: '电话响了',
        summary: `${npcName}打来投诉电话，声音有些焦急`,
        background: `${npcName}上周购买了服务，遇到了一些问题`,
      },
      '面试招聘': {
        trigger: '门被敲响',
        summary: `${npcName}走进面试室，准备开始面试`,
        background: `${npcName}是今天的第一位候选人，已经等待了10分钟`,
      },
      '医疗问诊': {
        trigger: '护士推门进来',
        summary: `下一位患者${npcName}被引导进入诊室`,
        background: `${npcName}因为身体不适前来就诊，表情有些痛苦`,
      },
    };
    
    const sceneType = parsedIntent?.sceneType || '通用场景';
    const template = eventTemplates[sceneType] || {
      trigger: '有人出现了',
      summary: `${npcName}出现在你面前`,
      background: `你们需要完成一次${sceneType}任务`,
    };
    
    // 判断紧迫性
    let urgency: 'low' | 'medium' | 'high' = 'medium';
    if (/紧急|故障|投诉|急救/.test(sceneType)) {
      urgency = 'high';
    } else if (/培训|面试|招聘/.test(sceneType)) {
      urgency = 'low';
    }
    
    return {
      ...template,
      urgency,
    };
  }
  
  /**
   * 生成学生角色
   */
  private generateStudentProfile(demandResult: DemandAnalysisResult): ScenarioIntroduction['studentProfile'] {
    const { studentRole, majorTag, parsedIntent, rCode, gCodes } = demandResult;
    
    // 根据角色生成身份
    const identityMap: Record<string, { title: string; level: string; description: string }> = {
      '销售员': { title: '销售代表', level: '正式员工', description: '你已经在这个岗位工作半年了，今天要独立完成一次重要谈判' },
      '客户经理': { title: '客户经理', level: '资深员工', description: '你负责维护公司重要客户，今天要处理一个棘手的问题' },
      '客服专员': { title: '客服专员', level: '新员工', description: '你刚完成培训，这是第一次独立接听客户电话' },
      '售后工程师': { title: '售后工程师', level: '技术员工', description: '你负责处理客户的技术问题，今天接到一个紧急工单' },
      '面试官': { title: '面试官', level: '部门主管', description: '你今天要面试3位候选人，这是第一位' },
      '应聘者': { title: '求职者', level: '应聘者', description: '你投递了这家公司的岗位，今天来参加面试' },
      '医生': { title: '主治医生', level: '执业医师', description: '你在门诊坐诊，这是今天的第5位患者' },
      '护士': { title: '护士', level: '注册护士', description: '你在病房值班，需要配合医生处理患者问题' },
      '教师': { title: '培训师', level: '内部讲师', description: '你今天要给新员工进行一次业务培训' },
      '项目经理': { title: '项目经理', level: '中层管理', description: '你负责的项目遇到了一些困难，需要协调各方解决' },
    };
    
    const defaultIdentity = {
      title: studentRole,
      level: '实训学员',
      description: '你正在参与一次专业实训任务',
    };
    
    const identity = identityMap[studentRole] || defaultIdentity;
    
    // 根据角色生成职责
    const responsibilityTemplates: Record<string, string[]> = {
      '销售员': ['完成销售目标', '维护客户关系', '处理商务谈判'],
      '客服专员': ['接听客户电话', '记录客户问题', '提供解决方案'],
      '医生': ['问诊诊断', '开立医嘱', '病历记录'],
      '面试官': ['考察候选人', '评估能力', '做出录用建议'],
    };
    
    const responsibilities = responsibilityTemplates[studentRole] || [
      '完成实训任务',
      '展现专业能力',
      '学习沟通技巧',
    ];
    
    // 生成背景故事
    const backstory = this.generateBackstory(demandResult);
    
    // 生成个人目标
    const personalGoals = this.generatePersonalGoals(demandResult);
    
    return {
      identity,
      responsibilities,
      backstory,
      personalGoals,
    };
  }
  
  /**
   * 生成背景故事
   */
  private generateBackstory(demandResult: DemandAnalysisResult): string {
    const { studentRole, parsedIntent } = demandResult;
    
    const backstoryTemplates: Record<string, string> = {
      '销售员': '你刚刚完成了一笔大订单，今天这位客户是公司重点目标，必须拿下。',
      '客服专员': '这是你培训结束后的第一个月，今天是你第一次独立处理投诉电话。',
      '医生': '你已经接诊了4位患者，这是第5位，症状看起来有些复杂。',
      '面试官': '公司最近在扩张，今天的候选人是你亲自筛选出来的，不能看走眼。',
    };
    
    const sceneType = parsedIntent?.sceneType || '通用场景';
    return backstoryTemplates[sceneType] || `你作为${studentRole}，需要展现你的专业能力。`;
  }
  
  /**
   * 生成个人目标
   */
  private generatePersonalGoals(demandResult: DemandAnalysisResult): string[] {
    const { rCode, gCodes, majorTag } = demandResult;
    
    const goals: string[] = [];
    
    // 基于目标代码添加目标
    if (gCodes.includes('G3')) {
      goals.push('通过沟通达成共识');
    }
    if (gCodes.includes('G5')) {
      goals.push('在竞争中取得优势');
    }
    if (gCodes.includes('G1')) {
      goals.push('高效解决问题');
    }
    if (gCodes.includes('G2')) {
      goals.push('做出准确判断');
    }
    
    // 添加通用目标
    goals.push(`提升${majorTag}专业能力`);
    goals.push('积累实战经验');
    
    return goals;
  }
  
  /**
   * 生成NPC角色列表
   */
  private generateNPCProfiles(demandResult: DemandAnalysisResult): ScenarioIntroduction['npcProfiles'] {
    const { npcRoles, parsedIntent, rCode } = demandResult;
    
    return npcRoles.map((role: string, index: number) => {
      // 根据角色类型生成默认情绪
      const emotion = ROLE_EMOTION_MAP[role] || '平静、配合';
      
      // 生成诉求
      const demand = this.generateNPCDemand(role, demandResult);
      
      // 生成底限
      const bottomLine = this.generateNPCBottomLine(role, demandResult);
      
      // 生成第一印象
      const firstImpression = this.generateNPCFirstImpression(role, demandResult);
      
      return {
        name: `${role}${index + 1}`,
        role,
        emotion,
        demand,
        bottomLine,
        firstImpression,
        personality: this.generateNPCPersonality(role),
      };
    });
  }
  
  /**
   * 生成NPC诉求
   */
  private generateNPCDemand(npcRole: string, demandResult: DemandAnalysisResult): string {
    const { rCode, gCodes } = demandResult;
    
    if (/客户|患者|顾客/.test(npcRole)) {
      return '尽快解决问题，获得满意的服务';
    } else if (/面试官|评估|考官/.test(npcRole)) {
      return '选拔出最合适的人才';
    } else if (/应聘者|候选人/.test(npcRole)) {
      return '展现自己的优势，获得录用机会';
    } else if (/经理|主管|领导/.test(npcRole)) {
      return '完成团队目标，维护公司利益';
    } else if (/同事|团队/.test(npcRole)) {
      return '协作完成共同任务';
    }
    
    return '配合完成实训任务';
  }
  
  /**
   * 生成NPC底限
   */
  private generateNPCBottomLine(npcRole: string, demandResult: DemandAnalysisResult): string {
    const { rCode } = demandResult;
    
    if (/客户|患者/.test(npcRole)) {
      return '至少要得到一个明确的解决方案';
    } else if (/面试官/.test(npcRole)) {
      return '候选人必须达到基本要求';
    } else if (/应聘者/.test(npcRole)) {
      return '希望至少有二面机会';
    } else if (/经理|领导/.test(npcRole)) {
      return '不能影响团队整体业绩';
    }
    
    return '必须完成任务';
  }
  
  /**
   * 生成NPC第一印象
   */
  private generateNPCFirstImpression(npcRole: string, demandResult: DemandAnalysisResult): string {
    const { parsedIntent } = demandResult;
    
    if (/客户|患者/.test(npcRole)) {
      return '看起来有些焦急，但还保持礼貌';
    } else if (/面试官/.test(npcRole)) {
      return '表情严肃，正在审视你';
    } else if (/应聘者/.test(npcRole)) {
      return '有些紧张，但眼神中充满期待';
    }
    
    return '态度正常，配合度一般';
  }
  
  /**
   * 生成NPC性格
   */
  private generateNPCPersonality(npcRole: string): string {
    if (/客户|患者/.test(npcRole)) {
      return '可能有些急躁，但对事不对人';
    } else if (/面试官/.test(npcRole)) {
      return '专业严谨，注重细节';
    } else if (/应聘者/.test(npcRole)) {
      return '紧张但努力表现自信';
    }
    
    return '性格正常';
  }
  
  /**
   * 生成任务动机
   */
  private generateTaskMotivation(demandResult: DemandAnalysisResult): ScenarioIntroduction['taskMotivation'] {
    const { rCode, gCodes, majorTag, studentRole } = demandResult;
    
    // 业务背景
    const businessContext = this.generateBusinessContext(demandResult);
    
    // 个人影响
    const personalImpact = this.generatePersonalImpact(demandResult);
    
    // 长远价值
    const longTermValue = this.generateLongTermValue(demandResult);
    
    return {
      businessContext,
      personalImpact,
      longTermValue,
    };
  }
  
  /**
   * 生成业务背景
   */
  private generateBusinessContext(demandResult: DemandAnalysisResult): ScenarioIntroduction['taskMotivation']['businessContext'] {
    const { studentRole, majorTag, rCode, gCodes } = demandResult;
    
    // 根据场景类型生成业务背景
    const businessContextMap: Record<string, { title: string; description: string; data?: any }> = {
      '销售员': {
        title: '客户满意度直接影响业绩',
        description: '每位客户的体验都会影响公司的口碑和长期发展',
        data: { satisfactionRate: '98%', revenueImpact: '客户复购率下降10%' },
      },
      '客服专员': {
        title: '客服质量决定品牌形象',
        description: '一个投诉处理不好，可能损失一个客户甚至影响一片',
        data: { satisfactionRate: '95%', revenueImpact: '差评导致搜索排名下降' },
      },
      '医生': {
        title: '诊疗质量关乎患者健康',
        description: '每一次诊断都需要严谨认真，误诊可能造成严重后果',
        data: { satisfactionRate: '99%', revenueImpact: '医疗事故零容忍' },
      },
      '面试官': {
        title: '选错人的代价很高',
        description: '招错一个人不仅浪费招聘成本，还可能影响整个团队',
        data: { satisfactionRate: '85%', revenueImpact: '试用期离职率需控制在20%以内' },
      },
    };
    
    const defaultContext = {
      title: '专业能力决定服务质量',
      description: '你的表现不仅关系到个人评价，也影响整体业务指标',
    };
    
    const sceneType = businessContextMap[studentRole];
    return sceneType || defaultContext;
  }
  
  /**
   * 生成个人影响
   */
  private generatePersonalImpact(demandResult: DemandAnalysisResult): ScenarioIntroduction['taskMotivation']['personalImpact'] {
    const { rCode, gCodes } = demandResult;
    
    const positive: string[] = [];
    const negative: string[] = [];
    
    // 基于目标添加影响
    if (gCodes.includes('G3')) {
      positive.push('获得对方认可');
      positive.push('建立信任关系');
    }
    if (gCodes.includes('G5')) {
      positive.push('在竞争中胜出');
      positive.push('获得业绩奖励');
    }
    if (gCodes.includes('G1')) {
      positive.push('提升问题解决能力');
      positive.push('获得好评评价');
    }
    
    // 通用影响
    positive.push('积累实战经验');
    positive.push('提升专业自信');
    
    negative.push('可能影响绩效考核');
    negative.push('给上级留下不好印象');
    
    return { positive, negative };
  }
  
  /**
   * 生成长远价值
   */
  private generateLongTermValue(demandResult: DemandAnalysisResult): string[] {
    const { studentRole, majorTag } = demandResult;
    
    return [
      `掌握${majorTag}领域的核心技能`,
      '提升沟通协调能力',
      '学会处理复杂问题的方法',
      '建立职业素养意识',
    ];
  }
  
  /**
   * 生成学习目标
   */
  private generateLearningObjectives(demandResult: DemandAnalysisResult): ScenarioIntroduction['learningObjectives'] {
    const { rCode, gCodes, majorTag, parsedIntent } = demandResult;
    
    // 生成核心能力
    const coreSkills = this.generateCoreSkills(demandResult);
    
    // 生成评估标准
    const successCriteria = this.generateSuccessCriteria(demandResult);
    
    // 生成知识要点
    const knowledgePoints = this.generateKnowledgePoints(demandResult);
    
    return {
      coreSkills,
      successCriteria,
      knowledgePoints,
    };
  }
  
  /**
   * 生成核心能力
   */
  private generateCoreSkills(demandResult: DemandAnalysisResult): ScenarioIntroduction['learningObjectives']['coreSkills'] {
    const { studentRole, rCode, gCodes } = demandResult;
    
    const skills: ScenarioIntroduction['learningObjectives']['coreSkills'] = [];
    
    // 沟通能力（通用）
    skills.push({
      skill: '沟通表达能力',
      level: 'application',
      realWorldApplication: '任何岗位都需要与他人有效沟通',
    });
    
    // 基于角色添加专业能力
    if (/客服|销售|服务/.test(studentRole)) {
      skills.push({
        skill: '客户服务意识',
        level: 'application',
        realWorldApplication: '客服、销售、运营等直接服务客户的岗位',
      });
      skills.push({
        skill: '情绪管理能力',
        level: 'application',
        realWorldApplication: '处理投诉和冲突时保持专业',
      });
    }
    
    if (/医生|护士|医疗/.test(studentRole)) {
      skills.push({
        skill: '临床诊断思维',
        level: 'application',
        realWorldApplication: '门诊、住院等医疗场景',
      });
      skills.push({
        skill: '医患沟通技巧',
        level: 'application',
        realWorldApplication: '问诊、知情同意、健康教育',
      });
    }
    
    if (/面试官|招聘/.test(studentRole)) {
      skills.push({
        skill: '人才评估能力',
        level: 'application',
        realWorldApplication: '招聘面试、晋升评估',
      });
      skills.push({
        skill: '结构化面试技巧',
        level: 'application',
        realWorldApplication: '行为面试、情景面试',
      });
    }
    
    return skills;
  }
  
  /**
   * 生成评估标准
   */
  private generateSuccessCriteria(demandResult: DemandAnalysisResult): ScenarioIntroduction['learningObjectives']['successCriteria'] {
    const { rCode, gCodes } = demandResult;
    
    return {
      quantitative: [
        '3分钟内建立基本信任',
        '5分钟内明确核心问题',
        '10分钟内给出解决方案',
      ],
      qualitative: [
        '表达清晰有逻辑',
        '态度专业有耐心',
        '方案合理可执行',
      ],
    };
  }
  
  /**
   * 生成知识要点
   */
  private generateKnowledgePoints(demandResult: DemandAnalysisResult): string[] {
    const { studentRole, majorTag, rCode, gCodes } = demandResult;
    
    // 通用知识要点
    const points: string[] = [];
    
    // 沟通知识
    if (gCodes.includes('G3')) {
      points.push('倾听-确认-共情-方案-跟进 沟通五步法');
      points.push('换位思考，理解对方立场');
    }
    
    // 问题解决知识
    if (gCodes.includes('G1')) {
      points.push('问题分析：明确问题本质和边界');
      points.push('方案制定：评估选项并选择最优解');
    }
    
    // 专业领域知识
    if (/客服/.test(studentRole)) {
      points.push('公司退换货政策');
      points.push('常见问题处理流程');
    }
    if (/医生/.test(studentRole)) {
      points.push('临床问诊规范');
      points.push('常见症状鉴别诊断');
    }
    
    return points;
  }
  
  /**
   * 生成任务分解
   */
  private generateTaskBreakdown(demandResult: DemandAnalysisResult): ScenarioIntroduction['taskBreakdown'] {
    const { rCode, gCodes, studentRole } = demandResult;
    
    const breakdown: ScenarioIntroduction['taskBreakdown'] = [];
    
    // 根据场景类型生成任务分解
    if (/客服|服务/.test(studentRole)) {
      breakdown.push(
        { phase: 1, title: '了解情况', objective: '倾听客户描述，确认问题细节', hints: ['注意记录订单号', '询问破损情况', '确认客户诉求'] },
        { phase: 2, title: '分析原因', objective: '判断问题责任方，制定解决方案', hints: ['查阅公司政策', '评估可行性', '准备多个方案'] },
        { phase: 3, title: '提出方案', objective: '清晰说明方案内容，确认客户接受', hints: ['方案要具体', '注意话术', '确认客户满意度'] },
        { phase: 4, title: '达成共识', objective: '确认问题解决，完成工单记录', hints: ['礼貌告别', '记录总结', '感谢配合'] }
      );
    } else if (/医生/.test(studentRole)) {
      breakdown.push(
        { phase: 1, title: '问诊', objective: '收集病史信息，了解患者主诉', hints: ['询问症状起始', '诱因和缓解因素', '伴随症状'] },
        { phase: 2, title: '查体', objective: '进行必要的体格检查', hints: ['按系统检查', '注意关键体征', '记录阳性体征'] },
        { phase: 3, title: '诊断', objective: '综合分析，给出诊断意见', hints: ['鉴别诊断', '辅助检查', '临床判断'] },
        { phase: 4, title: '处置', objective: '制定治疗方案，进行健康教育', hints: ['用药指导', '注意事项', '复诊安排'] }
      );
    } else if (/面试官/.test(studentRole)) {
      breakdown.push(
        { phase: 1, title: '开场', objective: '建立融洽氛围，介绍面试流程', hints: ['寒暄破冰', '说明时长', '预览问题'] },
        { phase: 2, title: '提问', objective: '考察关键能力，收集评估信息', hints: ['STAR法则', '行为面试', '情境问题'] },
        { phase: 3, title: '追问', objective: '深入了解细节，验证真实性', hints: ['深挖细节', '考察动机', '评估潜力'] },
        { phase: 4, title: '结束', objective: '回答候选人问题，说明后续流程', hints: ['留出提问时间', '说明流程', '礼貌告别'] }
      );
    } else {
      // 通用任务分解
      breakdown.push(
        { phase: 1, title: '准备', objective: '了解背景信息，准备必要资料', hints: ['查看相关材料', '准备问题清单', '梳理关键点'] },
        { phase: 2, title: '互动', objective: '与对方进行有效沟通', hints: ['积极倾听', '适时回应', '记录要点'] },
        { phase: 3, title: '处理', objective: '解决核心问题，达成目标', hints: ['分析问题', '提出方案', '协调资源'] },
        { phase: 4, title: '收尾', objective: '确认问题解决，总结记录', hints: ['确认满意', '总结要点', '后续跟进'] }
      );
    }
    
    return breakdown;
  }
  
  /**
   * 生成引导配置
   */
  private generateGuidanceConfig(demandResult: DemandAnalysisResult): ScenarioIntroduction['guidance'] {
    return {
      showTaskHints: true,
      showKnowledgeCards: true,
      showRealtimeFeedback: true,
      feedbackDelay: 2000,
    };
  }
  
  /**
   * 构建开场文本
   */
  private buildIntroductionText(data: {
    sceneContext: ScenarioIntroduction['sceneContext'];
    studentProfile: ScenarioIntroduction['studentProfile'];
    npcProfiles: ScenarioIntroduction['npcProfiles'];
    taskMotivation: ScenarioIntroduction['taskMotivation'];
    learningObjectives: ScenarioIntroduction['learningObjectives'];
  }): string {
    const { sceneContext, studentProfile, npcProfiles, taskMotivation } = data;
    
    const lines: string[] = [];
    
    // 时间地点
    lines.push(`${sceneContext.time.label}，${sceneContext.location.label}。`);
    
    // 事件
    lines.push(sceneContext.event.trigger + '，' + sceneContext.event.summary + '。');
    
    // 学生角色
    lines.push(`你是${studentProfile.identity.title}，${studentProfile.identity.description}。`);
    
    // NPC
    if (npcProfiles.length > 0) {
      const npc = npcProfiles[0];
      lines.push(`${npc.name}（${npc.role}）${npc.firstImpression}，${npc.emotion}，诉求是${npc.demand}。`);
    }
    
    // 重要性
    lines.push(`这很重要：${taskMotivation.businessContext.title}——${taskMotivation.businessContext.description}。`);
    
    return lines.join('\n');
  }
}

/**
 * 默认导出单例
 */
export const contextGenerator = new ContextGenerator();

/**
 * 便捷函数：生成内涵（同步，硬编码兜底）
 */
export function generateIntroduction(demandResult: DemandAnalysisResult): ScenarioIntroduction {
  return contextGenerator.generateIntroduction(demandResult);
}

// ============================================
// AI 主导需求解构（新增 v3.1）
// ============================================

/**
 * AI 需求解构的输出结构
 * 与 DemandAnalysisResult 兼容，但由 AI 主导生成
 */
export interface AIDemandAnalysisOutput {
  sceneType: string;
  sceneDescription: string;
  studentRole: {
    name: string;
    gender: 'male' | 'female';
    description: string;
    responsibilities: string[];
  };
  npcRoles: Array<{
    name: string;
    roleType: string;
    gender: 'male' | 'female';
    age: number;
    appearance: string;
    clothing: string;
    description: string;
    demand: string;
    bottomLine: string;
    personality: string;
    humanFlaw: string;
    initialEmotion: string;
  }>;
  rgc: {
    rCode: RelationCode;
    gCodes: GoalCode[];
    cCode: ConstraintCode;
    rReason: string;
    gReasons: string[];
    cReason: string;
  };
  majorTag: string;
  cognitiveLevel: string;
  difficulty: 'easy' | 'medium' | 'hard';
  knowledgePoints: string[];
  skillPoints: string[];
  props: string[];
}

/**
 * AI 主导需求解构
 * 
 * 使用 LLM 从用户自然语言需求中提取结构化信息，
 * 替代基于关键词的规则匹配。如果 AI 调用失败则回退到规则引擎版本。
 */
export async function analyzeDemandWithAI(
  input: DemandAnalysisInput,
): Promise<DemandAnalysisResult> {
  // 先用规则引擎生成兜底
  const fallback = demandAnalyzer.analyze(input);
  
  try {
    const { callLLM } = await import('@/lib/ai/llm');
    const { resolveModel } = await import('@/lib/server/resolve-model');
    const { buildPrompt } = await import('./prompts/loader');
    
    const resolved = resolveModel({});
    
    // 使用 Prompt 模板构建提示词
    const prompt = buildPrompt('demand-analysis', {
      requirement: input.userDemand,
      userRole: input.userRole || '学员',
      majorTag: input.majorTag || '通用',
    });
    
    if (!prompt) {
      log.warn('[analyzeDemandWithAI] Prompt 模板加载失败，使用规则引擎兜底');
      return fallback;
    }
    
    const result = await callLLM(
      {
        model: resolved.model,
        system: prompt.system,
        prompt: prompt.user,
        maxOutputTokens: 4096,
      },
      'analyze-demand-ai',
      { retries: 1 },
    );
    
    let text = result.text.trim();
    // 去除代码块标记
    if (text.startsWith('```json')) {
      text = text.slice(7);
    } else if (text.startsWith('```')) {
      text = text.slice(3);
    }
    if (text.endsWith('```')) {
      text = text.slice(0, -3);
    }
    text = text.trim();
    
    const aiData: AIDemandAnalysisOutput = JSON.parse(text);
    
    // 将 AI 输出转换为 DemandAnalysisResult 格式
    return convertAIOutputToResult(aiData, input, fallback);
  } catch (err) {
    log.warn('[analyzeDemandWithAI] AI 分析失败，使用规则引擎兜底', { error: err instanceof Error ? err.message : String(err) });
    return fallback;
  }
}

/**
 * 将 AI 输出转换为 DemandAnalysisResult
 */
function convertAIOutputToResult(
  aiData: AIDemandAnalysisOutput,
  input: DemandAnalysisInput,
  fallback: DemandAnalysisResult,
): DemandAnalysisResult {
  // 验证 RGC 组合
  const validation = validateRGC(aiData.rgc.rCode, aiData.rgc.gCodes, aiData.rgc.cCode);
  const rCode = validation.adjustedCodes?.rCode || aiData.rgc.rCode;
  const gCodes = validation.adjustedCodes?.gCodes || aiData.rgc.gCodes;
  const cCode = validation.adjustedCodes?.cCode || aiData.rgc.cCode;
  
  // 构建意图
  const parsedIntent: ParsedIntent = {
    sceneKeywords: [aiData.sceneType],
    sceneType: aiData.sceneType,
    studentRoleKeywords: [aiData.studentRole.name],
    studentRole: aiData.studentRole.name,
    npcRoleKeywords: aiData.npcRoles.map(n => n.roleType),
    npcRoles: aiData.npcRoles.map(n => n.roleType),
    difficultyKeywords: [aiData.difficulty],
    difficulty: aiData.difficulty,
    impliedRGC: {
      rCode: aiData.rgc.rCode,
      gCodes: aiData.rgc.gCodes,
      cCode: aiData.rgc.cCode,
    },
    confidence: 0.9, // AI 分析置信度较高
  };
  
  // 适配认知层次
  const validCognitiveLevels = ['记忆', '理解', '应用', '分析', '评价', '创造'];
  const cognitiveLevel = validCognitiveLevels.includes(aiData.cognitiveLevel)
    ? aiData.cognitiveLevel as CognitiveLevel
    : fallback.cognitiveLevel;
  
  // 生成道具建议
  const majorTag = MAJOR_TAGS.includes(aiData.majorTag as MajorTag)
    ? aiData.majorTag as MajorTag
    : fallback.majorTag;
  const toolSuggestResult = getToolSuggestByParadigm(rCode, gCodes[0], cCode, majorTag);
  const toolSuggest: string[] = toolSuggestResult.components || [];
  
  // 构建事实清单框架（使用 AI 提供的信息增强）
  const factListFrame: Partial<FactList> = {
    sceneBase: {
      background: aiData.sceneDescription,
      time: new Date().toLocaleString('zh-CN'),
      location: '待补充',
      purpose: input.userDemand,
      sceneType: `${rCode}+${gCodes.join('')}+${cCode}`,
      coreEvent: `用户扮演${aiData.studentRole.name}参与实训，NPC角色包括${aiData.npcRoles.map(n => n.name).join('、')}`,
    },
    roleFacts: [
      {
        characterId: 'student',
        characterName: aiData.studentRole.name,
        roleName: aiData.studentRole.name,
        position: rCode,
        coreDemand: gCodes.map(g => GOAL_CONFIG[g]?.name || g).join('、'),
        knownInfo: aiData.knowledgePoints,
        unknownInfo: [],
        selfInterest: aiData.skillPoints.join('、'),
      },
      ...aiData.npcRoles.map((npc, index) => ({
        characterId: `npc-${index + 1}`,
        characterName: npc.name,
        roleName: npc.roleType,
        position: rCode,
        coreDemand: npc.demand,
        knownInfo: [],
        unknownInfo: npc.bottomLine ? [`底线：${npc.bottomLine}`] : [],
        selfInterest: npc.demand,
      })),
    ],
    interactionBoundary: {
      forbiddenContent: [
        '禁止提及实训、AI、系统、训练、模拟、角色扮演等词语',
        '禁止跳出角色设定',
        '禁止透露自己是AI或虚拟角色',
      ],
      bottomLines: [
        '专业问题必须基于事实清单回答',
        '不得偏离场景核心目的',
      ],
      interactionRules: [
        '所有角色只能知晓自身专属事实和场景基础事实',
        '不得透露其他角色的专属信息',
      ],
      extendBoundary: `可基于${majorTag}专业知识进行合理延展，禁止偏离核心事实`,
    },
    coreInfo: {
      professionalKnowledge: aiData.knowledgePoints,
      keyData: {},
    },
    extendRules: {
      extendRange: '专业知识点的合理推导、场景细节的补充完善',
      extendBasis: `基于${majorTag}专业教材、行业规范`,
      checkStandard: '贴合核心事实、符合专业规范',
    },
  };
  
  const paradigm = findParadigmByRGC(rCode, gCodes, cCode);
  
  return {
    rCode,
    gCodes,
    cCode,
    majorTag,
    cognitiveLevel,
    factListFrame,
    toolSuggest,
    isValid: validation.valid,
    warnings: validation.warnings,
    paradigmId: paradigm?.id,
    parsedIntent,
    studentRole: aiData.studentRole.name,
    npcRoles: aiData.npcRoles.map(n => n.roleType),
    rgcReasons: {
      rReason: aiData.rgc.rReason,
      gReasons: aiData.rgc.gReasons,
      cReason: aiData.rgc.cReason,
    },
  };
}

/**
 * AI 驱动的开场介绍生成
 * 
 * 使用 LLM 基于场景上下文生成具体、生动的介绍内容，
 * 替代硬编码模板匹配。如果 AI 调用失败则回退到硬编码版本。
 */
export async function generateIntroductionWithAI(
  demandResult: DemandAnalysisResult,
  worldbookContext?: {
    background?: string;
    purpose?: string;
    characterNames?: string[];
    taskTitles?: string[];
  },
): Promise<ScenarioIntroduction> {
  // 先用硬编码生成兜底
  const fallback = contextGenerator.generateIntroduction(demandResult);
  
  try {
    const { callLLM } = await import('@/lib/ai/llm');
    const { resolveModel } = await import('@/lib/server/resolve-model');
    
    const resolved = resolveModel({});
    const { studentRole, npcRoles, majorTag, parsedIntent } = demandResult;
    const sceneType = parsedIntent?.sceneType || '通用场景';
    
    const characterInfo = worldbookContext?.characterNames?.length
      ? `NPC角色：${worldbookContext.characterNames.join('、')}`
      : `NPC角色：${npcRoles.join('、')}`;
    
    const taskInfo = worldbookContext?.taskTitles?.length
      ? `任务：${worldbookContext.taskTitles.join(' → ')}`
      : '';
    
    const backgroundInfo = worldbookContext?.background
      ? `场景背景：${worldbookContext.background}`
      : '';
    
    const purposeInfo = worldbookContext?.purpose
      ? `场景目的：${worldbookContext.purpose}`
      : '';

    const systemPrompt = `你是一个专业的教学场景设计师，擅长为实训场景编写生动的开场介绍。

你需要根据提供的场景信息，生成一个结构化的开场介绍 JSON，包含以下字段：

1. sceneContext: 场景设定
   - time: { label: "具体时间（如：周一上午10点）", description: "这个时段的说明" }
   - location: { label: "具体地点（如：星辰电商客户服务中心）", description: "地点的视觉描述" }
   - event: { trigger: "触发事件（如：电话铃响了）", summary: "事件概述", background: "事件背景故事", urgency: "low/medium/high" }
   - atmosphere: { visual: "视觉氛围描述", emotional: "情绪氛围描述" }

2. studentProfile: 学生角色
   - identity: { title: "角色名（如：客服专员）", level: "级别（如：新入职员工）", description: "角色背景故事（2-3句话）" }
   - gender: "male 或 female（必须明确，用于语音合成）"
   - responsibilities: ["职责1", "职责2", "职责3"]
   - backstory: "角色背景故事（3-5句话，让玩家有代入感）"
   - personalGoals: ["个人目标1", "个人目标2"]

3. npcProfiles: NPC角色数组，每个包含
   - name: "角色姓名（中国人的名字）"
   - gender: "male 或 female（必须明确，用于立绘生成和语音合成）"
   - age: 数字，角色年龄
   - role: "角色类型（如：客户、同事、上司）"
   - appearance: "外貌描述（如：短发、圆脸、戴眼镜）"
   - clothing: "穿着描述（如：深蓝色西装、白色衬衫）"
   - firstImpression: "第一印象描述"
   - emotion: "当前情绪（如：焦急、期待）"
   - demand: "核心诉求"
   - bottomLine: "底线（可选）"
   - personality: "性格特点"

4. taskMotivation: 任务动机
   - businessContext: { title: "业务背景标题", description: "1-2句话描述为什么这件事重要" }
   - personalImpact: { positive: ["正面影响1", "正面影响2"], negative: ["负面影响1", "负面影响2"] }
   - longTermValue: ["长远价值1", "长远价值2"]

5. learningObjectives: 学习目标
   - coreSkills: [{ skill: "技能名", level: "awareness/application/mastery", realWorldApplication: "实际应用场景" }]
   - successCriteria: { quantitative: ["量化标准1"], qualitative: ["定性标准1"] }
   - knowledgePoints: ["知识点1", "知识点2"]

6. taskBreakdown: 任务分解
   - [{ phase: 1, title: "阶段标题", objective: "阶段目标", hints: ["提示1"] }]

7. guidance: { showTaskHints: true, showKnowledgeCards: true, showRealtimeFeedback: true, feedbackDelay: 2000 }

重要要求：
- 所有内容必须与场景高度相关，不要用通用模板！
- 时间、地点、人物名字都要具体！不要用"XX"或"通用"等占位！
- 背景故事要有代入感，让学生有情感连接！
- NPC 要有真实姓名和性格，不要用"相关角色1"这样的占位！
- ⭐ gender 字段必须填写 male 或 female，不能遗漏！性别影响立绘外观和语音音色，必须准确
- ⭐ age 字段必须填写，年龄影响立绘外观
- 只输出 JSON，不要其他内容`;

    const userPrompt = `请为以下实训场景生成开场介绍：

学生角色：${studentRole || '学员'}
专业领域：${majorTag || '通用'}
场景类型：${sceneType}
${characterInfo}
${taskInfo}
${backgroundInfo}
${purposeInfo}

请生成完整的开场介绍 JSON。`;

    const result = await callLLM(
      {
        model: resolved.model,
        system: systemPrompt,
        prompt: userPrompt,
        maxOutputTokens: 4096,
      },
      'generate-introduction',
      { retries: 1 },
    );

    let text = result.text.trim();
    // 去除代码块标记
    if (text.startsWith('```json')) {
      text = text.slice(7);
    } else if (text.startsWith('```')) {
      text = text.slice(3);
    }
    if (text.endsWith('```')) {
      text = text.slice(0, -3);
    }
    text = text.trim();

    const aiData = JSON.parse(text);

    // 组合开场文本
    const introText = buildAIIntroductionText(aiData);

    return {
      played: false,
      text: introText,
      sceneContext: aiData.sceneContext || fallback.sceneContext,
      studentProfile: aiData.studentProfile || fallback.studentProfile,
      npcProfiles: Array.isArray(aiData.npcProfiles) ? aiData.npcProfiles : fallback.npcProfiles,
      taskMotivation: aiData.taskMotivation || fallback.taskMotivation,
      learningObjectives: aiData.learningObjectives || fallback.learningObjectives,
      taskBreakdown: Array.isArray(aiData.taskBreakdown) ? aiData.taskBreakdown : fallback.taskBreakdown,
      guidance: aiData.guidance || fallback.guidance,
    };
  } catch (err) {
    log.warn('[generateIntroductionWithAI] AI 生成失败，使用硬编码兜底', { error: err instanceof Error ? err.message : String(err) });
    return fallback;
  }
}

/**
 * 从 AI 生成的数据构建开场文本
 */
function buildAIIntroductionText(data: any): string {
  const lines: string[] = [];
  
  const ctx = data.sceneContext;
  if (ctx) {
    const timeLabel = ctx.time?.label || '';
    const locLabel = ctx.location?.label || '';
    if (timeLabel || locLabel) {
      lines.push(`${timeLabel}，${locLabel}。`);
    }
    if (ctx.event?.trigger) {
      lines.push(`${ctx.event.trigger}，${ctx.event.summary || ''}。`);
    }
  }
  
  const student = data.studentProfile;
  if (student?.identity) {
    lines.push(`你是${student.identity.title}，${student.identity.description || ''}。`);
  }
  
  if (Array.isArray(data.npcProfiles)) {
    for (const npc of data.npcProfiles) {
      if (npc.name) {
        lines.push(`${npc.name}（${npc.role || ''}）${npc.firstImpression || ''}，${npc.emotion || ''}，诉求是${npc.demand || ''}。`);
      }
    }
  }
  
  const motivation = data.taskMotivation;
  if (motivation?.businessContext) {
    lines.push(`这很重要：${motivation.businessContext.title || ''}——${motivation.businessContext.description || ''}。`);
  }
  
  return lines.join('\n');
}
