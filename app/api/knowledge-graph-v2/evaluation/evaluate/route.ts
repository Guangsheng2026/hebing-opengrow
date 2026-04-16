/**
 * 学生评价 API
 * POST /api/knowledge-graph-v2/evaluation/evaluate
 * 
 * 执行学生表现评价
 */

import { NextRequest, NextResponse } from 'next/server';
import { evaluationEngine, evaluationService } from '@/lib/knowledge-graph-v2';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    const { scenarioId, studentId } = body;
    
    if (!scenarioId || !studentId) {
      return NextResponse.json(
        { error: '缺少必需参数: scenarioId, studentId' },
        { status: 400 }
      );
    }

    // 获取评价维度
    const evaluationDimensions = await evaluationService.listEvaluationDimensions();
    
    // 获取学生行为记录
    const behaviors = await evaluationService.getStudentBehaviors(studentId, scenarioId);

    if (behaviors.length === 0) {
      return NextResponse.json(
        { error: '该学生在该场景中没有行为记录' },
        { status: 404 }
      );
    }

    // 执行评价
    const result = await evaluationEngine.evaluate({
      scenarioId,
      studentId,
      behaviors: behaviors.map(b => ({
        type: b.behaviorType as 'dialogue' | 'tool_usage' | 'choice' | 'task_completion',
        content: b.content,
        timestamp: b.timestamp,
        metadata: b.metadata,
      })),
      evaluationDimensions,
      behaviorMappings: [],
      knowledgeGraph: {
        knowledge: new Map(),
        skills: new Map(),
        tools: new Map(),
      },
    });

    // 生成评价报告
    const report = evaluationEngine.generateReport(result);

    return NextResponse.json({
      success: true,
      data: {
        result,
        report,
      },
    });
  } catch (error) {
    console.error('[API] 评价失败:', error);
    return NextResponse.json(
      { error: '评价失败', message: error instanceof Error ? error.message : '未知错误' },
      { status: 500 }
    );
  }
}
