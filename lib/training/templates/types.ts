/**
 * 实训模板体系 - 类型定义
 * 
 * 核心设计理念：
 * 模板 = 固定框架 + 变量槽位
 * 变量来源优先级：用户输入 > 用户档案 > 领域知识(LLM) > 默认值
 * 
 * LangGraph 负责协调整个变量解析和填充流程
 */

// ============================================
// 变量系统
// ============================================

/**
 * 变量来源
 */
export type VariableSource = 
  | 'user_input'      // 用户输入（最高优先级）
  | 'user_profile'    // 用户档案（专业、课程等）
  | 'llm_generate'    // LLM 动态生成
  | 'domain_knowledge' // 领域知识（基于专业/行业）
  | 'default';        // 默认值

/**
 * 变量定义
 */
export interface VariableDefinition {
  // 变量名
  name: string;
  
  // 显示名称
  displayName: string;
  
  // 描述
  description: string;
  
  // 数据类型
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  
  // 来源优先级（从高到低）
  sources: VariableSource[];
  
  // 默认值
  defaultValue?: any;
  
  // 验证规则
  validation?: {
    required?: boolean;
    minLength?: number;
    maxLength?: number;
    pattern?: string;
    enum?: string[];
  };
  
  // 是否为数组
  isArray?: boolean;
  
  // 子变量（用于对象类型）
  children?: VariableDefinition[];
}

/**
 * 变量槽位（模板中的变量引用）
 */
export interface VariableSlot {
  // 变量名
  name: string;
  
  // 槽位路径（如 "characters[0].name"）
  path: string;
  
  // 转换函数（可选）
  transform?: string;
}

// ============================================
// 模板定义
// ============================================

/**
 * 模板基础接口
 */
export interface TemplateBase {
  // 模板ID
  id: string;
  
  // 模板名称
  name: string;
  
  // 模板描述
  description: string;
  
  // 适用领域
  domains: string[];
  
  // 所需变量列表
  requiredVariables: string[];
  
  // 模板版本
  version: string;
}

/**
 * 实训场景模板
 */
export interface TrainingScenarioTemplate extends TemplateBase {
  type: 'scenario';
  
  // 场景框架（包含变量槽位）
  framework: {
    // 场景标题模板
    titleTemplate: string;
    
    // 场景描述模板
    descriptionTemplate: string;
    
    // 背景模板
    backgroundTemplate: {
      descriptionTemplate: string;
      atmosphere: string;
    };
    
    // 用户角色模板
    userRoleTemplate: {
      titleTemplate: string;
      departmentTemplate: string;
      responsibilitiesTemplate: string;
    };
  };
  
  // 关联的任务模板ID列表
  taskTemplateIds: string[];
  
  // 关联的角色模板ID列表
  characterTemplateIds: string[];
  
  // 关联的评价模板ID
  evaluationTemplateId: string;
}

/**
 * 任务阶段模板
 */
export interface TaskPhaseTemplate extends TemplateBase {
  type: 'task_phase';
  
  // 阶段索引（0-3）
  phaseIndex: number;
  
  // 任务框架
  framework: {
    titleTemplate: string;
    descriptionTemplate: string;
    type: 'discussion' | 'analysis' | 'choice' | 'operation'; // operation 已弃用，降级为 discussion
    
    // 完成标准模板
    completionCriteriaTemplate: string;
    
    // 涉及的知识点
    knowledgePointsTemplate: string[];
    
    // 涉及的技能
    skillsTemplate: string[];
  };
  
  // 场景地点模板
  locationTemplate: {
    nameTemplate: string;
    descriptionTemplate: string;
    atmosphereTemplate: string;
  };
  
  // 涉及的角色（按角色模板ID引用）
  involvedCharacterIds: string[];
  
  // 道具模板ID列表
  propTemplateIds: string[];
}

/**
 * NPC角色模板
 */
export interface CharacterTemplate extends TemplateBase {
  type: 'character';
  
  // 角色类型
  role: 'mentor' | 'evaluator' | 'expert' | 'stakeholder' | 'collaborator' | 'antagonist';
  
  // 角色框架
  framework: {
    // 姓名模板
    nameTemplate: string;
    
    // 职业模板
    occupationTemplate: string;
    
    // 身份/岗位模板
    positionTemplate: string;
    
    // 年龄范围
    ageRange: { min: number; max: number };
    
    // 性别选项
    genderOptions: ('male' | 'female')[];
    
    // 知识领域模板
    expertiseTemplate: string;
    
    // 个人诉求模板
    motivationTemplate: string;
    
    // 性格特点模板
    personalityTemplate: string;
    
    // 说话风格模板
    speakingStyleTemplate: string;
    
    // 外貌特征模板
    appearanceTemplate: string;
    
    // 衣着特点模板
    attireTemplate: string;
  };
  
  // 与其他角色的关系模板
  relationshipTemplates: Array<{
    targetRoleType: string;
    relationshipTemplate: string;
  }>;
}

/**
 * 道具/材料模板
 */
export interface PropTemplate extends TemplateBase {
  type: 'prop';
  
  // 道具类型
  propType: 'document' | 'code' | 'image' | 'tool' | 'whiteboard';
  
