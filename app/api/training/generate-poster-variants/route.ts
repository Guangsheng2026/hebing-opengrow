import { NextRequest, NextResponse } from 'next/server';
import { generatePosterVariants } from '@/lib/services/training-poster-service';

/**
 * POST /api/training/generate-poster-variants
 *
 * 批量生成不同主题的封面变体（用于预览选择）
 *
 * 请求体：
 * {
 *   scenarioId: string,        // 实训ID
 *   title: string,             // 标题
 *   description?: string,      // 描述
 *   tagline?: string,          // 宣传语
 *   subtitle?: string,         // 副标题
 *   difficulty?: string        // 难度
 * }
 *
 * 返回：
 * {
 *   success: true,
 *   variants: [
 *     { theme: 'zhonghua_red', layout: 'dramatic', posterUrl: '...' },
 *     { theme: 'ink_black', layout: 'dramatic', posterUrl: '...' },
 *     ...
 *   ]
 * }
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // 验证必填字段
    if (!body.scenarioId || !body.title) {
      return NextResponse.json(
        { error: '缺少必填字段：scenarioId 或 title' },
        { status: 400 }
      );
    }

    // 批量生成封面
    const result = await generatePosterVariants({
      scenarioId: body.scenarioId,
      title: body.title,
      description: body.description,
      tagline: body.tagline,
      subtitle: body.subtitle,
      difficulty: body.difficulty,
    });

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || '封面生成失败' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      variants: result.variants,
    });

  } catch (error) {
    console.error('批量生成封面失败:', error);
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}
