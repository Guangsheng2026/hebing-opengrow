/**
 * 学生班级详情 API
 * GET: 获取班级详情、授课教师、学习内容、公告
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getSupabaseClient } from '@/storage/database';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 检查是否是学生角色
    if (auth.userType !== 'student') {
      return NextResponse.json({ error: '只有学生可以访问班级详情' }, { status: 403 });
    }

    const { id: classId } = await params;

    // 使用不带 token 的客户端
    const client = getSupabaseClient();
    const userId = auth.userId;

    // 1. 验证学生是否加入了该班级
    const { data: memberData } = await client
      .from('class_students')
      .select('id, status')
      .eq('class_id', classId)
      .eq('student_id', userId)
      .eq('status', 'enrolled')
      .single();

    if (!memberData) {
      return NextResponse.json({ error: '您未加入该班级' }, { status: 403 });
    }

    // 2. 获取班级信息
    const { data: classData, error: classError } = await client
      .from('teaching_classes')
      .select('*')
      .eq('id', classId)
      .single();

    if (classError || !classData) {
      return NextResponse.json({ error: '班级不存在' }, { status: 404 });
    }

    // 3. 获取授课教师列表（使用手动查询代替关系查询）
    const { data: teacherRelations } = await client
      .from('class_teachers')
      .select('id, role, status')
      .eq('class_id', classId)
      .eq('status', 'active');

    // 获取教师详情
    const teacherIds = (teacherRelations || []).map((tr: any) => tr.teacher_id).filter(Boolean);
    const { data: teacherUsers } = teacherIds.length > 0
      ? await client.from('user_accounts').select('id, nickname, real_name, avatar').in('id', teacherIds)
      : { data: [] };

    const teacherUserMap = new Map((teacherUsers || []).map((u: any) => [u.id, u]));

    const teachers = (teacherRelations || [])
      .filter((tr: any) => tr.teacher_id && teacherUserMap.has(tr.teacher_id))
      .map((tr: any) => {
        const user = teacherUserMap.get(tr.teacher_id);
        return {
          id: user.id,
          nickname: user.nickname,
          real_name: user.real_name,
          avatar: user.avatar,
          is_primary: tr.role === 'head_teacher',
        };
      })
      .sort((a: any, b: any) => (b.is_primary ? 1 : 0) - (a.is_primary ? 1 : 0));

    // 4. 获取班级内容（教材、实训等）
    const { data: classContents } = await client
      .from('class_contents')
      .select(`
        id,
        content_type,
        content_id,
        title,
        description,
        status,
        created_at
      `)
      .eq('class_id', classId)
      .eq('status', 'active')
      .order('created_at', { ascending: false });

    // 获取关联的教材、实训和互动课堂详情
    const contentIds = (classContents || []).map((cc: any) => cc.content_id);
    const textbookIds = (classContents || [])
      .filter((cc: any) => cc.content_type === 'textbook')
      .map((cc: any) => cc.content_id);
    const trainingIds = (classContents || [])
      .filter((cc: any) => cc.content_type === 'training')
      .map((cc: any) => cc.content_id);
    const classroomIds = (classContents || [])
      .filter((cc: any) => cc.content_type === 'classroom')
      .map((cc: any) => cc.content_id);
    const assignmentIds = (classContents || [])
      .filter((cc: any) => cc.content_type === 'assignment')
      .map((cc: any) => cc.content_id);

    // 查询教材详情
    const { data: textbooks } = textbookIds.length > 0 
      ? await client.from('textbooks').select('id, title, description, cover_url').in('id', textbookIds)
      : { data: [] };

    // 查询实训详情
    const { data: trainings } = trainingIds.length > 0
      ? await client.from('training_scenarios').select('id, title, description').in('id', trainingIds)
      : { data: [] };

    // 查询互动课堂详情
    const { data: classrooms } = classroomIds.length > 0
      ? await client.from('classrooms').select('id, title, description').in('id', classroomIds)
      : { data: [] };

    // 查询作业/考试详情
    const { data: assignments } = assignmentIds.length > 0
      ? await client.from('assignments').select('id, title, description').in('id', assignmentIds)
      : { data: [] };

    const textbookMap = new Map((textbooks || []).map((t: any) => [t.id, t]));
    const trainingMap = new Map((trainings || []).map((t: any) => [t.id, t]));
    const classroomMap = new Map((classrooms || []).map((c: any) => [c.id, c]));
    const assignmentMap = new Map((assignments || []).map((a: any) => [a.id, a]));

    const typeLabels: Record<string, string> = {
      textbook: '教材',
      training: '实训',
      classroom: '互动课堂',
      assignment: '作业',
      exam: '考试',
    };

    const contents = (classContents || []).map((cc: any) => {
      // 先尝试从关联表获取详情
      let detail: any = null;
      if (cc.content_type === 'textbook') {
        detail = textbookMap.get(cc.content_id);
      } else if (cc.content_type === 'training') {
        detail = trainingMap.get(cc.content_id);
      } else if (cc.content_type === 'classroom') {
        detail = classroomMap.get(cc.content_id);
      } else if (cc.content_type === 'assignment' || cc.content_type === 'exam') {
        detail = assignmentMap.get(cc.content_id);
      }

      // 兜底：即使关联表查不到记录，也保留 class_contents 自身的数据
      return {
        id: detail?.id || cc.content_id,
        type: cc.content_type,
        title: detail?.title || cc.title || typeLabels[cc.content_type] || cc.content_type,
        description: detail?.description || cc.description,
        status: cc.status,
        created_at: cc.created_at,
        content_id: cc.content_id,  // 保留原始 content_id 用于跳转
      };
    });

    // 5. 获取班级公告（如果表存在）
    let announcements: any[] = [];
    try {
      const { data: annData } = await client
        .from('class_announcements')
        .select('id, title, content, created_at, is_important')
        .eq('class_id', classId)
        .eq('is_published', true)
        .order('created_at', { ascending: false })
        .limit(20);
      announcements = (annData || []).map((a: any) => ({
        id: a.id,
        title: a.title,
        content: a.content,
        created_at: a.created_at,
        is_important: a.is_important || false,
      }));
    } catch (e) {
      // 表可能不存在
      console.log('[Student Class Detail] class_announcements 表不存在');
    }

    return NextResponse.json({
      success: true,
      class: {
        id: classData.id,
        name: classData.name,
        semester: classData.semester,
        academic_year: classData.academic_year,
        classroom: classData.classroom,
        join_code: classData.join_code,
        status: classData.status,
        student_count: classData.student_count || 0,
      },
      teachers,
      contents,
      announcements,
    });
  } catch (error) {
    console.error('[Student Class Detail API] 获取班级详情失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取班级详情失败' },
      { status: 500 }
    );
  }
}
