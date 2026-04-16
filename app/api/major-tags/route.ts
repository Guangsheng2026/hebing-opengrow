import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

/**
 * 获取专业标签列表
 * 支持树形结构、搜索、分类筛选
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const level = searchParams.get('level');        // 层级筛选
    const parentId = searchParams.get('parentId');  // 父级ID
    const category = searchParams.get('category');  // 类别筛选
    const search = searchParams.get('search');      // 搜索关键词
    const tree = searchParams.get('tree') === 'true'; // 返回树形结构

    console.log('[MajorTags] 查询参数:', { level, parentId, category, search, tree });

    const client_db = getSupabaseClient();
    
    console.log('[MajorTags] Supabase客户端已创建');

    // 构建查询 - 先查询所有数据，不添加过滤条件
    let query = client_db
      .from('major_tags')
      .select('*');

    // 执行查询
    const { data: allTags, error: allError } = await query;
    
    console.log('[MajorTags] 初始查询结果:', { 
      count: allTags?.length || 0, 
      error: allError,
      sample: allTags?.[0]
    });

    if (allError) {
      console.error('[MajorTags] 查询错误:', allError);
      return NextResponse.json({ error: '查询失败', details: allError }, { status: 500 });
    }

    // 应用过滤
    let tags = allTags || [];
    
    // 只保留活跃状态
    tags = tags.filter(t => t.is_active === true);

    // 层级筛选
    if (level) {
      tags = tags.filter(t => t.level === parseInt(level));
    }

    // 父级筛选
    if (parentId) {
      tags = tags.filter(t => t.parent_id === parentId);
    }

    // 类别筛选
    if (category) {
      tags = tags.filter(t => t.category === category);
    }

    // 搜索
    if (search) {
      const searchLower = search.toLowerCase();
      tags = tags.filter(t => 
        t.name.toLowerCase().includes(searchLower) ||
        (t.keywords && t.keywords.some((k: string) => k.toLowerCase().includes(searchLower)))
      );
    }

    // 排序
    tags.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

    console.log('[MajorTags] 过滤后结果:', { count: tags.length });

    // 返回树形结构
    if (tree) {
      const treeData = buildTree(tags);
      return NextResponse.json({ success: true, data: treeData });
    }

    return NextResponse.json({ success: true, data: tags });

  } catch (error) {
    console.error('[MajorTags] 获取标签错误:', error);
    return NextResponse.json({ error: '获取标签失败', details: String(error) }, { status: 500 });
  }
}

/**
 * 构建树形结构
 */
function buildTree(tags: any[]): any[] {
  const map = new Map<string, any>();
  const roots: any[] = [];

  // 创建映射
  tags.forEach(tag => {
    map.set(tag.id, { ...tag, children: [] });
  });

  // 构建树
  tags.forEach(tag => {
    const node = map.get(tag.id);
    if (tag.parent_id && map.has(tag.parent_id)) {
      map.get(tag.parent_id).children.push(node);
    } else {
      roots.push(node);
    }
  });

  // 移除空的 children 数组
  const cleanNode = (node: any) => {
    if (node.children.length === 0) {
      delete node.children;
    } else {
      node.children.forEach(cleanNode);
    }
    return node;
  };

  return roots.map(cleanNode);
}
