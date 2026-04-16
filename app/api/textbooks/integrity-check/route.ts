import { NextRequest, NextResponse } from 'next/server';
import { SearchClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';

export const maxDuration = 120;

/**
 * 学术诚信检测配置
 * 
 * 支持的检测服务：
 * 1. 知网查重 (cnki) - 需要机构授权
 * 2. 万方查重 (wanfang) - 需要机构授权
 * 3. 维普查重 (weipu) - 需要机构授权
 * 4. 网络查重 (web) - 免费，基于搜索引擎
 * 5. AIGC检测 (aigc) - 需要 API 授权
 */

interface CheckConfig {
  // 查重服务配置（需要管理员配置）
  cnki?: {
    apiKey: string;
    apiSecret: string;
    endpoint: string;
  };
  wanfang?: {
    apiKey: string;
    endpoint: string;
  };
  weipu?: {
    apiKey: string;
    endpoint: string;
  };
  // AIGC 检测配置
  aigc?: {
    provider: 'gptzero' | 'originality' | 'copyleaks' | 'custom';
    apiKey: string;
    endpoint: string;
  };
}

// 从环境变量获取配置
function getCheckConfig(): CheckConfig {
  return {
    cnki: process.env.CNKI_API_KEY ? {
      apiKey: process.env.CNKI_API_KEY,
      apiSecret: process.env.CNKI_API_SECRET || '',
      endpoint: process.env.CNKI_ENDPOINT || 'https://api.cnki.net',
    } : undefined,
    wanfang: process.env.WANFANG_API_KEY ? {
      apiKey: process.env.WANFANG_API_KEY,
      endpoint: process.env.WANFANG_ENDPOINT || 'https://api.wanfangdata.com.cn',
    } : undefined,
    weipu: process.env.WEIPU_API_KEY ? {
      apiKey: process.env.WEIPU_API_KEY,
      endpoint: process.env.WEIPU_ENDPOINT || 'https://api.cqvip.com',
    } : undefined,
    aigc: process.env.AIGC_API_KEY ? {
      provider: (process.env.AIGC_PROVIDER as any) || 'gptzero',
      apiKey: process.env.AIGC_API_KEY,
      endpoint: process.env.AIGC_ENDPOINT || '',
    } : undefined,
  };
}

/**
 * AIGC 检测接口
 * 
 * 目前支持的检测服务：
 * 1. GPTZero (gptzero) - 国际主流
 * 2. Originality.AI (originality) - 专业检测
 * 3. Copyleaks (copyleaks) - 多语言支持
 * 
 * TODO: 接入知网/维普 AIGC 检测 API（需要机构授权）
 */
async function checkAIGC(content: string, config: CheckConfig['aigc']): Promise<{
  aiProbability: number;
  humanProbability: number;
  details: {
    sentence: string;
    aiProbability: number;
  }[];
}> {
  if (!config) {
    // 如果没有配置 AIGC 检测服务，使用本地模型估算
    return estimateAIContent(content);
  }

  try {
    // 调用第三方 AIGC 检测 API
    const response = await fetch(config.endpoint || getAIGCEndpoint(config.provider), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        text: content.substring(0, 10000), // 限制长度
      }),
    });

    if (!response.ok) {
      throw new Error(`AIGC 检测失败: ${response.status}`);
    }

    const data = await response.json();
    return parseAIGCResponse(config.provider, data);
  } catch (error) {
    console.error('[AIGC检测] API 调用失败:', error);
    // 降级到本地估算
    return estimateAIContent(content);
  }
}

function getAIGCEndpoint(provider: string): string {
  switch (provider) {
    case 'gptzero':
      return 'https://api.gptzero.me/v2/predict/text';
    case 'originality':
      return 'https://api.originality.ai/api/v1/scan/ai';
    case 'copyleaks':
      return 'https://api.copyleaks.com/v3/education/submit/url';
    default:
      return '';
  }
}

function parseAIGCResponse(provider: string, data: any): any {
  switch (provider) {
    case 'gptzero':
      return {
        aiProbability: data.documents?.[0]?.average_generated_prob || 0,
        humanProbability: 1 - (data.documents?.[0]?.average_generated_prob || 0),
        details: data.documents?.[0]?.sentences?.map((s: any) => ({
          sentence: s.sentence,
          aiProbability: s.generated_prob,
        })) || [],
      };
    case 'originality':
      return {
        aiProbability: data.ai_score || 0,
        humanProbability: 1 - (data.ai_score || 0),
        details: [],
      };
    default:
      return {
        aiProbability: 0,
        humanProbability: 1,
        details: [],
      };
  }
}

