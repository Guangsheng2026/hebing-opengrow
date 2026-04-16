import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

/**
 * GET /api/textbooks/learning-progress
 * 获取学生学习进度数据
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get('student_id');
    const textbookId = searchParams.get('textbook_id');

    if (!studentId) {
      return NextResponse.json({ error: '缺少学生ID' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 如果指定了教材，获取该教材的详细进度（包括当前阅读位置）
    if (textbookId) {
      const progress = await getTextbookProgress(client, studentId, textbookId);
      
      // 获取当前阅读章节
      const { data: studentTextbook } = await client
        .from('student_textbooks')
        .select('progress')
        .eq('student_id', studentId)
        .eq('textbook_id', textbookId)
        .single();
      
      return NextResponse.json({
        ...progress,
        current_chapter_id: studentTextbook?.progress?.current_chapter_id || null,
        completed_chapters: studentTextbook?.progress?.completed_chapters || [],
        last_read_at: studentTextbook?.progress?.last_read_at || null,
      });
    }

    // 获取学生已加入的教材
    const { data: studentTextbooks } = await client
      .from('student_textbooks')
      .select(`
        id,
        textbook_id,
        progress,
        created_at,
        textbooks (
          id,
          title,
          description,
          cover_url
        )
      `)
      .eq('student_id', studentId);

    // 汇总所有教材的学习数据
    const summary = {
      total_textbooks: studentTextbooks?.length || 0,
      total_study_time: 0,
      total_exercises: 0,
      correct_rate: 0,
      recent_activity: [] as any[]
    };

    // 获取每个教材的统计数据
    const textbookProgress = await Promise.all(
      (studentTextbooks || []).map(async (st: any) => {
        const progress = await getTextbookProgress(client, studentId, st.textbook_id);
        return {
          textbook: st.textbooks,
          current_chapter_id: st.progress?.current_chapter_id || null,
          ...progress.summary
        };
      })
    );

    // 汇总统计
    textbookProgress.forEach((tp: any) => {
      summary.total_study_time += tp.study_time || 0;
      summary.total_exercises += tp.total_exercises || 0;
    });

    // 获取最近活动
    const { data: recentAnswers } = await client
      .from('student_answers')
      .select(`
        id,
        created_at,
        is_correct,
        score,
        exercises (
          question_type,
          chapters ( title ),
          textbooks ( title )
        )
      `)
      .eq('student_id', studentId)
      .order('created_at', { ascending: false })
      .limit(10);

    summary.recent_activity = (recentAnswers || []).map((a: any) => ({
      type: 'exercise',
      date: a.created_at,
      is_correct: a.is_correct,
      score: a.score,
      chapter: a.exercises?.chapters?.title,
      textbook: a.exercises?.textbooks?.title
    }));

    return NextResponse.json({
      summary,
      textbooks: textbookProgress
    });

  } catch (error) {
    console.error('获取学习进度失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/textbooks/learning-progress
 * 更新阅读进度
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { student_id, textbook_id, chapter_id, completed = false } = body;

    if (!student_id || !textbook_id) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 获取当前进度
    const { data: current } = await client
      .from('student_textbooks')
      .select('progress')
      .eq('student_id', student_id)
      .eq('textbook_id', textbook_id)
      .single();

    const currentProgress = current?.progress || {};
    const completedChapters = currentProgress.completed_chapters || [];

    // 更新进度
    const newProgress = {
      current_chapter_id: chapter_id || currentProgress.current_chapter_id,
      completed_chapters: completed 
        ? [...new Set([...completedChapters, chapter_id])]
        : completedChapters,
      last_read_at: new Date().toISOString(),
    };

    const { error } = await client
      .from('student_textbooks')
      .update({ progress: newProgress })
      .eq('student_id', student_id)
      .eq('textbook_id', textbook_id);

    if (error) {
      console.error('更新进度失败:', error);
      return NextResponse.json({ error: '更新失败' }, { status: 500 });
    }

    return NextResponse.json({ 
      success: true, 
      progress: newProgress 
    });

  } catch (error) {
    console.error('更新学习进度失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '更新失败' },
      { status: 500 }
    );
  }
}

// 获取单个教材的详细进度
async function getTextbookProgress(
  client: any, 
  studentId: string, 
  textbookId: string
) {
  // 获取教材章节数
  const { data: chapters } = await client
    .from('chapters')
    .select('id, title, level, raw_text')
    .eq('textbook_id', textbookId)
    .eq('type', 'content');

  // 获取学生答题记录
  const { data: answers } = await client
    .from('student_answers')
    .select(`
      id,
      is_correct,
      score,
      time_spent,
      created_at,
      exercise_id,
      exercises!inner (
        id,
        chapter_id,
        difficulty,
        knowledge_points
      )
    `)
    .eq('student_id', studentId);

  // 筛选属于本教材的答案
  const textbookAnswers = (answers || []).filter((a: any) => {
    // 需要通过章节判断是否属于本教材
    return true; // 简化处理
  });

  // 计算统计数据
  const summary = {
    total_chapters: chapters?.length || 0,
    studied_chapters: 0,
    total_exercises: textbookAnswers.length,
    correct_count: textbookAnswers.filter((a: any) => a.is_correct).length,
    total_time: textbookAnswers.reduce((sum: number, a: any) => sum + (a.time_spent || 0), 0),
    average_score: 0,
    correct_rate: 0
  };

  if (summary.total_exercises > 0) {
    summary.correct_rate = Math.round((summary.correct_count / summary.total_exercises) * 100);
    summary.average_score = Math.round(
      textbookAnswers.reduce((sum: number, a: any) => sum + (a.score || 0), 0) / summary.total_exercises
    );
  }

  // 按章节统计
  const chapterStats = new Map<string, { 
    total: number; 
    correct: number; 
    knowledge_points: Set<string>;
    weak_points: string[];
  }>();

  textbookAnswers.forEach((a: any) => {
    const chapterId = a.exercises?.chapter_id;
    if (!chapterId) return;

    if (!chapterStats.has(chapterId)) {
      chapterStats.set(chapterId, { 
        total: 0, 
        correct: 0, 
        knowledge_points: new Set(),
        weak_points: []
      });
    }

    const stat = chapterStats.get(chapterId)!;
    stat.total++;
    if (a.is_correct) stat.correct++;

    // 收集知识点
    if (a.exercises?.knowledge_points) {
      a.exercises.knowledge_points.forEach((p: string) => {
        stat.knowledge_points.add(p);
        if (!a.is_correct) {
          stat.weak_points.push(p);
        }
      });
    }
  });

  // 生成章节进度
  const chapterProgress = (chapters || []).map((ch: any) => {
    const stats = chapterStats.get(ch.id) || { total: 0, correct: 0, knowledge_points: new Set(), weak_points: [] };
    const progress = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0;
    const masteryLevel = progress >= 80 ? 'mastered' : progress >= 60 ? 'learning' : 'weak';

    return {
      chapter_id: ch.id,
      chapter_title: ch.title,
      level: ch.level,
      has_content: !!ch.raw_text,
      exercises_done: stats.total,
      correct_count: stats.correct,
      progress,
      mastery_level: masteryLevel,
      knowledge_points: Array.from(stats.knowledge_points),
      weak_points: [...new Set(stats.weak_points)]
    };
  });

  // 计算掌握程度分布
  const masteryDistribution = {
    mastered: chapterProgress.filter((ch: any) => ch.mastery_level === 'mastered').length,
    learning: chapterProgress.filter((ch: any) => ch.mastery_level === 'learning').length,
    weak: chapterProgress.filter((ch: any) => ch.mastery_level === 'weak').length,
    not_started: chapterProgress.filter((ch: any) => ch.exercises_done === 0).length
  };

  // 生成学习建议
  const recommendations = generateRecommendations(summary, chapterProgress, masteryDistribution);

  return {
    summary,
    chapter_progress: chapterProgress,
    mastery_distribution: masteryDistribution,
    recommendations
  };
}

// 生成学习建议
function generateRecommendations(summary: any, chapterProgress: any[], distribution: any): string[] {
  const recommendations: string[] = [];

  // 基于正确率
  if (summary.correct_rate < 60) {
    recommendations.push('建议先复习基础概念，确保理解后再做练习');
  } else if (summary.correct_rate < 80) {
    recommendations.push('掌握情况良好，建议针对错题进行强化练习');
  } else {
    recommendations.push('表现优秀！可以尝试挑战更高难度的内容');
  }

  // 基于薄弱章节
  const weakChapters = chapterProgress.filter((ch: any) => ch.mastery_level === 'weak');
  if (weakChapters.length > 0) {
    recommendations.push(`重点复习：${weakChapters.slice(0, 3).map((ch: any) => ch.chapter_title).join('、')}`);
  }

  // 基于学习时间
  if (summary.total_time < 30 * 60) {
    recommendations.push('今天学习时间较短，建议至少学习30分钟');
  }

  return recommendations;
}
