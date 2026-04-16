/**
 * 平台管理 - 提供商配置 API
 * 
 * 保存提供商级别的配置（API Key、Base URL）
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getSupabaseClient } from '@/storage/database';
import { generateUUID } from '@/lib/core';

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    if (auth.userType !== 'platform_admin') {
      return NextResponse.json({ error: '无权限访问' }, { status: 403 });
    }

    const body = await request.json();
    const { providerId, apiKey, baseUrl } = body;

    if (!providerId) {
      return NextResponse.json({ error: '缺少 providerId' }, { status: 400 });
    }

    const client = getSupabaseClient();
    
    // 更新该提供商下所有模型的配置
    const now = new Date().toISOString();
    
    // 先获取该提供商的所有模型
    const { data: models, error: fetchError } = await client
      .from('ai_model_configs')
      .select('id')
      .eq('provider', providerId);

    if (fetchError) {
      console.error('获取模型列表失败:', fetchError);
      return NextResponse.json({ error: '获取模型列表失败' }, { status: 500 });
    }

    // 如果没有模型，创建一个默认配置占位
    if (!models || models.length === 0) {
      // 创建一个占位模型配置，用于存储提供商级别的设置
      await client.from('ai_model_configs').insert({
        id: generateUUID(),
        model_id: `${providerId}-default`,
        model_name: `${providerId} 默认配置`,
        provider: providerId,
        model_type: 'llm',
        api_key: apiKey || null,
        base_url: baseUrl || null,
        is_enabled: false, // 这是一个占位配置，默认禁用
        is_default: false,
        capabilities: [],
        created_at: now,
        updated_at: now,
      });
    } else {
      // 更新所有模型的 API 配置
      await client
        .from('ai_model_configs')
        .update({
          api_key: apiKey || null,
          base_url: baseUrl || null,
          updated_at: now,
        })
        .eq('provider', providerId);
    }

    return NextResponse.json({
      success: true,
      message: '配置已保存',
    });
  } catch (error) {
    console.error('保存提供商配置失败:', error);
    return NextResponse.json(
      { error: '保存配置失败' },
      { status: 500 }
    );
  }
}
