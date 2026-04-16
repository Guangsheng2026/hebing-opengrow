/**
 * 班级关系系统类型定义
 * 
 * 支持真实高校师生关系：
 * - 学生固定一个班级
 * - 老师多重身份（专业负责人/班主任/授课教师/导师）
 */

// ============================================================================
// 学生-班级关系
// ============================================================================

/**
 * 学生状态
 */
export type StudentStatus = 'active' | 'graduated' | 'withdraw' | 'suspended';

/**
 * 学生-班级关系
 */
export interface StudentClassRelation {
  id: string;
  studentId: string;
  classId: string;
  enrollmentYear: number;
  enrollmentSemester: number;
  status: StudentStatus;
  studentNumber?: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

/**
 * 班级信息（包含关系信息）
 */
export interface StudentClassInfo extends StudentClassRelation {
  className: string;
  majorName?: string;
  collegeName?: string;
}

/**
 * 创建学生-班级关系请求
 */
export interface CreateStudentClassRelationRequest {
  studentId: string;
  classId: string;
  enrollmentYear: number;
  enrollmentSemester?: number;
  studentNumber?: string;
}

/**
 * 更新学生-班级关系请求
 */
export interface UpdateStudentClassRelationRequest {
  status?: StudentStatus;
  studentNumber?: string;
  metadata?: Record<string, any>;
}

// ============================================================================
// 老师-班级关系
// ============================================================================

/**
 * 老师班级角色类型
 */
export type TeacherClassRoleType = 'head_teacher' | 'subject_teacher' | 'counselor' | 'assistant';

/**
 * 老师-班级关系
 */
export interface TeacherClassRelation {
  id: string;
  teacherId: string;
  classId: string;
  roleType: TeacherClassRoleType;
  courseId?: string;
  semester?: string;
  startDate?: string;
  endDate?: string;
  isPrimary: boolean;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

/**
 * 班级老师信息（包含老师详情）
 */
export interface ClassTeacherInfo extends TeacherClassRelation {
  teacherName: string;
  teacherAvatar?: string;
  className: string;
  courseName?: string;
}

/**
 * 创建老师-班级关系请求
 */
export interface CreateTeacherClassRelationRequest {
  teacherId: string;
  classId: string;
  roleType: TeacherClassRoleType;
  courseId?: string;
  semester?: string;
  startDate?: string;
  endDate?: string;
  isPrimary?: boolean;
}

/**
 * 更新老师-班级关系请求
 */
export interface UpdateTeacherClassRelationRequest {
  roleType?: TeacherClassRoleType;
  courseId?: string;
  semester?: string;
  startDate?: string;
  endDate?: string;
  isPrimary?: boolean;
  metadata?: Record<string, any>;
}

// ============================================================================
// 老师-组织关系
// ============================================================================

/**
 * 老师组织角色类型
 */
export type TeacherOrgRoleType = 'major_admin' | 'college_admin' | 'department_head' | 'dean';

/**
 * 老师-组织关系
 */
export interface TeacherOrganizationRelation {
  id: string;
  teacherId: string;
  organizationId: string;
  roleType: TeacherOrgRoleType;
  isPrimary: boolean;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

/**
 * 组织老师信息（包含老师详情）
 */
export interface OrganizationTeacherInfo extends TeacherOrganizationRelation {
  teacherName: string;
  teacherAvatar?: string;
  organizationName: string;
  organizationType: string;
}

/**
 * 创建老师-组织关系请求
 */
export interface CreateTeacherOrganizationRelationRequest {
  teacherId: string;
  organizationId: string;
  roleType: TeacherOrgRoleType;
  isPrimary?: boolean;
}

/**
 * 更新老师-组织关系请求
 */
export interface UpdateTeacherOrganizationRelationRequest {
  roleType?: TeacherOrgRoleType;
  isPrimary?: boolean;
  metadata?: Record<string, any>;
}

// ============================================================================
// 角色标签映射
// ============================================================================

/**
 * 学生状态标签映射
 */
export const StudentStatusLabelMap: Record<StudentStatus, { label: string; color: string }> = {
  active: { label: '在读', color: 'success' },
  graduated: { label: '毕业', color: 'default' },
  withdraw: { label: '退学', color: 'error' },
  suspended: { label: '休学', color: 'warning' },
};

/**
 * 老师班级角色标签映射
 */
export const TeacherClassRoleLabelMap: Record<TeacherClassRoleType, { label: string; color: string }> = {
  head_teacher: { label: '班主任', color: 'primary' },
  subject_teacher: { label: '授课教师', color: 'info' },
  counselor: { label: '辅导员', color: 'warning' },
  assistant: { label: '助教', color: 'default' },
};

/**
 * 老师组织角色标签映射
 */
export const TeacherOrgRoleLabelMap: Record<TeacherOrgRoleType, { label: string; color: string }> = {
  major_admin: { label: '专业负责人', color: 'primary' },
  college_admin: { label: '学院负责人', color: 'primary' },
  department_head: { label: '系主任', color: 'info' },
  dean: { label: '院长', color: 'primary' },
};

/**
 * 获取学生状态标签
 */
export function getStudentStatusLabel(status: StudentStatus): string {
  return StudentStatusLabelMap[status]?.label || status;
}

/**
 * 获取老师班级角色标签
 */
export function getTeacherClassRoleLabel(roleType: TeacherClassRoleType): string {
  return TeacherClassRoleLabelMap[roleType]?.label || roleType;
}

/**
 * 获取老师组织角色标签
 */
export function getTeacherOrgRoleLabel(roleType: TeacherOrgRoleType): string {
  return TeacherOrgRoleLabelMap[roleType]?.label || roleType;
}
