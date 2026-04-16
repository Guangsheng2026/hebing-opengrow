/**
 * 班级服务层
 * 处理班级的 CRUD、成员管理、权限检查等业务逻辑
 * 使用 Supabase 客户端
 */

import {
  TeachingClass,
  ClassTeacher,
  ClassStudent,
  ClassInvitation,
  ClassCard,
  ClassDetail,
  CreateClassRequest,
  UpdateClassRequest,
  InviteTeacherRequest,
  AddStudentsRequest,
  UpdateTeacherRoleRequest,
  ClassTeacherRole,
  hasPermission,
  ClassPermission,
} from './types';
import { getSupabaseClient } from '@/storage/database';

// 生成唯一 ID
function generateId(prefix: string = ''): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `${prefix}${timestamp}${random}`;
}

// 生成加入码
function generateJoinCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// 生成邀请码
function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'INV';
  for (let i = 0; i < 10; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export class ClassService {
  private getClient() {
    return getSupabaseClient();
  }

  // ==================== 班级 CRUD ====================

  async createClass(
    tenantId: string,
    teacherId: string,
    data: CreateClassRequest
  ): Promise<TeachingClass> {
    const client = this.getClient();
    const classId = generateId('class_');
    const joinCode = generateJoinCode();

    const { data: newClass, error: classError } = await client
      .from('teaching_classes')
      .insert({
        id: classId,
        tenant_id: tenantId,
        name: data.name,
        semester: data.semester,
        academic_year: data.academic_year || null,
        course_id: data.course_id || null,
        teacher_id: teacherId,
        join_code: joinCode,
        max_students: data.max_students || null,
        schedule: data.schedule || null,
        classroom: data.classroom || null,
        status: 'active',
        student_count: 0,
      })
      .select()
      .single();

    if (classError) {
      throw new Error(`创建班级失败: ${classError.message}`);
    }

    const { error: teacherError } = await client
      .from('class_teachers')
      .insert({
        id: generateId('ct_'),
        class_id: classId,
        teacher_id: teacherId,
        role: 'head_teacher',
        join_type: 'creator',
        status: 'active',
      });

    if (teacherError) {
      await client.from('teaching_classes').delete().eq('id', classId);
      throw new Error(`创建教师关联失败: ${teacherError.message}`);
    }

    return newClass;
  }

  async updateClass(
    classId: string,
    teacherId: string,
    data: UpdateClassRequest
  ): Promise<TeachingClass | null> {
    const hasAccess = await this.checkPermission(classId, teacherId, 'manage_class');
    if (!hasAccess) {
      throw new Error('没有权限修改班级信息');
    }

    const client = this.getClient();
    const updateData: Record<string, any> = { updated_at: new Date().toISOString() };

    if (data.name !== undefined) updateData.name = data.name;
    if (data.semester !== undefined) updateData.semester = data.semester;
    if (data.academic_year !== undefined) updateData.academic_year = data.academic_year;
    if (data.max_students !== undefined) updateData.max_students = data.max_students;
    if (data.schedule !== undefined) updateData.schedule = data.schedule;
    if (data.classroom !== undefined) updateData.classroom = data.classroom;
    if (data.status !== undefined) updateData.status = data.status;

    const { data: result, error } = await client
      .from('teaching_classes')
      .update(updateData)
      .eq('id', classId)
      .select()
      .single();

    if (error) {
      throw new Error(`更新班级失败: ${error.message}`);
    }

    return result;
  }

  async getClassById(classId: string, teacherId?: string): Promise<ClassDetail | null> {
    const client = this.getClient();

    const { data: classData, error } = await client
      .from('teaching_classes')
      .select('*')
      .eq('id', classId)
      .single();

    if (error || !classData) {
      return null;
    }

    const { data: teachersData } = await client
      .from('class_teachers')
      .select(`id, class_id, teacher_id, role, join_type, status, joined_at,
        user_accounts!class_teachers_teacher_id_fkey (id, nickname, real_name, email, avatar)`)
      .eq('class_id', classId)
      .eq('status', 'active')
      .order('joined_at', { ascending: true });

    const { count: studentCount } = await client
      .from('class_students')
      .select('*', { count: 'exact', head: true })
      .eq('class_id', classId)
      .eq('status', 'enrolled');

    let myRole: ClassTeacherRole | undefined;
    if (teacherId) {
      const { data: roleData } = await client
        .from('class_teachers')
        .select('role')
        .eq('class_id', classId)
        .eq('teacher_id', teacherId)
        .eq('status', 'active')
        .single();
      myRole = roleData?.role as ClassTeacherRole;
    }

    const teachers = (teachersData || []).map((row: any) => ({
      ...row,
      teacher: row.user_accounts,
    })).sort((a: any, b: any) => {
      if (a.role === 'head_teacher') return -1;
      if (b.role === 'head_teacher') return 1;
      return 0;
    });

    return {
      ...classData,
      my_role: myRole,
      student_count: studentCount || 0,
      teacher_count: teachers.length,
      teachers,
    };
  }

  async getTeacherClasses(teacherId: string): Promise<ClassCard[]> {
    const client = this.getClient();

    console.log('[ClassService] getTeacherClasses 查询参数:', { teacherId });

    // 第一步：查询教师的班级关联
    const { data, error } = await client
      .from('class_teachers')
      .select(`
        role,
        status,
        class_id,
        teaching_classes (
          id,
          name,
          semester,
          academic_year,
          student_count,
          join_code,
          status,
          created_at
        )
      `)
      .eq('teacher_id', teacherId)
      .eq('status', 'active');

    if (error) {
      console.error('[ClassService] getTeacherClasses error:', error);
      return [];
    }

    console.log('[ClassService] getTeacherClasses 原始查询结果:', data?.length || 0, '条记录');
    console.log('[ClassService] getTeacherClasses 原始数据:', JSON.stringify(data, null, 2));

    // 过滤出班级状态为 active 的记录
    const activeData = (data || []).filter((row: any) => 
      row.teaching_classes && row.teaching_classes.status === 'active'
    );

    console.log('[ClassService] getTeacherClasses 过滤后结果:', activeData?.length || 0, '条记录');

    if (activeData.length === 0) {
      return [];
    }

    const classIds = activeData.map((row: any) => row.teaching_classes.id);
    let teacherCounts: Record<string, number> = {};
    
    // 第二步：查询每个班级的教师数量
    const { data: countData } = await client
      .from('class_teachers')
      .select('class_id')
      .in('class_id', classIds)
      .eq('status', 'active');

    for (const row of countData || []) {
      teacherCounts[row.class_id] = (teacherCounts[row.class_id] || 0) + 1;
    }

    // 第三步：组装返回数据
    return activeData.map((row: any) => ({
      id: row.teaching_classes.id,
      name: row.teaching_classes.name,
      semester: row.teaching_classes.semester,
      academic_year: row.teaching_classes.academic_year,
      student_count: row.teaching_classes.student_count || 0,
      teacher_count: teacherCounts[row.teaching_classes.id] || 0,
      my_role: row.role,
      join_code: row.teaching_classes.join_code,
      status: row.teaching_classes.status,
      created_at: row.teaching_classes.created_at,
    }));
  }

  async deleteClass(classId: string, teacherId: string): Promise<boolean> {
    const hasAccess = await this.checkPermission(classId, teacherId, 'manage_class');
    if (!hasAccess) {
      throw new Error('没有权限删除班级');
    }

    const client = this.getClient();
    const { error } = await client
      .from('teaching_classes')
      .update({ status: 'deleted', updated_at: new Date().toISOString() })
      .eq('id', classId);

    return !error;
  }

  // ==================== 教师管理 ====================

  async inviteTeacher(
    classId: string,
    inviterId: string,
    data: InviteTeacherRequest
  ): Promise<ClassInvitation> {
    const hasAccess = await this.checkPermission(classId, inviterId, 'invite_teacher');
    if (!hasAccess) {
      throw new Error('只有班主任可以邀请教师');
    }

    const client = this.getClient();
    const invitationId = generateId('inv_');
    const inviteCode = generateInviteCode();

    const { data: result, error } = await client
      .from('class_invitations')
      .insert({
        id: invitationId,
        class_id: classId,
        inviter_id: inviterId,
        invitee_email: data.email,
        role: data.role,
        invite_code: inviteCode,
        status: 'pending',
      })
      .select()
      .single();

    if (error) {
      throw new Error(`创建邀请失败: ${error.message}`);
    }

    return result;
  }

  async acceptInvitation(inviteCode: string, teacherId: string): Promise<ClassTeacher> {
    const client = this.getClient();

    const { data: invitation } = await client
      .from('class_invitations')
      .select('*')
      .eq('invite_code', inviteCode)
      .eq('status', 'pending')
      .gt('expires_at', new Date().toISOString())
      .single();

    if (!invitation) {
      throw new Error('邀请不存在或已过期');
    }

    const { data: teacher } = await client
      .from('user_accounts')
      .select('email')
      .eq('id', teacherId)
      .single();

    if (teacher?.email !== invitation.invitee_email) {
      throw new Error('邀请邮箱与当前账号不匹配');
    }

    await client
      .from('class_invitations')
      .update({ status: 'accepted', handled_at: new Date().toISOString() })
      .eq('id', invitation.id);

    const { data: result, error: insertError } = await client
      .from('class_teachers')
      .insert({
        id: generateId('ct_'),
        class_id: invitation.class_id,
        teacher_id: teacherId,
        role: invitation.role,
        join_type: 'invited',
        invited_by: invitation.inviter_id,
        status: 'active',
      })
      .select()
      .single();

    if (insertError) {
      throw new Error(`加入班级失败: ${insertError.message}`);
    }

    return result;
  }

  async joinByJoinCode(
    joinCode: string,
    teacherId: string,
    role: ClassTeacherRole = 'assistant_teacher'
  ): Promise<ClassTeacher> {
    const client = this.getClient();

    const { data: classData } = await client
      .from('teaching_classes')
      .select('id')
      .eq('join_code', joinCode)
      .eq('status', 'active')
      .single();

    if (!classData) {
      throw new Error('班级不存在或加入码无效');
    }

    const { data: existing } = await client
      .from('class_teachers')
      .select('id')
      .eq('class_id', classData.id)
      .eq('teacher_id', teacherId)
      .maybeSingle();

    if (existing) {
      throw new Error('您已经是该班级的成员');
    }

    const { data: result, error } = await client
      .from('class_teachers')
      .insert({
        id: generateId('ct_'),
        class_id: classData.id,
        teacher_id: teacherId,
        role,
        join_type: 'invited',
        status: 'active',
      })
      .select()
      .single();

    if (error) {
      throw new Error(`加入班级失败: ${error.message}`);
    }

    return result;
  }

  async updateTeacherRole(
    classId: string,
    operatorId: string,
    data: UpdateTeacherRoleRequest
  ): Promise<ClassTeacher | null> {
    const hasAccess = await this.checkPermission(classId, operatorId, 'remove_teacher');
    if (!hasAccess) {
      throw new Error('只有班主任可以修改教师角色');
    }

    if (operatorId === data.teacher_id) {
      throw new Error('不能修改自己的角色');
    }

    const client = this.getClient();
    const { data: result, error } = await client
      .from('class_teachers')
      .update({ role: data.role, updated_at: new Date().toISOString() })
      .eq('class_id', classId)
      .eq('teacher_id', data.teacher_id)
      .eq('status', 'active')
      .select()
      .single();

    if (error) {
      throw new Error(`更新教师角色失败: ${error.message}`);
    }

    return result;
  }

  async removeTeacher(classId: string, operatorId: string, teacherId: string): Promise<boolean> {
    const hasAccess = await this.checkPermission(classId, operatorId, 'remove_teacher');
    if (!hasAccess) {
      throw new Error('只有班主任可以移除教师');
    }

    if (operatorId === teacherId) {
      throw new Error('不能移除自己');
    }

    const client = this.getClient();
    const { error } = await client
      .from('class_teachers')
      .update({ status: 'removed', updated_at: new Date().toISOString() })
      .eq('class_id', classId)
      .eq('teacher_id', teacherId)
      .eq('status', 'active');

    return !error;
  }

  // ==================== 学生管理 ====================

  async addStudents(
    classId: string,
    teacherId: string,
    studentIds: string[]
  ): Promise<{ added: number; skipped: number }> {
    const hasAccess = await this.checkPermission(classId, teacherId, 'manage_members');
    if (!hasAccess) {
      throw new Error('只有班主任可以添加学生');
    }

    const client = this.getClient();
    let added = 0;
    let skipped = 0;

    for (const studentId of studentIds) {
      const { data: existing } = await client
        .from('class_students')
        .select('id')
        .eq('class_id', classId)
        .eq('student_id', studentId)
        .maybeSingle();

      if (existing) {
        skipped++;
        continue;
      }

      const { error } = await client.from('class_students').insert({
        id: generateId('cs_'),
        class_id: classId,
        student_id: studentId,
        status: 'enrolled',
      });

      if (error) {
        skipped++;
      } else {
        added++;
      }
    }

    if (added > 0) {
      const { data: classData } = await client
        .from('teaching_classes')
        .select('student_count')
        .eq('id', classId)
        .single();

      if (classData) {
        await client
          .from('teaching_classes')
          .update({ student_count: (classData.student_count || 0) + added })
          .eq('id', classId);
      }
    }

    return { added, skipped };
  }

  async studentJoinByCode(joinCode: string, studentId: string): Promise<ClassStudent> {
    const client = this.getClient();

    const { data: classData } = await client
      .from('teaching_classes')
      .select('id, max_students, student_count')
      .eq('join_code', joinCode)
      .eq('status', 'active')
      .single();

    if (!classData) {
      throw new Error('班级不存在或加入码无效');
    }

    if (classData.max_students && classData.student_count >= classData.max_students) {
      throw new Error('班级人数已满');
    }

    const { data: existing } = await client
      .from('class_students')
      .select('id')
      .eq('class_id', classData.id)
      .eq('student_id', studentId)
      .maybeSingle();

    if (existing) {
      throw new Error('您已经是该班级的成员');
    }

    const { data: result, error } = await client
      .from('class_students')
      .insert({
        id: generateId('cs_'),
        class_id: classData.id,
        student_id: studentId,
        status: 'enrolled',
      })
      .select()
      .single();

    if (error) {
      throw new Error(`加入班级失败: ${error.message}`);
    }

    await client
      .from('teaching_classes')
      .update({ student_count: (classData.student_count || 0) + 1 })
      .eq('id', classData.id);

    return result;
  }

  async removeStudent(classId: string, teacherId: string, studentId: string): Promise<boolean> {
    const hasAccess = await this.checkPermission(classId, teacherId, 'manage_members');
    if (!hasAccess) {
      throw new Error('只有班主任可以移除学生');
    }

    const client = this.getClient();

    const { data: result } = await client
      .from('class_students')
      .update({ status: 'dropped' })
      .eq('class_id', classId)
      .eq('student_id', studentId)
      .eq('status', 'enrolled')
      .select('id')
      .maybeSingle();

    if (result) {
      const { data: classData } = await client
        .from('teaching_classes')
        .select('student_count')
        .eq('id', classId)
        .single();

      if (classData) {
        await client
          .from('teaching_classes')
          .update({ student_count: Math.max(0, (classData.student_count || 1) - 1) })
          .eq('id', classId);
      }
    }

    return !!result;
  }

  async getClassStudents(
    classId: string,
    teacherId: string,
    page: number = 1,
    pageSize: number = 20
  ): Promise<{ items: ClassStudent[]; total: number }> {
    const hasAccess = await this.checkPermission(classId, teacherId, 'view');
    if (!hasAccess) {
      throw new Error('没有权限查看班级成员');
    }

    const client = this.getClient();
    const offset = (page - 1) * pageSize;

    const { count } = await client
      .from('class_students')
      .select('*', { count: 'exact', head: true })
      .eq('class_id', classId)
      .eq('status', 'enrolled');

    const { data, error } = await client
      .from('class_students')
      .select(`id, class_id, student_id, status, enrolled_at,
        user_accounts!class_students_student_id_fkey (id, nickname, real_name, email, avatar, identity_number)`)
      .eq('class_id', classId)
      .eq('status', 'enrolled')
      .order('enrolled_at', { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (error) {
      return { items: [], total: 0 };
    }

    return {
      items: (data || []).map((row: any) => ({
        ...row,
        student: row.user_accounts,
      })),
      total: count || 0,
    };
  }

  // ==================== 权限检查 ====================

  async checkPermission(
    classId: string,
    teacherId: string,
    permission: ClassPermission
  ): Promise<boolean> {
    const client = this.getClient();

    const { data, error } = await client
      .from('class_teachers')
      .select('role')
      .eq('class_id', classId)
      .eq('teacher_id', teacherId)
      .eq('status', 'active')
      .maybeSingle();

    if (error || !data) {
      return false;
    }

    return hasPermission(data.role as ClassTeacherRole, permission);
  }

  async getTeacherRole(classId: string, teacherId: string): Promise<ClassTeacherRole | null> {
    const client = this.getClient();

    const { data } = await client
      .from('class_teachers')
      .select('role')
      .eq('class_id', classId)
      .eq('teacher_id', teacherId)
      .eq('status', 'active')
      .maybeSingle();

    return (data?.role as ClassTeacherRole) || null;
  }

  // ==================== 班级公告管理 ====================

  async createAnnouncement(
    classId: string,
    authorId: string,
    data: import('./types').CreateAnnouncementRequest
  ): Promise<import('./types').ClassAnnouncement> {
    const hasAccess = await this.checkPermission(classId, authorId, 'manage_content');
    if (!hasAccess) {
      throw new Error('没有权限发布公告');
    }

    const client = this.getClient();
    const id = generateId('ann_');
    const now = new Date().toISOString();

    const { data: result, error } = await client
      .from('class_announcements')
      .insert({
        id,
        class_id: classId,
        author_id: authorId,
        title: data.title,
        content: data.content,
        type: data.type,
        priority: data.priority || 'normal',
        attachments: data.attachments || null,
        status: data.status || 'published',
        published_at: data.status === 'published' || !data.status ? now : null,
        created_at: now,
      })
      .select()
      .single();

    if (error) {
      throw new Error(`创建公告失败: ${error.message}`);
    }

    return result;
  }

  async getAnnouncements(
    classId: string,
    userId: string,
    options?: {
      type?: import('./types').AnnouncementType;
      status?: import('./types').AnnouncementStatus;
      page?: number;
      pageSize?: number;
    }
  ): Promise<{ items: import('./types').ClassAnnouncement[]; total: number }> {
    const hasAccess = await this.checkPermission(classId, userId, 'view');
    if (!hasAccess) {
      throw new Error('没有权限查看班级公告');
    }

    const client = this.getClient();
    const page = options?.page || 1;
    const pageSize = options?.pageSize || 20;
    const offset = (page - 1) * pageSize;

    let query = client
      .from('class_announcements')
      .select(`id, class_id, author_id, title, content, type, priority, attachments, status,
        published_at, created_at, updated_at,
        user_accounts!class_announcements_author_id_fkey (id, nickname, real_name, avatar)`,
        { count: 'exact' })
      .eq('class_id', classId)
      .order('created_at', { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (options?.type) {
      query = query.eq('type', options.type);
    }
    if (options?.status) {
      query = query.eq('status', options.status);
    }

    const { data, count, error } = await query;

    if (error) {
      return { items: [], total: 0 };
    }

    return {
      items: (data || []).map((row: any) => ({
        ...row,
        author: row.user_accounts,
      })),
      total: count || 0,
    };
  }

  async deleteAnnouncement(
    classId: string,
    announcementId: string,
    operatorId: string
  ): Promise<boolean> {
    const hasAccess = await this.checkPermission(classId, operatorId, 'manage_content');
    if (!hasAccess) {
      throw new Error('没有权限删除公告');
    }

    const client = this.getClient();
    const { error } = await client
      .from('class_announcements')
      .delete()
      .eq('id', announcementId)
      .eq('class_id', classId);

    return !error;
  }

  async markAnnouncementRead(announcementId: string, userId: string): Promise<boolean> {
    const client = this.getClient();

    const { error } = await client
      .from('announcement_read_records')
      .upsert({
        announcement_id: announcementId,
        user_id: userId,
        read_at: new Date().toISOString(),
      }, {
        onConflict: 'announcement_id,user_id',
      });

    return !error;
  }

  // ==================== 内容管理 ====================

  async getClassContents(
    classId: string,
    teacherId: string,
    options?: {
      type?: string;
      status?: string;
      page?: number;
      pageSize?: number;
    }
  ): Promise<{ items: any[]; total: number }> {
    console.log('[getClassContents] 开始查询, classId:', classId, 'teacherId:', teacherId);
    
    const hasAccess = await this.checkPermission(classId, teacherId, 'view');
    console.log('[getClassContents] 权限检查结果:', hasAccess);
    
    if (!hasAccess) {
      throw new Error('没有权限查看班级内容');
    }

    const client = this.getClient();
    const page = options?.page || 1;
    const pageSize = options?.pageSize || 20;
    const offset = (page - 1) * pageSize;

    let query = client
      .from('class_contents')
      .select('*', { count: 'exact' })
      .eq('class_id', classId)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (options?.type) {
      query = query.eq('content_type', options.type);
    }
    if (options?.status) {
      query = query.eq('status', options.status);
    }

    const { data, count, error } = await query;
    
    console.log('[getClassContents] 查询结果, count:', count, 'error:', error);
    console.log('[getClassContents] data:', JSON.stringify(data));

    if (error) {
      console.error('查询班级内容失败:', error);
      return { items: [], total: 0 };
    }

    if (!data || data.length === 0) {
      return { items: [], total: count || 0 };
    }

    // 获取内容详情
    const contentDetails = await this.getContentDetails(data);
    console.log('[getClassContents] 内容详情:', JSON.stringify(contentDetails));

    // 合并数据
    const items = data.map(item => ({
      ...item,
      content_detail: contentDetails[`${item.content_type}_${item.content_id}`] || null,
    }));

    return { items, total: count || 0 };
  }

  // 获取内容详情（教材、实训、作业等）
  private async getContentDetails(contents: any[]): Promise<Record<string, any>> {
    const client = this.getClient();
    const details: Record<string, any> = {};

    // 按 content_type 分组
    const textbookIds = contents.filter(c => c.content_type === 'textbook').map(c => c.content_id);
    const trainingIds = contents.filter(c => c.content_type === 'training').map(c => c.content_id);
    const assignmentIds = contents.filter(c => c.content_type === 'assignment').map(c => c.content_id);

    // 查询教材详情
    if (textbookIds.length > 0) {
      const { data: textbooks } = await client
        .from('textbooks')
        .select('id, title, description, cover_image, author_id, status, created_at')
        .in('id', textbookIds);
      
      textbooks?.forEach(t => {
        details[`textbook_${t.id}`] = t;
      });
    }

    // 查询实训详情
    if (trainingIds.length > 0) {
      const { data: trainings } = await client
        .from('training_scenarios')
        .select('id, title, description, cover_image, status, created_at')
        .in('id', trainingIds);
      
      trainings?.forEach(t => {
        details[`training_${t.id}`] = t;
      });
    }

    // 查询作业详情
    if (assignmentIds.length > 0) {
      const { data: assignments } = await client
        .from('assignments')
        .select('id, title, description, status, created_at')
        .in('id', assignmentIds);
      
      assignments?.forEach(a => {
        details[`assignment_${a.id}`] = a;
      });
    }

    return details;
  }

  async publishContent(
    classId: string,
    teacherId: string,
    data: {
      content_type: string;
      content_id: string;
      title?: string;
      description?: string;
    }
  ): Promise<any> {
    const hasAccess = await this.checkPermission(classId, teacherId, 'manage_content');
    if (!hasAccess) {
      throw new Error('没有权限发布内容');
    }

    const client = this.getClient();
    const id = generateId('cc_');

    const { data: result, error } = await client
      .from('class_contents')
      .insert({
        id,
        class_id: classId,
        content_type: data.content_type,
        content_id: data.content_id,
        title: data.title,
        description: data.description,
        publisher_id: teacherId,
        status: 'active',
      })
      .select()
      .single();

    if (error) {
      throw new Error(`发布内容失败: ${error.message}`);
    }

    return result;
  }

  async removeContent(
    classId: string,
    contentId: string,
    contentType: string,
    teacherId: string
  ): Promise<boolean> {
    const hasAccess = await this.checkPermission(classId, teacherId, 'manage_content');
    if (!hasAccess) {
      throw new Error('没有权限移除内容');
    }

    const client = this.getClient();
    const { error } = await client
      .from('class_contents')
      .update({ status: 'removed' })
      .eq('id', contentId)
      .eq('class_id', classId);

    return !error;
  }

  // ==================== 数据分析 ====================

  async getClassLearningStatistics(
    classId: string,
    teacherId: string
  ): Promise<{
    totalStudents: number;
    activeStudents: number;
    averageProgress: number;
    completionRate: number;
    recentActivities: Array<{
      studentId: string;
      studentName: string;
      activity: string;
      timestamp: string;
    }>;
  }> {
    const hasAccess = await this.checkPermission(classId, teacherId, 'view');
    if (!hasAccess) {
      throw new Error('没有权限查看班级统计');
    }

    const client = this.getClient();

    const { count: totalStudents } = await client
      .from('class_students')
      .select('*', { count: 'exact', head: true })
      .eq('class_id', classId)
      .eq('status', 'enrolled');

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: activeStudentIds } = await client
      .from('student_learning_records')
      .select('student_id')
      .eq('class_id', classId)
      .gte('created_at', sevenDaysAgo);

    const uniqueActiveStudents = new Set(activeStudentIds?.map((r: any) => r.student_id) || []);

    const { data: progressData } = await client
      .from('student_learning_records')
      .select('progress')
      .eq('class_id', classId);

    const averageProgress = progressData && progressData.length > 0
      ? progressData.reduce((sum: number, r: any) => sum + (r.progress || 0), 0) / progressData.length
      : 0;

    const { data: completionData } = await client
      .from('student_learning_records')
      .select('student_id')
      .eq('class_id', classId)
      .eq('progress', 100);

    const completedStudentIds = new Set(completionData?.map((r: any) => r.student_id) || []);
    const completionRate = (totalStudents || 0) > 0
      ? (completedStudentIds.size / totalStudents) * 100
      : 0;

    const { data: recentData } = await client
      .from('student_learning_records')
      .select(`student_id, activity_type, created_at,
        user_accounts!student_learning_records_student_id_fkey (nickname, real_name)`)
      .eq('class_id', classId)
      .order('created_at', { ascending: false })
      .limit(10);

    const recentActivities = (recentData || []).map((r: any) => ({
      studentId: r.student_id,
      studentName: r.user_accounts?.real_name || r.user_accounts?.nickname || '未知',
      activity: r.activity_type || '学习',
      timestamp: r.created_at,
    }));

    return {
      totalStudents: totalStudents || 0,
      activeStudents: uniqueActiveStudents.size,
      averageProgress: Math.round(averageProgress * 10) / 10,
      completionRate: Math.round(completionRate * 10) / 10,
      recentActivities,
    };
  }

  async getStudentLearningOverview(
    classId: string,
    studentId: string,
    teacherId: string
  ): Promise<{
    studentId: string;
    studentName: string;
    totalProgress: number;
    completedContents: number;
    totalContents: number;
    learningTime: number;
    lastActiveAt: string | null;
    strengths: string[];
    improvements: string[];
  } | null> {
    const hasAccess = await this.checkPermission(classId, teacherId, 'view');
    if (!hasAccess) {
      throw new Error('没有权限查看学生数据');
    }

    const client = this.getClient();

    const { data: student } = await client
      .from('user_accounts')
      .select('id, nickname, real_name')
      .eq('id', studentId)
      .single();

    if (!student) {
      return null;
    }

    const { data: learningRecords } = await client
      .from('student_learning_records')
      .select('*')
      .eq('class_id', classId)
      .eq('student_id', studentId);

    const totalProgress = learningRecords && learningRecords.length > 0
      ? learningRecords.reduce((sum: number, r: any) => sum + (r.progress || 0), 0) / learningRecords.length
      : 0;

    const { count: totalContents } = await client
      .from('class_contents')
      .select('*', { count: 'exact', head: true })
      .eq('class_id', classId)
      .eq('status', 'active');

    const completedContents = learningRecords?.filter((r: any) => r.progress === 100).length || 0;
    const learningTime = learningRecords?.reduce((sum: number, r: any) => sum + (r.duration || 0), 0) || 0;
    const lastActiveAt = learningRecords && learningRecords.length > 0
      ? learningRecords.sort((a: any, b: any) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )[0].created_at
      : null;

    return {
      studentId: student.id,
      studentName: student.real_name || student.nickname || '未知',
      totalProgress: Math.round(totalProgress * 10) / 10,
      completedContents,
      totalContents: totalContents || 0,
      learningTime,
      lastActiveAt,
      strengths: [],
      improvements: [],
    };
  }
}

// 导出单例
let classServiceInstance: ClassService | null = null;

export function getClassService(): ClassService {
  if (!classServiceInstance) {
    classServiceInstance = new ClassService();
  }
  return classServiceInstance;
}
