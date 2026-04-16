import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { getCurrentUserIdFromRequest } from '@/lib/auth/auth-utils';
import { createLogger } from '@/lib/logger';

const log = createLogger('ClassroomAccessAPI');

/**
 * GET /api/classroom/access?classroomId=xxx
 * 
 * 校验当前用户是否有权限访问指定课堂
 * 
 * 规则：
 * - 教师（课堂作者）：始终有权限
 * - 学生：必须是课堂所属班级的成员
 * 
 * 返回：{ allowed, role, isAuthor, classes }
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const classroomId = searchParams.get('classroomId');

    if (!classroomId) {
      return NextResponse.json(
        { success: false, error: '缺少 classroomId 参数' },
        { status: 400 }
      );
    }

    // 获取当前用户
    const userId = await getCurrentUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json({
        success: true,
        allowed: false,
        reason: 'not_logged_in',
        message: '请先登录',
      });
    }

    const client = getSupabaseClient();

    // 查询课堂信息
    const { data: classroom, error: classroomError } = await client
      .from('classrooms')
      .select('id, author_id, title')
      .eq('id', classroomId)
      .single();

    if (classroomError || !classroom) {
      return NextResponse.json({
        success: true,
        allowed: false,
        reason: 'not_found',
        message: '课堂不存在',
      });
    }

    // 教师是课堂作者 → 有权限
    const isAuthor = classroom.author_id === userId;
    if (isAuthor) {
      return NextResponse.json({
        success: true,
        allowed: true,
        role: 'teacher',
        isAuthor: true,
        classroomTitle: classroom.title,
      });
    }

    // 查询用户身份（是否是教师角色）
    const { data: userAccount } = await client
      .from('user_accounts')
      .select('user_type')
      .eq('id', userId)
      .single();

    const isTeacher = userAccount?.user_type === 'teacher' ||
      userAccount?.user_type === 'tenant_admin' ||
      userAccount?.user_type === 'platform_admin';

    // 教师角色即使不是作者也可以访问（预览等场景）
    if (isTeacher) {
      return NextResponse.json({
        success: true,
        allowed: true,
        role: 'teacher',
        isAuthor: false,
        classroomTitle: classroom.title,
      });
    }

    // 学生：检查是否是课堂所属班级的成员
    // 查询该课堂被发布到了哪些班级
    const { data: publishedClasses, error: publishError } = await client
      .from('class_contents')
      .select('class_id')
      .eq('content_type', 'classroom')
      .eq('content_id', classroomId);

    if (publishError || !publishedClasses || publishedClasses.length === 0) {
      // 课堂未发布到任何班级 → 学生无法访问
      return NextResponse.json({
        success: true,
        allowed: false,
        reason: 'not_published',
        message: '该课堂尚未发布到任何班级',
      });
    }

    const classIds = publishedClasses.map((p: { class_id: string }) => p.class_id);

    // 检查学生是否属于这些班级
    const { data: studentMemberships, error: memberError } = await client
      .from('class_students')
      .select('class_id')
      .eq('student_id', userId)
      .in('class_id', classIds);

    if (memberError) {
      log.error('查询学生班级成员失败:', memberError);
      return NextResponse.json({
        success: true,
        allowed: false,
        reason: 'check_failed',
        message: '验证班级成员身份失败',
      });
    }

    if (!studentMemberships || studentMemberships.length === 0) {
      return NextResponse.json({
        success: true,
        allowed: false,
        reason: 'not_in_class',
        message: '您不在该课堂发布的班级中',
      });
    }

    // 学生有权限
    const memberClassIds = studentMemberships.map((m: { class_id: string }) => m.class_id);
    return NextResponse.json({
      success: true,
      allowed: true,
      role: 'student',
      isAuthor: false,
      classroomTitle: classroom.title,
      classes: memberClassIds,
    });

  } catch (error) {
    log.error('权限校验异常:', error);
    return NextResponse.json(
      { success: false, error: '服务器错误' },
      { status: 500 }
    );
  }
}
