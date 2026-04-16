/**
 * OBE工程认证专业建设系统 - 核心服务层
 */

import type {
  Major,
  TrainingGoal,
  GraduateRequirement,
  Indicator,
  Course,
  CourseObjective,
  CoursePrerequisite,
  GoalGrMapping,
  CourseIndicatorSupport,
  CreateMajorRequest,
  UpdateMajorRequest,
  ValidationResult,
  ValidationError,
  ValidationWarning,
} from './types';
import { STANDARD_GRADUATE_REQUIREMENTS, STANDARD_INDICATORS } from './constants';

import { SupabasePool, getSupabasePool } from '@/storage/database/supabase-pool';
import { getSupabaseClient } from '@/storage/database';

// 数据库连接池（使用 Supabase Pool）
let pool: SupabasePool | null = null;

/**
 * 转换数据库行为前端期望的格式
 * 1. 蛇形命名 → 驼峰命名
 * 2. 数值ID → 字符串ID
 */
function transformGoal(row: any): TrainingGoal {
  return {
    id: String(row.id),
    majorId: row.major_id,
    major_id: row.major_id,
    tenantId: row.tenant_id,
    tenant_id: row.tenant_id,
    content: row.content,
    version: row.version,
    isActive: row.is_active,
    is_active: row.is_active,
    orderIndex: row.order_index,
    order_index: row.order_index,
    createdAt: row.created_at,
    created_at: row.created_at,
    updatedAt: row.updated_at,
    updated_at: row.updated_at,
  };
}

function transformGR(row: any): GraduateRequirement {
  return {
    id: String(row.id),
    code: row.code,
    name: row.name,
    description: row.description,
    weight: row.weight,
    orderIndex: row.order_index,
  };
}

function transformMapping(row: any): GoalGrMapping {
  return {
    id: String(row.id),
    goalId: String(row.goal_id),
    grId: String(row.gr_id),
    tenantId: row.tenant_id,
    level: row.level,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

export function getMajorDbPool(): SupabasePool {
  if (!pool) {
    pool = getSupabasePool();
  }
  return pool;
}

// 保持向后兼容的类型别名
export type Pool = SupabasePool;

// ==================== 专业管理服务 ====================

export class MajorService {
  private pool: Pool;

  constructor() {
    this.pool = getMajorDbPool();
  }

  /** 创建专业 */
  async create(tenantId: string, data: CreateMajorRequest, creatorId?: string): Promise<Major> {
    // 生成专业 ID
    const id = `major_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 10)}`;
    
    // 直接使用 Supabase 客户端，避免 SQL 解析问题
    const { getSupabaseClient } = await import('@/storage/database');
    const client = getSupabaseClient();
    
    const { data: majorData, error: insertError } = await client
      .from('majors')
      .insert({
        id,
        tenant_id: tenantId,
        organization_id: data.organizationId || null,
        name: data.name,
        code: data.code || null,
        level: data.level || null,
        description: data.description || null,
        status: 'draft',
      })
      .select('id')
      .single();

    if (insertError) {
      console.error('[MajorService.create] 插入失败:', insertError);
      throw insertError;
    }

    const majorId = majorData.id;

    // 自动添加创建者为管理员
    if (creatorId) {
      await majorManagerService.addManager({
        majorId,
        userId: creatorId,
        tenantId,
        roleType: 'creator',
        permissions: ['read', 'write', 'delete', 'manage_managers'],
      });
    }

    return this.getById(majorId) as Promise<Major>;
  }

  /** 获取专业详情 */
  async getById(id: string): Promise<Major | null> {
    // 直接使用 Supabase 客户端，避免 SQL 解析问题
    const { getSupabaseClient } = await import('@/storage/database');
    const client = getSupabaseClient();
    
    const { data, error } = await client
      .from('majors')
      .select('*')
      .eq('id', id)
      .single();
    
    if (error) {
      console.error('[MajorService.getById] 查询错误:', error);
      return null;
    }
    
    return data as Major;
  }

  /** 获取租户下的专业列表 */
  async listByTenant(tenantId: string): Promise<Major[]> {
    const { getSupabaseClient } = await import('@/storage/database');
    const client = getSupabaseClient();
    
    const { data, error } = await client
      .from('majors')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false });
    
    if (error) {
      console.error('[MajorService.listByTenant] 查询失败:', error);
      return [];
    }
    return data || [];
  }

  /**
   * 根据用户权限获取专业列表
   * @param params.userId 用户ID
   * @param params.tenantId 租户ID
   * @param params.userType 用户类型
   * @param params.organizationId 用户所属组织ID（可选）
   */
  async listByUserPermission(params: {
    userId: string;
    tenantId: string;
    userType: string;
    organizationId?: string;
  }): Promise<Major[]> {
    const { userId, tenantId, userType, organizationId } = params;
    
    // 直接使用 Supabase 客户端
    const { getSupabaseClient } = await import('@/storage/database');
    const client = getSupabaseClient();

    // 1. 平台管理员：看所有专业
    if (userType === 'platform_admin') {
      return this.listByTenant(tenantId);
    }

    // 2. 学校管理员（tenant_admin）：看本租户所有专业
    if (userType === 'tenant_admin') {
      return this.listByTenant(tenantId);
    }

    // 3. 学院负责人（college_admin）：看本学院所有专业
    if (userType === 'college_admin' && organizationId) {
      const { data, error } = await client
        .from('majors')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });
      
      if (error) {
        console.error('[MajorService.listByUserPermission] 查询失败:', error);
        return [];
      }
      return data || [];
    }

    // 4. 检查用户是否是某个专业的负责人（通过 major_managers 表）
    // 无论 user_type 是什么，只要在 major_managers 表中有记录，就能看到管理的专业
    const managedMajorIds = await majorManagerService.listManagedMajorIds(userId);
    
    if (managedMajorIds.length > 0) {
      const { data, error } = await client
        .from('majors')
        .select('*')
        .eq('tenant_id', tenantId)
        .in('id', managedMajorIds)
        .order('created_at', { ascending: false });
      
      if (error) {
        console.error('[MajorService.listByUserPermission] 查询管理专业失败:', error);
        return [];
      }
      return data || [];
    }

    // 5. 其他用户（teacher, student, user）：如果没有管理的专业，返回空
    // 如果有课程负责人或学生-专业关联表，可以在这里扩展

    return [];
  }

  /** 更新专业 */
  async update(id: string, data: UpdateMajorRequest): Promise<Major> {
    const fields: string[] = [];
    const values: (string | number | undefined)[] = [];
    let paramIndex = 1;

    if (data.name !== undefined) {
      fields.push(`name = $${paramIndex++}`);
      values.push(data.name);
    }
    if (data.code !== undefined) {
      fields.push(`code = $${paramIndex++}`);
      values.push(data.code);
    }
    if (data.level !== undefined) {
      fields.push(`level = $${paramIndex++}`);
      values.push(data.level);
    }
    if (data.totalCredit !== undefined) {
      fields.push(`total_credit = $${paramIndex++}`);
      values.push(data.totalCredit);
    }
    if (data.totalHour !== undefined) {
      fields.push(`total_hour = $${paramIndex++}`);
      values.push(data.totalHour);
    }
    if (data.description !== undefined) {
      fields.push(`description = $${paramIndex++}`);
      values.push(data.description);
    }
    if (data.status !== undefined) {
      fields.push(`status = $${paramIndex++}`);
      values.push(data.status);
    }

    fields.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(id);

    await this.pool.query(
      `UPDATE majors SET ${fields.join(', ')} WHERE id = $${paramIndex}`,
      values
    );

    return this.getById(id) as Promise<Major>;
  }

  /** 删除专业 */
  async delete(id: string): Promise<void> {
    await this.pool.query(`DELETE FROM majors WHERE id = $1`, [id]);
  }
}

