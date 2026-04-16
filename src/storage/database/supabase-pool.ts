/**
 * Supabase Pool 适配器
 * 
 * 提供与 pg Pool 兼容的 API，内部使用 Supabase client
 * 用于替换直接使用 pg Pool 的代码
 * 
 * 使用方式：
 * import { SupabasePool } from '@/storage/database/supabase-pool';
 * const pool = new SupabasePool();
 * const result = await pool.query('SELECT * FROM users WHERE id = $1', [userId]);
 */

import { getSupabaseClient } from './supabase-client';
import type { SupabaseClient } from '@supabase/supabase-js';

interface QueryResult<T = any> {
  rows: T[];
  rowCount: number;
  command: string;
  oid: number;
  fields: any[];
}

interface PoolClient {
  query<T = any>(text: string, values?: any[]): Promise<QueryResult<T>>;
  release(): void;
}

/**
 * Supabase Pool 适配器
 * 提供与 pg Pool 兼容的 query 方法
 */
export class SupabasePool {
  private client: SupabaseClient;
  
  constructor() {
    this.client = getSupabaseClient();
  }
  
  /**
   * 执行 SQL 查询
   * 解析简单的 SELECT 语句并使用 Supabase API
   */
  async query<T = any>(sql: string, params?: any[]): Promise<QueryResult<T>> {
    const sqlTrimmed = sql.trim().toLowerCase();
    
    // 先判断 SQL 类型，再决定执行路径
    // INSERT/UPDATE/DELETE 带有 RETURNING 的，要走各自的执行方法
    if (sqlTrimmed.startsWith('insert')) {
      return this.executeInsert<T>(sql, params);
    }
    
    if (sqlTrimmed.startsWith('update')) {
      return this.executeUpdate<T>(sql, params);
    }
    
    if (sqlTrimmed.startsWith('delete')) {
      return this.executeDelete<T>(sql, params);
    }
    
    // SELECT 语句
    if (sqlTrimmed.startsWith('select')) {
      return this.executeSelect<T>(sql, params);
    }
    
    throw new Error(`Unsupported SQL statement: ${sqlTrimmed.substring(0, 50)}...`);
  }
  
  /**
   * 获取连接客户端（用于事务）
   */
  async connect(): Promise<PoolClient> {
    return {
      query: async <T = any>(text: string, values?: any[]) => this.query<T>(text, values),
      release: () => {},
    };
  }
  
  /**
   * 结束连接池
   */
  async end(): Promise<void> {
    // Supabase client 不需要显式关闭
  }
  
