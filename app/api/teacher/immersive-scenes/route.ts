/**
 * 教师端沉浸式场景管理 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';
import { generateUUID } from '@/lib/core';

const log = createLogger('teacher-scenes-api');

// ============================================
// GET - 获取场景列表
// ============================================

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const teacherId = searchParams.get('teacherId');
    const status = searchParams.get('status');
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '10');

    if (!teacherId) {
      return NextResponse.json(
        { error: '缺少教师ID' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();
    
    // 构建查询
    let query = client
      .from('immersive_scenes')
      .select('*', { count: 'exact' })
      .eq('created_by', teacherId)
      .order('created_at', { ascending: false });

    if (status) {
      query = query.eq('status', status);
    }

    // 分页
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to);

    const { data: scenes, error, count } = await query;

    if (error) {
      log.error('[获取场景列表失败]', error);
      return NextResponse.json(
        { error: '获取场景列表失败' },
        { status: 500 }
      );
    }

    // 转换为前端格式
    const formattedScenes = (scenes || []).map(scene => ({
      id: scene.id,
      title: scene.title,
      description: scene.description,
      status: scene.status,
      difficulty: scene.meta?.difficulty || 'medium',
      estimatedTime: scene.meta?.estimatedTime || 30,
      characterCount: (scene.characters as any[])?.length || 0,
      challengeCount: (scene.challenges as any[])?.length || 0,
      accessCode: scene.access_code,
      createdAt: scene.created_at,
      updatedAt: scene.updated_at,
      publishedAt: scene.published_at,
    }));

    return NextResponse.json({
      success: true,
      data: formattedScenes,
      pagination: {
        page,
        pageSize,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / pageSize),
      },
    });

  } catch (error) {
    log.error('[获取场景列表错误]', error);
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}

// ============================================
// POST - 创建场景
// ============================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      teacherId,
      title,
      description,
      setting,
      characters,
      challenges,
      props,
      meta,
    } = body;

    if (!teacherId || !title) {
      return NextResponse.json(
        { error: '缺少必要参数' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();
    const sceneId = generateUUID();

    // 创建场景
    const { error } = await client
      .from('immersive_scenes')
      .insert({
        id: sceneId,
        title,
        description: description || '',
        setting: setting || {},
        characters: characters || [],
        challenges: challenges || [],
        props: props || [],
        meta: meta || {},
        status: 'draft',
        created_by: teacherId,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

    if (error) {
      log.error('[创建场景失败]', error);
      return NextResponse.json(
        { error: '创建场景失败' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        id: sceneId,
        title,
        status: 'draft',
      },
    });

  } catch (error) {
    log.error('[创建场景错误]', error);
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}
