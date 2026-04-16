/**
 * 用户权限配置服务
 * 统一管理用户权限分配逻辑
 */

import { getSupabaseClient } from '@/storage/database';
import { generateUUID } from '@/lib/core';

const supabase = getSupabaseClient();

// 导出 getDbPool 供外部使用（兼容旧代码）
export function getDbPool() {
  return supabase;
}

/**
 * 用户权限配置接口
 */
export interface UserPermissionConfig {
  userId: string;
  userType: string;
  tenantId: string;
  // 学生配置
  studentConfig?: {
    classId: string;
    studentNumber?: string;
    enrollmentYear?: number;
    enrollmentSemester?: number;
  };
  // 教师配置
  teacherConfig?: {
    classRelations?: Array<{
      classId: string;
      roleType: 'head_teacher' | 'subject_teacher' | 'counselor' | 'assistant';
      semester?: string;
      isPrimary?: boolean;
      courseId?: string;
    }>;
    organizationRelations?: Array<{
      organizationId: string;
      roleType: 'major_admin' | 'college_admin' | 'department_head' | 'dean';
      isPrimary?: boolean;
    }>;
  };
  // 专业负责人配置
  majorAdminConfig?: {
    majorId: string;
    roleType?: 'owner' | 'creator' | 'manager';
  };
}

export class UserPermissionService {
  /**
   * 为用户配置完整权限
   */
  async configureUserPermissions(config: UserPermissionConfig): Promise<{
    success: boolean;
    error?: string;
    configuredItems?: string[];
  }> {
    const configuredItems: string[] = [];
    const { userId, userType, tenantId, studentConfig, teacherConfig, majorAdminConfig } = config;

    try {
      // 1. 配置学生权限
      if (userType === 'student' && studentConfig) {
        await this.configureStudentPermission(userId, tenantId, studentConfig);
        configuredItems.push('学生班级关系');
      }

      // 2. 配置教师权限
      if (userType === 'teacher' && teacherConfig) {
        // 配置班级关系
        if (teacherConfig.classRelations) {
          for (const classRel of teacherConfig.classRelations) {
            await this.configureTeacherClassRelation(userId, classRel);
            configuredItems.push(`教师班级关系 (${classRel.roleType})`);
          }
        }

        // 配置组织关系
        if (teacherConfig.organizationRelations) {
          for (const orgRel of teacherConfig.organizationRelations) {
            await this.configureTeacherOrganizationRelation(userId, orgRel);
            configuredItems.push(`教师组织关系 (${orgRel.roleType})`);
          }
        }
      }

      // 3. 配置专业负责人权限
      if ((userType === 'major_admin' || userType === 'teacher') && majorAdminConfig) {
        await this.configureMajorAdminPermission(userId, tenantId, majorAdminConfig);
        configuredItems.push('专业负责人权限');
      }

      return {
        success: true,
        configuredItems,
      };
    } catch (error) {
      console.error('配置用户权限失败:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : '配置权限失败',
      };
    }
  }

