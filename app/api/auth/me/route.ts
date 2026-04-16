import { NextRequest, NextResponse } from 'next/server';
import { userService } from '@/lib/services/user-service';
import { verifyToken } from '@/lib/auth/auth-utils';
import { getDb } from '@/storage/database';

/**
 * GET /api/auth/me - 获取当前用户信息
 * 支持两种认证方式：
 * 1. HttpOnly cookies（优先）
 * 2. Authorization header（localStorage token）
 */
export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    
    // 方式1：从 cookies 获取 access token
    let accessToken = request.cookies.get('accessToken')?.value;
    
    // 方式2：从 Authorization header 获取
    if (!accessToken) {
      const authHeader = request.headers.get('authorization');
      if (authHeader?.startsWith('Bearer ')) {
        accessToken = authHeader.substring(7);
      }
    }
    
    console.log('[Auth Me API] Checking authentication...', {
      fromCookies: !!request.cookies.get('accessToken')?.value,
      fromHeader: !!request.headers.get('authorization'),
    });
    
    if (!accessToken) {
      console.log('[Auth Me API] No access token found');
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    // 验证 token
    const result = verifyToken(accessToken);
    if (!result.valid || !result.payload?.userId) {
      return NextResponse.json({ error: 'Token 无效或已过期' }, { status: 401 });
    }

    // 获取用户完整信息
    const userResult = await userService.getById(result.payload.userId);
    
    if (!userResult) {
      return NextResponse.json({ error: '用户不存在' }, { status: 401 });
    }

    // 获取学校名称（从 tenants 表）
    let schoolName = null;
    if (userResult.tenant_id) {
      const { data: tenantData } = await db
        .from('tenants')
        .select('name')
        .eq('id', userResult.tenant_id)
        .single();
      schoolName = tenantData?.name || null;
    }

    // 获取组织信息（学院/专业/班级）
    let organizationName = null;
    let organizationType = null;
    let parentOrganizationName = null;
    let parentOrganizationType = null;
    const organizationPath: Array<{ id: string; name: string; type: string }> = [];

    if (userResult.primary_organization_id) {
      // 获取用户的组织信息
      const { data: userOrg } = await db
        .from('organizations')
        .select('id, name, type, parent_id')
        .eq('id', userResult.primary_organization_id)
        .single();

      if (userOrg) {
        organizationName = userOrg.name;
        organizationType = userOrg.type;
        organizationPath.push({ id: userOrg.id, name: userOrg.name, type: userOrg.type });

        // 获取父组织（如专业、学院）
        if (userOrg.parent_id) {
          const { data: parentOrg } = await db
            .from('organizations')
            .select('id, name, type, parent_id')
            .eq('id', userOrg.parent_id)
            .single();

          if (parentOrg) {
            parentOrganizationName = parentOrg.name;
            parentOrganizationType = parentOrg.type;
            organizationPath.unshift({ id: parentOrg.id, name: parentOrg.name, type: parentOrg.type });

            // 如果还有上级（如学院的上级是学校根节点）
            if (parentOrg.parent_id) {
              const { data: rootOrg } = await db
                .from('organizations')
                .select('id, name, type')
                .eq('id', parentOrg.parent_id)
                .single();

              if (rootOrg) {
                organizationPath.unshift({ id: rootOrg.id, name: rootOrg.name, type: rootOrg.type });
              }
            }
          }
        }
      }
    }

    // 从 token 中获取角色
    let roles = result.payload.roles || [];
    
    // 如果 token 中没有角色，使用 user_type 作为后备
    if (roles.length === 0 && userResult.user_type) {
      roles = [userResult.user_type];
      console.log(`[Auth Me API] 用户 ${userResult.nickname} token 中无角色，使用 user_type: ${userResult.user_type}`);
    }

    // 获取扩展信息（班级关系和组织关系）
    const extendedInfo: Record<string, unknown> = {};

    if (userResult.user_type === 'student') {
      // 获取学生班级信息 - 使用 Supabase 关联查询
      const { data: classRelations } = await db
        .from('student_class_relations')
        .select(`
          id,
          student_id,
          class_id,
          enrollment_year,
          enrollment_semester,
          status,
          student_number,
          organizations!class_id (
            name,
            code,
            parent_id
          )
        `)
        .eq('student_id', userResult.id)
        .eq('status', 'active')
        .limit(1);

      if (classRelations && classRelations.length > 0) {
        const rel = classRelations[0] as any;
        const classOrg = rel.organizations;
        
        // 获取专业和学院信息
        let majorName = null;
        let collegeName = null;
        
        if (classOrg?.parent_id) {
          const { data: majorData } = await db
            .from('organizations')
            .select('name, parent_id')
            .eq('id', classOrg.parent_id)
            .single();
          
          majorName = majorData?.name || null;
          
          if (majorData?.parent_id) {
            const { data: collegeData } = await db
              .from('organizations')
              .select('name')
              .eq('id', majorData.parent_id)
              .single();
            
            collegeName = collegeData?.name || null;
          }
        }
        
        extendedInfo.classRelation = {
          id: rel.id,
          classId: rel.class_id,
          enrollmentYear: rel.enrollment_year,
          enrollmentSemester: rel.enrollment_semester,
          status: rel.status,
          studentNumber: rel.student_number,
          className: classOrg?.name,
          classCode: classOrg?.code,
          majorName,
          collegeName,
        };
      }
    } else if (userResult.user_type === 'teacher' || userResult.user_type === 'major_admin' || userResult.user_type === 'college_admin') {
      // 获取老师班级关系 - 使用 Supabase 关联查询
      const { data: classRelations } = await db
        .from('teacher_class_relations')
        .select(`
          id,
          class_id,
          role_type,
          semester,
          is_primary,
          organizations!class_id (
            name,
            code
          )
        `)
        .eq('teacher_id', userResult.id)
        .order('is_primary', { ascending: false });

      if (classRelations && classRelations.length > 0) {
        extendedInfo.classRelations = classRelations.map((rel: any) => ({
          id: rel.id,
          classId: rel.class_id,
          roleType: rel.role_type,
          semester: rel.semester,
          isPrimary: rel.is_primary,
          className: rel.organizations?.name,
          classCode: rel.organizations?.code,
        }));
      }

      // 获取老师组织关系 - 使用 Supabase 关联查询
      const { data: orgRelations } = await db
        .from('teacher_organization_relations')
        .select(`
          id,
          organization_id,
          role_type,
          is_primary,
          organizations (
            name,
            type,
            code
          )
        `)
        .eq('teacher_id', userResult.id)
        .order('is_primary', { ascending: false });

      if (orgRelations && orgRelations.length > 0) {
        extendedInfo.organizationRelations = orgRelations.map((rel: any) => ({
          id: rel.id,
          organizationId: rel.organization_id,
          roleType: rel.role_type,
          isPrimary: rel.is_primary,
          organizationName: rel.organizations?.name,
          organizationType: rel.organizations?.type,
          organizationCode: rel.organizations?.code,
        }));
      }
    }

    return NextResponse.json({
      user: {
        id: userResult.id,
        nickname: userResult.nickname,
        email: userResult.email,
        phone: userResult.phone,
        avatar: userResult.avatar,
        realName: userResult.real_name,
        tenantId: userResult.tenant_id,
        tenantName: schoolName, // 学校名称
        userType: userResult.user_type,
        identityType: userResult.identity_type, // 身份类型：teacher/student/staff
        identityNumber: userResult.identity_number, // 工号/学号
        status: userResult.status,
        organizationId: userResult.primary_organization_id,
        organizationName, // 组织名称（班级/专业/学院）
        organizationType, // 组织类型
        parentOrganizationName, // 父组织名称
        parentOrganizationType, // 父组织类型
        organizationPath, // 完整的组织路径
        roles, // 把 roles 也放到 user 对象里
      },
      roles, // 同时在顶层也放一份，保持兼容性
      ...extendedInfo,
    });
  } catch (error) {
    console.error('获取用户信息错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取用户信息失败' },
      { status: 500 }
    );
  }
}
