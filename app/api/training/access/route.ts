/**
 * POST /api/immersive-training/access
 * 
 * 验证访问码，返回场景信息
 * 
 * 复用教材系统的 access_code 机制
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { accessCode } = body;

    if (!accessCode) {
      return NextResponse.json(
        { error: '请输入访问码' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // 查询场景
    const { data: scenario, error } = await client
      .from('training_scenarios')
      .select(`
        id,
        title,
        description,
        status,
        access_code,
        difficulty,
        estimated_duration,
        created_at,
        author_id,
        config
      `)
      .eq('access_code', accessCode)
      .eq('status', 'published')
      .single();

    if (error || !scenario) {
      return NextResponse.json(
        { error: '访问码无效或场景未发布' },
        { status: 404 }
      );
    }

    // 返回场景基本信息
    return NextResponse.json({
      success: true,
      data: {
        scenarioId: scenario.id,
        title: scenario.title,
        description: scenario.description,
        difficulty: scenario.difficulty,
        estimatedDuration: scenario.estimated_duration,
        accessCode: scenario.access_code,
        // 返回场景配置摘要（不包含完整配置）
        summary: {
          characterCount: (scenario.config as any)?.characters?.length || 0,
          taskCount: (scenario.config as any)?.tasks?.length || 0,
        },
      },
    });
  } catch (error) {
    console.error('[访问码验证失败]', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '验证失败' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/immersive-training/access
 * 
 * 根据访问码获取场景预览信息（用于分享链接）
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const accessCode = searchParams.get('code');

    if (!accessCode) {
      return NextResponse.json(
        { error: '缺少访问码' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    const { data: scenario, error } = await client
      .from('training_scenarios')
      .select(`
        id,
        title,
        description,
        difficulty,
        status
      `)
      .eq('access_code', accessCode)
      .eq('status', 'published')
      .single();

    if (error || !scenario) {
      return NextResponse.json(
        { error: '场景不存在或未发布' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        scenarioId: scenario.id,
        title: scenario.title,
        description: scenario.description,
        difficulty: scenario.difficulty,
        status: scenario.status,
      },
    });
  } catch (error) {
    console.error('[访问码查询失败]', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '查询失败' },
      { status: 500 }
    );
  }
}
