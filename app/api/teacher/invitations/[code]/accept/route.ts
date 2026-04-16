/**
 * 接受班级邀请 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { generateId } from '@/lib/core';

interface RouteParams {
  params: Promise<{ code: string }>;
}

export async function POST(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { code } = await params;
    const client = getSupabaseClient();

    // 查询邀请
    const { data: invitation, error: invError } = await client
      .from('class_invitations')
      .select('*')
      .eq('invite_code', code)
      .eq('status', 'pending')
      .single();

    if (invError || !invitation) {
      return NextResponse.json({ error: '邀请不存在或已过期' }, { status: 404 });
    }

    // 检查是否过期（expires_at 为 null 表示永不过期）
    if (invitation.expires_at && new Date(invitation.expires_at) < new Date()) {
      return NextResponse.json({ error: '邀请已过期' }, { status: 400 });
    }

    // 获取当前用户邮箱
    const { data: userAccount } = await client
      .from('user_accounts')
      .select('email')
      .eq('id', auth.userId)
      .single();

    if (!userAccount?.email) {
      return NextResponse.json({ error: '无法获取用户信息' }, { status: 400 });
    }

    // 验证邮箱匹配
    if (userAccount.email !== invitation.invitee_email) {
      return NextResponse.json({ 
        error: `邀请邮箱(${invitation.invitee_email})与当前账号邮箱(${userAccount.email})不匹配` 
      }, { status: 400 });
    }

    // 检查是否已经是班级成员
    const { data: existingMember } = await client
      .from('class_teachers')
      .select('id')
      .eq('class_id', invitation.class_id)
      .eq('teacher_id', auth.userId)
      .single();

    if (existingMember) {
      // 更新邀请状态
      await client
        .from('class_invitations')
        .update({ status: 'accepted' })
        .eq('id', invitation.id);
      
      return NextResponse.json({ 
        success: true, 
        message: '您已经是该班级的成员',
        class_id: invitation.class_id
      });
    }

    // 加入班级
    const { data: newMember, error: insertError } = await client
      .from('class_teachers')
      .insert({
        id: generateId('ct_'),
        class_id: invitation.class_id,
        teacher_id: auth.userId,
        role: invitation.role,
        join_type: 'invited',
        invited_by: invitation.inviter_id,
        status: 'active',
      })
      .select()
      .single();

    if (insertError) {
      return NextResponse.json({ error: `加入班级失败: ${insertError.message}` }, { status: 500 });
    }

    // 更新邀请状态
    await client
      .from('class_invitations')
      .update({ status: 'accepted' })
      .eq('id', invitation.id);

    // 获取班级名称
    const { data: classData } = await client
      .from('teaching_classes')
      .select('name')
      .eq('id', invitation.class_id)
      .single();

    return NextResponse.json({ 
      success: true, 
      message: `已成功加入班级「${classData?.name || '未知班级'}」`,
      class_id: invitation.class_id,
      class_name: classData?.name,
      member: newMember
    });
  } catch (error) {
    console.error('接受邀请失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '接受邀请失败' },
      { status: 500 }
    );
  }
}

// 拒绝邀请
export async function DELETE(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { code } = await params;
    const client = getSupabaseClient();

    // 更新邀请状态为拒绝
    const { error } = await client
      .from('class_invitations')
      .update({ status: 'rejected' })
      .eq('invite_code', code)
      .eq('status', 'pending');

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: '已拒绝邀请' });
  } catch (error) {
    console.error('拒绝邀请失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '拒绝邀请失败' },
      { status: 500 }
    );
  }
}