// ==================== 培养目标服务 ====================

export class TrainingGoalService {
  private pool: Pool;

  constructor() {
    this.pool = getMajorDbPool();
  }

  /** 创建培养目标 */
  async create(majorId: string, tenantId: string, content: string, version?: string): Promise<TrainingGoal> {
    const result = await this.pool.query<{ id: string }>(
      `INSERT INTO training_goals (major_id, tenant_id, content, version)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [majorId, tenantId, content, version || 'v1.0']
    );

    return this.getById(result.rows[0].id);
  }

  /** 批量创建培养目标 */
  async createBatch(majorId: string, tenantId: string, goals: string[], version?: string): Promise<TrainingGoal[]> {
    const results: TrainingGoal[] = [];
    for (let i = 0; i < goals.length; i++) {
      const result = await this.pool.query<{ id: string }>(
        `INSERT INTO training_goals (major_id, tenant_id, content, version, order_index)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [majorId, tenantId, goals[i], version || 'v1.0', i + 1]
      );
      results.push(await this.getById(result.rows[0].id));
    }
    return results;
  }

  /** 获取培养目标详情 */
  async getById(id: string): Promise<TrainingGoal> {
    const result = await this.pool.query(
      `SELECT * FROM training_goals WHERE id = $1`,
      [id]
    );
    return result.rows[0];
  }

  /** 获取专业的培养目标列表 */
  async listByMajor(majorId: string): Promise<TrainingGoal[]> {
    const result = await this.pool.query(
      `SELECT * FROM training_goals WHERE major_id = $1 ORDER BY order_index ASC`,
      [majorId]
    );
    return result.rows.map(transformGoal);
  }

  /** 更新培养目标 */
  async update(id: string, content: string): Promise<TrainingGoal> {
    await this.pool.query(
      `UPDATE training_goals SET content = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [content, id]
    );
    return this.getById(id);
  }

  /** 删除培养目标 */
  async delete(id: string): Promise<void> {
    await this.pool.query(`DELETE FROM training_goals WHERE id = $1`, [id]);
  }
}

// ==================== 毕业要求服务 ====================

export class GraduateRequirementService {
  private pool: Pool;
  private client = getSupabaseClient();

  constructor() {
    this.pool = getMajorDbPool();
  }

  /** 获取所有毕业要求（12项标准） */
  async listAll(): Promise<GraduateRequirement[]> {
    const result = await this.pool.query(
      `SELECT * FROM graduate_requirements ORDER BY order_index ASC`
    );
    return result.rows.map(transformGR);
  }

  /** 获取某专业的毕业要求 */
  async listByMajor(majorId: string): Promise<GraduateRequirement[]> {
    const { data, error } = await this.client
      .from('graduate_requirements')
      .select('*')
      .eq('major_id', majorId)
      .order('order_index');
    
    if (error) {
      console.error('[GraduateRequirementService.listByMajor] 查询失败:', error);
      return [];
    }
    
    return (data || []).map(transformGR);
  }

  /** 根据代码获取毕业要求 */
  async getByCode(code: string): Promise<GraduateRequirement | null> {
    const result = await this.pool.query(
      `SELECT * FROM graduate_requirements WHERE code = $1`,
      [code]
    );
    return result.rows[0] || null;
  }
}

// ==================== 指标点服务 ====================

export class IndicatorService {
  private pool: Pool;
  private client = getSupabaseClient();

  constructor() {
    this.pool = getMajorDbPool();
  }

  /** 获取所有指标点（返回固定常量） */
  async listAll(): Promise<Indicator[]> {
    // 直接返回固定常量，类型转换以适配 Indicator 接口
    const indicators = STANDARD_INDICATORS.map(ind => ({
      id: String(ind.id),
      code: ind.code,
      name: ind.name,
      description: ind.description,
      grId: ind.grId,
      grCode: ind.grCode,
      grName: STANDARD_GRADUATE_REQUIREMENTS.find(g => g.id === ind.grId)?.name || '',
      orderIndex: ((ind.id - 1) % 3) + 1,
      threshold: 'M',
      gr_id: String(ind.grId),
      gr_code: ind.grCode,
      gr_name: STANDARD_GRADUATE_REQUIREMENTS.find(g => g.id === ind.grId)?.name || '',
      order_index: ((ind.id - 1) % 3) + 1,
    }));
    return indicators as unknown as Indicator[];
  }

  /** 获取某专业下的所有指标点（返回固定常量，忽略 majorId） */
  async listByMajor(majorId: string): Promise<Indicator[]> {
    // 指标点是固定的，与专业无关
    return this.listAll();
  }

  /** 获取某毕业要求下的指标点（使用常量） */
  async listByGr(grId: string): Promise<Indicator[]> {
    const grIdNum = parseInt(grId) || parseInt(String(grId).replace(/\D/g, ''));
    const indicators = STANDARD_INDICATORS.filter(ind => ind.grId === grIdNum);
    return indicators.map(ind => ({
      id: String(ind.id),
      grId: String(ind.grId),
      code: ind.code,
      name: ind.name,
      description: ind.description,
      threshold: 0.65,
      orderIndex: ((ind.id - 1) % 3) + 1,
    })) as Indicator[];
  }

  /** 根据代码获取指标点（使用常量） */
  async getByCode(code: string): Promise<Indicator | null> {
    const ind = STANDARD_INDICATORS.find(i => i.code === code);
    if (!ind) return null;
    return {
      id: String(ind.id),
      grId: String(ind.grId),
      code: ind.code,
      name: ind.name,
      description: ind.description,
      threshold: 0.65,
      orderIndex: ((ind.id - 1) % 3) + 1,
    } as Indicator;
  }
}

// ==================== 映射关系服务 ====================

export class MappingService {
  private pool: Pool;
  private client = getSupabaseClient();

  constructor() {
    this.pool = getMajorDbPool();
  }

  /** 创建培养目标-毕业要求映射 */
  async createGoalGrMapping(
    goalId: string,
    grId: string,
    tenantId: string,
    level: 'H' | 'M' | 'L',
    reason?: string
  ): Promise<GoalGrMapping> {
    const result = await this.pool.query<{ id: string }>(
      `INSERT INTO goal_gr_mappings (goal_id, gr_id, tenant_id, level, reason)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [goalId, grId, tenantId, level, reason || null]
    );

    return this.getGoalGrMappingById(result.rows[0].id);
  }

  /** 批量创建映射 */
  async createGoalGrMappings(mappings: Array<{
    goalId: string;
    grId: string;
    tenantId: string;
    level: 'H' | 'M' | 'L';
    reason?: string;
  }>): Promise<GoalGrMapping[]> {
    const results: GoalGrMapping[] = [];
    for (const mapping of mappings) {
      const result = await this.createGoalGrMapping(
        mapping.goalId,
        mapping.grId,
        mapping.tenantId,
        mapping.level,
        mapping.reason
      );
      results.push(result);
    }
    return results;
  }

  /** 获取映射详情 */
  async getGoalGrMappingById(id: string): Promise<GoalGrMapping> {
    const result = await this.pool.query(
      `SELECT * FROM goal_gr_mappings WHERE id = $1`,
      [id]
    );
    return result.rows[0];
  }

  /** 获取培养目标的所有映射 */
  async listByGoal(goalId: string): Promise<GoalGrMapping[]> {
    // 使用 Supabase 客户端避免 JOIN 问题
    const { data: mappings } = await this.client
      .from('goal_gr_mappings')
      .select('*')
      .eq('goal_id', goalId);
    
    if (!mappings || mappings.length === 0) return [];
    
    const grIds = [...new Set(mappings.map(m => String(m.gr_id)))];
    const { data: grs } = await this.client
      .from('graduate_requirements')
      .select('id, code, name, order_index')
      .in('id', grIds);
    
    const grMap = new Map((grs || []).map(gr => [String(gr.id), gr]));
    
    return mappings.map(m => ({
      ...m,
      gr_code: grMap.get(String(m.gr_id))?.code || '',
      gr_name: grMap.get(String(m.gr_id))?.name || '',
    }));
  }

  /** 获取培养目标的所有映射（别名） */
  async getMappingsByGoal(goalId: string): Promise<GoalGrMapping[]> {
    return this.listByGoal(goalId);
  }

  /** 获取专业的映射矩阵 */
  async getMappingMatrix(majorId: string): Promise<{
    goals: TrainingGoal[];
    grs: GraduateRequirement[];
    mappings: GoalGrMapping[];
  }> {
    // 使用 Supabase 客户端直接查询
    const { data: goals } = await this.client
      .from('training_goals')
      .select('*')
      .eq('major_id', majorId)
      .order('order_index');

    // 使用固定常量作为毕业要求（不再从数据库查询）
    const grs = STANDARD_GRADUATE_REQUIREMENTS.map((gr, idx) => ({
      id: String(gr.id),
      code: gr.code,
      name: gr.name,
      orderIndex: idx + 1,
      content: gr.name,
      majorId: majorId,
      tenantId: '',
      createdAt: new Date().toISOString(),
    })) as unknown as GraduateRequirement[];

    const goalIds = (goals || []).map(g => g.id);
    const { data: mappings } = await this.client
      .from('goal_gr_mappings')
      .select('*')
      .in('goal_id', goalIds);

    // 转换字段名：同时提供驼峰和蛇形命名（兼容性）
    const transformedGoals = (goals || []).map(transformGoal);
    const transformedMappings = (mappings || []).map(transformMapping);

    return { goals: transformedGoals, grs, mappings: transformedMappings };
  }

  /** 更新映射强度 */
  async updateGoalGrMapping(id: string, level: 'H' | 'M' | 'L', reason?: string): Promise<GoalGrMapping> {
    await this.pool.query(
      `UPDATE goal_gr_mappings SET level = $1, reason = $2 WHERE id = $3`,
      [level, reason || null, id]
    );
    return this.getGoalGrMappingById(id);
  }

  /** 删除映射 */
  async deleteGoalGrMapping(id: string): Promise<void> {
    await this.pool.query(`DELETE FROM goal_gr_mappings WHERE id = $1`, [id]);
  }

  /** 获取特定映射 */
  async getMappingByGoalAndGR(goalId: string, grId: string): Promise<GoalGrMapping | null> {
    const result = await this.pool.query(
      `SELECT * FROM goal_gr_mappings WHERE goal_id = $1 AND gr_id = $2`,
      [goalId, grId]
    );
    if (result.rows.length === 0) return null;
    return transformMapping(result.rows[0]);
  }

  /** 清除专业的所有映射 */
  async clearMappingsByMajor(majorId: string): Promise<void> {
    // 使用 Supabase 客户端
    const { data: goals } = await this.client
      .from('training_goals')
      .select('id')
      .eq('major_id', majorId);
    
    if (goals && goals.length > 0) {
      const goalIds = goals.map(g => g.id);
      await this.client
        .from('goal_gr_mappings')
        .delete()
        .in('goal_id', goalIds);
    }
  }
}

