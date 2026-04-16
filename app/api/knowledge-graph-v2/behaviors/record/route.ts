/**
 * 学生行为记录 API
 * POST /api/knowledge-graph-v2/behaviors/record
 * 
 * 记录学生行为，用于后续评价
 */

import { NextRequest, NextResponse } from 'next/server';
import { evaluationService } from '@/lib/knowledge-graph-v2';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    const {
      studentId,
      scenarioId,
      behaviorType,
      content,
      metadata,
    } = body;
    
    if (!studentId || !scenarioId || !behaviorType) {
      return NextResponse.json(
        { error: '缺少必需参数: studentId, scenarioId, behaviorType' },
        { status: 400 }
      );
    }

    if (!['dialogue', 'tool_usage', 'choice', 'task_completion'].includes(behaviorType)) {
      return NextResponse.json(
        { error: '无效的 behaviorType，必须是: dialogue, tool_usage, choice, task_completion' },
        { status: 400 }
      );
    }

    await evaluationService.recordStudentBehavior(
      studentId,
      scenarioId,
      behaviorType,
      content || '',
      metadata || {}
    );

    return NextResponse.json({
      success: true,
      message: '行为记录成功',
    });
  } catch (error) {
    console.error('[API] 行为记录失败:', error);
    return NextResponse.json(
      { error: '行为记录失败', message: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}

/**
 * 获取学生行为记录
 * GET /api/knowledge-graph-v2/behaviors/record?studentId=xxx&scenarioId=xxx
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get('studentId');
    const scenarioId = searchParams.get('scenarioId');
    const behaviorType = searchParams.get('behaviorType') || undefined;

    if (!studentId || !scenarioId) {
      return NextResponse.json(
        { error: '缺少必需参数: studentId, scenarioId' },
        { status: 400 }
      );
    }

    const behaviors = await evaluationService.getStudentBehaviors(
      studentId,
      scenarioId,
      behaviorType
    );

    return NextResponse.json({
      success: true,
      data: behaviors,
    });
  } catch (error) {
    console.error('[API] 获取行为记录失败:', error);
    return NextResponse.json(
      { error: '获取行为记录失败', message: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}