  /**
   * 配置学生权限（班级关系）
   */
  private async configureStudentPermission(
    userId: string,
    tenantId: string,
    config: UserPermissionConfig['studentConfig']
  ): Promise<void> {
    const { classId, studentNumber, enrollmentYear, enrollmentSemester } = config!;

    // 检查班级是否存在
    const { data: classData, error: classError } = await supabase
      .from('organizations')
      .select('id, tenant_id')
      .eq('id', classId)
      .eq('type', 'class')
      .single();

    if (classError || !classData) {
      throw new Error('班级不存在');
    }

    if (classData.tenant_id !== tenantId) {
      throw new Error('班级不属于当前租户');
    }

    // 检查学生是否已有班级关系
    const { data: existingData } = await supabase
      .from('student_class_relations')
      .select('id')
      .eq('student_id', userId);

    if (existingData && existingData.length > 0) {
      throw new Error('学生已分配班级，请先移除原有班级关系');
    }

    // 创建班级关系
    const id = generateUUID();
    const year = enrollmentYear || new Date().getFullYear();
    const semester = enrollmentSemester || 1;

    const { error: insertError } = await supabase
      .from('student_class_relations')
      .insert({
        id,
        student_id: userId,
        class_id: classId,
        enrollment_year: year,
        enrollment_semester: semester,
        student_number: studentNumber || null,
        status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

    if (insertError) {
      throw insertError;
    }
  }

  /**
   * 配置教师班级关系
   */
  private async configureTeacherClassRelation(
    userId: string,
    config: {
      classId: string;
      roleType: 'head_teacher' | 'subject_teacher' | 'counselor' | 'assistant';
      semester?: string;
      isPrimary?: boolean;
      courseId?: string;
    }
  ): Promise<void> {
    const { classId, roleType, semester, isPrimary, courseId } = config;

    // 检查班级是否存在
    const { data: classData, error: classError } = await supabase
      .from('organizations')
      .select('id')
      .eq('id', classId)
      .eq('type', 'class')
      .single();

    if (classError || !classData) {
      throw new Error('班级不存在');
    }

    // 如果是主要角色，将其他角色设置为非主要
    if (isPrimary) {
      await supabase
        .from('teacher_class_relations')
        .update({ is_primary: false })
        .eq('teacher_id', userId)
        .eq('class_id', classId);
    }

    // 创建班级关系
    const id = generateUUID();

    const { error: insertError } = await supabase
      .from('teacher_class_relations')
      .insert({
        id,
        teacher_id: userId,
        class_id: classId,
        role_type: roleType,
        course_id: courseId || null,
        semester: semester || null,
        is_primary: isPrimary || false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

    if (insertError) {
      throw insertError;
    }
  }

  /**
   * 配置教师组织关系
   */
  private async configureTeacherOrganizationRelation(
    userId: string,
    config: {
      organizationId: string;
      roleType: 'major_admin' | 'college_admin' | 'department_head' | 'dean';
      isPrimary?: boolean;
    }
  ): Promise<void> {
    const { organizationId, roleType, isPrimary } = config;

    // 检查组织是否存在
    const { data: orgData, error: orgError } = await supabase
      .from('organizations')
      .select('id')
      .eq('id', organizationId)
      .single();

    if (orgError || !orgData) {
      throw new Error('组织不存在');
    }

    // 检查是否已存在相同的关系
    const { data: existingData } = await supabase
      .from('teacher_organization_relations')
      .select('id')
      .eq('teacher_id', userId)
      .eq('organization_id', organizationId)
      .eq('role_type', roleType);

    if (existingData && existingData.length > 0) {
      throw new Error('该老师已在组织中担任此角色');
    }

    // 如果是主要角色，将其他同类型角色设置为非主要
    if (isPrimary) {
      await supabase
        .from('teacher_organization_relations')
        .update({ is_primary: false })
        .eq('teacher_id', userId)
        .eq('role_type', roleType);
    }

    // 创建组织关系
    const id = generateUUID();

    const { error: insertError } = await supabase
      .from('teacher_organization_relations')
      .insert({
        id,
        teacher_id: userId,
        organization_id: organizationId,
        role_type: roleType,
        is_primary: isPrimary || false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

    if (insertError) {
      throw insertError;
    }
  }

  /**
   * 配置专业负责人权限
   */
  private async configureMajorAdminPermission(
    userId: string,
    tenantId: string,
    config: UserPermissionConfig['majorAdminConfig']
  ): Promise<void> {
    const { majorId, roleType = 'owner' } = config!;

    // 检查专业是否存在
    const { data: majorData, error: majorError } = await supabase
      .from('majors')
      .select('id, tenant_id')
      .eq('id', majorId)
      .single();

    if (majorError || !majorData) {
      throw new Error('专业不存在');
    }

    if (majorData.tenant_id !== tenantId) {
      throw new Error('专业不属于当前租户');
    }

    // 检查是否已存在管理关系
    const { data: existingData } = await supabase
      .from('major_managers')
      .select('id')
      .eq('user_id', userId)
      .eq('major_id', majorId);

    if (existingData && existingData.length > 0) {
      throw new Error('该用户已是该专业的管理者');
    }

    // 创建专业管理关系
    const id = generateUUID();

    const { error: insertError } = await supabase
      .from('major_managers')
      .insert({
        id,
        user_id: userId,
        major_id: majorId,
        tenant_id: tenantId,
        role_type: roleType,
        permissions: ['read', 'write', 'delete'],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

    if (insertError) {
      throw insertError;
    }
  }

  /**
   * 移除学生班级关系
   */
  async removeStudentClassRelation(userId: string): Promise<void> {
    const { error } = await supabase
      .from('student_class_relations')
      .update({ 
        status: 'withdraw',
        left_at: new Date().toISOString(),
      })
      .eq('student_id', userId);

    if (error) {
      throw error;
    }
  }

  /**
   * 移除教师班级关系
   */
  async removeTeacherClassRelation(userId: string, relationId: string): Promise<void> {
    const { error } = await supabase
      .from('teacher_class_relations')
      .delete()
      .eq('id', relationId)
      .eq('teacher_id', userId);

    if (error) {
      throw error;
    }
  }

  /**
   * 移除教师组织关系
   */
  async removeTeacherOrganizationRelation(userId: string, relationId: string): Promise<void> {
    const { error } = await supabase
      .from('teacher_organization_relations')
      .delete()
      .eq('id', relationId)
      .eq('teacher_id', userId);

    if (error) {
      throw error;
    }
  }

  /**
   * 移除专业负责人权限
   */
  async removeMajorAdminPermission(userId: string, majorId: string): Promise<void> {
    const { error } = await supabase
      .from('major_managers')
      .delete()
      .eq('user_id', userId)
      .eq('major_id', majorId);

    if (error) {
      throw error;
    }
  }
}

// 导出单例
export const userPermissionService = new UserPermissionService();
