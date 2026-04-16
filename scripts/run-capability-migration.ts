/**
 * 执行能力模型相关表的数据库迁移
 * 
 * 运行方式: npx tsx scripts/run-capability-migration.ts
 */

import { getSupabaseClient } from '@/storage/database';

async function runMigration() {
  console.log('=== 开始执行能力模型数据库迁移 ===\n');
  
  const client = getSupabaseClient();
  
  // SQL 语句数组
  const sqlStatements = [
    // 1. 学生能力画像表
    `CREATE TABLE IF NOT EXISTS student_capability_profiles (
      id VARCHAR(100) PRIMARY KEY,
      student_id VARCHAR(36) NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      major VARCHAR(100),
      grade INTEGER,
      capabilities JSONB NOT NULL DEFAULT '{}',
      weaknesses JSONB DEFAULT '[]',
      strengths JSONB DEFAULT '[]',
      history JSONB DEFAULT '[]',
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    )`,
    
    `CREATE INDEX IF NOT EXISTS student_capability_profiles_student_id_idx ON student_capability_profiles(student_id)`,
    `CREATE INDEX IF NOT EXISTS student_capability_profiles_major_idx ON student_capability_profiles(major)`,
    
    // 2. 能力评估记录表
    `CREATE TABLE IF NOT EXISTS capability_evaluation_records (
      id VARCHAR(100) PRIMARY KEY,
      scenario_id VARCHAR(100) NOT NULL REFERENCES training_scenarios(id) ON DELETE CASCADE,
      session_id VARCHAR(100) NOT NULL REFERENCES training_sessions(id) ON DELETE CASCADE,
      student_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id VARCHAR(100),
      evaluation_type VARCHAR(20) NOT NULL,
      capability_details JSONB NOT NULL,
      overall_score INTEGER NOT NULL,
      overall_level INTEGER NOT NULL,
      summary TEXT,
      strengths JSONB DEFAULT '[]',
      improvements JSONB DEFAULT '[]',
      passed BOOLEAN DEFAULT FALSE,
      evaluated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    )`,
    
    `CREATE INDEX IF NOT EXISTS capability_evaluation_records_scenario_id_idx ON capability_evaluation_records(scenario_id)`,
    `CREATE INDEX IF NOT EXISTS capability_evaluation_records_session_id_idx ON capability_evaluation_records(session_id)`,
    `CREATE INDEX IF NOT EXISTS capability_evaluation_records_student_id_idx ON capability_evaluation_records(student_id)`,
    `CREATE INDEX IF NOT EXISTS capability_evaluation_records_evaluation_type_idx ON capability_evaluation_records(evaluation_type)`,
    
    // 3. 导师会话历史表
    `CREATE TABLE IF NOT EXISTS mentor_session_history (
      id VARCHAR(100) PRIMARY KEY,
      student_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      scenario_id VARCHAR(100) REFERENCES training_scenarios(id) ON DELETE SET NULL,
      training_session_id VARCHAR(100) REFERENCES training_sessions(id) ON DELETE SET NULL,
      session_type VARCHAR(20) NOT NULL,
      messages JSONB NOT NULL,
      summary TEXT,
      related_capabilities JSONB DEFAULT '[]',
      student_feedback JSONB,
      started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
      ended_at TIMESTAMP WITH TIME ZONE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    )`,
    
    `CREATE INDEX IF NOT EXISTS mentor_session_history_student_id_idx ON mentor_session_history(student_id)`,
    `CREATE INDEX IF NOT EXISTS mentor_session_history_scenario_id_idx ON mentor_session_history(scenario_id)`,
    `CREATE INDEX IF NOT EXISTS mentor_session_history_session_type_idx ON mentor_session_history(session_type)`,
  ];
  
  // 逐条执行 SQL
  for (let i = 0; i < sqlStatements.length; i++) {
    const sql = sqlStatements[i];
    console.log(`执行 SQL ${i + 1}/${sqlStatements.length}...`);
    console.log(`SQL 预览: ${sql.slice(0, 100)}...`);
    
    try {
      // 尝试使用 RPC 执行
      const { error } = await client.rpc('exec_sql', { sql });
      
      if (error) {
        // 如果 RPC 不存在，尝试直接查询测试表是否存在
        if (error.message?.includes('function') && error.message?.includes('does not exist')) {
          console.log('   ⚠️  exec_sql RPC 不可用，尝试直接检测表...\n');
          
          // 检测表是否已存在
          const tableName = sql.match(/CREATE TABLE IF NOT EXISTS (\w+)/)?.[1];
          if (tableName) {
            const { error: checkError } = await client
              .from(tableName)
              .select('id')
              .limit(1);
            
            if (checkError?.code === '42P01') {
              console.log(`   ❌ 表 ${tableName} 不存在，需要手动创建`);
              console.log(`   请在 Supabase 控制台执行迁移脚本：supabase/migrations/009_capability_model.sql\n`);
            } else {
              console.log(`   ✅ 表 ${tableName} 已存在\n`);
            }
          }
        } else {
          console.log(`   ⚠️  执行失败: ${error.message}\n`);
        }
      } else {
        console.log(`   ✅ 执行成功\n`);
      }
    } catch (err: any) {
      console.log(`   ❌ 异常: ${err.message}\n`);
    }
  }
  
  // 验证表是否创建成功
  console.log('=== 验证表创建结果 ===\n');
  
  const tables = [
    'student_capability_profiles',
    'capability_evaluation_records',
    'mentor_session_history',
  ];
  
  for (const table of tables) {
    const { error } = await client
      .from(table)
      .select('id')
      .limit(1);
    
    if (error?.code === '42P01') {
      console.log(`❌ ${table} - 表不存在`);
    } else {
      console.log(`✅ ${table} - 表已存在`);
    }
  }
  
  console.log('\n=== 迁移完成 ===\n');
  console.log('如果表未创建，请手动在 Supabase 控制台执行：');
  console.log('supabase/migrations/009_capability_model.sql');
}

runMigration().catch(console.error);
