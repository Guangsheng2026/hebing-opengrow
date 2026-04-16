/**
 * POST /api/immersive-training/sessions/[id]/complete
 * 
 * 完成会话并生成评估报告
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { judgeChallenge, type ChallengeJudgeContext } from '@/lib/immersive-training/challenge-judge';
import type { DialogueMessage, SceneCharacter, SceneChallenge } from '@/lib/immersive-training/types';
import { HeaderUtils } from 'coze-coding-dev-sdk';
import { createLogger } from '@/lib/logger';
import { gradeRecorder } from '@/lib/services/grade-recorder';

const log = createLogger('immersive-complete');

// ============================================
// 辅助函数：评估结果映射到能力维度
// ============================================

/**
 * 将评估维度映射到OBE能力维度
 */
function mapEvaluationToCapabilities(dimensions: any): Record<string, number> {
  return {
    // 实践操作：来自分析能力和解决方案质量
    practical_operation: Math.round((dimensions.analysis?.score || 70) * 0.6 + (dimensions.solution?.quality === 'excellent' ? 90 : 70) * 0.4),
    
    // 创新设计：来自解决方案质量
    innovation_design: Math.round(dimensions.solution?.quality === 'excellent' ? 90 : dimensions.solution?.quality === 'good' ? 80 : 70),
    
    // 团队协作：基于沟通和协作表现
    teamwork: Math.round((dimensions.communication?.structure || 70) * 0.6 + (dimensions.collaboration?.score || 70) * 0.4),
    
    // 项目管理：基于分析方法的系统性
    project_management: Math.round(dimensions.analysis?.approach === 'systematic' ? 90 : dimensions.analysis?.approach === 'logical' ? 80 : 70),
    
    // 沟通表达：直接使用沟通评分
    communication: Math.round(dimensions.communication?.clarity || 70),
    
    // 工程认知：基于知识准确性
    engineering_cognition: Math.round(dimensions.knowledge?.isAccurate !== false ? 85 : 60),
    
    // 问题解决：综合分析能力和解决方案
    problem_solving: Math.round((dimensions.analysis?.score || 70) * 0.5 + (dimensions.solution?.effectiveness === 'high' ? 90 : 70) * 0.5),
    
    // 工程伦理：基于行为类型
    engineering_ethics: 80,
    
    // 社会可持续：基于改进建议的质量
    sustainability: 75,
    
    // 终身学习：基于反馈采纳情况
    lifelong_learning: Math.round(dimensions.feedback?.adoptionRate || 70),
  };
}

