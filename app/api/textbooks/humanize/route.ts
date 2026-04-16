import { NextRequest, NextResponse } from 'next/server';
import {
  humanizeContent,
  detectAIFeatures,
  generateHumanizeSuggestions,
  HumanizeOptions,
} from '@/lib/humanize-content';

export const maxDuration = 60;

/**
 * POST /api/textbooks/humanize
 * 内容人类化处理
 * 
 * 参数：
 * - content: 需要处理的内容
 * - intensity: 处理强度 (light/medium/heavy)
 * - style: 写作风格 (academic/textbook/lecture/casual)
 * - keepProfessional: 是否保持专业性
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      content,
      intensity = 'medium',
      style = 'textbook',
      keepProfessional = true,
    } = body;

    if (!content) {
      return NextResponse.json({ error: '缺少内容' }, { status: 400 });
    }

    // 检测 AI 特征
    const detection = detectAIFeatures(content);

    // 执行人类化处理
    const options: HumanizeOptions = {
      intensity,
      style,
      keepProfessional,
    };

    const humanizedContent = await humanizeContent(content, options);

    // 再次检测
    const newDetection = detectAIFeatures(humanizedContent);

    return NextResponse.json({
      success: true,
      original: {
        content: content.substring(0, 500) + '...',
        aiScore: detection.score,
        issues: detection.issues,
      },
      humanized: {
        content: humanizedContent,
        aiScore: newDetection.score,
        improvement: detection.score - newDetection.score,
      },
      suggestions: generateHumanizeSuggestions(humanizedContent),
    });
  } catch (error) {
    console.error('[humanize] 处理失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '处理失败' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/textbooks/humanize
 * 获取 AI 特征检测和建议
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const content = searchParams.get('content');

  if (!content) {
    return NextResponse.json({
      guide: {
        title: '内容人类化指南',
        strategies: [
          {
            name: '打破模板化结构',
            description: '避免使用"首先、其次、最后"等 AI 常用过渡词',
            examples: {
              avoid: ['首先，我们来讨论', '其次，需要注意的是', '最后，综上所述'],
              suggest: ['让我们先来看这个问题', '接下来有意思的是', '归根结底'],
            },
          },
          {
            name: '增加语言多样性',
            description: '使用不同的句式和词汇，避免重复模式',
            examples: {
              avoid: ['句子长度一致', '词汇选择保守', '句式结构单一'],
              suggest: ['穿插长短句', '使用口语化表达', '变换句子开头'],
            },
          },
          {
            name: '添加人类写作特征',
            description: '加入情感、互动和个人视角',
            examples: {
              phrases: [
                '简单来说',
                '举个例子',
                '有趣的是',
                '你是否想过',
                '我们可以这样理解',
                '让我印象深刻的是',
              ],
            },
          },
          {
            name: '表达适度不确定性',
            description: '人类写作常有不确定表达，AI 则过于肯定',
            examples: {
              avoid: ['这表明...', '这证明了...', '显然...'],
              suggest: ['这大概说明...', '可能在某种程度上...', '看起来像是...'],
            },
          },
        ],
        styleOptions: {
          academic: '学术论文风格，严谨但自然',
          textbook: '教材风格，清晰易懂，有亲和力',
          lecture: '讲座风格，口语化，有互动感',
          casual: '轻松风格，像朋友聊天',
        },
        intensityOptions: {
          light: '保持原有结构，只做微调',
          medium: '适度改写，保持核心内容',
          heavy: '大幅改写，重新组织语言',
        },
      },
    });
  }

  // 检测内容
  const detection = detectAIFeatures(content);
  const suggestions = generateHumanizeSuggestions(content);

  return NextResponse.json({
    detection,
    suggestions,
    humanizeUrl: '/api/textbooks/humanize',
  });
}
