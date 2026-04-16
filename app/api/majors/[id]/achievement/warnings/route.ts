/**
 * 达成度预警 API
 * GET /api/majors/[id]/achievement/warnings - 获取预警列表
 */

import { NextRequest, NextResponse } from 'next/server';
import { achievementService } from '@/lib/major/services';

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/majors/[id]/achievement/warnings
 * 获取达成度预警列表
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: majorId } = await params;
    const { searchParams } = new URL(request.url);
    const tenantId = searchParams.get('tenantId');
    const threshold = parseFloat(searchParams.get('threshold') || '0.65');

    if (!tenantId) {
      return NextResponse.json({ error: '缺少租户ID' }, { status: 400 });
    }

    const warnings = await achievementService.getWarnings(majorId, tenantId, threshold);

    // 统计预警数量
    const summary = {
      totalWarnings: warnings.indicators.length + warnings.grs.length + warnings.goals.length,
      indicatorWarnings: warnings.indicators.length,
      grWarnings: warnings.grs.length,
      goalWarnings: warnings.goals.length,
      criticalWarnings: warnings.indicators.filter(w => w.gap > 0.2).length +
                       warnings.grs.filter(w => w.gap > 0.2).length +
                       warnings.goals.filter(w => w.gap > 0.2).length,
    };

    // 生成建议
    const suggestions: string[] = [];
    
    if (warnings.indicators.length > 0) {
      suggestions.push(`有 ${warnings.indicators.length} 个指标点达成度低于阈值，建议检查相关课程教学质量`);
    }
    if (warnings.grs.length > 0) {
      suggestions.push(`有 ${warnings.grs.length} 项毕业要求达成度不足，建议加强相关课程体系建设`);
    }
    if (warnings.goals.length > 0) {
      suggestions.push(`有 ${warnings.goals.length} 个培养目标达成度不达标，建议重新审视培养方案`);
    }
    if (summary.criticalWarnings > 0) {
      suggestions.push(`有 ${summary.criticalWarnings} 个项目严重低于阈值（差距>20%），需要立即采取改进措施`);
    }

    return NextResponse.json({
      success: true,
      data: {
        summary,
        warnings,
        suggestions,
        threshold,
      },
    });
  } catch (error) {
    console.error('获取预警失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}
