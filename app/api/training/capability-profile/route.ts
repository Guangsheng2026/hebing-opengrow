/**
 * GET /api/training/capability-profile
 * 
 * 获取学生能力画像
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';

const log = createLogger('training/capability-profile');

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get('studentId');

    if (!studentId) {
      return NextResponse.json(
        { error: '缺少参数: studentId' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // 获取能力画像
    const { data: profile, error } = await client
      .from('student_capability_profiles_v2')
      .select('*')
      .eq('student_id', studentId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        // 未找到画像
        return NextResponse.json({
          success: false,
          profile: null,
          message: '未找到能力画像，完成实训后将自动生成',
        });
      }
      log.error('[获取能力画像失败]', { error });
      return NextResponse.json({ error: '查询失败' }, { status: 500 });
    }

    // 分析薄弱和优势能力
    const capabilities = profile.capabilities || {};
    const capabilityEntries = Object.entries(capabilities) as [string, { score: number }][];

    // 按分数排序
    const sortedCapabilities = capabilityEntries.sort((a, b) => a[1].score - b[1].score);

    // 薄弱能力（最低的3个）
    const weaknesses = sortedCapabilities.slice(0, 3).map(([id]) => {
      const dimNames: Record<string, string> = {
        practical_operation: '实践操作能力',
        innovation_design: '创新设计能力',
        teamwork: '团队协作能力',
        project_management: '项目管理能力',
        communication: '沟通表达能力',
        self_learning: '自主学习能力',
        problem_solving: '问题解决能力',
        critical_thinking: '批判性思维能力',
        information_literacy: '信息素养能力',
        engineering_ethics: '工程伦理意识',
      };
      return dimNames[id] || id;
    });

    // 优势能力（最高的3个）
    const strengths = sortedCapabilities.slice(-3).reverse().map(([id]) => {
      const dimNames: Record<string, string> = {
        practical_operation: '实践操作能力',
        innovation_design: '创新设计能力',
        teamwork: '团队协作能力',
        project_management: '项目管理能力',
        communication: '沟通表达能力',
        self_learning: '自主学习能力',
        problem_solving: '问题解决能力',
        critical_thinking: '批判性思维能力',
        information_literacy: '信息素养能力',
        engineering_ethics: '工程伦理意识',
      };
      return dimNames[id] || id;
    });

    return NextResponse.json({
      success: true,
      profile: {
        id: profile.id,
        studentId: profile.student_id,
        capabilities: profile.capabilities,
        weaknesses,
        strengths,
        history: profile.history || [],
        major: profile.major,
        grade: profile.grade,
        createdAt: profile.created_at,
        updatedAt: profile.updated_at,
      },
    });
  } catch (error) {
    log.error('[获取能力画像异常]', { error });
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}
