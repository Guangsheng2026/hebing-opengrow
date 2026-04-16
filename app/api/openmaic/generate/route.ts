import { NextRequest, NextResponse } from 'next/server';

const OPENMAIC_URL = process.env.OPENMAIC_URL || 'https://open.maic.chat';
const OPENMAIC_ACCESS_CODE = process.env.OPENMAIC_ACCESS_CODE || '';

// POST /api/openmaic/generate - 生成课堂
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { requirement, language = 'zh-CN' } = body;

    if (!requirement) {
      return NextResponse.json({ error: '缺少课程需求描述' }, { status: 400 });
    }

    // 调用 OpenMAIC API
    const response = await fetch(`${OPENMAIC_URL}/api/generate-classroom`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(OPENMAIC_ACCESS_CODE && { Authorization: `Bearer ${OPENMAIC_ACCESS_CODE}` }),
      },
      body: JSON.stringify({
        requirement,
        language,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      return NextResponse.json(
        { error: `OpenMAIC 生成失败: ${error}` },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('OpenMAIC 生成失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '生成失败' },
      { status: 500 }
    );
  }
}