// ==================== 课程服务 ====================

export class CourseService {
  private pool: Pool;
  private client = getSupabaseClient();

  constructor() {
    this.pool = getMajorDbPool();
  }

  /** 创建课程 */
  async create(data: {
    tenantId: string;
    majorId: string;  // 添加 majorId 参数
    name: string;
    code?: string;
    type?: string;
    category?: string;
    credits?: number;
    theoryHours?: number;
    practiceHours?: number;
    semester?: string;
    description?: string;
  }): Promise<Course> {
    // 生成课程 ID
    const id = `course_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;
    
    const result = await this.pool.query<{ id: string }>(
      `INSERT INTO courses (id, major_id, tenant_id, name, code, type, category, credits, theory_hours, practice_hours, total_hours, semester, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING id`,
      [
        id,
        data.majorId,  // 使用 majorId
        data.tenantId,
        data.name,
        data.code || null,
        data.type || 'required',
        data.category || null,
        data.credits || 0,
        data.theoryHours || 0,
        data.practiceHours || 0,
        (data.theoryHours || 0) + (data.practiceHours || 0),
        data.semester || null,
        data.description || null,
      ]
    );

    return this.getById(result.rows[0].id);
  }

  /** 获取课程详情 */
  async getById(id: string): Promise<Course> {
    const result = await this.pool.query(
      `SELECT * FROM courses WHERE id = $1`,
      [id]
    );
    return result.rows[0];
  }

  /** 获取租户下的课程列表（仅用于管理目的） */
  async listByTenant(tenantId: string): Promise<Course[]> {
    const result = await this.pool.query(
      `SELECT * FROM courses WHERE tenant_id = $1 ORDER BY semester, created_at DESC`,
      [tenantId]
    );
    return result.rows;
  }

  /** 按类型获取课程（按租户） */
  async listByType(tenantId: string, type: string): Promise<Course[]> {
    const result = await this.pool.query(
      `SELECT * FROM courses WHERE tenant_id = $1 AND type = $2 ORDER BY semester, created_at DESC`,
      [tenantId, type]
    );
    return result.rows;
  }

  /** 按专业获取课程（推荐使用） */
  async listByMajor(majorId: string): Promise<Course[]> {
    try {
      const result = await this.pool.query(
        `SELECT * FROM courses WHERE major_id = $1 ORDER BY semester, created_at DESC`,
        [majorId]
      );
      console.log(`[CourseService.listByMajor] majorId=${majorId}, count=${result.rows.length}`);
      return result.rows;
    } catch (error) {
      // 如果 major_id 列不存在，回退到查询所有课程
      console.error('[CourseService.listByMajor] 查询失败，尝试回退查询:', error);
      try {
        const fallbackResult = await this.pool.query(
          `SELECT * FROM courses ORDER BY semester, created_at DESC`
        );
        console.log(`[CourseService.listByMajor] 回退查询 count=${fallbackResult.rows.length}`);
        return fallbackResult.rows;
      } catch (fallbackError) {
        console.error('[CourseService.listByMajor] 回退查询也失败:', fallbackError);
        return [];
      }
    }
  }

  /** 删除专业的所有课程 */
  async deleteByMajor(majorId: string): Promise<void> {
    if (!majorId) {
      console.warn('[CourseService.deleteByMajor] majorId is empty, skipping delete');
      return;
    }
    const { error } = await this.client
      .from('courses')
      .delete()
      .eq('major_id', majorId);
    if (error) {
      console.error('[CourseService.deleteByMajor] 删除失败:', error);
    }
  }

  /** 更新课程 */
  async update(id: string, data: Partial<Course>): Promise<Course> {
    const fields: string[] = [];
    const values: (string | number | boolean | Date | undefined)[] = [];
    let paramIndex = 1;

    const allowedFields = ['name', 'code', 'type', 'category', 'credits', 'theory_hours', 'practice_hours', 'semester', 'description'];
    for (const field of allowedFields) {
      const value = data[field as keyof Course];
      if (value !== undefined) {
        fields.push(`${field} = $${paramIndex++}`);
        values.push(value);
      }
    }

    if (fields.length === 0) return this.getById(id);

    fields.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(id);

    await this.pool.query(
      `UPDATE courses SET ${fields.join(', ')} WHERE id = $${paramIndex}`,
      values
    );

    return this.getById(id);
  }

  /** 删除课程 */
  async delete(id: string): Promise<void> {
    await this.pool.query(`DELETE FROM courses WHERE id = $1`, [id]);
  }

  /** 创建先修关系 */
  async createPrerequisite(data: {
    tenantId: string;
    courseId: string;
    preCourseId: string;
    type: 'required' | 'recommended' | 'optional';
  }): Promise<CoursePrerequisite> {
    // 生成ID
    const id = `prereq_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;

    const result = await this.pool.query(
      `INSERT INTO course_prerequisites (id, course_id, pre_course_id, tenant_id, type)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [id, data.courseId, data.preCourseId, data.tenantId, data.type]
    );

    return result.rows[0] as CoursePrerequisite;
  }

  /** 删除先修关系 */
  async deletePrerequisites(courseId: string): Promise<void> {
    await this.pool.query(`DELETE FROM course_prerequisites WHERE course_id = $1`, [courseId]);
  }

  /** 获取课程的先修关系 */
  async getPrerequisites(courseId: string): Promise<CoursePrerequisite[]> {
    const result = await this.pool.query(
      `SELECT * FROM course_prerequisites WHERE course_id = $1`,
      [courseId]
    );
    return result.rows;
  }
}

// ==================== 合规性校验服务 ====================

export class ValidationService {
  /** 校验毕业要求覆盖 */
  validateGrCoverage(mappings: GoalGrMapping[]): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    // 检查12项毕业要求是否全部覆盖
    const coveredGr = new Set(mappings.map(m => m.grId));
    const missingGr: string[] = [];

    // GR1-GR12 共12项
    for (let i = 1; i <= 12; i++) {
      if (!coveredGr.has(`GR${i}`)) {
        missingGr.push(`GR${i}`);
      }
    }

    if (missingGr.length > 0) {
      errors.push({
        code: 'GR_NOT_COVERED',
        message: `毕业要求未完全覆盖，缺少: ${missingGr.join(', ')}`,
      });
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /** 校验学分分布 */
  validateCreditDistribution(courses: Course[]): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    // 统计各类型学分
    const creditByType: Record<string, number> = {};
    let totalCredit = 0;
    let practiceCredit = 0;

    for (const course of courses) {
      totalCredit += course.credit;
      if (!creditByType[course.type]) {
        creditByType[course.type] = 0;
      }
      creditByType[course.type] += course.credit;

      if (course.type === '实践教学') {
        practiceCredit += course.credit;
      }
    }

    // 总学分校验
    if (totalCredit < 140 || totalCredit > 165) {
      warnings.push({
        code: 'TOTAL_CREDIT_WARNING',
        message: `总学分为 ${totalCredit}，建议在 140-165 之间`,
        suggestion: '请调整课程设置，使总学分符合要求',
      });
    }

    // 实践学分校验
    const practiceRatio = practiceCredit / totalCredit;
    if (practiceRatio < 0.25) {
      errors.push({
        code: 'PRACTICE_CREDIT_INSUFFICIENT',
        message: `实践学分为 ${practiceCredit}，占比 ${(practiceRatio * 100).toFixed(1)}%，低于 25% 的要求`,
      });
    }

    // 各类型学分校验
    const typeRules: Record<string, { min: number; max: number }> = {
      '通识教育': { min: 35, max: 45 },
      '学科基础': { min: 30, max: 40 },
      '专业核心': { min: 40, max: 50 },
      '专业选修': { min: 10, max: 15 },
    };

    for (const [type, rule] of Object.entries(typeRules)) {
      const credit = creditByType[type] || 0;
      if (credit < rule.min || credit > rule.max) {
        warnings.push({
          code: 'TYPE_CREDIT_WARNING',
          message: `${type}学分为 ${credit}，建议在 ${rule.min}-${rule.max} 之间`,
        });
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /** 校验先修关系 */
  validatePrerequisites(courses: Course[], prerequisites: CoursePrerequisite[]): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    // 构建课程学期映射
    const courseSemester: Record<string, number> = {};
    for (const course of courses) {
      courseSemester[course.id] = course.semester;
    }

    // 检查先修课时序
    for (const prereq of prerequisites) {
      const courseSem = courseSemester[prereq.courseId];
      const preCourseSem = courseSemester[prereq.preCourseId];

      if (courseSem !== undefined && preCourseSem !== undefined) {
        if (courseSem <= preCourseSem) {
          errors.push({
            code: 'PREREQUISITE_ORDER_ERROR',
            message: `先修课程安排错误：课程在第 ${courseSem} 学期，但先修课在第 ${preCourseSem} 学期`,
            target: prereq.courseId,
          });
        }
      }
    }

    // 检查环依赖
    const visited = new Set<string>();
    const recursionStack = new Set<string>();

    const hasCycle = (courseId: string): boolean => {
      visited.add(courseId);
      recursionStack.add(courseId);

      const prereqs = prerequisites.filter(p => p.courseId === courseId);
      for (const prereq of prereqs) {
        if (!visited.has(prereq.preCourseId)) {
          if (hasCycle(prereq.preCourseId)) return true;
        } else if (recursionStack.has(prereq.preCourseId)) {
          return true;
        }
      }

      recursionStack.delete(courseId);
      return false;
    };

    for (const course of courses) {
      if (!visited.has(course.id)) {
        if (hasCycle(course.id)) {
          errors.push({
            code: 'PREREQUISITE_CYCLE',
            message: '存在先修课环依赖，请检查课程关系',
          });
          break;
        }
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /** 校验学期学分分布 */
  validateSemesterCredits(courses: Course[]): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    // 统计每学期学分
    const creditBySemester: Record<number, number> = {};
    for (const course of courses) {
      if (!creditBySemester[course.semester]) {
        creditBySemester[course.semester] = 0;
      }
      creditBySemester[course.semester] += course.credit;
    }

    // 检查每学期学分
    for (let sem = 1; sem <= 8; sem++) {
      const credit = creditBySemester[sem] || 0;
      const minCredit = sem === 8 ? 15 : 20;
      const maxCredit = sem === 8 ? 20 : 28;

      if (credit > 0 && (credit < minCredit || credit > maxCredit)) {
        warnings.push({
          code: 'SEMESTER_CREDIT_WARNING',
          message: `第 ${sem} 学期学分为 ${credit}，建议在 ${minCredit}-${maxCredit} 之间`,
        });
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }
}

// ==================== 达成度计算服务 ====================

export class AchievementService {
  private pool: Pool;
  private client = getSupabaseClient();

  constructor() {
    this.pool = getMajorDbPool();
  }

  /**
   * 计算指标点达成度
   * 基于：支撑该指标点的所有课程目标的成绩数据
   */
  async calculateIndicatorAchievement(
    indicatorId: string,
    majorId: string,
    tenantId: string,
    options?: { semester?: string; academicYear?: string }
  ): Promise<{
    expectedValue: number;
    actualValue: number;
    achievementRate: number;
    level: '优秀' | '良好' | '合格' | '不合格';
  }> {
    // 1. 获取指标点的阈值
    const { data: indicator } = await this.client
      .from('indicators')
      .select('threshold')
      .eq('id', indicatorId)
      .single();
    
    const threshold = indicator?.threshold || 0.65;

    // 2. 获取支撑该指标点的课程目标（使用 Supabase 客户端避免 JOIN）
    const { data: supports } = await this.client
      .from('course_indicator_supports')
      .select('*, objective_id')
      .eq('indicator_id', indicatorId)
      .eq('tenant_id', tenantId);

    if (!supports || supports.length === 0) {
      return {
        expectedValue: threshold,
        actualValue: 0,
        achievementRate: 0,
        level: '不合格',
      };
    }

    // 获取课程目标信息
    const objectiveIds = [...new Set(supports.map(s => s.objective_id))];
    const { data: objectives } = await this.client
      .from('course_objectives')
      .select('id, weight, course_id')
      .in('id', objectiveIds);
    
    const objectiveMap = new Map((objectives || []).map(o => [o.id, o]));

    // 3. 计算加权达成值
    let totalWeight = 0;
    let weightedSum = 0;

    for (const support of supports) {
      const objective = objectiveMap.get(support.objective_id);
      if (!objective) continue;
      
      // 获取课程目标的成绩数据（模拟数据，实际应从成绩表获取）
      const { data: scores } = await this.client
        .from('student_scores')
        .select('score')
        .eq('course_id', objective.course_id)
        .eq('tenant_id', tenantId);

      const avgScore = scores && scores.length > 0 
        ? scores.reduce((sum, s) => sum + (s.score || 0), 0) / scores.length 
        : 70;
      
      const contribution = support.weight * objective.weight;
      
      weightedSum += (avgScore / 100) * contribution;
      totalWeight += contribution;
    }

    const actualValue = totalWeight > 0 ? weightedSum / totalWeight : 0;
    const achievementRate = actualValue / threshold;
    
    // 判断达成等级
    let level: '优秀' | '良好' | '合格' | '不合格';
    if (achievementRate >= 1.0) level = '优秀';
    else if (achievementRate >= 0.85) level = '良好';
    else if (achievementRate >= 0.65) level = '合格';
    else level = '不合格';

    return {
      expectedValue: threshold,
      actualValue,
      achievementRate,
      level,
    };
  }

  /**
   * 计算毕业要求达成度
   * 基于：该毕业要求下所有指标点的达成度加权平均
   */
  async calculateGrAchievement(
    grId: string,
    majorId: string,
    tenantId: string,
    options?: { semester?: string; academicYear?: string }
  ): Promise<{
    expectedValue: number;
    actualValue: number;
    achievementRate: number;
    level: '优秀' | '良好' | '合格' | '不合格';
    indicatorDetails: Array<{
      indicatorId: string;
      indicatorCode: string;
      actualValue: number;
      achievementRate: number;
    }>;
  }> {
    // 1. 获取该毕业要求下的所有指标点（使用常量）
    const grIdNum = parseInt(grId) || parseInt(String(grId).replace(/\D/g, ''));
    const indicators = STANDARD_INDICATORS.filter(ind => ind.grId === grIdNum);

    if (indicators.length === 0) {
      return {
        expectedValue: 0.65,
        actualValue: 0,
        achievementRate: 0,
        level: '不合格',
        indicatorDetails: [],
      };
    }

    // 2. 计算每个指标点的达成度
    const indicatorDetails = [];
    let totalActual = 0;
    let totalThreshold = 0;

    for (const indicator of indicators) {
      const result = await this.calculateIndicatorAchievement(
        String(indicator.id),
        majorId,
        tenantId,
        options
      );
      
      indicatorDetails.push({
        indicatorId: String(indicator.id),
        indicatorCode: indicator.code,
        actualValue: result.actualValue,
        achievementRate: result.achievementRate,
      });

      totalActual += result.actualValue;
      totalThreshold += result.expectedValue;
    }

    const actualValue = indicators.length > 0 
      ? totalActual / indicators.length 
      : 0;
    const expectedValue = indicators.length > 0 
      ? totalThreshold / indicators.length 
      : 0.65;
    const achievementRate = expectedValue > 0 ? actualValue / expectedValue : 0;

    let level: '优秀' | '良好' | '合格' | '不合格';
    if (achievementRate >= 1.0) level = '优秀';
    else if (achievementRate >= 0.85) level = '良好';
    else if (achievementRate >= 0.65) level = '合格';
    else level = '不合格';

    return {
      expectedValue,
      actualValue,
      achievementRate,
      level,
      indicatorDetails,
    };
  }

  /**
   * 计算培养目标达成度
   * 基于：该目标映射的所有毕业要求的达成度加权平均
   */
  async calculateGoalAchievement(
    goalId: string,
    majorId: string,
    tenantId: string,
    options?: { semester?: string; academicYear?: string }
  ): Promise<{
    expectedValue: number;
    actualValue: number;
    achievementRate: number;
    level: '优秀' | '良好' | '合格' | '不合格';
    grDetails: Array<{
      grId: string;
      grCode: string;
      mappingLevel: string;
      actualValue: number;
    }>;
  }> {
    // 1. 获取目标映射的毕业要求（使用 Supabase 客户端避免 JOIN）
    const { data: mappings } = await this.client
      .from('goal_gr_mappings')
      .select('*')
      .eq('goal_id', goalId)
      .eq('tenant_id', tenantId);

    if (!mappings || mappings.length === 0) {
      return {
        expectedValue: 0.65,
        actualValue: 0,
        achievementRate: 0,
        level: '不合格',
        grDetails: [],
      };
    }

    // 获取毕业要求信息
    const grIds = [...new Set(mappings.map(m => m.gr_id))];
    const { data: grs } = await this.client
      .from('graduate_requirements')
      .select('id, code')
      .in('id', grIds);
    
    const grMap = new Map((grs || []).map(gr => [String(gr.id), gr]));

    // 2. 计算每个GR的达成度（考虑映射强度权重）
    const grDetails = [];
    let weightedSum = 0;
    let totalWeight = 0;

    const levelWeights = { 'H': 1.0, 'M': 0.6, 'L': 0.3 };

    for (const mapping of mappings) {
      const result = await this.calculateGrAchievement(
        mapping.gr_id,
        majorId,
        tenantId,
        options
      );

      const weight = levelWeights[mapping.level as keyof typeof levelWeights] || 0.5;
      
      grDetails.push({
        grId: mapping.gr_id,
        grCode: grMap.get(String(mapping.gr_id))?.code || '',
        mappingLevel: mapping.level,
        actualValue: result.actualValue,
      });

      weightedSum += result.actualValue * weight;
      totalWeight += weight;
    }

    const actualValue = totalWeight > 0 ? weightedSum / totalWeight : 0;
    const expectedValue = 0.65;
    const achievementRate = actualValue / expectedValue;

    let level: '优秀' | '良好' | '合格' | '不合格';
    if (achievementRate >= 1.0) level = '优秀';
    else if (achievementRate >= 0.85) level = '良好';
    else if (achievementRate >= 0.65) level = '合格';
    else level = '不合格';

    return {
      expectedValue,
      actualValue,
      achievementRate,
      level,
      grDetails,
    };
  }

  /**
   * 计算课程达成度
   * 基于：课程目标达成度的加权平均
   */
  async calculateCourseAchievement(
    courseId: string,
    tenantId: string,
    options?: { semester?: string; academicYear?: string }
  ): Promise<{
    expectedValue: number;
    actualValue: number;
    achievementRate: number;
    level: '优秀' | '良好' | '合格' | '不合格';
  }> {
    // 1. 获取课程目标
    const objectivesResult = await this.pool.query(
      `SELECT * FROM course_objectives WHERE course_id = $1 AND tenant_id = $2`,
      [courseId, tenantId]
    );

    if (objectivesResult.rows.length === 0) {
      return {
        expectedValue: 0.65,
        actualValue: 0,
        achievementRate: 0,
        level: '不合格',
      };
    }

    // 2. 获取学生成绩数据
    const scoreResult = await this.pool.query(
      `SELECT AVG(score) as avg_score FROM student_scores WHERE course_id = $1 AND tenant_id = $2`,
      [courseId, tenantId]
    );

    const avgScore = scoreResult.rows[0]?.avg_score || 70;
    const actualValue = avgScore / 100;
    const expectedValue = 0.65;
    const achievementRate = actualValue / expectedValue;

    let level: '优秀' | '良好' | '合格' | '不合格';
    if (achievementRate >= 1.0) level = '优秀';
    else if (achievementRate >= 0.85) level = '良好';
    else if (achievementRate >= 0.65) level = '合格';
    else level = '不合格';

    return {
      expectedValue,
      actualValue,
      achievementRate,
      level,
    };
  }

  /**
   * 保存达成度记录
   */
  async saveAchievementRecord(data: {
    majorId: string;
    targetType: 'goal' | 'gr' | 'indicator' | 'course' | 'objective';
    targetId: string;
    tenantId: string;
    expectedValue: number;
    actualValue: number;
    achievementRate: number;
    level: string;
    semester?: string;
    academicYear?: string;
  }): Promise<void> {
    await this.pool.query(
      `INSERT INTO achievement_records 
       (major_id, target_type, target_id, tenant_id, expected_value, actual_value, achievement_rate, level, semester, academic_year)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        data.majorId,
        data.targetType,
        data.targetId,
        data.tenantId,
        data.expectedValue,
        data.actualValue,
        data.achievementRate,
        data.level,
        data.semester || null,
        data.academicYear || null,
      ]
    );
  }

