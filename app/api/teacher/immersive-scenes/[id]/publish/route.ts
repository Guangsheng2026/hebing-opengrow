/**
 * POST /api/teacher/immersive-scenes/[id]/publish
 * 
 * 发布场景
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';
import { generateUUID } from '@/lib/core';

const log = createLogger('publish-scene');

export async function POST(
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

    // 1. 检查场景是否存在
    const { data: scene, error: sceneError } = await client
      .from('immersive_scenes')
      .select('*')
      .eq('id', id)
      .single();

    if (sceneError || !scene) {
      return NextResponse.json(
        { error: '场景不存在' },
        { status: 404 }
      );
    }

    // 2. 检查场景是否已有访问码
    let accessCode = scene.access_code;

    if (!accessCode) {
      // 生成 6 位访问码
      accessCode = Math.random().toString(36).substring(2, 8).toUpperCase();

      // 确保访问码唯一
      const { data: existing } = await client
        .from('immersive_scenes')
        .select('id')
        .eq('access_code', accessCode)
        .single();

      if (existing) {
        // 重新生成
        accessCode = Math.random().toString(36).substring(2, 8).toUpperCase();
      }
    }

    // 3. 更新场景状态
    const { error: updateError } = await client
      .from('immersive_scenes')
      .update({
        status: 'published',
        access_code: accessCode,
        published_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (updateError) {
      log.error('[发布场景失败]', updateError);
      return NextResponse.json(
        { error: '发布场景失败' },
        { status: 500 }
      );
    }

    // 4. 创建访问码记录
    await client
      .from('immersive_access_codes')
      .upsert({
        id: generateUUID(),
        scene_id: id,
        access_code: accessCode,
        created_by: scene.created_by,
        is_active: true,
        created_at: new Date().toISOString(),
      });

    log.info('[场景发布成功]', { sceneId: id, accessCode });

    return NextResponse.json({
      success: true,
      data: {
        id,
        accessCode,
        status: 'published',
      },
    });

  } catch (error) {
    log.error('[发布场景错误]', error);
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}
