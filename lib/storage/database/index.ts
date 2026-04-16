/**
 * 统一数据库入口
 * 桥接到 src/storage/database
 */

// 使用相对路径重新导出
export {
  getSupabaseClient,
  clearSupabaseClient,
  SupabasePool,
  getSupabasePool,
  db,
  getDb,
  findOne,
  findMany,
} from '../../src/storage/database';

// 重新导出 supabaseAdmin
export { supabaseAdmin } from '../../src/storage/database/supabase-client';