  /**
   * 获取达成度预警列表
   * 返回达成度低于阈值的指标点/毕业要求/培养目标
   */
  async getWarnings(
    majorId: string,
    tenantId: string,
    threshold: number = 0.65
  ): Promise<{
    indicators: Array<{
      id: string;
      code: string;
      name: string;
      achievementRate: number;
      gap: number;
    }>;
    grs: Array<{
      id: string;
      code: string;
      name: string;
      achievementRate: number;
      gap: number;
    }>;
    goals: Array<{
      id: string;
      content: string;
      achievementRate: number;
      gap: number;
    }>;
  }> {
    // 查询最近的达成度记录
    const recordsResult = await this.pool.query(
      `SELECT * FROM achievement_records 
       WHERE major_id = $1 AND tenant_id = $2 
       ORDER BY created_at DESC`,
      [majorId, tenantId]
    );

    const warnings = {
      indicators: [] as Array<{ id: string; code: string; name: string; achievementRate: number; gap: number }>,
      grs: [] as Array<{ id: string; code: string; name: string; achievementRate: number; gap: number }>,
      goals: [] as Array<{ id: string; content: string; achievementRate: number; gap: number }>,
    };

    for (const record of recordsResult.rows) {
      if (record.achievement_rate < threshold) {
        const gap = threshold - record.achievement_rate;
        
        if (record.target_type === 'indicator') {
          // 使用常量获取指标点信息
          const indicatorId = parseInt(record.target_id) || parseInt(String(record.target_id).replace(/\D/g, ''));
          const indicator = STANDARD_INDICATORS.find(i => i.id === indicatorId);
          if (indicator) {
            warnings.indicators.push({
              id: record.target_id,
              code: indicator.code,
              name: indicator.name,
              achievementRate: record.achievement_rate,
              gap,
            });
          }
        } else if (record.target_type === 'gr') {
          const grResult = await this.pool.query(
            `SELECT code, name FROM graduate_requirements WHERE id = $1`,
            [record.target_id]
          );
          if (grResult.rows[0]) {
            warnings.grs.push({
              id: record.target_id,
              code: grResult.rows[0].code,
              name: grResult.rows[0].name,
              achievementRate: record.achievement_rate,
              gap,
            });
          }
        } else if (record.target_type === 'goal') {
          const goalResult = await this.pool.query(
            `SELECT content FROM training_goals WHERE id = $1`,
            [record.target_id]
          );
          if (goalResult.rows[0]) {
            warnings.goals.push({
              id: record.target_id,
              content: goalResult.rows[0].content,
              achievementRate: record.achievement_rate,
              gap,
            });
          }
        }
      }
    }

    return warnings;
  }

