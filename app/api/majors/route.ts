/**
 * 专业管理 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { majorService, majorManagerService } from '@/lib/major/services';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getSupabaseClient } from '@/storage/database';

// GET /api/majors - 获取专业列表（基于权限过滤）
export async function GET(request: NextRequest) {
  try {
    // 支持诊断模式：通过 query 参数传入 userId
    const { searchParams } = new URL(request.url);
    const debugUserId = searchParams.get('_debug_userId');
    
    let auth;
    
    if (debugUserId) {
      // 诊断模式：直接使用传入的 userId
      const client = getSupabaseClient();
      const { data: user, error } = await client
        .from('user_accounts')
        .select('id, tenant_id, user_type, primary_organization_id')
        .eq('id', debugUserId)
        .single();

      if (error || !user) {
        return NextResponse.json({ error: '用户不存在' }, { status: 404 });
      }

      auth = {
        success: true as const,
        userId: user.id,
        tenantId: user.tenant_id,
        userType: user.user_type,
        organizationId: user.primary_organization_id || undefined,
      };
    } else {
      auth = await getAuthFromRequest(request);
    }
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 根据用户权限获取专业列表
    const majors = await majorService.listByUserPermission({
      userId: auth.userId!,
      tenantId: auth.tenantId!,
      userType: auth.userType!,
      organizationId: auth.organizationId,
    });

    // 为每个专业添加统计数据
    const client = getSupabaseClient();
    const majorsWithStats = await Promise.all(majors.map(async (major: any) => {
      try {
        // 课程数量 - 使用 Supabase 客户端直接查询
        const { count: courseCount } = await client
          .from('courses')
          .select('id', { count: 'exact', head: true })
          .eq('major_id', major.id);

        // 培养目标数量
        const { count: goalCount } = await client
          .from('training_goals')
          .select('id', { count: 'exact', head: true })
          .eq('major_id', major.id);

        // 毕业要求数量
        const { count: grCount } = await client
          .from('graduate_requirements')
          .select('id', { count: 'exact', head: true })
          .eq('major_id', major.id);

        // 计算 OBE 达成度（简化版：基于是否有课程和目标）
        const achievementScore = (courseCount || 0) > 0 && (goalCount || 0) > 0 ? 50 : 0;

        // 获取管理者信息
        const { data: managersData } = await client
          .from('major_managers')
          .select('user_id, role_type')
          .eq('major_id', major.id)
          .eq('status', 'active');

        // 获取用户昵称
        let creator: { userId: string; name: string } | null = null;
        let collaborators: { userId: string; name: string; role: string }[] = [];

        if (managersData && managersData.length > 0) {
          const userIds = [...new Set(managersData.map(m => m.user_id))];
          const { data: usersData } = await client
            .from('user_accounts')
            .select('id, nickname')
            .in('id', userIds);

          const userMap = new Map((usersData || []).map(u => [u.id, u.nickname]));

          const creatorData = managersData.find(m => m.role_type === 'creator');
          if (creatorData) {
            creator = {
              userId: creatorData.user_id,
              name: userMap.get(creatorData.user_id) || '未知',
            };
          }

          collaborators = managersData
            .filter(m => m.role_type !== 'creator')
            .map(m => ({
              userId: m.user_id,
              name: userMap.get(m.user_id) || '未知',
              role: m.role_type,
            }));
        }

        // 判断当前用户在该专业中的角色
        const currentManager = managersData?.find((m: any) => m.user_id === auth.userId);
        const currentUserRole = currentManager?.role_type as 'creator' | 'manager' | 'collaborator' | undefined;

        return {
          ...major,
          courseCount: courseCount || 0,
          goalCount: goalCount || 0,
          grCount: grCount || 0,
          achievementScore,
          studentCount: 0,
          teacherCount: 0,
          creator,
          collaborators,
          currentUserRole,
        };
      } catch (error) {
        console.error(`[Major API] 获取专业 ${major.id} 统计失败:`, error);
        return {
          ...major,
          courseCount: 0,
          goalCount: 0,
          grCount: 0,
          achievementScore: 0,
          studentCount: 0,
          teacherCount: 0,
          creator: null,
          collaborators: [],
          currentUserRole: undefined,
        };
      }
    }));

    return NextResponse.json({ majors: majorsWithStats });
  } catch (error) {
    console.error('获取专业列表失败:', error instanceof Error ? error.message : error);
    console.error('Stack:', error instanceof Error ? error.stack : '');
    return NextResponse.json({ 
      error: '获取专业列表失败',
      details: error instanceof Error ? error.message : '未知错误'
    }, { status: 500 });
  }
}

// POST /api/majors - 创建专业
export async function POST(request: NextRequest) {
  try {
    console.log('[POST /api/majors] Creating major...');

    const auth = await getAuthFromRequest(request);

    console.log('[POST /api/majors] Auth result:', auth);

    if (!auth.success) {
      console.log('[POST /api/majors] Auth failed:', auth.error);
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 权限检查：只有以下角色可以创建专业
    // - platform_admin: 平台管理员（需要指定 tenantId）
    // - tenant_admin: 学校管理员（创建自己学校的专业）
    // - college_admin: 学院管理员（创建自己学院的专业）
    // - major_admin: 专业负责人（创建自己专业的）
    const allowedUserTypes = ['platform_admin', 'tenant_admin', 'college_admin', 'major_admin'];

    if (!allowedUserTypes.includes(auth.userType!)) {
      console.log('[POST /api/majors] Permission denied for user type:', auth.userType);
      return NextResponse.json({
        error: `权限不足，只有以下角色可以创建专业：平台管理员、学校管理员、学院管理员、专业负责人`
      }, { status: 403 });
    }

    const body = await request.json();

    console.log('[POST /api/majors] Request body:', body);

    // 平台管理员可以从请求body中指定tenantId
    // 其他角色使用自己的tenantId
    let tenantId = auth.tenantId!;
    let organizationId = auth.organizationId;

    // 如果是平台管理员，允许指定 tenantId 和 organizationId
    if (auth.userType === 'platform_admin') {
      if (body.tenantId) {
        tenantId = body.tenantId;
      } else {
        return NextResponse.json({
          error: '平台管理员创建专业时需要指定学校ID (tenantId)',
          hint: '请在请求体中包含 tenantId 字段，或通过学校管理页面创建专业'
        }, { status: 400 });
      }
      if (body.organizationId) {
        organizationId = body.organizationId;
      }
    } else if (auth.userType === 'major_admin') {
      // 专业负责人必须关联到学校
      if (!auth.tenantId) {
        console.log('[POST /api/majors] Major admin has no tenant');
        return NextResponse.json({
          error: '您还没有被分配到学校，无法创建专业',
          hint: '请联系学校管理员或平台管理员为您分配学校'
        }, { status: 403 });
      }
      // 专业负责人创建专业时，使用自己的 organizationId（如果有）
      if (body.organizationId) {
        organizationId = body.organizationId;
      }
    }

    console.log('[POST /api/majors] Creating major with:', { tenantId, organizationId, body });

    // 创建专业（Service 层会自动将创建者添加为管理员）
    const major = await majorService.create(tenantId, body, auth.userId);

    console.log('[POST /api/majors] Major created successfully:', major);

    return NextResponse.json({ major }, { status: 201 });
  } catch (error) {
    console.error('[POST /api/majors] Error:', error);
    return NextResponse.json({
      error: '创建专业失败',
      details: error instanceof Error ? error.message : '未知错误'
    }, { status: 500 });
  }
}
