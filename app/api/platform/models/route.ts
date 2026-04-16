/**
 * 平台管理 - AI 模型配置 API
 * 
 * GET: 获取所有模型配置
 * POST: 创建模型配置
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getModelConfigService } from '@/lib/ai-management/model-management-service';
import type { ModelType } from '@/lib/ai-management/types';

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 检查权限
    if (auth.userType !== 'platform_admin') {
      return NextResponse.json({ error: '无权限访问' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const modelType = searchParams.get('modelType') as ModelType | null;
    const enabledOnly = searchParams.get('enabledOnly') === 'true';

    const service = getModelConfigService();
    
    let models;
    if (enabledOnly) {
      models = await service.getEnabledModels(modelType || undefined);
    } else {
      models = await service.getAllModels();
    }

    return NextResponse.json({
      success: true,
      data: models,
      total: models.length,
    });
  } catch (error) {
    console.error('获取模型配置失败:', error);
    return NextResponse.json(
      { error: '获取模型配置失败' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 检查权限
    if (auth.userType !== 'platform_admin') {
      return NextResponse.json({ error: '无权限访问' }, { status: 403 });
    }

    const body = await request.json();
    const { modelId, modelName, provider, modelType, apiEndpoint, apiKeyRef, defaultParams, capabilities, isEnabled, isDefault, priority, inputPricePer1k, outputPricePer1k, description } = body;

    if (!modelId || !modelName || !provider || !modelType) {
      return NextResponse.json(
        { error: '缺少必填字段: modelId, modelName, provider, modelType' },
        { status: 400 }
      );
    }

    const service = getModelConfigService();
    const model = await service.createModelConfig(
      {
        modelId,
        modelName,
        provider,
        modelType,
        apiEndpoint,
        apiKeyRef,
        defaultParams,
        capabilities,
        isEnabled,
        isDefault,
        priority,
        inputPricePer1k,
        outputPricePer1k,
        description,
      },
      auth.userId
    );

    return NextResponse.json({
      success: true,
      data: model,
    }, { status: 201 });
  } catch (error) {
    console.error('创建模型配置失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '创建模型配置失败' },
      { status: 500 }
    );
  }
}
