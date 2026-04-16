/**
 * 完整链路测试脚本
 * 
 * 验证内容生成、保存、加载的完整链路
 */

import { getSupabaseClient } from '@/storage/database';

async function diagnoseGenerationIssue() {
  console.log('=== 开始诊断生成链路问题 ===\n');
  
  const client = getSupabaseClient();
  
  // 1. 检查最近的章节
  console.log('1. 检查最近的章节...');
  const { data: recentChapters, error: chapterError } = await client
    .from('chapters')
    .select('id, title, raw_text, images, created_at, updated_at')
    .eq('type', 'content')
    .order('updated_at', { ascending: false })
    .limit(5);
  
  if (chapterError) {
    console.log('   ❌ 查询失败:', chapterError.message);
    return;
  }
  
  console.log(`   ✅ 找到 ${recentChapters?.length || 0} 个最近更新的章节\n`);
  
  recentChapters?.forEach((ch, i) => {
    console.log(`   ${i + 1}. ${ch.title}`);
    console.log(`      - ID: ${ch.id}`);
    console.log(`      - 内容长度: ${ch.raw_text?.length || 0}`);
    console.log(`      - 图片数量: ${ch.images?.length || 0}`);
    console.log(`      - 更新时间: ${ch.updated_at}`);
    console.log('');
  });
  
  // 2. 检查最近的生成任务
  console.log('2. 检查最近的生成任务...');
  const { data: recentJobs, error: jobError } = await client
    .from('generation_jobs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(10);
  
  if (jobError) {
    console.log('   ❌ 查询失败:', jobError.message);
  } else {
    console.log(`   ✅ 找到 ${recentJobs?.length || 0} 个最近的任务\n`);
    
    recentJobs?.forEach((job, i) => {
      console.log(`   ${i + 1}. ${job.job_type} - ${job.status}`);
      console.log(`      - ID: ${job.id}`);
      console.log(`      - 进度: ${job.progress}%`);
      console.log(`      - 消息: ${job.message}`);
      if (job.error) {
        console.log(`      - 错误: ${job.error}`);
      }
      console.log(`      - 创建时间: ${job.created_at}`);
      console.log('');
    });
  }
  
  // 3. 检查习题数据
  console.log('3. 检查最近的习题...');
  const { data: recentExercises, error: exerciseError } = await client
    .from('exercises')
    .select('id, chapter_id, question, created_at')
    .order('created_at', { ascending: false })
    .limit(5);
  
  if (exerciseError) {
    console.log('   ❌ 查询失败:', exerciseError.message);
  } else {
    console.log(`   ✅ 找到 ${recentExercises?.length || 0} 道最近的习题\n`);
    
    recentExercises?.forEach((ex, i) => {
      console.log(`   ${i + 1}. ${ex.question.substring(0, 50)}...`);
      console.log(`      - 章节 ID: ${ex.chapter_id}`);
      console.log(`      - 创建时间: ${ex.created_at}`);
      console.log('');
    });
  }
  
  // 4. 检查任务日志
  console.log('4. 检查任务日志...');
  const { data: logs, error: logError } = await client
    .from('generation_job_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(20);
  
  if (logError) {
    console.log('   ⚠️  日志表不存在或查询失败');
  } else {
    console.log(`   ✅ 找到 ${logs?.length || 0} 条日志记录\n`);
    
    logs?.slice(0, 5).forEach((log, i) => {
      console.log(`   ${i + 1}. ${log.message || log.level || 'N/A'}`);
      console.log(`      - 时间: ${log.created_at}`);
      console.log('');
    });
  }
  
  // 5. 统计信息
  console.log('5. 统计信息...');
  const { count: totalChapters } = await client
    .from('chapters')
    .select('*', { count: 'exact', head: true })
    .eq('type', 'content');
  
  const { count: chaptersWithContent } = await client
    .from('chapters')
    .select('*', { count: 'exact', head: true })
    .eq('type', 'content')
    .not('raw_text', 'is', null);
  
  const { count: chaptersWithImages } = await client
    .from('chapters')
    .select('*', { count: 'exact', head: true })
    .eq('type', 'content')
    .not('images', 'is', null);
  
  const { count: totalExercises } = await client
    .from('exercises')
    .select('*', { count: 'exact', head: true });
  
  console.log(`   - 总章节数: ${totalChapters || 0}`);
  console.log(`   - 有内容的章节: ${chaptersWithContent || 0}`);
  console.log(`   - 有图片的章节: ${chaptersWithImages || 0}`);
  console.log(`   - 总习题数: ${totalExercises || 0}\n`);
  
  // 6. 诊断建议
  console.log('6. 诊断建议:');
  
  if (recentChapters && recentChapters.length > 0) {
    const latestChapter = recentChapters[0];
    
    if (!latestChapter.raw_text) {
      console.log('   ⚠️  最近章节没有内容，可能内容生成失败');
    } else if (latestChapter.raw_text.length < 100) {
      console.log('   ⚠️  最近章节内容过短，可能生成不完整');
    } else {
      console.log('   ✅ 最近章节内容正常');
    }
    
    if (!latestChapter.images || latestChapter.images.length === 0) {
      console.log('   ⚠️  最近章节没有图片');
    } else {
      console.log('   ✅ 最近章节有图片');
    }
  }
  
  if (recentJobs && recentJobs.length > 0) {
    const failedJobs = recentJobs.filter(j => j.status === 'failed');
    if (failedJobs.length > 0) {
      console.log(`   ⚠️  有 ${failedJobs.length} 个失败的任务`);
      failedJobs.forEach(job => {
        console.log(`      - ${job.job_type}: ${job.error || 'Unknown error'}`);
      });
    }
  }
  
  console.log('\n=== 诊断完成 ===\n');
}

// 运行诊断
diagnoseGenerationIssue().catch(console.error);
