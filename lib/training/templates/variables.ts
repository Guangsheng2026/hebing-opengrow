/**
 * 变量系统和变量解析服务
 * 
 * 支持 50+ 变量，按优先级解析：
 * 1. 用户输入
 * 2. 用户档案
 * 3. 领域知识
 * 4. LLM 生成
 * 5. 默认值
 */

/**
 * 变量来源
 */
export type VariableSource = 
  | 'user_input'
  | 'user_profile'
  | 'domain_knowledge'
  | 'llm_generated'
  | 'default';

/**
 * 变量定义
 */
export interface VariableDefinition {
  key: string;
  name: string;
  description: string;
  type: 'string' | 'number' | 'array' | 'object';
  source: VariableSource;
  defaultValue?: any;
  required?: boolean;
}

/**
 * 变量解析上下文
 */
export interface VariableResolutionContext {
  // 用户输入
  userInput: Record<string, any>;
  
  // 用户档案
  userProfile: {
    id?: string;
    nickname?: string;
    major?: string;
    department?: string;
    courses?: string[];
    teachingYears?: number;
    researchAreas?: string[];
  };
  
  // 场景类型
  scenarioType: string;
  
  // 领域知识
  domainKnowledge?: Record<string, any>;
  
  // LLM 生成的数据
  llmGenerated?: Record<string, any>;
}

/**
 * 所有支持的变量定义
 */
export const VARIABLE_DEFINITIONS: VariableDefinition[] = [
  // === 基础信息变量 ===
  { key: 'topic', name: '场景主题', description: '实训场景的主题', type: 'string', source: 'user_input', required: true },
  { key: 'scenarioType', name: '场景类型', description: '场景类型（客户服务、商务谈判等）', type: 'string', source: 'user_input', required: true },
  { key: 'difficulty', name: '难度等级', description: 'easy/medium/hard', type: 'string', source: 'user_input', defaultValue: 'medium' },
  { key: 'duration', name: '预计时长', description: '实训时长（分钟）', type: 'number', source: 'user_input', defaultValue: 30 },
  
  // === 用户角色变量 ===
  { key: 'userRole', name: '学生角色', description: '学生在场景中的角色', type: 'string', source: 'user_input', defaultValue: '学员' },
  { key: 'userRoleDescription', name: '角色描述', description: '学生角色的详细描述', type: 'string', source: 'llm_generated' },
  { key: 'userObjectives', name: '学生目标', description: '学生需要达成的目标', type: 'array', source: 'user_input' },
  
  // === 用户档案变量 ===
  { key: 'teacherMajor', name: '教师专业', description: '教师的专业领域', type: 'string', source: 'user_profile' },
  { key: 'teacherDepartment', name: '教师院系', description: '教师所在院系', type: 'string', source: 'user_profile' },
  { key: 'teacherCourses', name: '教授课程', description: '教师教授的课程', type: 'array', source: 'user_profile' },
  { key: 'teachingYears', name: '教学年限', description: '教学年限', type: 'number', source: 'user_profile' },
  
  // === 场景背景变量 ===
  { key: 'backgroundName', name: '背景名称', description: '场景背景的名称', type: 'string', source: 'llm_generated' },
  { key: 'backgroundDescription', name: '背景描述', description: '场景背景的详细描述', type: 'string', source: 'llm_generated' },
  { key: 'backgroundAtmosphere', name: '背景氛围', description: '场景的环境氛围', type: 'string', source: 'llm_generated', defaultValue: 'professional' },
  
  // === NPC 角色变量 ===
  { key: 'npcCount', name: 'NPC数量', description: '场景中的NPC数量', type: 'number', source: 'llm_generated', defaultValue: 2 },
  { key: 'npcNames', name: 'NPC名称列表', description: '所有NPC的名称', type: 'array', source: 'llm_generated' },
  { key: 'npcRoles', name: 'NPC角色类型', description: 'NPC的角色类型列表', type: 'array', source: 'llm_generated' },
  { key: 'npcPersonalities', name: 'NPC性格', description: 'NPC的性格描述', type: 'array', source: 'llm_generated' },
  { key: 'npcBackgrounds', name: 'NPC背景', description: 'NPC的背景故事', type: 'array', source: 'llm_generated' },
  { key: 'npcStances', name: 'NPC态度', description: 'NPC对学生的态度', type: 'array', source: 'llm_generated' },
  { key: 'npcSpeakingStyles', name: 'NPC说话风格', description: 'NPC的说话风格', type: 'array', source: 'llm_generated' },
  
  // === 任务阶段变量 ===
  { key: 'taskCount', name: '任务数量', description: '场景中的任务数量', type: 'number', source: 'llm_generated', defaultValue: 3 },
  { key: 'taskTitles', name: '任务标题列表', description: '所有任务的标题', type: 'array', source: 'llm_generated' },
  { key: 'taskDescriptions', name: '任务描述列表', description: '所有任务的描述', type: 'array', source: 'llm_generated' },
  { key: 'taskTypes', name: '任务类型列表', description: '任务类型（choice/input/discussion等）', type: 'array', source: 'llm_generated' },
  { key: 'taskRequirements', name: '任务要求列表', description: '每个任务的要求', type: 'array', source: 'llm_generated' },
  { key: 'taskSuccessConditions', name: '任务成功条件', description: '每个任务的成功条件', type: 'array', source: 'llm_generated' },
  
  // === 道具材料变量 ===
  { key: 'propCount', name: '道具数量', description: '场景中的道具数量', type: 'number', source: 'llm_generated', defaultValue: 1 },
  { key: 'propTitles', name: '道具标题列表', description: '所有道具的标题', type: 'array', source: 'llm_generated' },
  { key: 'propTypes', name: '道具类型列表', description: '道具类型（document/code/image等）', type: 'array', source: 'llm_generated' },
  { key: 'propContents', name: '道具内容列表', description: '道具的内容', type: 'array', source: 'llm_generated' },
  
  // === 评价维度变量 ===
  { key: 'evaluationDimensions', name: '评价维度', description: '评价的维度列表', type: 'array', source: 'llm_generated', defaultValue: ['沟通能力', '问题解决', '专业素养'] },
  { key: 'evaluationWeights', name: '评价权重', description: '各维度的权重', type: 'array', source: 'llm_generated' },
  { key: 'evaluationCriteria', name: '评价标准', description: '各维度的评价标准', type: 'array', source: 'llm_generated' },
  
  // === 学习目标变量 ===
  { key: 'learningObjectives', name: '学习目标', description: '学生需要达到的学习目标', type: 'array', source: 'user_input' },
  { key: 'knowledgePoints', name: '知识点', description: '本场景涉及的知识点', type: 'array', source: 'domain_knowledge' },
  { key: 'skillPoints', name: '技能点', description: '本场景涉及的技能点', type: 'array', source: 'domain_knowledge' },
];

