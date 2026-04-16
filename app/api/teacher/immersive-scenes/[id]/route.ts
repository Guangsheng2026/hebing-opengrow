/**
 * 教师端单个沉浸式场景管理 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';

const log = createLogger('teacher-scene-api');

// ============================================
// GET - 获取场景详情
// ============================================

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json(
        { error: '缺少场景ID' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();
    const { data: scene, error } = await client
      .from('immersive_scenes')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !scene) {
      return NextResponse.json(
        { error: '场景不存在' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: scene,
    });

  } catch (error) {
    log.error('[获取场景详情错误]', error);
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}

// ============================================
// PUT - 更新场景
// ============================================

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json(
        { error: '缺少场景ID' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const {
      title,
      description,
      setting,
      characters,
      challenges,
      props,
      meta,
    } = body;

    const client = getSupabaseClient();

    // 构建更新数据
    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (title !== undefined) updates.title = title;
    if (description !== undefined) updates.description = description;
    if (setting !== undefined) updates.setting = setting;
    if (characters !== undefined) updates.characters = characters;
    if (challenges !== undefined) updates.challenges = challenges;
    if (props !== undefined) updates.props = props;
    if (meta !== undefined) updates.meta = meta;

    const { error } = await client
      .from('immersive_scenes')
      .update(updates)
      .eq('id', id);

    if (error) {
      log.error('[更新场景失败]', error);
      return NextResponse.json(
        { error: '更新场景失败' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { id },
    });

  } catch (error) {
    log.error('[更新场景错误]', error);
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}

// ============================================
// DELETE - 删除场景
// ============================================

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json(
        { error: '缺少场景ID' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // 删除场景（会级联删除会话）
    const { error } = await client
      .from('immersive_scenes')
      .delete()
      .eq('id', id);

    if (error) {
      log.error('[删除场景失败]', error);
      return NextResponse.json(
        { error: '删除场景失败' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
    });

  } catch (error) {
    log.error('[删除场景错误]', error);
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}
