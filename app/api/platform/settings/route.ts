/**
 * 平台管理 - 全局模型设置 API
 * 
 * GET: 获取全局设置
 * PUT: 更新全局设置
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getGlobalSettingsService, getModelConfigService } from '@/lib/ai-management/model-management-service';

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const settingsService = getGlobalSettingsService();
    const modelService = getModelConfigService();
    
    const [settings, models] = await Promise.all([
      settingsService.getSettings(),
      modelService.getEnabledModels(),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        settings,
        availableModels: {
          llm: models.filter(m => m.modelType === 'llm'),
          image: models.filter(m => m.modelType === 'image'),
          tts: models.filter(m => m.modelType === 'tts'),
          embedding: models.filter(m => m.modelType === 'embedding'),
        },
      },
    });
  } catch (error) {
    console.error('获取全局设置失败:', error);
    return NextResponse.json(
      { error: '获取全局设置失败' },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    if (auth.userType !== 'platform_admin') {
      return NextResponse.json({ error: '无权限访问' }, { status: 403 });
    }

    const body = await request.json();
    const service = getGlobalSettingsService();
    const settings = await service.updateSettings(body, auth.userId);

    if (!settings) {
      return NextResponse.json({ error: '更新失败' }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      data: settings,
    });
  } catch (error) {
    console.error('更新全局设置失败:', error);
    return NextResponse.json(
      { error: '更新全局设置失败' },
      { status: 500 }
    );
  }
}