export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/immersive-training/sessions/[id]/complete
 * 
 * 完成会话，生成评估报告
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json(
        { error: '缺少会话ID' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // 1. 获取会话信息
    const { data: session, error: sessionError } = await client
      .from('immersive_sessions')
      .select('*')
      .eq('id', id)
      .single();

    if (sessionError || !session) {
      return NextResponse.json(
        { error: '会话不存在' },
        { status: 404 }
      );
    }

    // 如果已完成，直接返回已有报告
    if (session.status === 'completed' && session.evaluation_report) {
      return NextResponse.json({
        success: true,
        data: {
          sessionId: id,
          status: 'completed',
          evaluationReport: session.evaluation_report,
        },
      });
    }

    // 2. 提取场景配置
    const sceneSnapshot = session.scene_snapshot as any;
    const config = sceneSnapshot || {};
    
    const dialogues: DialogueMessage[] = session.dialogues || [];
    const characters: SceneCharacter[] = config.characters || [];
    const challenges: SceneChallenge[] = config.challenges || [];

    // 3. 生成评估报告
    let evaluationReport = null;

    if (dialogues.length > 0) {
      // 计算发言统计
      const studentDialogues = dialogues.filter(d => d.speakerId === 'student');
      const npcs: Record<string, number> = {};
      for (const d of dialogues) {
        if (d.speakerId !== 'student' && d.speakerId !== 'system') {
          npcs[d.speakerId] = (npcs[d.speakerId] || 0) + 1;
        }
      }

      // 构建挑战上下文
      const currentChallenge = challenges[0] || {
        id: 'final',
        title: '综合评估',
        description: '基于完整对话的综合评估',
        status: 'completed' as const,
        successConditions: challenges.flatMap(c => c.successConditions || []),
      };

      // 构建评判上下文
      const judgeContext: ChallengeJudgeContext = {
        challengeId: currentChallenge.id,
        challenge: currentChallenge,
        characters,
        studentId: session.student_id,
        studentName: session.student_name,
        dialogues,
        speakCount: {
          student: studentDialogues.length,
          npcs,
        },
        challengeStartTime: session.started_at || undefined,
      };

      // 调用评估器
      const judgment = await judgeChallenge(judgeContext);

      // 构建评估报告
      evaluationReport = {
        id: `eval-${Date.now()}`,
        sessionId: id,
        scenarioId: sceneSnapshot?.id,
        scenarioTitle: sceneSnapshot?.title || '沉浸式实训',
        evaluatedAt: new Date().toISOString(),
        overallScore: judgment.overallScore,
        grade: judgment.overallScore >= 85 ? 'A' : 
               judgment.overallScore >= 70 ? 'B' : 
               judgment.overallScore >= 60 ? 'C' : 'D',
        passed: judgment.overallScore >= 60,
        verdict: judgment.verdict,
        feedback: judgment.feedback,
        dimensions: judgment.dimensionScores,
        strengths: judgment.strengths,
        improvements: judgment.improvements,
        behavior: judgment.behavior,
        knowledgeDetails: {
          masteredTopics: judgment.dimensionScores.knowledge.correctPoints,
          weakTopics: judgment.dimensionScores.knowledge.misconceptions,
          recommendations: judgment.improvements,
        },
        dialogueSummary: {
          totalExchanges: dialogues.length,
          studentExchanges: studentDialogues.length,
          npcExchanges: dialogues.length - studentDialogues.length,
        },
        challengeResults: (session.completed_challenge_ids || []).map((challengeId: string) => {
          const task = challenges.find(t => t.id === challengeId);
          return {
            challengeId,
            title: task?.title || challengeId,
            status: 'completed',
            score: 0,
            feedback: '',
          };
        }),
      };
    } else {
      // 无对话，生成空报告
      evaluationReport = {
        id: `eval-${Date.now()}`,
        sessionId: id,
        scenarioId: sceneSnapshot?.id,
        scenarioTitle: sceneSnapshot?.title || '沉浸式实训',
        evaluatedAt: new Date().toISOString(),
        overallScore: 0,
        grade: 'D',
        passed: false,
        verdict: 'CONTINUE',
        feedback: '未完成任何对话，无法评估',
        dimensions: {
          knowledge: { score: 0, isAccurate: false, misconceptions: [], correctPoints: [] },
          analysis: { score: 0, approach: '', depth: '' },
          solution: { score: 0, quality: '', effectiveness: '' },
          communication: { score: 0, clarity: 0, structure: 0 },
        },
        strengths: [],
        improvements: ['请开始与角色互动'],
        behavior: { type: 'passive', description: '学员未参与' },
        knowledgeDetails: {
          masteredTopics: [],
          weakTopics: [],
          recommendations: ['勇敢尝试，AI 会理解你的意思'],
        },
        dialogueSummary: {
          totalExchanges: 0,
          studentExchanges: 0,
          npcExchanges: 0,
        },
        challengeResults: [],
      };
    }

    // 4. 计算总时长
    let totalDuration = 0;
    if (session.started_at) {
      const startTime = new Date(session.started_at).getTime();
      const endTime = Date.now();
      totalDuration = Math.round((endTime - startTime) / 60000);
    }

    // 5. 更新会话状态
    await client
      .from('immersive_sessions')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString(),
        total_duration: totalDuration,
        evaluation_report: evaluationReport,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    log.info('[会话完成]', {
      sessionId: id,
      score: evaluationReport.overallScore,
      grade: evaluationReport.grade,
    });

    // 6. 写入成绩到OBE系统
    try {
      const capabilityScores = mapEvaluationToCapabilities(evaluationReport.dimensions);
      
      await gradeRecorder.record({
        studentId: session.student_id,
        studentName: session.student_name,
        courseId: session.course_id,
        courseName: sceneSnapshot?.title,
        activityType: 'training',
        activityId: id,
        activityName: sceneSnapshot?.title || '沉浸式实训',
        rawScore: evaluationReport.overallScore,
        maxScore: 100,
        capabilityScores,
        evaluationDetails: {
          strengths: evaluationReport.strengths,
          weaknesses: evaluationReport.improvements,
          improvements: evaluationReport.improvements,
          evaluationTags: [evaluationReport.behavior?.type || 'unknown'],
        },
        activityDate: new Date().toISOString(),
      });

      log.info('[成绩写入成功]', {
        sessionId: id,
        studentId: session.student_id,
        score: evaluationReport.overallScore,
      });
    } catch (gradeError) {
      log.error('[成绩写入失败]', gradeError);
      // 成绩写入失败不影响会话完成
    }

    return NextResponse.json({
      success: true,
      data: {
        sessionId: id,
        status: 'completed',
        totalDuration,
        evaluationReport,
      },
    });

  } catch (error) {
    log.error('[完成会话失败]', error);
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}
