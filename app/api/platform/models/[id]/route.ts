/**
 * 平台管理 - 单个 AI 模型配置 API
 * 
 * GET: 获取单个模型配置
 * PUT: 更新模型配置
 * DELETE: 删除模型配置
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getModelConfigService } from '@/lib/ai-management/model-management-service';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id } = await params;
    const service = getModelConfigService();
    const model = await service.getModelById(id);

    if (!model) {
      return NextResponse.json({ error: '模型配置不存在' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      data: model,
    });
  } catch (error) {
    console.error('获取模型配置失败:', error);
    return NextResponse.json(
      { error: '获取模型配置失败' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    if (auth.userType !== 'platform_admin') {
      return NextResponse.json({ error: '无权限访问' }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json();
    
    const service = getModelConfigService();
    const model = await service.updateModelConfig(id, body, auth.userId);

    if (!model) {
      return NextResponse.json({ error: '更新失败' }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      data: model,
    });
  } catch (error) {
    console.error('更新模型配置失败:', error);
    return NextResponse.json(
      { error: '更新模型配置失败' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    if (auth.userType !== 'platform_admin') {
      return NextResponse.json({ error: '无权限访问' }, { status: 403 });
    }

    const { id } = await params;
    const service = getModelConfigService();
    const success = await service.deleteModelConfig(id);

    if (!success) {
      return NextResponse.json({ error: '删除失败' }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    console.error('删除模型配置失败:', error);
    return NextResponse.json(
      { error: '删除模型配置失败' },
      { status: 500 }
    );
  }
}
