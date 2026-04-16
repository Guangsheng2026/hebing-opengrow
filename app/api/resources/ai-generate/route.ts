import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { ImageGenerationClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';

// AI 生成图片
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { 
      prompt, 
      textbook_id,
      chapter_id,
      title,
      category = '插图',
      tags = [],
      size = '2K'
    } = body;

    if (!prompt || !textbook_id) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const client = new ImageGenerationClient(config, customHeaders);

    // 生成图片
    const response = await client.generate({
      prompt,
      size,
      watermark: false,
    });

    const helper = client.getResponseHelper(response);

    if (!helper.success) {
      return NextResponse.json({ 
        error: '图片生成失败', 
        details: helper.errorMessages 
      }, { status: 500 });
    }

    const imageUrl = helper.imageUrls[0];
    
    // 保存到资源库
    const client_db = getSupabaseClient();
    const { data: resource, error } = await client_db
      .from('resources')
      .insert({
        textbook_id,
        chapter_id,
        title: title || `AI生成图片 - ${prompt.substring(0, 30)}`,
        type: 'image',
        category,
        tags,
        file_url: imageUrl,
        is_ai_generated: true,
        ai_prompt: prompt,
      })
      .select()
      .single();

    if (error) {
      console.error('保存资源失败:', error);
      // 即使保存失败也返回图片URL
      return NextResponse.json({ 
        imageUrl,
        warning: '图片生成成功但保存到资源库失败'
      });
    }

    return NextResponse.json({ 
      imageUrl,
      resource,
      markdown: `![${title || prompt.substring(0, 30)}](${imageUrl})`
    });

  } catch (error) {
    console.error('AI生成图片失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '生成失败' },
      { status: 500 }
    );
  }
}
