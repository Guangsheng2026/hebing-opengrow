/**
 * RGC 场景生成 API
 * 
 * 使用简化版场景生成器（1 次 LLM + 规则引擎兜底）
 */

import { NextRequest, NextResponse } from 'next/server';
import { generateSimpleScenario, type SimpleScenarioRequest } from '@/lib/training';

// ⭐ 必须使用 nodejs runtime，因为依赖的模块使用了 Node.js API（fs、path、child_process 等）
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as SimpleScenarioRequest;
    
    if (!body.userInput) {
      return NextResponse.json(
        { error: '缺少 userInput 参数' },
        { status: 400 }
      );
    }
    
    // 使用简化版场景生成器
    const result = await generateSimpleScenario({
      userInput: body.userInput,
      userRole: body.userRole || '学员',
      majorTag: body.majorTag,
      cognitiveLevel: body.cognitiveLevel,
      taskCount: body.taskCount || 4,
      includeChallengeTask: body.includeChallengeTask ?? true,
      customHeaders: body.customHeaders,
    });
    
    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('[RGC API] 生成失败:', error);
    return NextResponse.json(
      { 
        error: '场景生成失败', 
        details: error instanceof Error ? error.message : String(error) 
      },
      { status: 500 }
    );
  }
}
