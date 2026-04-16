/**
 * OBE工程认证专业建设系统 - 类型定义
 * 
 * 基于《工程教育认证标准（2024版）》设计
 */

// ==================== 枚举类型 ====================

/** 专业层次 */
export type MajorLevel = '本科' | '高职' | '研究生';

/** 课程类型 */
export type CourseType = '通识教育' | '学科基础' | '专业核心' | '专业选修' | '实践教学';

/** 映射强度 */
export type MappingLevel = 'H' | 'M' | 'L';

/** 先修关系类型 */
export type PrerequisiteType = '必须' | '建议';

/** 达成等级 */
export type AchievementLevel = '优秀' | '良好' | '合格' | '不合格';

/** 方案状态 */
export type PlanStatus = 'draft' | 'reviewing' | 'approved' | 'archived';

// ==================== 核心实体 ====================

/** 专业 */
export interface Major {
  id: string;
  tenantId: string;
  tenant_id: string; // 数据库字段名（snake_case）
  organizationId?: string;
  organization_id?: string; // 数据库字段名（关联组织架构）
  name: string;
  code: string;
  level: MajorLevel;
  totalCredit: number;
  total_credit: number; // 数据库字段名
  totalHour: number;
  total_hour: number; // 数据库字段名
  description?: string;
  status: PlanStatus;
  currentVersion?: string;
  current_version?: string; // 数据库字段名
  createdAt: Date;
  created_at: Date; // 数据库字段名
  updatedAt: Date;
  updated_at: Date; // 数据库字段名
}

/** 培养目标 */
export interface TrainingGoal {
  id: string;
  majorId: string;
  major_id: string; // 数据库字段名
  tenantId: string;
  tenant_id: string; // 数据库字段名
  content: string;
  version: string;
  isActive: boolean;
  is_active: boolean; // 数据库字段名
  orderIndex: number;
  order_index: number; // 数据库字段名
  createdAt: Date;
  created_at: Date; // 数据库字段名
  updatedAt: Date;
  updated_at: Date; // 数据库字段名
}

/** 毕业要求（12项标准） */
export interface GraduateRequirement {
  id: string;
  code: string; // GR1 ~ GR12
  name: string;
  description: string;
  weight: number;
  orderIndex: number;
}

/** 指标点（36个标准） */
export interface Indicator {
  id: string;
  grId: string;
  code: string; // GR1-1, GR1-2, ...
  name: string;
  description: string;
  threshold: number; // 达成阈值
  orderIndex: number;
}

/** 课程 */
export interface Course {
  id: string;
  majorId: string;
  major_id: string; // 数据库字段名
  tenantId: string;
  tenant_id: string; // 数据库字段名
  name: string;
  code: string;
  type: CourseType;
  credit: number;
  credits: number; // 别名
  hour: number;
  hours: number; // 别名
  theoryHours: number;
  theory_hours: number; // 数据库字段名
  practiceHours: number;
  practice_hours: number; // 数据库字段名
  semester: number;
  isRequired: boolean;
  is_required: boolean; // 数据库字段名
  description?: string;
  orderIndex: number;
  order_index: number; // 数据库字段名
  createdAt: Date;
  created_at: Date; // 数据库字段名
  updatedAt: Date;
  updated_at: Date; // 数据库字段名
}

/** 课程目标 */
export interface CourseObjective {
  id: string;
  courseId: string;
  tenantId: string;
  content: string;
  weight: number;
  orderIndex: number;
  createdAt: Date;
  updatedAt: Date;
}

/** 先修关系 */
export interface CoursePrerequisite {
  id: string;
  courseId: string;
  preCourseId: string;
  tenantId: string;
  type: PrerequisiteType;
  createdAt: Date;
}

/** 培养目标-毕业要求映射 */
export interface GoalGrMapping {
  id: string;
  goalId: string;
  grId: string;
  tenantId: string;
  level: MappingLevel;
  reason?: string;
  createdAt: Date;
}

/** AI生成的映射（临时结构，包含grCode） */
export interface AIGeneratedMapping {
  goalId: string;
  grCode: string; // GR代码，如"GR1"
  grId?: string;   // GR的数据库ID（可选，后续填充）
  level: MappingLevel;
  reason: string;
}

/** 课程目标-指标点支撑 */
export interface CourseIndicatorSupport {
  id: string;
  objectiveId: string;
  indicatorId: string;
  tenantId: string;
  weight: number;
  level: MappingLevel;
  createdAt: Date;
}

