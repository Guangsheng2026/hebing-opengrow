import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

/**
 * GET /api/tenants/public - 获取公开的租户列表（用于注册时选择学校）
 */
export async function GET(request: NextRequest) {
  try {
    const client = getSupabaseClient();

    // 只返回活跃状态的租户
    const { data: tenants, error } = await client
      .from('tenants')
      .select('id, name, code, status')
      .eq('status', 'active')
      .order('name');

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ tenants: tenants || [] });
  } catch (error) {
    console.error('获取公开租户列表错误:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}
