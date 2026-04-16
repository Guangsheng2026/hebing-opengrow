/**
 * 诊断脚本：检查互动课程（classroom）数据
 * 
 * 问题：教材发布后学生端看不到互动课程
 * 可能原因：
 * 1. 课堂没有正确创建
 * 2. classroom_id没有正确关联到章节
 * 3. 前端查询参数不正确
 */

import { getSupabaseClient } from '../src/storage/database/supabase-client';

async function diagnoseClassrooms() {
  const client = getSupabaseClient();

  console.log('='.repeat(60));
  console.log('互动课程数据诊断');
  console.log('='.repeat(60));

  // 1. 检查classrooms表中的数据
  console.log('\n1. 检查classrooms表中的数据...');
  const { data: classrooms, error: classroomError } = await client
    .from('classrooms')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(5);

  if (classroomError) {
    console.log('   ❌ 查询classrooms表失败:', classroomError.message);
  } else if (!classrooms || classrooms.length === 0) {
    console.log('   ⚠️  classrooms表中没有数据');
  } else {
    console.log(`   ✅ 找到 ${classrooms.length} 条最近的课堂记录`);
    classrooms.forEach((cl, i) => {
      console.log(`\n   [${i + 1}] 课堂ID: ${cl.id}`);
      console.log(`       - 教材ID: ${cl.textbook_id || '未关联'}`);
      console.log(`       - 章节ID: ${cl.chapter_id || '未关联'}`);
      console.log(`       - 标题: ${cl.title || '无标题'}`);
      console.log(`       - 类型: ${cl.type || '未知'}`);
      console.log(`       - 创建时间: ${cl.created_at}`);
    });
  }

  // 2. 检查章节及其关联的课堂
  console.log('\n2. 检查章节及其关联的课堂...');
  const { data: chapters, error: chapterError } = await client
    .from('chapters')
    .select('id, title, textbook_id, classroom_id')
    .order('created_at', { ascending: false })
    .limit(10);

  if (chapterError) {
    console.log('   ❌ 查询chapters表失败:', chapterError.message);
  } else if (!chapters || chapters.length === 0) {
    console.log('   ⚠️  chapters表中没有数据');
  } else {
    console.log(`   ✅ 找到 ${chapters.length} 个最近的章节`);
    
    let withClassroomCount = 0;
    let withoutClassroomCount = 0;
    
    for (const chapter of chapters) {
      if (chapter.classroom_id) {
        withClassroomCount++;
        console.log(`   ✅ 章节: ${chapter.title.substring(0, 30)}... (ID: ${chapter.id})`);
        console.log(`      📚 课堂ID: ${chapter.classroom_id}`);
      } else {
        withoutClassroomCount++;
      }
    }
    
    console.log(`\n   📊 统计:`);
    console.log(`      - 有课堂的章节: ${withClassroomCount}`);
    console.log(`      - 无课堂的章节: ${withoutClassroomCount}`);
  }

  // 3. 检查教材及其章节和课堂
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
        .select('id, title, classroom_id')
        .eq('textbook_id', textbook.id);

      if (tcError) {
        console.log(`      ❌ 查询章节失败: ${tcError.message}`);
      } else if (!textbookChapters || textbookChapters.length === 0) {
        console.log(`      ⚠️  该教材没有章节`);
      } else {
        console.log(`      ✅ 该教材有 ${textbookChapters.length} 个章节`);
        
        // 统计课堂数
        let classroomCount = 0;
        for (const chapter of textbookChapters) {
          if (chapter.classroom_id) {
            classroomCount++;
          }
        }
        
        console.log(`      📊 该教材总共有 ${classroomCount} 个互动课程`);
      }
    }
  }

  // 4. 统计总数据量
  console.log('\n4. 数据统计汇总...');
  const { count: totalClassrooms } = await client
    .from('classrooms')
    .select('*', { count: 'exact', head: true });

  const { count: totalChapters } = await client
    .from('chapters')
    .select('*', { count: 'exact', head: true });

  const { count: totalTextbooks } = await client
    .from('textbooks')
    .select('*', { count: 'exact', head: true });

  console.log(`   📊 教材总数: ${totalTextbooks || 0}`);
  console.log(`   📊 章节总数: ${totalChapters || 0}`);
  console.log(`   📊 课堂总数: ${totalClassrooms || 0}`);

  // 5. 检查课堂与章节的关联完整性
  console.log('\n5. 检查课堂关联完整性...');
  const { data: orphanedClassrooms, error: orphanError } = await client
    .from('classrooms')
    .select('id, title, chapter_id')
    .is('chapter_id', null);

  if (orphanError) {
    console.log(`   ❌ 查询失败: ${orphanError.message}`);
  } else if (orphanedClassrooms && orphanedClassrooms.length > 0) {
    console.log(`   ⚠️  发现 ${orphanedClassrooms.length} 个未关联章节的课堂:`);
    orphanedClassrooms.forEach(cl => {
      console.log(`      - 课堂ID: ${cl.id}, 标题: ${cl.title || '无标题'}`);
    });
  } else {
    console.log(`   ✅ 所有课堂都正确关联了章节`);
  }

  console.log('\n' + '='.repeat(60));
  console.log('诊断完成');
  console.log('='.repeat(60));
}

// 执行诊断
diagnoseClassrooms()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('诊断过程中出错:', error);
    process.exit(1);
  });
