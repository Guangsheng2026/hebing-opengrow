/**
 * GET /api/immersive-training/reports/[sessionId]
 * 获取评估报告
 * 
 * 支持：
 * 1. 从会话中获取已保存的报告
 * 2. 自动生成报告（如尚未生成）
 */

import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@/lib/core';
import { getSessionPersistenceService } from '@/lib/immersive-training/session-persistence-service';
import { getProfessionalEvaluationService } from '@/lib/immersive-training/evaluation-service';
import type { ProfessionalEvaluationReport } from '@/lib/immersive-training/evaluation-service';

const logger = createLogger('immersive-training:reports:[sessionId]');

export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ sessionId: string }>;
};

/**
 * GET /api/immersive-training/reports/[sessionId]
 * 获取评估报告
 */
export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { sessionId } = await context.params;
    const { searchParams } = new URL(request.url);
    const autoGenerate = searchParams.get('autoGenerate') !== 'false';  // 默认自动生成

    // 获取会话
    const sessionService = getSessionPersistenceService();
    const session = await sessionService.getSession(sessionId);

    if (!session) {
      return NextResponse.json(
        { success: false, error: '会话不存在' },
        { status: 404 }
      );
    }

    // 如果会话已完成且有报告，直接返回
    if (session.evaluationReport) {
      logger.info('[返回已保存的报告]', { sessionId });
      return NextResponse.json({
        success: true,
        data: session.evaluationReport,
        source: 'cached',
      });
    }

    // 如果会话未完成，检查是否请求自动生成
    if (autoGenerate && session.status === 'completed') {
      // 正在完成的会话，生成报告
      logger.info('[自动生成评估报告]', { sessionId });

      const evaluationService = getProfessionalEvaluationService();
      const sceneSnapshot = (session as any).scene_snapshot || {};

      const report = await evaluationService.generateReport({
        sessionId: session.id,
        scenarioId: session.sceneId,
        scenarioTitle: sceneSnapshot.title || '实训场景',
        scenarioDescription: sceneSnapshot.description || '',
        dialogues: session.dialogues,
        studentId: session.studentId,
        keyKnowledgePoints: sceneSnapshot.keyKnowledgePoints,
        successCriteria: sceneSnapshot.successCriteria,
      });

      // 保存报告
      await sessionService.saveEvaluationReport(sessionId, report);

      logger.info('[评估报告生成成功]', {
        sessionId,
        overallScore: report.overallScore,
        grade: report.grade,
      });

      return NextResponse.json({
        success: true,
        data: report,
        source: 'generated',
      });
    }

    // 会话进行中，返回提示
    if (session.status === 'in_progress') {
      return NextResponse.json({
        success: false,
        error: '会话尚未完成',
        status: 'in_progress',
        hint: '请完成实训后再查看评估报告',
      }, { status: 400 });
    }

    // 其他情况
    return NextResponse.json({
      success: false,
      error: '报告尚未生成',
      status: session.status,
    }, { status: 404 });

  } catch (error) {
    logger.error('[获取评估报告失败]', error);
    return NextResponse.json(
      { success: false, error: '获取评估报告失败' },
      { status: 500 }
    );
  }
}
