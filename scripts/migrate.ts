import { Pool } from 'pg';
import * as fs from 'fs';
import * as path from 'path';

async function migrate() {
  const pool = new Pool({
    connectionString: process.env.PGDATABASE_URL,
  });

  try {
    const sqlPath = path.join(__dirname, '../supabase/migrations/20250601_complete_schema.sql');
    const sql = fs.readFileSync(sqlPath, 'utf-8');
    
    console.log('开始执行数据库迁移...');
    
    await pool.query(sql);
    
    console.log('迁移完成!');
    
    // 查询所有表
    const result = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name
    `);
    
    console.log('\n当前数据库表数量:', result.rows.length);
    console.log('\n表列表:');
    result.rows.forEach((row, i) => {
      console.log(`${i + 1}. ${row.table_name}`);
    });
    
  } catch (error) {
    console.error('迁移失败:', error);
  } finally {
    await pool.end();
  }
}

migrate();