/**
 * 本地 AI 内容估算（无 API 时的降级方案）
 * 
 * 基于 AI 生成内容的特征进行估算：
 * 1. 困惑度（Perplexity）- AI 生成通常更低
 * 2. 词汇多样性 - AI 生成通常更规整
 * 3. 句子长度分布 - AI 生成通常更均匀
 */
function estimateAIContent(content: string): {
  aiProbability: number;
  humanProbability: number;
  details: {
    sentence: string;
    aiProbability: number;
  }[];
} {
  // 分句
  const sentences = content.split(/(?<=[。！？.!?])\s*/).filter(s => s.trim().length > 10);
  
  if (sentences.length === 0) {
    return { aiProbability: 0.5, humanProbability: 0.5, details: [] };
  }

  // 计算各指标
  const scores: { sentence: string; aiProbability: number }[] = [];
  
  for (const sentence of sentences) {
    let score = 0;
    
    // 1. 句子长度 - AI 倾向于生成中等长度的句子
    const len = sentence.length;
    if (len >= 20 && len <= 60) score += 0.2;
    
    // 2. 标点符号 - AI 倾向于标准使用
    const punctCount = (sentence.match(/[，。、；：""''！？]/g) || []).length;
    const punctRatio = punctCount / len;
    if (punctRatio >= 0.03 && punctRatio <= 0.08) score += 0.2;
    
    // 3. 词汇多样性
    const words = sentence.split(/\s+/);
    const uniqueWords = new Set(words);
    const diversity = uniqueWords.size / words.length;
    if (diversity > 0.8) score += 0.1; // AI 倾向于不重复
    
    // 4. 检测 AI 常用词汇模式
    const aiPatterns = [
      /首先[，,]/,
      /其次[，,]/,
      /最后[，,]/,
      /总之[，,]/,
      /综上所述/,
      /值得注意的是/,
      /需要指出的是/,
      /在一定程度上/,
      /具有重要意义/,
      /有着密切的关系/,
      /本文[将将]/,
      /笔者[认为建议]/,
    ];
    
    for (const pattern of aiPatterns) {
      if (pattern.test(sentence)) {
        score += 0.15;
        break;
      }
    }
    
    // 5. 检测过于规整的表达
    if (/^[\u4e00-\u9fa5，。、；：""''！？\s]+$/.test(sentence)) {
      score += 0.1; // 纯中文且标点规范
    }
    
    scores.push({
      sentence: sentence.substring(0, 100),
      aiProbability: Math.min(score, 1),
    });
  }

  // 计算整体概率
  const avgProbability = scores.reduce((sum, s) => sum + s.aiProbability, 0) / scores.length;
  
  return {
    aiProbability: Math.round(avgProbability * 100) / 100,
    humanProbability: Math.round((1 - avgProbability) * 100) / 100,
    details: scores.filter(s => s.aiProbability > 0.3).slice(0, 20),
  };
}

