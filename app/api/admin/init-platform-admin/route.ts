import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { 
  generateUserId, 
  hashPassword, 
  generateAccessToken,
  generateRefreshToken,
} from '@/lib/auth/auth-utils';

/**
 * POST /api/admin/init-platform-admin - 初始化平台管理员
 * 
 * 此接口仅在系统首次部署、无任何管理员账号时可用
 * 用于创建第一个平台超级管理员账号
 */
export async function POST(request: NextRequest) {
  try {
    const client = getSupabaseClient();

    // 检查是否已存在平台管理员
    const { data: existingAdmin, error: checkError } = await client
      .from('user_accounts')
      .select('id')
      .eq('user_type', 'platform_admin')
      .maybeSingle();

    if (existingAdmin) {
      return NextResponse.json({ 
        error: '系统已初始化，平台管理员已存在' 
      }, { status: 400 });
    }

    const body = await request.json();
    const { email, password, nickname } = body;

    // 参数验证
    if (!email || !password || !nickname) {
      return NextResponse.json({ 
        error: '请填写邮箱、密码和昵称' 
      }, { status: 400 });
    }

    if (password.length < 8) {
      return NextResponse.json({ 
        error: '密码至少8位' 
      }, { status: 400 });
    }

    // 检查邮箱是否已存在
    const { data: existingEmail } = await client
      .from('user_accounts')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    if (existingEmail) {
      return NextResponse.json({ error: '邮箱已被使用' }, { status: 400 });
    }

    // 创建平台管理员
    const userId = generateUserId();
    const passwordHash = await hashPassword(password);

    const { data: newUser, error: createError } = await client
      .from('user_accounts')
      .insert({
        id: userId,
        tenant_id: null, // 平台管理员不属于任何租户
        email,
        password_hash: passwordHash,
        nickname,
        user_type: 'platform_admin',
        status: 'active',
      })
      .select()
      .single();

    if (createError) {
      return NextResponse.json({ error: createError.message }, { status: 500 });
    }

    // 分配平台管理员角色
    const { data: platformAdminRole } = await client
      .from('roles')
      .select('id')
      .eq('code', 'platform_admin')
      .maybeSingle();

    if (platformAdminRole) {
      await client.from('user_roles').insert({
        id: `ur_${userId.substring(5)}`,
        user_id: userId,
        role_id: platformAdminRole.id,
      });
    }

    // 生成 Token
    const accessToken = generateAccessToken({
      userId: userId,
      userType: 'platform_admin',
      roles: ['platform_admin'],
    });
    const refreshToken = generateRefreshToken(userId);

    return NextResponse.json({
      success: true,
      message: '平台管理员创建成功',
      user: {
        id: newUser.id,
        email: newUser.email,
        nickname: newUser.nickname,
        userType: newUser.user_type,
        avatar: newUser.avatar,
        real_name: newUser.real_name,
        tenant_id: newUser.tenant_id,
        organization_id: newUser.primary_organization_id,
        status: newUser.status,
        roles: ['platform_admin'],
      },
      accessToken,
      refreshToken,
    });
  } catch (error) {
    console.error('初始化平台管理员错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '初始化失败' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/admin/init-platform-admin - 检查系统是否已初始化
 */
export async function GET() {
  try {
    const client = getSupabaseClient();

    const { data: existingAdmin } = await client
      .from('user_accounts')
      .select('id')
      .eq('user_type', 'platform_admin')
      .maybeSingle();

    return NextResponse.json({
      initialized: !!existingAdmin,
      message: existingAdmin 
        ? '系统已初始化' 
        : '系统未初始化，请创建平台管理员',
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '检查失败' },
      { status: 500 }
    );
  }
}
