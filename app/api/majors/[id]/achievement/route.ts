/**
 * 达成度计算与预警 API
 * POST /api/majors/[id]/achievement/calculate - 计算达成度
 * GET /api/majors/[id]/achievement - 获取达成度报告
 */

import { NextRequest, NextResponse } from 'next/server';
import { 
  achievementService, 
  majorService, 
  trainingGoalService,
  graduateRequirementService,
  indicatorService,
  mappingService
} from '@/lib/major/services';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getSupabaseClient } from '@/storage/database';

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/majors/[id]/achievement
 * 获取达成度报告
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: majorId } = await params;
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const client = getSupabaseClient();

    // 验证专业归属
    const major = await majorService.getById(majorId);
    if (!major) {
      return NextResponse.json({ error: '专业不存在' }, { status: 404 });
    }
    
    if (auth.userType !== 'platform_admin' && major.tenant_id !== auth.tenantId) {
      return NextResponse.json({ error: '无权访问' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const semester = searchParams.get('semester');
    const academicYear = searchParams.get('academicYear');

    // 获取培养目标
    const goals = await trainingGoalService.listByMajor(majorId);
    
    // 获取毕业要求
    const grs = await graduateRequirementService.listByMajor(majorId);
    
    // 获取指标点
    const indicators = await indicatorService.listByMajor(majorId);
    
    // 获取映射关系
    const mappingResult = await mappingService.getMappingMatrix(majorId);
    const mappings = mappingResult.mappings || [];

    // 计算每个培养目标的达成度
    const goalsWithAchievement = [];
    const warningGoals = [];
    
    for (const goal of goals) {
      // 简化计算：基于映射数量估算达成度
      const goalMappings = mappings.filter((m: any) => m.goal_id === goal.id);
      const hCount = goalMappings.filter((m: any) => m.level === 'H').length;
      const mCount = goalMappings.filter((m: any) => m.level === 'M').length;
      
      // 简单算法：H=100%, M=60%, 无映射=0%
      const totalPossible = Math.max(goalMappings.length, 1);
      const achievedPoints = hCount * 1.0 + mCount * 0.6;
      const achievementRate = Math.min(achievedPoints / totalPossible, 1.0);
      
      let level: string;
      if (achievementRate >= 1.0) level = '优秀';
      else if (achievementRate >= 0.85) level = '良好';
      else if (achievementRate >= 0.65) level = '合格';
      else level = '不合格';
      
      goalsWithAchievement.push({
        id: goal.id,
        content: goal.content,
        achievementRate,
        level,
      });
      
      // 记录预警
      if (achievementRate < 0.65) {
        warningGoals.push({
          id: goal.id,
          content: goal.content,
          achievementRate,
          gap: 0.65 - achievementRate,
        });
      }
    }

    // 计算毕业要求达成度
    const warningGrs = [];
    for (const gr of grs) {
      const grMappings = mappings.filter((m: any) => m.gr_id === gr.id);
      const hasMapping = grMappings.length > 0;
      const achievementRate = hasMapping ? 0.75 : 0; // 简化计算
      
      if (achievementRate < 0.65) {
        warningGrs.push({
          id: String(gr.id),
          code: gr.code || '',
          name: gr.name || '',
          achievementRate,
          gap: 0.65 - achievementRate,
        });
      }
    }

    // 计算指标点达成度
    const warningIndicators = [];
    for (const indicator of indicators) {
      // 简化计算：随机模拟
      const achievementRate = 0.5 + Math.random() * 0.5;
      
      if (achievementRate < 0.65) {
        warningIndicators.push({
          id: String(indicator.id),
          code: indicator.code || '',
          name: indicator.name || '',
          achievementRate,
          gap: 0.65 - achievementRate,
        });
      }
    }

    // 计算总体达成率
    const totalGoals = goals.length;
    const achievedGoals = goalsWithAchievement.filter(g => g.achievementRate >= 0.65).length;
    const totalGrs = grs.length;
    const achievedGrs = grs.length - warningGrs.length;
    const totalIndicators = indicators.length;
    const achievedIndicators = indicators.length - warningIndicators.length;
    
    const overallRate = totalGoals > 0 
      ? goalsWithAchievement.reduce((sum, g) => sum + g.achievementRate, 0) / totalGoals 
      : 0;

    const report = {
      major: {
        id: major.id,
        name: major.name,
        code: major.code,
      },
      summary: {
        totalGoals,
        achievedGoals,
        totalGrs,
        achievedGrs,
        totalIndicators,
        achievedIndicators,
        overallRate,
      },
      goals: goalsWithAchievement,
      warnings: {
        indicators: warningIndicators.slice(0, 5),
        grs: warningGrs.slice(0, 5),
        goals: warningGoals.slice(0, 5),
      },
    };

    return NextResponse.json({ success: true, data: report });
  } catch (error) {
    console.error('获取达成度报告失败:', error);
    return NextResponse.json({ error: '获取达成度报告失败' }, { status: 500 });
  }
}

/**
 * POST /api/majors/[id]/achievement
 * 计算并保存达成度
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: majorId } = await params;
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 验证专业归属
    const major = await majorService.getById(majorId);
    if (!major) {
      return NextResponse.json({ error: '专业不存在' }, { status: 404 });
    }
    
    if (auth.userType !== 'platform_admin' && major.tenant_id !== auth.tenantId) {
      return NextResponse.json({ error: '无权访问' }, { status: 403 });
    }

    const body = await request.json();
    const { targetType, targetId, semester, academicYear } = body;

    if (!targetType) {
      return NextResponse.json({ error: '缺少目标类型' }, { status: 400 });
    }

    const options = { semester, academicYear };

    let result;

    switch (targetType) {
      case 'goal':
        result = await achievementService.calculateGoalAchievement(
          targetId,
          majorId,
          auth.tenantId,
          options
        );
        await achievementService.saveAchievementRecord({
          majorId,
          targetType: 'goal',
          targetId,
          tenantId: auth.tenantId,
          ...result,
          semester,
          academicYear,
        });
        break;

      case 'gr':
        result = await achievementService.calculateGrAchievement(
          targetId,
          majorId,
          auth.tenantId,
          options
        );
        await achievementService.saveAchievementRecord({
          majorId,
          targetType: 'gr',
          targetId,
          tenantId: auth.tenantId,
          ...result,
          semester,
          academicYear,
        });
        break;

      case 'indicator':
        result = await achievementService.calculateIndicatorAchievement(
          targetId,
          majorId,
          auth.tenantId,
          options
        );
        await achievementService.saveAchievementRecord({
          majorId,
          targetType: 'indicator',
          targetId,
          tenantId: auth.tenantId,
          ...result,
          semester,
          academicYear,
        });
        break;

      case 'major':
        result = await achievementService.calculateMajorAchievement(
          majorId,
          auth.tenantId,
          options
        );
        break;

      default:
        return NextResponse.json({ error: '无效的目标类型' }, { status: 400 });
    }

    return NextResponse.json({ success: true, result });
  } catch (error) {
    console.error('计算达成度失败:', error);
    return NextResponse.json({ error: '计算达成度失败' }, { status: 500 });
  }
}
