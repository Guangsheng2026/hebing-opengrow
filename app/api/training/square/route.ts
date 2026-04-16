import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '20');
    const level = searchParams.get('plaza_type') || searchParams.get('level') || 'platform';
    const sortBy = searchParams.get('sortBy') || 'featured';
    const keyword = searchParams.get('keyword') || searchParams.get('search');
    const difficulty = searchParams.get('difficulty');
    const majorTagId = searchParams.get('majorTagId');

    const client = getSupabaseClient();

    // 1. 查询所有已发布的实训
    let query = client
      .from('training_scenarios')
      .select('*', { count: 'exact' })
      .eq('status', 'published')
      .order('created_at', { ascending: false });

    // 关键词筛选
    if (keyword) {
      query = query.or(`title.ilike.%${keyword}%,description.ilike.%${keyword}%`);
    }

    // 难度筛选
    if (difficulty) {
      query = query.eq('difficulty', difficulty);
    }
    
    // 专业标签筛选
    if (majorTagId) {
      query = query.eq('major_tag_id', majorTagId);
    }

    // 分页
    const offset = (page - 1) * pageSize;
    query = query.range(offset, offset + pageSize - 1);

    const { data: scenarios, error } = await query;

    if (error) {
      console.error('查询实训列表失败:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!scenarios || scenarios.length === 0) {
      return NextResponse.json({
        success: true,
        data: [],
        pagination: { page, pageSize, total: 0, totalPages: 0 },
      });
    }

    // 2. 查询这些实训的广场发布记录
    const scenarioIds = scenarios.map((s: any) => s.id);
    
    let squareQuery = client
      .from('training_squares')
      .select('*')
      .in('scenario_id', scenarioIds)
      .eq('status', 'active');

    // 按级别筛选
    squareQuery = squareQuery.eq('level', level);

    const { data: squares } = await squareQuery;

    // 3. 按级别匹配数据 - 只保留发布到对应广场的实训
    const publishedIds = new Set((squares || []).map((sq: any) => sq.scenario_id));
    const matchedScenarios = scenarios.filter((s: any) => publishedIds.has(s.id));

    // 4. 构建返回数据
    const squareMap = new Map((squares || []).map((sq: any) => [sq.scenario_id, sq]));

    const data = matchedScenarios.map((s: any) => {
      const sq = squareMap.get(s.id) || {};
      const coverImageUrl = s.config?.coverImage?.url || sq.poster_url || null;

      return {
        id: s.id,
        scenario_id: s.id,
        title: s.title,
        description: s.description,
        difficulty: s.difficulty,
        status: s.status,
        created_at: s.created_at,
        tenant_id: s.tenant_id,
        author_id: s.author_id,
        poster_url: coverImageUrl,
        tagline: sq.tagline || null,
        avg_rating: sq.avg_rating || 0,
        rating_count: sq.rating_count || 0,
        square_level: sq.level || (level !== 'platform' ? level : null),
        is_featured: sq.is_featured || false,
        learner_count: sq.learner_count || 0,
        view_count: sq.view_count || 0,
        // 专业标签
        major_tag_id: s.major_tag_id || null,
        major_tag_name: s.major_tag_name || null,
        major_tag_path: s.major_tag_path || null,
      };
    });

    // 5. 排序
    if (sortBy === 'featured') {
      data.sort((a: any, b: any) => (b.is_featured ? 1 : 0) - (a.is_featured ? 1 : 0));
    } else if (sortBy === 'popular') {
      data.sort((a: any, b: any) => (b.view_count || 0) - (a.view_count || 0));
    } else if (sortBy === 'rating') {
      data.sort((a: any, b: any) => (b.avg_rating || 0) - (a.avg_rating || 0));
    }

    return NextResponse.json({
      success: true,
      data,
      pagination: {
        page,
        pageSize,
        total: matchedScenarios.length,
        totalPages: Math.ceil(matchedScenarios.length / pageSize),
      },
    });

  } catch (error) {
    console.error('获取实训广场列表失败:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