  /**
   * 生成达成度报告
   */
  async generateReport(
    majorId: string,
    tenantId: string,
    options?: { semester?: string; academicYear?: string }
  ): Promise<{
    major: { id: string; name: string; code: string };
    summary: {
      totalGoals: number;
      achievedGoals: number;
      totalGrs: number;
      achievedGrs: number;
      totalIndicators: number;
      achievedIndicators: number;
      overallRate: number;
    };
    goals: Array<{
      id: string;
      content: string;
      achievementRate: number;
      level: string;
    }>;
    warnings: Awaited<ReturnType<AchievementService['getWarnings']>>;
  }> {
    // 1. 获取专业信息
    const majorResult = await this.pool.query(
      `SELECT id, name, code FROM majors WHERE id = $1`,
      [majorId]
    );
    const major = majorResult.rows[0];

    // 2. 获取培养目标
    const goalsResult = await this.pool.query(
      `SELECT * FROM training_goals WHERE major_id = $1 ORDER BY order_index`,
      [majorId]
    );

    // 3. 计算各目标达成度
    const goals = [];
    let achievedGoals = 0;

    for (const goal of goalsResult.rows) {
      const achievement = await this.calculateGoalAchievement(
        goal.id,
        majorId,
        tenantId,
        options
      );

      await this.saveAchievementRecord({
        majorId,
        targetType: 'goal',
        targetId: goal.id,
        tenantId,
        ...achievement,
        semester: options?.semester,
        academicYear: options?.academicYear,
      });

      goals.push({
        id: goal.id,
        content: goal.content,
        achievementRate: achievement.achievementRate,
        level: achievement.level,
      });

      if (achievement.achievementRate >= 0.65) {
        achievedGoals++;
      }
    }

    // 4. 计算毕业要求达成度
    const grsResult = await this.pool.query(
      `SELECT * FROM graduate_requirements ORDER BY order_index`
    );

    let achievedGrs = 0;
    for (const gr of grsResult.rows) {
      const achievement = await this.calculateGrAchievement(
        gr.id,
        majorId,
        tenantId,
        options
      );

      await this.saveAchievementRecord({
        majorId,
        targetType: 'gr',
        targetId: gr.id,
        tenantId,
        ...achievement,
        semester: options?.semester,
        academicYear: options?.academicYear,
      });

      if (achievement.achievementRate >= 0.65) {
        achievedGrs++;
      }
    }

    // 5. 计算指标点达成度（使用常量）
    let achievedIndicators = 0;
    for (const indicator of STANDARD_INDICATORS) {
      const achievement = await this.calculateIndicatorAchievement(
        String(indicator.id),
        majorId,
        tenantId,
        options
      );

      await this.saveAchievementRecord({
        majorId,
        targetType: 'indicator',
        targetId: String(indicator.id),
        tenantId,
        ...achievement,
        semester: options?.semester,
        academicYear: options?.academicYear,
      });

      if (achievement.achievementRate >= 0.65) {
        achievedIndicators++;
      }
    }

    // 6. 获取预警
    const warnings = await this.getWarnings(majorId, tenantId);

    // 7. 计算总体达成度
    const overallRate = goals.length > 0
      ? goals.reduce((sum, g) => sum + g.achievementRate, 0) / goals.length
      : 0;

    return {
      major: { id: major.id, name: major.name, code: major.code },
      summary: {
        totalGoals: goalsResult.rows.length,
        achievedGoals,
        totalGrs: grsResult.rows.length,
        achievedGrs,
        totalIndicators: STANDARD_INDICATORS.length,
        achievedIndicators,
        overallRate,
      },
      goals,
      warnings,
    };
  }