  // 道具框架
  framework: {
    titleTemplate: string;
    descriptionTemplate: string;
    
    // 何时弹出
    triggerCondition: {
      phase: number;  // 在哪个阶段
      event: 'on_start' | 'after_dialogue' | 'on_task_start' | 'manual';
    };
    
    // 内容模板
    contentTemplate: string;
  };
}

/**
 * 评价维度模板
 */
export interface EvaluationTemplate extends TemplateBase {
  type: 'evaluation';
  
  // 评价维度列表
  dimensions: Array<{
    name: string;
    nameTemplate: string;
    descriptionTemplate: string;
    maxScore: number;
    weight: number;
    
    // 评分标准
    criteria: Array<{
      scoreRange: [number, number];
      descriptionTemplate: string;
    }>;
  }>;
  
  // 总体评价模板
  summaryTemplate: string;
}

// ============================================
// 领域知识模板
// ============================================

/**
 * 领域知识模板（行业/专业）
 */
export interface DomainKnowledgeTemplate extends TemplateBase {
  type: 'domain';
  
  // 领域标识
  domainId: string;
  
  // 领域名称
  domainName: string;
  
  // 典型岗位
  typicalPositions: Array<{
    positionName: string;
    responsibilities: string[];
    requiredSkills: string[];
    requiredKnowledge: string[];
  }>;
  
  // 典型工作任务
  typicalTasks: Array<{
    taskName: string;
    description: string;
    stages: string[];
    involvedRoles: string[];
    difficulty: 'easy' | 'medium' | 'hard';
  }>;
  
  // 典型场景
  typicalScenarios: Array<{
    scenarioName: string;
    description: string;
    applicablePositions: string[];
  }>;
  
  // 专业知识点
  knowledgePoints: Array<{
    category: string;
    points: string[];
  }>;
  
  // 专业术语
  terminology: Record<string, string>;
  
  // 评价标准
  evaluationCriteria: Array<{
    dimension: string;
    description: string;
    indicators: string[];
  }>;
}

// ============================================
// 用户档案（变量来源）
// ============================================

/**
 * 用户档案数据（用于变量填充）
 */
export interface UserProfileData {
  // 基本信息
  userId: string;
  nickname: string;
  
  // 专业信息（老师）
  teacherProfile?: {
    // 所教专业
    major: string;
    
    // 所属院系
    department: string;
    
    // 教授课程
    courses: Array<{
      courseName: string;
      courseCode: string;
      description: string;
    }>;
    
    // 教学经验年限
    teachingYears: number;
    
    // 研究方向
    researchAreas: string[];
  };
  
  // 学习信息（学生）
  studentProfile?: {
    // 专业
    major: string;
    
    // 年级
    grade: number;
    
    // 已修课程
    completedCourses: string[];
    
    // 在修课程
    currentCourses: string[];
  };
}

/**
 * 用户输入数据（变量来源，最高优先级）
 */
export interface UserInputData {
  // 实训主题
  topic: string;
  
  // 场景类型
  scenarioType: string;
  
  // 用户角色
  userRole?: string;
  
  // 难度
  difficulty?: 'easy' | 'medium' | 'hard';
  
  // 学习目标
  learningObjectives?: string[];
  
  // 时长
  duration?: number;
  
  // 特定要求
  specialRequirements?: string;
}

// ============================================
// 变量解析结果
// ============================================

/**
 * 变量解析上下文
 */
export interface VariableResolutionContext {
  // 用户输入
  userInput: UserInputData;
  
  // 用户档案
  userProfile: UserProfileData;
  
  // 领域知识
  domainKnowledge?: DomainKnowledgeTemplate;
  
  // 已解析的变量
  resolvedVariables: Map<string, any>;
  
  // 待解析的变量
  pendingVariables: Set<string>;
  
  // 解析日志
  resolutionLog: Array<{
    variableName: string;
    source: VariableSource;
    value: any;
    timestamp: number;
  }>;
}

/**
 * 模板实例化结果
 */
export interface TemplateInstance {
  // 原始模板ID
  templateId: string;
  
  // 实例化后的数据
  data: Record<string, any>;
  
  // 使用的变量
  usedVariables: Record<string, any>;
  
  // 生成时间
  generatedAt: string;
}

// ============================================
// 实训创作请求
// ============================================

/**
 * 完整的实训创作请求
 */
export interface TrainingCreationRequestV2 {
  // 用户输入
  userInput: UserInputData;
  
  // 用户档案（从平台获取）
  userProfile: UserProfileData;
  
  // 是否使用特定模板
  templateId?: string;
  
  // 是否使用特定领域知识
  domainId?: string;
  
  // 创作模式
  mode: 'quick' | 'guided' | 'expert';
  
  // 输出格式
  outputFormat: 'json' | 'stream';
}

/**
 * 实训创作结果
 */
export interface TrainingCreationResult {
  // 场景数据
  scenario: Record<string, any>;
  
  // 任务列表
  tasks: Record<string, any>[];
  
  // 角色列表
  characters: Record<string, any>[];
  
  // 道具列表
  props: Record<string, any>[];
  
  // 评价标准
  evaluation: Record<string, any>;
  
  // 使用的模板信息
  templateInfo: {
    scenarioTemplateId: string;
    domainId: string;
    resolvedVariables: Record<string, any>;
  };
  
  // 创作元数据
  metadata: {
    createdAt: string;
    createdBy: string;
    mode: string;
    duration: number; // 创作耗时(ms)
  };
}
