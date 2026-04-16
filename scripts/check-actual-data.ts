/**
 * 实际检查数据库中的数据情况
 * 验证：内容、图片、习题是否真的保存到数据库
 */

import { getSupabaseClient } from '@/storage/database';

async function checkActualData() {
  console.log('=== 开始检查数据库实际数据 ===\n');
  
  const client = getSupabaseClient();
  
  // 1. 检查最近的章节内容
  console.log('1. 检查最近的章节内容是否保存...');
  const { data: chapters, error: chapterError } = await client
    .from('chapters')
    .select('id, title, raw_text, images, created_at, updated_at')
    .eq('type', 'content')
    .order('updated_at', { ascending: false })
    .limit(3);
  
  if (chapterError) {
    console.log('   ❌ 查询失败:', chapterError.message);
    return;
  }
  
  chapters?.forEach((ch, i) => {
    console.log(`\n   章节 ${i + 1}: ${ch.title}`);
    console.log(`   - ID: ${ch.id}`);
    console.log(`   - 内容长度: ${ch.raw_text?.length || 0} 字符`);
    console.log(`   - 图片数量: ${ch.images?.length || 0}`);
    console.log(`   - 创建时间: ${ch.created_at}`);
    console.log(`   - 更新时间: ${ch.updated_at}`);
    
    // 检查图片数组
    if (ch.images && Array.isArray(ch.images)) {
      console.log(`   - 图片 URL 示例: ${ch.images[0]?.substring(0, 80)}...`);
    }
    
    // 检查内容中是否有图片 Markdown
    if (ch.raw_text) {
      const imageMarkdownCount = (ch.raw_text.match(/!\[.*?\]\(.*?\)/g) || []).length;
      console.log(`   - 内容中的图片 Markdown 数量: ${imageMarkdownCount}`);
    }
  });
  
  // 2. 检查习题数据
  console.log('\n\n2. 检查习题是否保存...');
  const { data: exercises, error: exerciseError } = await client
    .from('exercises')
    .select('id, chapter_id, question, created_at')
    .order('created_at', { ascending: false })
    .limit(5);
  
  if (exerciseError) {
    console.log('   ❌ 查询失败:', exerciseError.message);
  } else {
    console.log(`   ✅ 找到 ${exercises?.length || 0} 道习题`);
    exercises?.forEach((ex, i) => {
      console.log(`\n   习题 ${i + 1}:`);
      console.log(`   - ID: ${ex.id}`);
      console.log(`   - 章节 ID: ${ex.chapter_id}`);
      console.log(`   - 问题: ${ex.question?.substring(0, 50)}...`);
      console.log(`   - 创建时间: ${ex.created_at}`);
    });
  }
  
  // 3. 检查生成任务状态
  console.log('\n\n3. 检查生成任务状态...');
  const { data: jobs, error: jobError } = await client
    .from('generation_jobs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(5);
  
  if (jobError) {
    console.log('   ⚠️  generation_jobs 表不存在或查询失败:', jobError.message);
  } else {
    console.log(`   ✅ 找到 ${jobs?.length || 0} 个任务`);
    jobs?.forEach((job, i) => {
      console.log(`\n   任务 ${i + 1}: ${job.job_type}`);
      console.log(`   - 状态: ${job.status}`);
      console.log(`   - 进度: ${job.progress}%`);
      console.log(`   - 消息: ${job.message}`);
      if (job.error) {
        console.log(`   - 错误: ${job.error}`);
      }
      console.log(`   - 创建时间: ${job.created_at}`);
    });
  }
  
  // 4. 检查关联关系
  console.log('\n\n4. 检查章节和习题的关联关系...');
  if (chapters && chapters.length > 0) {
    const latestChapterId = chapters[0].id;
    
    const { data: chapterExercises, error: ceError } = await client
      .from('exercises')
      .select('id, question')
      .eq('chapter_id', latestChapterId);
    
    if (ceError) {
      console.log('   ❌ 查询失败:', ceError.message);
    } else {
      console.log(`   章节 "${chapters[0].title}" 有 ${chapterExercises?.length || 0} 道习题`);
    }
  }
  
  // 5. 统计信息
  console.log('\n\n5. 统计信息...');
  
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
  console.log(`   - 有内容的章节: ${chaptersWithContent || 0} (${chaptersWithContent && totalChapters ? Math.round(chaptersWithContent/totalChapters*100) : 0}%)`);
  console.log(`   - 有图片的章节: ${chaptersWithImages || 0} (${chaptersWithImages && totalChapters ? Math.round(chaptersWithImages/totalChapters*100) : 0}%)`);
  console.log(`   - 总习题数: ${totalExercises || 0}`);
  
  // 6. 诊断问题
  console.log('\n\n6. 诊断问题...');
  
  if (chapters && chapters.length > 0) {
    const latest = chapters[0];
    
    if (!latest.raw_text || latest.raw_text.length === 0) {
      console.log('   ❌ 问题：最新章节没有内容！');
      console.log('      可能原因：内容生成失败或未保存到数据库');
    } else {
      console.log('   ✅ 最新章节有内容');
    }
    
    if (!latest.images || latest.images.length === 0) {
      console.log('   ⚠️  最新章节没有图片');
      console.log('      可能原因：图片生成未触发或失败');
    } else {
      console.log('   ✅ 最新章节有图片');
      
      // 检查图片是否真的存在
      if (latest.images[0]) {
        console.log(`      图片 URL: ${latest.images[0].substring(0, 100)}...`);
      }
    }
    
    if (!latest.raw_text?.includes('![')) {
      console.log('   ⚠️  内容中没有图片 Markdown 标签');
      console.log('      可能原因：图片未插入到内容中');
    } else {
      console.log('   ✅ 内容中有图片 Markdown 标签');
    }
  }
  
  console.log('\n=== 检查完成 ===\n');
}

// 运行检查
checkActualData().catch(console.error);
