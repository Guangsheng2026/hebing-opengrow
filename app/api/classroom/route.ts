import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { getCurrentUserIdFromRequest } from '@/lib/auth/auth-utils';
import { createLogger } from '@/lib/logger';

const log = createLogger('classroom-api');

export const dynamic = 'force-dynamic';

/**
 * GET /api/classroom
 * 
 * 获取课堂列表或单个课堂详情
 * 
 * 参数：
 * - id: 课堂ID（可选，获取单个课堂详情）
 * - role: 'teacher' | 'student'（可选，列表查询时使用）
 * - userId: 用户ID（可选，教师查看自己创建的课堂）
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const role = searchParams.get('role');
    const userId = searchParams.get('userId');

    // 获取当前登录用户
    const currentUserId = await getCurrentUserIdFromRequest(request);

    log.info('收到请求:', { id, role, userId, currentUserId });

    // 单个课堂详情查询
    if (id) {
      return getClassroomById(id, currentUserId);
    }

    // 列表查询
    if (role) {
      return getClassroomList(role, userId);
    }

    return NextResponse.json(
      { success: false, error: '缺少参数' },
      { status: 400 }
    );
  } catch (error) {
    log.error('获取课堂失败:', error);
    return NextResponse.json(
      { success: false, error: '服务器错误' },
      { status: 500 }
    );
  }
}

/**
 * 获取单个课堂详情（含权限校验）
 */
async function getClassroomById(id: string, currentUserId: string | null) {
  // 查询课堂数据（包含完整的 stage 和 scenes）
  const client_db = getSupabaseClient();
  const { data: classroom, error } = await client_db
    .from('classrooms')
    .select('id, stage, scenes, title, description, status, author_id, created_at, updated_at')
    .eq('id', id)
    .single();

  if (error) {
    console.error('查询课堂失败:', error);
    return NextResponse.json(
      { success: false, error: '课堂不存在' },
      { status: 404 }
    );
  }

  // 验证数据完整性
  if (!classroom.stage || !classroom.scenes) {
    console.warn('课堂数据不完整，缺少 stage 或 scenes:', { id, classroom });
    return NextResponse.json(
      { success: false, error: '课堂数据不完整，请重新生成' },
      { status: 404 }
    );
  }

  // === 权限校验 ===
  if (currentUserId) {
    // 教师是作者 → 有权限
    const isAuthor = classroom.author_id === currentUserId;
    if (isAuthor) {
      return NextResponse.json({
        success: true,
        classroom: {
          id: classroom.id,
          stage: classroom.stage,
          scenes: classroom.scenes,
          title: classroom.title,
          description: classroom.description,
          status: classroom.status,
          created_at: classroom.created_at,
          updated_at: classroom.updated_at,
        },
      });
    }

    // 查询用户身份
    const { data: userAccount } = await client_db
      .from('user_accounts')
      .select('user_type')
      .eq('id', currentUserId)
      .single();

    const isTeacher = userAccount?.user_type === 'teacher' ||
      userAccount?.user_type === 'tenant_admin' ||
      userAccount?.user_type === 'platform_admin';

    // 教师角色可访问
    if (isTeacher) {
      return NextResponse.json({
        success: true,
        classroom: {
          id: classroom.id,
          stage: classroom.stage,
          scenes: classroom.scenes,
          title: classroom.title,
          description: classroom.description,
          status: classroom.status,
          created_at: classroom.created_at,
          updated_at: classroom.updated_at,
        },
      });
    }

    // 学生：检查是否在课堂所属班级中
    const { data: publishedClasses } = await client_db
      .from('class_contents')
      .select('class_id')
      .eq('content_type', 'classroom')
      .eq('content_id', id);

    if (publishedClasses && publishedClasses.length > 0) {
      const classIds = publishedClasses.map((p: { class_id: string }) => p.class_id);
      const { data: memberships } = await client_db
        .from('class_students')
        .select('class_id')
        .eq('student_id', currentUserId)
        .in('class_id', classIds);

      if (memberships && memberships.length > 0) {
        // 学生在班级中 → 有权限
        return NextResponse.json({
          success: true,
          classroom: {
            id: classroom.id,
            stage: classroom.stage,
            scenes: classroom.scenes,
            title: classroom.title,
            description: classroom.description,
            status: classroom.status,
            access_code: classroom.access_code,
            created_at: classroom.created_at,
            updated_at: classroom.updated_at,
          },
        });
      }
    }

    // 无权限
    return NextResponse.json(
      { success: false, error: '您无权访问此课堂' },
      { status: 403 }
    );
  }

  // 未登录用户 → 拒绝
  return NextResponse.json(
    { success: false, error: '请先登录' },
    { status: 401 }
  );
}

/**
 * 获取课堂列表
 */
async function getClassroomList(role: string, userId?: string | null) {
  const client_db = getSupabaseClient();

  // 学生只能看到进行中的课堂
  if (role === 'student') {
    const { data, error } = await client_db
      .from('classrooms')
      .select('id, title, description, status, created_at')
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(20);

    if (error) {
      console.error('查询课堂列表失败:', error);
      return NextResponse.json({
        success: true,
        classrooms: [],
      });
    }

    return NextResponse.json({
      success: true,
      classrooms: data || [],
    });
  }

  // 教师查看自己创建的课堂
  if (role === 'teacher' && userId) {
    const client_db = getSupabaseClient();

    // 通过 textbooks 关联查询
    const { data: textbooks, error: textbooksError } = await client_db
      .from('textbooks')
      .select('id')
      .eq('author_id', userId);

    if (textbooksError || !textbooks || textbooks.length === 0) {
      return NextResponse.json({
        success: true,
        classrooms: [],
      });
    }

    const textbookIds = textbooks.map((t: { id: string }) => t.id);
    
    // 查询关联到这些教材的课堂
    const { data, error } = await client_db
      .from('classrooms')
      .select('id, title, description, status, created_at, textbook_id')
      .in('textbook_id', textbookIds)
      .order('created_at', { ascending: false })
      .limit(20);

    if (error) {
      console.error('查询课堂列表失败:', error);
      return NextResponse.json({
        success: true,
        classrooms: [],
      });
    }

    return NextResponse.json({
      success: true,
      classrooms: data || [],
    });
  }

  // 教师没有 userId，返回空列表
  return NextResponse.json({
    success: true,
    classrooms: [],
  });
}