  /**
   * 执行 SELECT 查询
   */
  private async executeSelect<T = any>(sql: string, params?: any[]): Promise<QueryResult<T>> {
    const sqlLower = sql.toLowerCase();
    
    // 解析表名
    const tableMatch = sql.match(/from\s+(\w+)/i);
    const tableName = tableMatch?.[1];
    
    if (!tableName) {
      throw new Error('Cannot parse table name from SQL');
    }
    
    // 构建 Supabase 查询
    let query = this.client.from(tableName).select('*');
    
    // 解析 WHERE 子句 - 修复正则表达式，确保能匹配到结尾
    const whereMatch = sql.match(/where\s+(.+?)(?:\s+order|\s+limit|\s+group|\s+having|$)/is);
    if (whereMatch) {
      const whereClause = whereMatch[1].trim();
      console.log('[SupabasePool] WHERE 子句:', whereClause, '参数:', params);
      query = this.parseWhereClause(query, whereClause, params);
    }
    
    // 解析 ORDER BY
    const orderMatch = sql.match(/order\s+by\s+(\w+)(?:\s+(asc|desc))?/i);
    if (orderMatch) {
      query = query.order(orderMatch[1], { 
        ascending: orderMatch[2]?.toLowerCase() !== 'desc' 
      });
    }
    
    // 解析 LIMIT
    const limitMatch = sql.match(/limit\s+(\d+)/i);
    if (limitMatch) {
      query = query.limit(parseInt(limitMatch[1]));
    }
    
    // 解析 OFFSET
    const offsetMatch = sql.match(/offset\s+(\d+)/i);
    if (offsetMatch) {
      const offset = parseInt(offsetMatch[1]);
      const limit = parseInt(limitMatch?.[1] || '100');
      query = query.range(offset, offset + limit - 1);
    }
    
    // 解析 JOIN - 支持别名
    const joinRegex = /join\s+(\w+)(?:\s+as\s+(\w+))?\s+on\s+([\w.]+)\s*=\s*([\w.]+)/gi;
    const joinMatches = [...sql.matchAll(joinRegex)];
    
    // 解析主表别名
    const fromMatch = sql.match(/from\s+(\w+)(?:\s+as\s+(\w+))?/i);
    const mainTable = fromMatch?.[1];
    const mainAlias = fromMatch?.[2] || mainTable;
    
    // 应用 JOIN
    for (const match of joinMatches) {
      const [, table, alias, leftCol, rightCol] = match;
      const tableName = alias || table;
      
      // 解析左右列的表名和列名
      const leftParts = leftCol.split('.');
      const rightParts = rightCol.split('.');
      
      const leftTable = leftParts.length > 1 ? leftParts[0] : mainAlias;
      const leftColumn = leftParts.length > 1 ? leftParts[1] : leftParts[0];
      const rightTable = rightParts.length > 1 ? rightParts[0] : tableName;
      const rightColumn = rightParts.length > 1 ? rightParts[1] : rightParts[0];
      
      // 确定哪个是主表
      let joinExpr: string;
      if (leftTable === mainAlias) {
        // 主表在左边: cs.class_id = c.id -> cs.class_id=eq.c.id
        joinExpr = `${mainAlias}.${leftColumn}=eq.${tableName}.${rightColumn}`;
      } else {
        // 主表在右边: c.id = cs.class_id -> cs.class_id=eq.c.id
        joinExpr = `${tableName}.${rightColumn}=eq.${mainAlias}.${leftColumn}`;
      }
      
      console.log('[SupabasePool] 应用 JOIN:', table, 'as', tableName, joinExpr);
      query = query.join(`${table} as ${tableName}`, joinExpr);
    }
    
    const { data, error, count } = await query;
    
    if (error) {
      throw error;
    }
    
    return {
      rows: (data || []) as T[],
      rowCount: count || data?.length || 0,
      command: 'SELECT',
      oid: 0,
      fields: [],
    };
  }
  
