/**
 * 生成任务测试脚本
 * 
 * 测试内容生成、保存、加载的完整链路
 */

import { getSupabaseClient } from '@/storage/database';
import { initializeExecutors } from '@/lib/server/generation-executors';
import { createGenerationJob, readGenerationJob } from '@/lib/server/generation-job-store';
import { runJobManually } from '@/lib/server/generation-job-scheduler';

async function testGenerationPipeline() {
  console.log('=== 开始测试生成链路 ===\n');
  
  // 1. 初始化执行器
  console.log('1. 初始化执行器...');
  initializeExecutors();
  console.log('   ✅ 执行器已初始化\n');
  
  // 2. 查找一个测试章节
  console.log('2. 查找测试章节...');
  const client = getSupabaseClient();
  const { data: chapters, error } = await client
    .from('chapters')
    .select('id, title, raw_text, images, textbook_id')
    .eq('type', 'content')
    .limit(1)
    .single();
  
  if (error || !chapters) {
    console.log('   ❌ 没有找到测试章节');
    return;
  }
  
  console.log(`   ✅ 找到章节: ${chapters.title}`);
  console.log(`   - ID: ${chapters.id}`);
  console.log(`   - 内容长度: ${chapters.raw_text?.length || 0}`);
  console.log(`   - 图片数量: ${chapters.images?.length || 0}\n`);
  
  // 3. 测试内容加载
  console.log('3. 测试内容加载...');
  const { data: loadedChapter, error: loadError } = await client
    .from('chapters')
    .select('*')
    .eq('id', chapters.id)
    .single();
  
  if (loadError) {
    console.log('   ❌ 加载失败:', loadError.message);
  } else {
    console.log('   ✅ 加载成功');
    console.log(`   - 内容长度: ${loadedChapter?.raw_text?.length || 0}`);
    console.log(`   - 图片数量: ${loadedChapter?.images?.length || 0}\n`);
  }
  
  // 4. 测试习题加载
  console.log('4. 测试习题加载...');
  const { data: exercises, error: exerciseError } = await client
    .from('exercises')
    .select('*')
    .eq('chapter_id', chapters.id);
  
  if (exerciseError) {
    console.log('   ❌ 加载失败:', exerciseError.message);
  } else {
    console.log(`   ✅ 找到 ${exercises?.length || 0} 道习题\n`);
  }
  
  // 5. 测试任务状态
  console.log('5. 测试任务状态...');
  const { data: jobs, error: jobError } = await client
    .from('generation_jobs')
    .select('*')
    .eq('entity_id', chapters.id)
    .order('created_at', { ascending: false })
    .limit(5);
  
  if (jobError) {
    console.log('   ❌ 加载失败:', jobError.message);
  } else {
    console.log(`   ✅ 找到 ${jobs?.length || 0} 个任务`);
    jobs?.forEach((job, i) => {
      console.log(`   ${i + 1}. ${job.job_type} - ${job.status} (${job.progress}%)`);
    });
    console.log('');
  }
  
  // 6. 测试任务创建
  console.log('6. 测试任务创建...');
  try {
    const job = await createGenerationJob({
      type: 'chapter_content',
      entityType: 'chapter',
      entityId: chapters.id,
      input: {
        textbookId: chapters.textbook_id,
        chapterId: chapters.id,
      },
    });
    console.log(`   ✅ 任务创建成功: ${job.id}`);
    console.log(`   - 状态: ${job.status}`);
    console.log(`   - 类型: ${job.job_type}\n`);
    
    // 7. 测试任务执行
    console.log('7. 测试任务执行...');
    await runJobManually(job.id);
    
    // 重新读取任务状态
    const updatedJob = await readGenerationJob(job.id);
    if (updatedJob) {
      console.log(`   ✅ 任务执行完成`);
      console.log(`   - 状态: ${updatedJob.status}`);
      console.log(`   - 进度: ${updatedJob.progress}%`);
      console.log(`   - 消息: ${updatedJob.message}\n`);
    }
  } catch (error) {
    console.log('   ❌ 任务创建/执行失败:', error);
  }
  
  console.log('=== 测试完成 ===\n');
}

// 运行测试
testGenerationPipeline().catch(console.error);
