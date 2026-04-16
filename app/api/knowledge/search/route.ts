/**
 * POST /api/knowledge/search
 * 
 * 搜索用户知识库，用于教材创作和实训生成
 */

import { NextRequest, NextResponse } from 'next/server';
import { searchUserKnowledge } from '@/lib/knowledge/user-knowledge-service';
import { getSupabaseClient } from '@/storage/database';
import { HeaderUtils } from 'coze-coding-dev-sdk';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, query, bookIds, topK = 5 } = body;

    if (!userId || !query) {
      return NextResponse.json(
        { error: '缺少用户ID或查询内容' },
        { status: 400 }
      );
    }

    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const client_db = getSupabaseClient();

    // 如果指定了书籍ID，只搜索这些书籍
    let knowledgeDataset: string | null = null;
    if (bookIds && bookIds.length > 0) {
      // 获取指定书籍的数据集
      const { data: books } = await client_db
        .from('user_bookshelf')
        .select('knowledge_dataset')
        .in('id', bookIds)
        .eq('user_id', userId)
        .eq('status', 'ready');

      if (books && books.length > 0) {
        // 所有书籍应该属于同一数据集（用户的）
        knowledgeDataset = books[0].knowledge_dataset;
      }
    }

    // 搜索知识库
    const result = await searchUserKnowledge({
      userId,
      query,
      topK,
      minScore: 0.3, // 较低的阈值，获取更多相关内容
      customHeaders,
    });

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || '搜索失败' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      context: result.context || '',
      chunks: result.chunks || [],
    });

  } catch (error) {
    console.error('[KnowledgeSearch] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '搜索失败' },
      { status: 500 }
    );
  }
}
