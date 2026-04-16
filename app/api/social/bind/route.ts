import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

// 绑定社交账号
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, platform, platformUserId, platformUserName, webhookUrl } = body;

    if (!userId || !platform || !platformUserId) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    if (!['feishu', 'dingtalk'].includes(platform)) {
      return NextResponse.json({ error: '不支持的平台' }, { status: 400 });
    }

    const client_db = getSupabaseClient();

    // 检查是否已绑定
    const { data: existing } = await client_db
      .from('user_social_bindings')
      .select('*')
      .eq('user_id', userId)
      .eq('platform', platform)
      .single();

    if (existing) {
      // 更新绑定
      const { error } = await client_db
        .from('user_social_bindings')
        .update({
          platform_user_id: platformUserId,
          platform_user_name: platformUserName,
          webhook_url: webhookUrl,
          is_active: true,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id);

      if (error) {
        return NextResponse.json({ error: '更新失败' }, { status: 500 });
      }

      return NextResponse.json({ 
        success: true, 
        message: '更新绑定成功',
        binding: { platform, platformUserName }
      });
    }

    // 新建绑定
    const { error } = await client_db
      .from('user_social_bindings')
      .insert({
        user_id: userId,
        platform,
        platform_user_id: platformUserId,
        platform_user_name: platformUserName,
        webhook_url: webhookUrl,
        is_active: true,
      });

    if (error) {
      console.error('[Social] 绑定失败:', error);
      return NextResponse.json({ error: '绑定失败' }, { status: 500 });
    }

    return NextResponse.json({ 
      success: true, 
      message: '绑定成功',
      binding: { platform, platformUserName }
    });

  } catch (error) {
    console.error('[Social] 绑定错误:', error);
    return NextResponse.json({ error: '绑定失败' }, { status: 500 });
  }
}

// 获取用户的绑定列表
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json({ error: '缺少用户ID' }, { status: 400 });
    }

    const client_db = getSupabaseClient();
    const { data: bindings, error } = await client_db
      .from('user_social_bindings')
      .select('platform, platform_user_name, is_active, created_at')
      .eq('user_id', userId);

    if (error) {
      return NextResponse.json({ error: '查询失败' }, { status: 500 });
    }

    return NextResponse.json({ 
      success: true, 
      bindings: bindings || []
    });

  } catch (error) {
    console.error('[Social] 查询错误:', error);
    return NextResponse.json({ error: '查询失败' }, { status: 500 });
  }
}

// 解绑
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const platform = searchParams.get('platform');

    if (!userId || !platform) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const client_db = getSupabaseClient();
    const { error } = await client_db
      .from('user_social_bindings')
      .delete()
      .eq('user_id', userId)
      .eq('platform', platform);

    if (error) {
      return NextResponse.json({ error: '解绑失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: '解绑成功' });

  } catch (error) {
    console.error('[Social] 解绑错误:', error);
    return NextResponse.json({ error: '解绑失败' }, { status: 500 });
  }
}