// ==================== 扩展实体 ====================

/** 教学章节 */
export interface TeachingChapter {
  id: string;
  courseId: string;
  tenantId: string;
  name: string;
  hour: number;
  orderIndex: number;
  createdAt: Date;
}

/** 考核环节 */
export interface AssessmentMethod {
  id: string;
  courseId: string;
  tenantId: string;
  name: string;
  ratio: number; // 占比百分比
  orderIndex: number;
  createdAt: Date;
}

/** 课程大纲 */
export interface CourseSyllabus {
  id: string;
  courseId: string;
  tenantId: string;
  objectives: CourseObjective[];
  chapters: TeachingChapter[];
  assessments: AssessmentMethod[];
  teachingMethods?: string;
  textbook?: string;
  references?: string[];
  createdAt: Date;
  updatedAt: Date;
}

/** 达成度记录 */
export interface AchievementRecord {
  id: string;
  majorId: string;
  targetType: 'goal' | 'gr' | 'indicator' | 'course' | 'objective';
  targetId: string;
  tenantId: string;
  expectedValue: number;
  actualValue: number;
  achievementRate: number;
  level: AchievementLevel;
  semester?: string;
  academicYear?: string;
  createdAt: Date;
}

/** 改进措施 */
export interface ImprovementMeasure {
  id: string;
  majorId: string;
  targetType: 'goal' | 'gr' | 'indicator' | 'course' | 'objective';
  targetId: string;
  tenantId: string;
  problem: string;
  measure: string;
  responsiblePerson?: string;
  deadline?: Date;
  status: 'pending' | 'in_progress' | 'completed';
  createdAt: Date;
  updatedAt: Date;
}

/** 版本历史 */
export interface VersionHistory {
  id: string;
  majorId: string;
  tenantId: string;
  version: string;
  changeDescription: string;
  changedBy: string;
  snapshot: Record<string, unknown>;
  createdAt: Date;
}

// ==================== 知识图谱节点 ====================

/** 图谱节点类型 */
export type GraphNodeType = 
  | 'major' 
  | 'goal' 
  | 'gr' 
  | 'indicator' 
  | 'course' 
  | 'objective'
  | 'chapter'
  | 'assessment';

/** 图谱节点 */
export interface GraphNode {
  id: string;
  type: GraphNodeType;
  label: string;
  data: Record<string, unknown>;
}

/** 图谱边 */
export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  label?: string;
  weight?: number;
  color?: string;      // 边的颜色
  hasArrow?: boolean;  // 是否显示箭头
}

/** 知识图谱 */
export interface KnowledgeGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

// ==================== API 请求/响应类型 ====================

/** 创建专业请求 */
export interface CreateMajorRequest {
  name: string;
  code: string;
  level: MajorLevel;
  organizationId?: string; // 所属学院ID
  totalCredit?: number;
  totalHour?: number;
  description?: string;
}

/** 更新专业请求 */
export interface UpdateMajorRequest {
  name?: string;
  code?: string;
  level?: MajorLevel;
  totalCredit?: number;
  totalHour?: number;
  description?: string;
  status?: PlanStatus;
}

/** 培养目标解析请求 */
export interface ParseGoalRequest {
  content: string;
  majorId?: string;
}

/** 培养目标解析响应 */
export interface ParseGoalResponse {
  thinking?: string; // AI 分析过程
  goals: string[];
  suggestions?: string[];
}

/** 映射生成请求 */
export interface GenerateMappingRequest {
  goalId: string;
  majorId: string;
}

/** 映射生成响应 */
export interface GenerateMappingResponse {
  mappings: AIGeneratedMapping[];
  coverage: number; // 覆盖率
  missing: string[]; // 未覆盖的GR
}

/** 课程体系生成请求 */
export interface GenerateCourseSystemRequest {
  majorId: string;
  goals: TrainingGoal[];
  indicators: Indicator[];
}

/** 课程体系生成响应 */
export interface GenerateCourseSystemResponse {
  courses: Course[];
  prerequisites: CoursePrerequisite[];
  validation: ValidationResult;
}

/** 排课请求 */
export interface GenerateScheduleRequest {
  majorId: string;
  courses: Course[];
  rules?: ScheduleRules;
}

/** 排课规则 */
export interface ScheduleRules {
  minCreditPerSemester?: number;
  maxCreditPerSemester?: number;
  practiceInLastYear?: boolean;
}

