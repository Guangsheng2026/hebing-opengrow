/**
 * 平台管理 - 测试模型连接 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { createOpenAI } from '@ai-sdk/openai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { generateText } from 'ai';

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const { providerId, apiKey, baseUrl, modelId } = body;

    if (!providerId) {
      return NextResponse.json({ error: '缺少 providerId' }, { status: 400 });
    }

    // 根据提供商类型创建客户端
    let model;
    
    switch (providerId) {
      case 'anthropic': {
        const client = createAnthropic({
          apiKey: apiKey || process.env.ANTHROPIC_API_KEY,
          baseURL: baseUrl,
        });
        model = client(modelId || 'claude-3-haiku-20240307');
        break;
      }
      case 'google': {
        const client = createGoogleGenerativeAI({
          apiKey: apiKey || process.env.GOOGLE_API_KEY,
          baseURL: baseUrl,
        });
        model = client(modelId || 'gemini-pro');
        break;
      }
      case 'coze': {
        // Coze 内置模型，使用 coze-coding-dev-sdk
        const { CozeAPI } = await import('coze-coding-dev-sdk');
        const cozeApi = new CozeAPI({
          accessToken: apiKey || process.env.COZE_API_KEY || '',
        });
        // 简单验证
        return NextResponse.json({ 
          success: true, 
          message: 'Coze 内置模型无需验证，可直接使用' 
        });
      }
      default: {
        // OpenAI 兼容接口（包括 openai, deepseek, custom 等）
        const client = createOpenAI({
          apiKey: apiKey || process.env.OPENAI_API_KEY,
          baseURL: baseUrl || 'https://api.openai.com/v1',
        });
        model = client(modelId || 'gpt-3.5-turbo');
      }
    }

    // 尝试一个简单的调用
    const result = await generateText({
      model,
      prompt: 'Say "OK" if you can read this.',
      maxTokens: 10,
    });

    return NextResponse.json({ 
      success: true, 
      message: '连接成功',
      response: result.text.substring(0, 50),
    });
  } catch (error) {
    console.error('测试连接失败:', error);
    
    const errorMessage = error instanceof Error ? error.message : '连接测试失败';
    
    return NextResponse.json({ 
      success: false, 
      error: errorMessage,
    }, { status: 200 }); // 返回 200 但 success: false，让前端显示错误信息
  }
}