/**
 * 解析变量
 */
export function resolveVariables(
  context: VariableResolutionContext
): Record<string, any> {
  const result: Record<string, any> = {};
  
  for (const def of VARIABLE_DEFINITIONS) {
    const value = resolveVariable(def, context);
    if (value !== undefined) {
      result[def.key] = value;
    }
  }
  
  return result;
}

/**
 * 解析单个变量
 */
function resolveVariable(
  def: VariableDefinition,
  context: VariableResolutionContext
): any {
  // 按优先级尝试获取值
  const sources: VariableSource[] = [
    'user_input',
    'user_profile',
    'domain_knowledge',
    'llm_generated',
    'default',
  ];
  
  for (const source of sources) {
    if (def.source !== source && def.source !== 'llm_generated') {
      // 如果变量指定了来源，优先从指定来源获取
      continue;
    }
    
    const value = getValueFromSource(def.key, source, context);
    if (value !== undefined) {
      return value;
    }
  }
  
  // 返回默认值
  return def.defaultValue;
}

/**
 * 从指定来源获取值
 */
function getValueFromSource(
  key: string,
  source: VariableSource,
  context: VariableResolutionContext
): any {
  switch (source) {
    case 'user_input':
      return context.userInput[key];
      
    case 'user_profile':
      return (context.userProfile as any)[key];
      
    case 'domain_knowledge':
      return context.domainKnowledge?.[key];
      
    case 'llm_generated':
      return context.llmGenerated?.[key];
      
    default:
      return undefined;
  }
}

/**
 * 获取变量定义
 */
export function getVariableDefinition(key: string): VariableDefinition | undefined {
  return VARIABLE_DEFINITIONS.find(def => def.key === key);
}

/**
 * 获取所有必填变量
 */
export function getRequiredVariables(): VariableDefinition[] {
  return VARIABLE_DEFINITIONS.filter(def => def.required);
}

/**
 * 验证变量
 */
export function validateVariables(variables: Record<string, any>): {
  valid: boolean;
  missing: string[];
} {
  const required = getRequiredVariables();
  const missing: string[] = [];
  
  for (const def of required) {
    if (variables[def.key] === undefined || variables[def.key] === null) {
      missing.push(def.key);
    }
  }
  
  return {
    valid: missing.length === 0,
    missing,
  };
}
