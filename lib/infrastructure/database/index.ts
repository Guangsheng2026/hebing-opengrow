/**
 * 数据库客户端封装
 * 
 * 统一的数据库访问接口
 * 使用 Supabase client 替代 pg Pool
 */

import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/core';

const log = createLogger('Database');

// ==================== 数据库客户端 ====================

let client: ReturnType<typeof getSupabaseClient> | null = null;

/**
 * 获取 Supabase 客户端
 */
export function getPool() {
  if (!client) {
    client = getSupabaseClient();
    log.info('Supabase 客户端已创建');
  }
  return client;
}

/**
 * 获取 Drizzle 客户端（兼容旧代码，返回 Supabase 客户端）
 * 注意：Drizzle ORM 功能不可用，但基本的 query 接口已兼容
 */
export function getDb() {
  return getPool();
}

/**
 * 关闭数据库连接（Supabase client 不需要显式关闭）
 */
export async function closeDatabase(): Promise<void> {
  client = null;
  log.info('数据库连接已清理');
}

/**
 * 健康检查
 */
export async function checkDatabaseHealth(): Promise<{
  healthy: boolean;
  message?: string;
}> {
  try {
    const supabase = getPool();
    const { error } = await supabase.from('tenants').select('id').limit(1);
    
    if (error) {
      return { healthy: false, message: error.message };
    }
    
    return { healthy: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : '未知错误';
    log.error('数据库健康检查失败:', message);
    return { healthy: false, message };
  }
}

// ==================== 事务工具 ====================

/**
 * 执行事务（Supabase 不直接支持事务，但支持 RPC）
 * 注意：复杂事务需要使用 Supabase Edge Functions
 */
export async function withTransaction<T>(
  fn: (client: any) => Promise<T>
): Promise<T> {
  // Supabase client 不支持传统事务
  // 对于需要事务的操作，建议使用 Supabase Edge Functions
  // 这里简单包装为直接执行
  log.warn('Transaction wrapper called - consider using Supabase Edge Functions for complex transactions');
  return fn(getPool());
}

/**
 * 执行原始 SQL（通过 Supabase RPC）
 */
export async function executeRawQuery<T = any>(
  sql: string,
  params?: any[]
): Promise<T[]> {
  const supabase = getPool();
  const { data, error } = await supabase.rpc('execute_sql', {
    query_sql: sql,
    params_array: params || [],
  });
  
  if (error) {
    log.error('Raw query error:', error);
    throw error;
  }
  
  return (data || []) as T[];
}