  /**
   * 计算专业整体达成度（简化版）
   */
  async calculateMajorAchievement(
    majorId: string,
    tenantId: string,
    options?: { semester?: string; academicYear?: string }
  ): Promise<{
    achievementRate: number;
    level: string;
    details: Record<string, unknown>;
  }> {
    const report = await this.generateReport(majorId, tenantId, options);
    return {
      achievementRate: report.summary.overallRate,
      level: report.summary.overallRate >= 1.0 ? '优秀' 
        : report.summary.overallRate >= 0.85 ? '良好' 
        : report.summary.overallRate >= 0.65 ? '合格' 
        : '不合格',
      details: report.summary,
    };
  }

  /**
   * 获取达成度记录列表
   */
  async getAchievementRecords(filters: {
    majorId: string;
    targetType?: string;
    semester?: string;
    academicYear?: string;
  }): Promise<Array<{
    id: string;
    majorId: string;
    targetType: string;
    targetId: string;
    expectedValue: number;
    actualValue: number;
    achievementRate: number;
    level: string;
    semester?: string;
    academicYear?: string;
    createdAt: Date;
  }>> {
    let query = `SELECT * FROM achievement_records WHERE major_id = $1`;
    const params: (string | undefined)[] = [filters.majorId];
    let paramIndex = 2;

    if (filters.targetType) {
      query += ` AND target_type = $${paramIndex++}`;
      params.push(filters.targetType);
    }
    if (filters.semester) {
      query += ` AND semester = $${paramIndex++}`;
      params.push(filters.semester);
    }
    if (filters.academicYear) {
      query += ` AND academic_year = $${paramIndex++}`;
      params.push(filters.academicYear);
    }

    query += ` ORDER BY created_at DESC`;

    const result = await this.pool.query(query, params);
    return result.rows.map(row => ({
      id: row.id,
      majorId: row.major_id,
      targetType: row.target_type,
      targetId: row.target_id,
      expectedValue: row.expected_value,
      actualValue: row.actual_value,
      achievementRate: row.achievement_rate,
      level: row.level,
      semester: row.semester,
      academicYear: row.academic_year,
      createdAt: row.created_at,
    }));
  }
}

