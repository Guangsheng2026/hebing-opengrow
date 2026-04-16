/**
 * 诊断脚本：检查习题数据和关联
 * 
 * 问题：教材发布后学生端看不到互动习题
 * 可能原因：
 * 1. 习题没有正确保存到数据库
 * 2. 习题的chapter_id不正确
 * 3. 前端查询参数不正确
 */

import { getSupabaseClient } from '../src/storage/database/supabase-client';

async function diagnoseExercises() {
  const client = getSupabaseClient();

  console.log('='.repeat(60));
  console.log('习题数据诊断');
  console.log('='.repeat(60));

  // 1. 检查exercises表中的数据
  console.log('\n1. 检查exercises表中的数据...');
  const { data: exercises, error: exerciseError } = await client
    .from('exercises')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(5);

  if (exerciseError) {
    console.log('   ❌ 查询exercises表失败:', exerciseError.message);
  } else if (!exercises || exercises.length === 0) {
    console.log('   ⚠️  exercises表中没有数据');
  } else {
    console.log(`   ✅ 找到 ${exercises.length} 条最近的习题记录`);
    exercises.forEach((ex, i) => {
      console.log(`\n   [${i + 1}] 习题ID: ${ex.id}`);
      console.log(`       - 章节ID: ${ex.chapter_id || '未关联'}`);
      console.log(`       - 教材ID: ${ex.textbook_id || '未关联'}`);
      console.log(`       - 题目类型: ${ex.question_type}`);
      console.log(`       - 题目: ${ex.question.substring(0, 50)}...`);
      console.log(`       - 创建时间: ${ex.created_at}`);
    });
  }

  // 2. 检查章节及其习题
  console.log('\n2. 检查章节及其关联的习题...');
  const { data: chapters, error: chapterError } = await client
    .from('chapters')
    .select('id, title, textbook_id, type')
    .order('created_at', { ascending: false })
    .limit(3);

  if (chapterError) {
    console.log('   ❌ 查询chapters表失败:', chapterError.message);
  } else if (!chapters || chapters.length === 0) {
    console.log('   ⚠️  chapters表中没有数据');
  } else {
    console.log(`   ✅ 找到 ${chapters.length} 个最近的章节`);
    
    for (const chapter of chapters) {
      console.log(`\n   章节: ${chapter.title} (ID: ${chapter.id})`);
      
      // 检查该章节的习题
      const { data: chapterExercises, error: ceError } = await client
        .from('exercises')
        .select('*')
        .eq('chapter_id', chapter.id);

      if (ceError) {
        console.log(`      ❌ 查询习题失败: ${ceError.message}`);
      } else if (!chapterExercises || chapterExercises.length === 0) {
        console.log(`      ⚠️  该章节没有习题`);
      } else {
        console.log(`      ✅ 该章节有 ${chapterExercises.length} 道习题`);
        chapterExercises.forEach(ex => {
          console.log(`         - ${ex.question_type}: ${ex.question.substring(0, 30)}...`);
        });
      }
    }
  }

  // 3. 检查教材及其章节和习题
  console.log('\n3. 检查教材及其关联...');
  const { data: textbooks, error: textbookError } = await client
    .from('textbooks')
    .select('id, title, status')
    .order('created_at', { ascending: false })
    .limit(2);

  if (textbookError) {
    console.log('   ❌ 查询textbooks表失败:', textbookError.message);
  } else if (!textbooks || textbooks.length === 0) {
    console.log('   ⚠️  textbooks表中没有数据');
  } else {
    console.log(`   ✅ 找到 ${textbooks.length} 个最近的教材`);
    
    for (const textbook of textbooks) {
      console.log(`\n   教材: ${textbook.title} (ID: ${textbook.id}, 状态: ${textbook.status})`);
      
      // 检查教材的章节
      const { data: textbookChapters, error: tcError } = await client
        .from('chapters')
        .select('id, title, type')
        .eq('textbook_id', textbook.id);

      if (tcError) {
        console.log(`      ❌ 查询章节失败: ${tcError.message}`);
      } else if (!textbookChapters || textbookChapters.length === 0) {
        console.log(`      ⚠️  该教材没有章节`);
      } else {
        console.log(`      ✅ 该教材有 ${textbookChapters.length} 个章节`);
        
        // 统计总习题数
        let totalExercises = 0;
        for (const chapter of textbookChapters) {
          const { count } = await client
            .from('exercises')
            .select('*', { count: 'exact', head: true })
            .eq('chapter_id', chapter.id);
          
          totalExercises += count || 0;
        }
        
        console.log(`      📊 该教材总共有 ${totalExercises} 道习题`);
      }
    }
  }

  // 4. 统计总数据量
  console.log('\n4. 数据统计汇总...');
  const { count: totalExercises } = await client
    .from('exercises')
    .select('*', { count: 'exact', head: true });

  const { count: totalChapters } = await client
    .from('chapters')
    .select('*', { count: 'exact', head: true });

  const { count: totalTextbooks } = await client
    .from('textbooks')
    .select('*', { count: 'exact', head: true });

  console.log(`   📊 教材总数: ${totalTextbooks || 0}`);
  console.log(`   📊 章节总数: ${totalChapters || 0}`);
  console.log(`   📊 习题总数: ${totalExercises || 0}`);

  // 5. 检查习题与章节的关联完整性
  console.log('\n5. 检查习题关联完整性...');
  const { data: orphanedExercises, error: orphanError } = await client
    .from('exercises')
    .select('id, question, chapter_id')
    .is('chapter_id', null);

  if (orphanError) {
    console.log(`   ❌ 查询失败: ${orphanError.message}`);
  } else if (orphanedExercises && orphanedExercises.length > 0) {
    console.log(`   ⚠️  发现 ${orphanedExercises.length} 个未关联章节的习题:`);
    orphanedExercises.forEach(ex => {
      console.log(`      - 习题ID: ${ex.id}, 题目: ${ex.question.substring(0, 30)}...`);
    });
  } else {
    console.log(`   ✅ 所有习题都正确关联了章节`);
  }

  console.log('\n' + '='.repeat(60));
  console.log('诊断完成');
  console.log('='.repeat(60));
}

// 执行诊断
diagnoseExercises()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('诊断过程中出错:', error);
    process.exit(1);
  });
