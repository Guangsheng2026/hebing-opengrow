/**
 * 统一数据库入口
 * 
 * 所有数据库操作都应该从这里导入
 * 
 * 使用方式：
 * ```typescript
 * import { db, getSupabaseClient, findOne, findMany } from '@/storage/database';
 * 
 * // 方式1：直接使用 Supabase 客户端
 * const client = getSupabaseClient();
 * const { data, error } = await client.from('users').select();
 * 
 * // 方式2：使用便捷函数
 * const user = await findOne('users', { id: 'xxx' });
 * const users = await findMany('users', { status: 'active' });
 * 
 * // 方式3：使用 db 对象
 * const { data, error } = await db.from('users').select();
 * ```
 */

// 核心客户端
export { 
  getSupabaseClient, 
  clearSupabaseClient,
  supabaseAdmin,
  getSupabaseAdmin,
} from './supabase-client';

// Pool 适配器（用于旧代码迁移）
export { 
  SupabasePool, 
  getSupabasePool 
} from './supabase-pool';

// 便捷函数
import { getSupabaseClient } from './supabase-client';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * 获取数据库客户端实例
 */
export function getDb(): SupabaseClient {
  return getSupabaseClient();
}

/**
 * 直接导出 db 实例，方便使用
 */
export const db = getDb();

// ==================== 便捷查询函数 ====================

/**
 * 查询单条记录
 */
export async function findOne<T = any>(
  table: string,
  conditions: Record<string, any>,
  columns: string = '*'
): Promise<T | null> {
  const client = getSupabaseClient();
  let query = client.from(table).select(columns);
  
  for (const [key, value] of Object.entries(conditions)) {
    query = query.eq(key, value);
  }
  
  const { data, error } = await query.maybeSingle();
  
  if (error) {
    console.error(`[DB] findOne error on ${table}:`, error);
    throw error;
  }
  
  return data as T;
}

/**
 * 查询多条记录
 */
export async function findMany<T = any>(
  table: string,
  conditions?: Record<string, any>,
  options?: {
    columns?: string;
    orderBy?: { column: string; ascending?: boolean };
    limit?: number;
    offset?: number;
  }
): Promise<T[]> {
  const client = getSupabaseClient();
  let query = client.from(table).select(options?.columns || '*');
  
  if (conditions) {
    for (const [key, value] of Object.entries(conditions)) {
      query = query.eq(key, value);
    }
  }
  
  if (options?.orderBy) {
    query = query.order(options.orderBy.column, { 
      ascending: options.orderBy.ascending !== false 
    });
  }
  
  if (options?.limit) {
    query = query.limit(options.limit);
  }
  
  if (options?.offset) {
    query = query.range(options.offset, options.offset + (options.limit || 10) - 1);
  }
  
  const { data, error } = await query;
  
  if (error) {
    console.error(`[DB] findMany error on ${table}:`, error);
    throw error;
  }
  
  return (data || []) as T[];
}

/**
 * 插入记录
 */
export async function create<T = any>(
  table: string,
  data: Partial<T>
): Promise<T> {
  const client = getSupabaseClient();
  const { data: result, error } = await client
    .from(table)
    .insert(data)
    .select()
    .single();
  
  if (error) {
    console.error(`[DB] create error on ${table}:`, error);
    throw error;
  }
  
  return result as T;
}

/**
 * 批量插入
 */
export async function createMany<T = any>(
  table: string,
  data: Partial<T>[]
): Promise<T[]> {
  const client = getSupabaseClient();
  const { data: result, error } = await client
    .from(table)
    .insert(data)
    .select();
  
  if (error) {
    console.error(`[DB] createMany error on ${table}:`, error);
    throw error;
  }
  
  return (result || []) as T[];
}

/**
 * 更新记录
 */
export async function update<T = any>(
  table: string,
  id: string,
  data: Partial<T>
): Promise<T> {
  const client = getSupabaseClient();
  const { data: result, error } = await client
    .from(table)
    .update(data)
    .eq('id', id)
    .select()
    .single();
  
  if (error) {
    console.error(`[DB] update error on ${table}:`, error);
    throw error;
  }
  
  return result as T;
}

/**
 * 按条件更新
 */
export async function updateBy<T = any>(
  table: string,
  conditions: Record<string, any>,
  data: Partial<T>
): Promise<T[]> {
  const client = getSupabaseClient();
  let query = client.from(table).update(data);
  
  for (const [key, value] of Object.entries(conditions)) {
    query = query.eq(key, value);
  }
  
  const { data: result, error } = await query.select();
  
  if (error) {
    console.error(`[DB] updateBy error on ${table}:`, error);
    throw error;
  }
  
  return (result || []) as T[];
}

/**
 * 删除记录
 */
export async function remove(
  table: string,
  id: string
): Promise<void> {
  const client = getSupabaseClient();
  const { error } = await client
    .from(table)
    .delete()
    .eq('id', id);
  
  if (error) {
    console.error(`[DB] remove error on ${table}:`, error);
    throw error;
  }
}

/**
 * 按条件删除
 */
export async function removeBy(
  table: string,
  conditions: Record<string, any>
): Promise<void> {
  const client = getSupabaseClient();
  let query = client.from(table).delete();
  
  for (const [key, value] of Object.entries(conditions)) {
    query = query.eq(key, value);
  }
  
  const { error } = await query;
  
  if (error) {
    console.error(`[DB] removeBy error on ${table}:`, error);
    throw error;
  }
}

/**
 * 执行 SQL 查询（通过 Supabase RPC）
 * 注意：需要先在 Supabase 中创建 execute_sql 函数
 */
export async function executeSql<T = any>(
  sql: string,
  params?: any[]
): Promise<{ rows: T[]; rowCount?: number }> {
  const client = getSupabaseClient();
  
  try {
    // 尝试使用 RPC
    const { data, error } = await client.rpc('execute_sql', {
      query_sql: sql,
      params_array: params || [],
    });
    
    if (error) {
      console.warn('[DB] RPC execute_sql error:', error.message);
      throw error;
    }
    
    return { rows: (data || []) as T[], rowCount: (data as any[])?.length };
  } catch (err) {
    console.error('[DB] executeSql error:', err);
    throw err;
  }
}

// 默认导出
export default {
  getDb,
  db,
  getSupabaseClient,
  findOne,
  findMany,
  create,
  createMany,
  update,
  updateBy,
  remove,
  removeBy,
  executeSql,
};
