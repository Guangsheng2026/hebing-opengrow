import { NextRequest, NextResponse } from 'next/server';
import { generateTrainingPoster, generatePosterVariants, type PosterConfig } from '@/lib/services/training-poster-service';
import { validatePosterConfig } from '@/lib/services/training-poster-service';
import { createClient } from '@supabase/supabase-js';

/**
 * POST /api/training/generate-poster
 *
 * 生成中国电影海报风格封面
 *
 * 请求体：
 * {
 *   scenarioId: string,        // 实训ID
 *   title: string,             // 标题
 *   description?: string,      // 描述
 *   tagline?: string,          // 宣传语
 *   subtitle?: string,         // 副标题
 *   difficulty?: string,       // 难度
 *   theme?: 'zhonghua_red'|'ink_black'|...,
 *   layout?: 'minimal'|'dramatic'|...,
 *   hasSeal?: boolean,         // 是否添加印章
 *   hasWatermark?: boolean     // 是否添加水印
 * }
 */
export async function POST(req: NextRequest) {
  // 在函数内部初始化 Supabase 客户端，避免构建时错误
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  try {
    const body = await req.json();

    // 验证必填字段
    if (!body.scenarioId || !body.title) {
      return NextResponse.json(
        { error: '缺少必填字段：scenarioId 或 title' },
        { status: 400 }
      );
    }

    // 验证配置
    const validation = validatePosterConfig(body as PosterConfig);
    if (!validation.valid) {
      return NextResponse.json(
        { error: validation.errors.join(', ') },
        { status: 400 }
      );
    }

    // 检查实训是否存在
    const { data: scenario, error: scenarioError } = await supabase
      .from('training_scenarios')
      .select('id, title, description, difficulty, author_id')
      .eq('id', body.scenarioId)
      .single();

    if (scenarioError || !scenario) {
      return NextResponse.json(
        { error: '实训不存在' },
        { status: 404 }
      );
    }

    // 生成封面
    const result = await generateTrainingPoster({
      scenarioId: body.scenarioId,
      title: body.title,
      description: body.description || scenario.description,
      tagline: body.tagline,
      subtitle: body.subtitle,
      difficulty: body.difficulty || scenario.difficulty,
      theme: body.theme || 'zhonghua_red',
      layout: body.layout || 'dramatic',
      hasSeal: body.hasSeal ?? true,
      hasWatermark: body.hasWatermark ?? true,
    });

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || '封面生成失败' },
        { status: 500 }
      );
    }

    // 保存到数据库
    const { error: insertError } = await supabase
      .from('training_posters')
      .insert({
        scenario_id: body.scenarioId,
        poster_url: result.posterUrl,
        thumbnail_url: result.thumbnailUrl,
        style_theme: body.theme || 'zhonghua_red',
        layout_style: body.layout || 'dramatic',
        tagline: body.tagline,
        subtitle: body.subtitle,
        design_config: {
          has_seal: body.hasSeal ?? true,
          has_watermark: body.hasWatermark ?? true,
          color_scheme: body.theme || 'zhonghua_red',
        },
      });

    if (insertError) {
      console.error('保存封面失败:', insertError);
      return NextResponse.json(
        { error: '封面保存失败' },
        { status: 500 }
      );
    }

    // 更新 training_scenarios 表的缓存字段
    await supabase
      .from('training_scenarios')
      .update({ poster_url: result.posterUrl })
      .eq('id', body.scenarioId);

    return NextResponse.json({
      success: true,
      posterUrl: result.posterUrl,
      thumbnailUrl: result.thumbnailUrl,
    });

  } catch (error) {
    console.error('生成封面失败:', error);
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}
