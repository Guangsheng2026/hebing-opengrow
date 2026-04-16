import { NextRequest, NextResponse } from 'next/server';
import { userService } from '@/lib/services/user-service';
import { tenantService } from '@/lib/services/tenant-service';

/**
 * POST /api/auth/register - 用户注册
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      tenantId,
      email,
      phone,
      password,
      nickname,
      realName,
      identityType,
      identityNumber,
      organizationId,
    } = body;

    // 参数验证
    if (!tenantId) {
      return NextResponse.json({ error: '请选择学校' }, { status: 400 });
    }

    if (!email && !phone) {
      return NextResponse.json({ error: '请输入邮箱或手机号' }, { status: 400 });
    }

    if (!password || password.length < 6) {
      return NextResponse.json({ error: '密码至少6位' }, { status: 400 });
    }

    if (!nickname || nickname.trim().length === 0) {
      return NextResponse.json({ error: '请输入昵称' }, { status: 400 });
    }

    // 检查租户是否存在
    const tenant = await tenantService.getTenant(tenantId);
    if (!tenant) {
      return NextResponse.json({ error: '学校不存在' }, { status: 400 });
    }

    // 检查租户是否允许自主注册
    if (tenant.config && tenant.config.allowSelfRegister === false) {
      return NextResponse.json({ 
        error: '该校已关闭自主注册，请联系管理员' 
      }, { status: 400 });
    }

    // 注册用户
    const result = await userService.register({
      tenantId,
      email: email?.trim(),
      phone: phone?.trim(),
      password,
      nickname: nickname.trim(),
      realName,
      identityType,
      identityNumber,
      organizationId,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    // 返回结果
    return NextResponse.json({
      success: true,
      message: result.needAudit 
        ? '注册成功，请等待管理员审核' 
        : '注册成功',
      user: {
        id: result.user?.id,
        nickname: result.user?.nickname,
        email: result.user?.email,
        phone: result.user?.phone,
        status: result.user?.status,
      },
      needAudit: result.needAudit,
    });
  } catch (error) {
    console.error('注册错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '注册失败' },
      { status: 500 }
    );
  }
}
