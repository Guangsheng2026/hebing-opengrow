import { NextRequest, NextResponse } from 'next/server';

const OPENMAIC_URL = process.env.OPENMAIC_URL || 'https://open.maic.chat';
const OPENMAIC_ACCESS_CODE = process.env.OPENMAIC_ACCESS_CODE || '';

// GET /api/openmaic/status/[jobId] - 查询生成状态
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  try {
    const { jobId } = await params;

    const response = await fetch(`${OPENMAIC_URL}/api/generate-classroom/${jobId}`, {
      headers: {
        ...(OPENMAIC_ACCESS_CODE && { Authorization: `Bearer ${OPENMAIC_ACCESS_CODE}` }),
      },
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: '查询状态失败' },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('查询状态失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '查询失败' },
      { status: 500 }
    );
  }
}
