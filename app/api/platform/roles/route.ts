import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { verifyToken, generateId } from '@/lib/auth/auth-utils';

/**
 * GET /api/platform/roles - 获取角色列表
 */
export async function GET(request: NextRequest) {
  try {
    // 验证权限
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    if (!token) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const tokenData = verifyToken(token);
    if (!tokenData.valid || !tokenData.payload || tokenData.payload.userType !== 'platform_admin') {
      return NextResponse.json({ error: '无权限' }, { status: 403 });
    }

    const client = getSupabaseClient();
    
    const { data: roles, error } = await client
      .from('roles')
      .select('*')
      .order('level', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ roles: roles || [] });
  } catch (error) {
    console.error('获取角色列表失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/platform/roles - 创建新角色
 */
export async function POST(request: NextRequest) {
  try {
    // 验证权限
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    if (!token) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const tokenData = verifyToken(token);
    if (!tokenData.valid || !tokenData.payload || tokenData.payload.userType !== 'platform_admin') {
      return NextResponse.json({ error: '无权限' }, { status: 403 });
    }

    const body = await request.json();
    const { name, code, description, level } = body;

    // 参数验证
    if (!name || !name.trim()) {
      return NextResponse.json({ error: '请输入角色名称' }, { status: 400 });
    }
    if (!code || !code.trim()) {
      return NextResponse.json({ error: '请输入角色编码' }, { status: 400 });
    }
    if (!/^[a-z_]+$/.test(code)) {
      return NextResponse.json({ error: '角色编码只能包含小写字母和下划线' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 检查编码是否已存在
    const { data: existingRole } = await client
      .from('roles')
      .select('id')
      .eq('code', code)
      .maybeSingle();

    if (existingRole) {
      return NextResponse.json({ error: '角色编码已存在' }, { status: 400 });
    }

    // 创建角色
    const roleId = generateId('role');
    const { data: newRole, error } = await client
      .from('roles')
      .insert({
        id: roleId,
        name: name.trim(),
        code: code.trim(),
        type: 'custom',
        description: description?.trim() || null,
        level: level || 10,
        is_default: false,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: '角色创建成功',
      role: newRole,
    });
  } catch (error) {
    console.error('创建角色失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '创建失败' },
      { status: 500 }
    );
  }
}
