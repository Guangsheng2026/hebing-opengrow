/**
 * 检查数据库表结构
 */

import { getSupabaseClient } from '@/storage/database';

async function checkTableStructure() {
  console.log('=== 检查数据库表结构 ===\n');
  
  const client = getSupabaseClient();
  
  // 1. 检查 chapters 表结构
  console.log('1. 检查 chapters 表结构...');
  
  // 尝试查询一条记录，看有哪些字段
  const { data: chapterSample, error: chapterError } = await client
    .from('chapters')
    .select('*')
    .limit(1)
    .single();
  
  if (chapterError) {
    console.log('   错误:', chapterError.message);
  } else if (chapterSample) {
    console.log('   chapters 表的字段:');
    Object.keys(chapterSample).forEach(key => {
      console.log(`   - ${key}: ${typeof chapterSample[key]}`);
    });
  }
  
  // 2. 检查 exercises 表结构
  console.log('\n2. 检查 exercises 表结构...');
  
  const { data: exerciseSample, error: exerciseError } = await client
    .from('exercises')
    .select('*')
    .limit(1)
    .single();
  
  if (exerciseError) {
    console.log('   错误:', exerciseError.message);
  } else if (exerciseSample) {
    console.log('   exercises 表的字段:');
    Object.keys(exerciseSample).forEach(key => {
      console.log(`   - ${key}: ${typeof exerciseSample[key]}`);
    });
  }
  
  // 3. 检查 generation_jobs 表是否存在
  console.log('\n3. 检查 generation_jobs 表...');
  
  const { data: jobSample, error: jobError } = await client
    .from('generation_jobs')
    .select('*')
    .limit(1)
    .single();
  
  if (jobError) {
    console.log('   错误:', jobError.message);
    console.log('   ⚠️  generation_jobs 表可能不存在');
  } else if (jobSample) {
    console.log('   generation_jobs 表的字段:');
    Object.keys(jobSample).forEach(key => {
      console.log(`   - ${key}: ${typeof jobSample[key]}`);
    });
  }
  
  console.log('\n=== 检查完成 ===\n');
}

checkTableStructure().catch(console.error);