/** 排课响应 */
export interface GenerateScheduleResponse {
  schedule: Course[];
  validation: ValidationResult;
}

/** 达成度计算请求 */
export interface CalculateAchievementRequest {
  majorId: string;
  targetType: 'goal' | 'gr' | 'indicator' | 'course' | 'objective';
  targetId?: string;
  semester?: string;
  academicYear?: string;
}

/** 达成度计算响应 */
export interface CalculateAchievementResponse {
  records: AchievementRecord[];
  summary: {
    total: number;
    achieved: number;
    rate: number;
  };
}

/** 验证结果 */
export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

/** 验证错误 */
export interface ValidationError {
  code: string;
  message: string;
  target?: string;
}

/** 验证警告 */
export interface ValidationWarning {
  code: string;
  message: string;
  suggestion?: string;
}

// ==================== 规则引擎类型 ====================

/** 学分规则 */
export interface CreditRule {
  courseType: CourseType;
  minCredit: number;
  maxCredit: number;
  description: string;
}

/** 排课规则 */
export interface ScheduleRule {
  semester: number;
  allowedCourseTypes: CourseType[];
  minCredit: number;
  maxCredit: number;
}

/** 映射规则 */
export interface MappingRule {
  grCode: string;
  keywords: string[];
  minMatches: number;
  description: string;
}

/** 合规性规则集 */
export interface ComplianceRules {
  totalCreditRange: [number, number];
  practiceCreditRatio: number; // 实践学分占比
  grCoverageRequired: number; // 毕业要求覆盖率
  indicatorMinSupport: number; // 指标点最小支撑课程数
  goalMinGrMapping: number; // 培养目标最小映射GR数
}

// ==================== 专业负责人管理 ====================

/** 专业负责人角色类型 */
export type MajorManagerRoleType = 'creator' | 'manager' | 'collaborator';

/** 专业负责人权限 */
export type MajorManagerPermission = 'read' | 'write' | 'delete' | 'admin';

/** 专业负责人关联 */
export interface MajorManager {
  id: string;
  majorId: string;
  major_id: string; // 数据库字段名
  userId: string;
  user_id: string; // 数据库字段名
  tenantId: string;
  tenant_id: string; // 数据库字段名
  roleType: MajorManagerRoleType;
  role_type: MajorManagerRoleType; // 数据库字段名
  permissions: MajorManagerPermission[];
  createdAt: Date;
  created_at: Date; // 数据库字段名
}

/** 用户角色类型 */
export type UserRoleType = 
  | 'platform_admin'      // 平台超级管理员
  | 'tenant_admin'        // 学校管理员
  | 'college_admin'       // 学院负责人
  | 'major_admin'         // 专业负责人
  | 'course_admin'        // 课程负责人
  | 'teacher'             // 教师
  | 'student';            // 学生

// ==================== AI 映射生成（先打分后转等级） ====================

/** AI 输出的培养目标分数 */
export interface AIGoalScoreOutput {
  目标ID: string;        // Gt1, Gt2, ...
  目标内容: string;
  匹配分数: Record<string, number>; // { G1: 9, G2: 8, ... }
}

/** AI 输出的匹配说明 */
export interface AIMatchExplain {
  目标ID: string;
  说明: string;
}

/** AI 完整输出格式 */
export interface AIMappingOutput {
  培养目标列表: AIGoalScoreOutput[];
  匹配说明: AIMatchExplain[];
}

/** 合规矩阵单项 */
export interface ComplianceMatrixItem {
  goalId: string;        // 培养目标 ID（对应数据库）
  goalIndex: number;     // 培养目标序号（1-6）
  support: Record<string, MappingLevel | ''>; // { G1: 'H', G2: 'M', ... }
}

/** 合规处理结果 */
export interface ComplianceResult {
  status: '合规';
  finalMatrix: ComplianceMatrixItem[];
  matchExplain: string[];
  repairLog: string[];   // 修复日志
}

/** 映射生成响应（新版，无动画） */
export interface GenerateMappingResponseV2 {
  success: boolean;
  message: string;
  matrix: ComplianceMatrixItem[];
  explanations: Array<{
    goalId: string;
    goalIndex: number;
    goalContent: string;
    mappings: Array<{
      grCode: string;
      grName: string;
      score: number;
      level: MappingLevel;
      reason: string;
    }>;
  }>;
  coverage: number;      // 覆盖率
  totalMappings: number; // 总映射数
}
