/**
 * 教师邀请 API
 * GET: 获取当前教师的待处理邀请列表
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const client = getSupabaseClient();

    // 获取当前用户的邮箱
    const { data: userAccount } = await client
      .from('user_accounts')
      .select('email')
      .eq('id', auth.userId)
      .single();

    if (!userAccount?.email) {
      return NextResponse.json({ invitations: [] });
    }

    // 查询待处理的邀请
    // 注意：expires_at 为 NULL 表示永不过期
    const { data: invitations, error } = await client
      .from('class_invitations')
      .select(`
        id,
        class_id,
        inviter_id,
        role,
        status,
        expires_at,
        created_at,
        invite_code
      `)
      .eq('invitee_email', userAccount.email)
      .eq('status', 'pending')
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // 获取班级和邀请人信息
    const classIds = [...new Set(invitations?.map(i => i.class_id) || [])];
    const inviterIds = [...new Set(invitations?.map(i => i.inviter_id) || [])];

    const { data: classes } = await client
      .from('teaching_classes')
      .select('id, name, description')
      .in('id', classIds);

    const { data: inviters } = await client
      .from('users')
      .select('id, nickname')
      .in('id', inviterIds);

    // 合并数据
    const result = (invitations || []).map(inv => ({
      ...inv,
      class_name: classes?.find(c => c.id === inv.class_id)?.name || '未知班级',
      class_description: classes?.find(c => c.id === inv.class_id)?.description,
      inviter_name: inviters?.find(i => i.id === inv.inviter_id)?.nickname || '未知用户',
    }));

    return NextResponse.json({ invitations: result });
  } catch (error) {
    console.error('获取邀请列表失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}
