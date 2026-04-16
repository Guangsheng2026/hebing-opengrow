/**
 * 角色请求验证 API
 * POST /api/knowledge-graph-v2/characters/validate-request
 * 
 * 验证 NPC 角色提出的请求是否合理（学生是否有对应工具能完成）
 */

import { NextRequest, NextResponse } from 'next/server';
import { characterCapabilityService } from '@/lib/knowledge-graph-v2';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    const {
      characterId,
      requestDescription,
      studentAvailableTools,
      scenarioId,
    } = body;
    
    if (!characterId || !requestDescription) {
      return NextResponse.json(
        { error: '缺少必需参数: characterId, requestDescription' },
        { status: 400 }
      );
    }

    const validation = await characterCapabilityService.validateRequest(
      characterId,
      requestDescription,
      studentAvailableTools || [],
      scenarioId
    );

    return NextResponse.json({
      success: true,
      data: validation,
    });
  } catch (error) {
    console.error('[API] 请求验证失败:', error);
    return NextResponse.json(
      { error: '请求验证失败', message: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}

/**
 * 获取角色的有效请求列表
 * GET /api/knowledge-graph-v2/characters/validate-request?characterId=xxx&studentTools=xxx,yyy
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const characterId = searchParams.get('characterId');
    const studentTools = searchParams.get('studentTools');
    const scenarioId = searchParams.get('scenarioId') || undefined;

    if (!characterId) {
      return NextResponse.json(
        { error: '缺少必需参数: characterId' },
        { status: 400 }
      );
    }

    const validRequests = await characterCapabilityService.getValidRequests(
      characterId,
      studentTools ? studentTools.split(',') : [],
      scenarioId
    );

    return NextResponse.json({
      success: true,
      data: validRequests,
    });
  } catch (error) {
    console.error('[API] 获取有效请求失败:', error);
    return NextResponse.json(
      { error: '获取有效请求失败', message: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}