// ==================== 专业负责人管理服务 ====================

export class MajorManagerService {
  private pool: Pool;

  constructor() {
    this.pool = getMajorDbPool();
  }

  /** 添加专业负责人 */
  async addManager(data: {
    majorId: string;
    userId: string;
    tenantId: string;
    roleType?: 'creator' | 'manager' | 'collaborator';
    permissions?: string[];
  }): Promise<void> {
    const id = `mm_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;

    // 直接使用 Supabase 客户端，避免 SQL 解析问题
    const { getSupabaseClient } = await import('@/storage/database');
    const client = getSupabaseClient();
    
    // 先检查是否已存在
    const { data: existing } = await client
      .from('major_managers')
      .select('id')
      .eq('major_id', data.majorId)
      .eq('user_id', data.userId)
      .maybeSingle();
    
    if (existing) {
      console.log(`[MajorManagerService] 管理员已存在: majorId=${data.majorId}, userId=${data.userId}`);
      return;
    }
    
    // 插入新记录
    const { error } = await client
      .from('major_managers')
      .insert({
        id,
        major_id: data.majorId,
        user_id: data.userId,
        tenant_id: data.tenantId,
        role_type: data.roleType || 'manager',
        permissions: data.permissions || ['read', 'write'],
      });
    
    if (error) {
      console.error(`[MajorManagerService] 添加管理员失败:`, error);
      throw error;
    }
    
    console.log(`[MajorManagerService] 成功添加管理员: id=${id}, majorId=${data.majorId}, userId=${data.userId}, role=${data.roleType}`);
  }

  /** 移除专业负责人 */
  async removeManager(majorId: string, userId: string): Promise<void> {
    const { getSupabaseClient } = await import('@/storage/database');
    const client = getSupabaseClient();
    
    await client
      .from('major_managers')
      .delete()
      .eq('major_id', majorId)
      .eq('user_id', userId);
  }

  /** 获取专业的所有负责人 */
  async listByMajor(majorId: string): Promise<Array<{
    id: string;
    majorId: string;
    userId: string;
    roleType: string;
    permissions: string[];
    createdAt: Date;
  }>> {
    const { getSupabaseClient } = await import('@/storage/database');
    const client = getSupabaseClient();
    
    const { data, error } = await client
      .from('major_managers')
      .select('*')
      .eq('major_id', majorId)
      .order('created_at', { ascending: true });
    
    if (error) {
      console.error('[MajorManagerService.listByMajor] 查询失败:', error);
      return [];
    }
    
    return (data || []).map(row => ({
      id: row.id,
      majorId: row.major_id,
      userId: row.user_id,
      roleType: row.role_type,
      permissions: row.permissions || ['read', 'write'],
      createdAt: row.created_at,
    }));
  }

  /** 获取用户负责的所有专业ID列表 */
  async listManagedMajorIds(userId: string): Promise<string[]> {
    try {
      const { getSupabaseClient } = await import('@/storage/database');
      const client = getSupabaseClient();
      
      const { data, error } = await client
        .from('major_managers')
        .select('major_id')
        .eq('user_id', userId);
      
      if (error) {
        console.error(`[MajorManagerService] 查询管理专业失败:`, error);
        return [];
      }
      
      const ids = (data || []).map(row => String(row.major_id)).filter(Boolean);
      console.log(`[MajorManagerService] 查询用户 ${userId} 管理的专业:`, ids);
      return ids;
    } catch (error) {
      console.error(`[MajorManagerService] 查询管理专业失败:`, error);
      return [];
    }
  }

  /** 检查用户是否是某专业的负责人 */
  async isManager(majorId: string, userId: string): Promise<boolean> {
    try {
      const { getSupabaseClient } = await import('@/storage/database');
      const client = getSupabaseClient();
      
      const { data } = await client
        .from('major_managers')
        .select('id')
        .eq('major_id', majorId)
        .eq('user_id', userId)
        .maybeSingle();
      
      return !!data;
    } catch (error) {
      console.error(`[MajorManagerService] 检查管理员权限失败:`, error);
      return false;
    }
  }

  /** 获取用户对某专业的权限 */
  async getPermissions(majorId: string, userId: string): Promise<string[]> {
    try {
      const result = await this.pool.query(
        `SELECT permissions FROM major_managers WHERE major_id::text = $1 AND user_id = $2`,
        [majorId, userId]
      );
      return result.rows[0]?.permissions || [];
    } catch (error) {
      console.error(`[MajorManagerService] 获取权限失败:`, error);
      return [];
    }
  }
}

// ==================== 导出服务实例 ====================

export const majorService = new MajorService();
export const trainingGoalService = new TrainingGoalService();
export const graduateRequirementService = new GraduateRequirementService();
export const indicatorService = new IndicatorService();
export const mappingService = new MappingService();
export const courseService = new CourseService();
export const validationService = new ValidationService();
export const achievementService = new AchievementService();
export const majorManagerService = new MajorManagerService();