  /**
   * 解析 WHERE 子句
   */
  private parseWhereClause(query: any, whereClause: string, params?: any[]): any {
    console.log('[SupabasePool.parseWhereClause] 输入:', whereClause, '参数:', params);
    
    // 支持的操作符
    const operators = ['=', '!=', '<>', '>', '<', '>=', '<=', 'like', 'ilike', 'in', 'is', 'is not'];
    
    // 分割 AND 条件
    const conditions = whereClause.split(/\s+and\s+/i);
    
    for (const cond of conditions) {
      const condTrimmed = cond.trim();
      console.log('[SupabasePool.parseWhereClause] 处理条件:', condTrimmed);
      
      // 处理 IN 子句
      const inMatch = condTrimmed.match(/(\w+)\s+in\s*\(([^)]+)\)/i);
      if (inMatch) {
        const values = inMatch[2].split(',').map((v: string) => v.trim().replace(/['"]/g, ''));
        console.log('[SupabasePool.parseWhereClause] IN 条件:', inMatch[1], values);
        query = query.in(inMatch[1], values);
        continue;
      }
      
      // 处理 IS NULL / IS NOT NULL
      const nullMatch = condTrimmed.match(/(\w+)\s+(is\s+not\s+null|is\s+null)/i);
      if (nullMatch) {
        if (nullMatch[2].toLowerCase() === 'is null') {
          query = query.is(nullMatch[1], null);
        } else {
          query = query.not(nullMatch[1], 'is', null);
        }
        continue;
      }
      
      // 处理普通比较
      const compMatch = condTrimmed.match(/(\w+)\s*(=|!=|>|<|>=|<=|like|ilike)\s*\$(\d+)/i);
      if (compMatch) {
        const column = compMatch[1];
        const operator = compMatch[2].toLowerCase();
        const paramIndex = parseInt(compMatch[3]) - 1;
        const value = params?.[paramIndex];
        
        console.log('[SupabasePool.parseWhereClause] 比较条件:', column, operator, value);
        
        switch (operator) {
          case '=':
            query = query.eq(column, value);
            break;
          case '!=':
          case '<>':
            query = query.neq(column, value);
            break;
          case '>':
            query = query.gt(column, value);
            break;
          case '<':
            query = query.lt(column, value);
            break;
          case '>=':
            query = query.gte(column, value);
            break;
          case '<=':
            query = query.lte(column, value);
            break;
          case 'like':
            query = query.like(column, value);
            break;
          case 'ilike':
            query = query.ilike(column, value);
            break;
        }
      } else {
        console.warn('[SupabasePool.parseWhereClause] 无法解析条件:', condTrimmed);
      }
    }
    
    return query;
  }
  
  /**
   * 执行 INSERT 语句
   */
  private async executeInsert<T = any>(sql: string, params?: any[]): Promise<QueryResult<T>> {
    // 解析表名
    const tableMatch = sql.match(/into\s+(\w+)/i);
    const tableName = tableMatch?.[1];
    
    if (!tableName) {
      throw new Error('Cannot parse table name from SQL');
    }
    
    // 解析列名
    const columnsMatch = sql.match(/\(([^)]+)\)\s*values/i);
    if (!columnsMatch) {
      throw new Error('Cannot parse columns from INSERT statement');
    }
    
    const columns = columnsMatch[1].split(',').map((c: string) => c.trim());
    
    // 构建插入数据
    const insertData: Record<string, any> = {};
    columns.forEach((col: string, index: number) => {
      insertData[col] = params?.[index];
    });
    
    // 检查是否有 RETURNING 子句
    const returningMatch = sql.match(/returning\s+(.+?)(?:;|$)/i);
    
    if (returningMatch) {
      const returningCols = returningMatch[1].split(',').map((c: string) => c.trim());
      
      const { data, error } = await this.client
        .from(tableName)
        .insert(insertData)
        .select(returningCols.join(','))
        .single();
      
      if (error) {
        throw error;
      }
      
      return {
        rows: [data as T],
        rowCount: 1,
        command: 'INSERT',
        oid: 0,
        fields: [],
      };
    }
    
    // 没有 RETURNING
    const { error } = await this.client.from(tableName).insert(insertData);
    
    if (error) {
      throw error;
    }
    
    return {
      rows: [],
      rowCount: 1,
      command: 'INSERT',
      oid: 0,
      fields: [],
    };
  }
  
  /**
   * 执行 UPDATE 语句
   */
  private async executeUpdate<T = any>(sql: string, params?: any[]): Promise<QueryResult<T>> {
    // 解析表名
    const tableMatch = sql.match(/update\s+(\w+)/i);
    const tableName = tableMatch?.[1];
    
    if (!tableName) {
      throw new Error('Cannot parse table name from SQL');
    }
    
    // 解析 SET 子句 - 改进：支持子查询格式
    // 找到 SET 和 WHERE 的位置，处理括号嵌套
    const setIndex = sql.toLowerCase().indexOf(' set ');
    const whereIndex = sql.toLowerCase().lastIndexOf(' where ');
    
    if (setIndex === -1 || whereIndex === -1) {
      throw new Error('Cannot parse SET clause from UPDATE statement');
    }
    
    const setClause = sql.substring(setIndex + 5, whereIndex).trim();
    const setParts = setClause.split(',');
    const updateData: Record<string, any> = {};
    const whereParams: any[] = [];
    let paramIndex = 0;
    
    // 计算 WHERE 参数的起始位置
    for (const part of setParts) {
      const eqMatch = part.match(/(\w+)\s*=\s*\$(\d+)/i);
      if (eqMatch) {
        paramIndex = Math.max(paramIndex, parseInt(eqMatch[2]));
      }
    }
    
    // 解析 SET 值
    for (const part of setParts) {
      const eqMatch = part.match(/(\w+)\s*=\s*\$(\d+)/i);
      if (eqMatch) {
        updateData[eqMatch[1]] = params?.[parseInt(eqMatch[2]) - 1];
      }
    }
    
    // 解析 WHERE 子句
    const whereMatch = sql.match(/where\s+(.+?)(?:\s+returning|\s+$)/is);
    if (whereMatch) {
      const whereClause = whereMatch[1];
      
      // 提取 WHERE 参数索引（使用兼容的方法）
      const whereParamsMatches = whereClause.matchAll(/\$(\d+)/g);
      const paramsList = Array.from(whereParamsMatches);
      for (const match of paramsList) {
        whereParams.push(params?.[parseInt(match[1]) - 1]);
      }
      
      // 构建 WHERE 查询
      let query: any = this.client.from(tableName).update(updateData);
      query = this.parseWhereClause(query, whereClause, params);
      
      // 检查 RETURNING
      const returningMatch = sql.match(/returning\s+(.+?)(?:;|$)/i);
      if (returningMatch) {
        const returningCols = returningMatch[1].split(',').map((c: string) => c.trim());
        query = query.select(returningCols.join(','));
        
        const { data, error } = await query;
        
        if (error) {
          throw error;
        }
        
        return {
          rows: (data || []) as T[],
          rowCount: (data as any[])?.length || 0,
          command: 'UPDATE',
          oid: 0,
          fields: [],
        };
      }
      
      const { data, error, count } = await query;
      
      if (error) {
        throw error;
      }
      
      return {
        rows: (data || []) as T[],
        rowCount: count || (data as any[])?.length || 0,
        command: 'UPDATE',
        oid: 0,
        fields: [],
      };
    }
    
    // 没有 WHERE
    const { error } = await this.client.from(tableName).update(updateData);
    
    if (error) {
      throw error;
    }
    
    return {
      rows: [],
      rowCount: 0,
      command: 'UPDATE',
      oid: 0,
      fields: [],
    };
  }
  
  /**
   * 执行 DELETE 语句
   */
  private async executeDelete<T = any>(sql: string, params?: any[]): Promise<QueryResult<T>> {
    // 解析表名
    const tableMatch = sql.match(/from\s+(\w+)/i);
    const tableName = tableMatch?.[1];
    
    if (!tableName) {
      throw new Error('Cannot parse table name from SQL');
    }
    
    // 解析 WHERE 子句
    const whereMatch = sql.match(/where\s+(.+?)(?:\s+returning|\s+$)/is);
    
    if (whereMatch) {
      let query: any = this.client.from(tableName).delete();
      query = this.parseWhereClause(query, whereMatch[1], params);
      
      // 检查 RETURNING
      const returningMatch = sql.match(/returning\s+(.+?)(?:;|$)/i);
      if (returningMatch) {
        const returningCols = returningMatch[1].split(',').map((c: string) => c.trim());
        query = query.select(returningCols.join(','));
        
        const { data, error } = await query;
        
        if (error) {
          throw error;
        }
        
        return {
          rows: (data || []) as T[],
          rowCount: (data as any[])?.length || 0,
          command: 'DELETE',
          oid: 0,
          fields: [],
        };
      }
      
      const { data, error, count } = await query;
      
      if (error) {
        throw error;
      }
      
      return {
        rows: (data || []) as T[],
        rowCount: count || (data as any[])?.length || 0,
        command: 'DELETE',
        oid: 0,
        fields: [],
      };
    }
    
    // 没有 WHERE - 不允许删除所有记录
    throw new Error('DELETE without WHERE clause is not allowed');
  }
}

/**
 * 获取 Supabase Pool 实例（单例）
 */
let poolInstance: SupabasePool | null = null;

export function getSupabasePool(): SupabasePool {
  if (!poolInstance) {
    poolInstance = new SupabasePool();
  }
  return poolInstance;
}