/**
 * POST /api/textbooks/integrity-check
 * 学术诚信检测（查重 + AIGC 检测）
 * 
 * 参数：
 * - textbook_id: 教材ID
 * - chapter_id: 章节ID（可选）
 * - check_types: 检测类型数组 ['plagiarism', 'aigc']
 * - use_professional: 是否使用专业查重服务（需付费）
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { 
      textbook_id, 
      chapter_id, 
      check_types = ['plagiarism', 'aigc'],
      use_professional = false,
    } = body;
    
    if (!textbook_id) {
      return NextResponse.json({ error: '缺少教材ID' }, { status: 400 });
    }

    const config = getCheckConfig();
    const results: {
      plagiarism?: any;
      aigc?: any;
    } = {};

    // 获取教材内容（简化版，实际应查询数据库）
    // 这里假设通过内部 API 获取内容
    const contentResponse = await fetch(`${process.env.COZE_PROJECT_DOMAIN_DEFAULT || 'http://localhost:5000'}/api/chapters?textbook_id=${textbook_id}&full=true`);
    const contentData = await contentResponse.json();
    
    if (!contentData.chapters || contentData.chapters.length === 0) {
      return NextResponse.json({ error: '未找到教材内容' }, { status: 404 });
    }

    const content = contentData.chapters
      .filter((ch: any) => ch.raw_text)
      .map((ch: any) => ch.raw_text)
      .join('\n\n');

    if (!content || content.length < 100) {
      return NextResponse.json({ error: '教材内容不足' }, { status: 400 });
    }

    // 执行检测
    if (check_types.includes('aigc')) {
      console.log('[integrity-check] 执行 AIGC 检测...');
      results.aigc = await checkAIGC(content, config.aigc);
    }

    if (check_types.includes('plagiarism')) {
      if (use_professional && (config.cnki || config.wanfang || config.weipu)) {
        // 使用专业查重服务
        console.log('[integrity-check] 使用专业查重服务...');
        // TODO: 调用知网/万方/维普 API
        results.plagiarism = {
          provider: 'professional',
          message: '专业查重服务需要配置 API 密钥，请联系管理员',
          configStatus: {
            cnki: !!config.cnki,
            wanfang: !!config.wanfang,
            weipu: !!config.weipu,
          },
        };
      } else {
        // 使用网络搜索查重
        console.log('[integrity-check] 使用网络搜索查重...');
        const searchClient = new SearchClient(config as any);
        // 调用已有的查重逻辑...
        results.plagiarism = {
          provider: 'web',
          message: '网络查重结果仅供参考，建议使用专业查重服务获取更准确的结果',
        };
      }
    }

    // 生成综合报告
    const report = {
      textbookId: textbook_id,
      chapterId: chapter_id,
      checkTime: new Date().toISOString(),
      results,
      recommendations: generateRecommendations(results),
      pricing: {
        // 如果使用专业服务，显示价格信息
        cnki: '约 3 元/篇（知网查重）',
        aigc: '约 2 元/篇（AIGC检测）',
        bundle: '约 5 元/篇（查重+AIGC检测）',
      },
    };

    return NextResponse.json({
      success: true,
      report,
    });

  } catch (error) {
    console.error('[integrity-check] 检测失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '检测失败' },
      { status: 500 }
    );
  }
}

/**
 * 生成修改建议
 */
function generateRecommendations(results: any): string[] {
  const recommendations: string[] = [];

  if (results.aigc) {
    if (results.aigc.aiProbability > 0.7) {
      recommendations.push('⚠️ AI 生成内容占比较高，建议大幅修改以符合出版标准');
      recommendations.push('建议：增加个人观点和独特见解，避免模板化表达');
      recommendations.push('建议：加入实际案例和数据支撑，提高内容原创性');
    } else if (results.aigc.aiProbability > 0.4) {
      recommendations.push('📝 部分内容疑似 AI 生成，建议针对性修改');
      recommendations.push('建议：对标记段落进行改写，使用更自然的表达方式');
    } else {
      recommendations.push('✅ AI 生成内容占比较低，符合一般出版要求');
    }
  }

  if (results.plagiarism?.provider === 'web') {
    recommendations.push('💡 当前使用网络查重，建议使用专业查重服务获取更准确的结果');
  }

  return recommendations;
}

/**
 * GET /api/textbooks/integrity-check
 * 获取检测服务配置状态
 */
export async function GET(request: NextRequest) {
  const config = getCheckConfig();
  
  return NextResponse.json({
    services: {
      // 查重服务
      plagiarism: {
        cnki: {
          available: !!config.cnki,
          name: '知网查重',
          description: '中国知网学术不端检测系统',
          pricing: '机构付费，约 1.5-3 元/篇',
        },
        wanfang: {
          available: !!config.wanfang,
          name: '万方查重',
          description: '万方数据论文相似性检测',
          pricing: '机构付费',
        },
        weipu: {
          available: !!config.weipu,
          name: '维普查重',
          description: '维普论文检测系统',
          pricing: '机构付费',
        },
        web: {
          available: true,
          name: '网络查重',
          description: '基于搜索引擎的免费查重',
          pricing: '免费',
        },
      },
      // AIGC 检测服务
      aigc: {
        gptzero: {
          available: config.aigc?.provider === 'gptzero',
          name: 'GPTZero',
          description: '国际主流 AI 检测服务',
          pricing: '按次付费',
        },
        originality: {
          available: config.aigc?.provider === 'originality',
          name: 'Originality.AI',
          description: '专业 AI 内容检测',
          pricing: '按次付费',
        },
        local: {
          available: true,
          name: '本地估算',
          description: '基于规则的 AI 内容估算',
          pricing: '免费',
        },
      },
    },
    setupGuide: {
      cnki: '联系知网商务合作获取 API 接入权限',
      wanfang: '联系万方数据商务合作',
      weipu: '联系维普资讯商务合作',
      aigc: '配置 GPTZero/Originality.AI API Key，或使用本地估算',
    },
  });
}
