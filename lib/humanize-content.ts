/**
 * 内容人类化处理模块
 * 
 * 目的：降低 AI 生成内容的"AI 味"，使其更像人类写作
 * 
 * 核心策略：
 * 1. 打破模板化结构
 * 2. 增加语言多样性
 * 3. 添加人类写作特征
 * 4. 保留专业性的同时增加自然度
 */

/**
 * AI 内容特征（需要消除或弱化的）
 */
const AI_PATTERNS = {
  // AI 常用的过渡词
  transitions: [
    '首先', '其次', '然后', '最后', '总之', '综上所述',
    '值得注意的是', '需要指出的是', '不可否认的是',
    '在一定程度上', '有着密切的关系', '具有重要意义',
  ],
  
  // AI 常用的模板句式
  templates: [
    /本文[将将会].{1,10}[介绍讨论分析]/,
    /笔者[认为建议].{1,20}/,
    /通过.{1,10}可以看出/,
    /这表明.{1,10}的重要性/,
    /对于.{1,10}而言/,
  ],
  
  // AI 偏好的词汇
  formalWords: [
    '进行', '实现', '通过', '基于', '针对', '结合',
    '从而', '因此', '然而', '此外', '并且',
  ],
};

/**
 * 人类写作特征（需要添加的）
 */
const HUMAN_FEATURES = {
  // 自然口语化表达
  casualPhrases: [
    '说实话', '其实', '简单来说', '换句话说',
    '举个例子', '打个比方', '可以这样理解',
    '你可能注意到了', '有趣的是', '有意思的是',
  ],
  
  // 情感表达
  emotionalWords: [
    '令人惊讶的是', '让人印象深刻的是', '最让我印象深刻的是',
    '坦白说', '老实说', '说真的', '不得不说',
  ],
  
  // 互动式表达
  interactivePhrases: [
    '你是否想过', '你是否注意到', '试想一下',
    '不妨思考', '让我们一起来看', '你可以试试',
    '你知道吗', '你可能会问', '你可能会想',
  ],
  
  // 不确定性表达（人类特征）
  uncertainPhrases: [
    '大概是', '可能是', '也许是', '看起来像是',
    '某种程度上', '从某种意义上说', '我们可以这样理解',
  ],
};

/**
 * 人类化处理选项
 */
export interface HumanizeOptions {
  // 处理强度：light（轻度）、medium（中度）、heavy（重度）
  intensity?: 'light' | 'medium' | 'heavy';
  
  // 写作风格
  style?: 'academic' | 'textbook' | 'lecture' | 'casual';
  
  // 是否保留专业性
  keepProfessional?: boolean;
  
  // 目标 AI 检测通过率
  targetPassRate?: number;
}

/**
 * 使用 LLM 进行内容人类化处理
 */
export async function humanizeContent(
  content: string,
  options: HumanizeOptions = {}
): Promise<string> {
  const {
    intensity = 'medium',
    style = 'textbook',
    keepProfessional = true,
  } = options;

  // 动态导入避免顶层依赖
  const { LLMClient, Config } = await import('coze-coding-dev-sdk');
  const { getQuickModelId } = await import('@/lib/server/model-config-service');
  
  const config = new Config();
  const client = new LLMClient(config);
  const modelId = await getQuickModelId('llm');

  // 构建人类化 prompt
  const prompt = buildHumanizePrompt(content, {
    intensity,
    style,
    keepProfessional,
  });

  try {
    // 使用 stream 方法
    const stream = await client.stream(
      [{ role: 'user', content: prompt }],
      { model: modelId, temperature: 0.8 }
    );

    let result = '';
    for await (const chunk of stream) {
      if (chunk.content) {
        result += chunk.content.toString();
      }
    }

    if (result) {
      return result;
    }

    // 如果 LLM 调用失败，使用规则方法
    return humanizeByRules(content, options);
  } catch (error) {
    console.error('[humanize] LLM 调用失败:', error);
    // 降级到规则方法
    return humanizeByRules(content, options);
  }
}

/**
 * 构建人类化 prompt
 */
function buildHumanizePrompt(
  content: string,
  options: Required<Omit<HumanizeOptions, 'targetPassRate'>>
): string {
  const styleGuide = {
    academic: '学术论文风格，严谨但自然，有作者观点',
    textbook: '教材风格，清晰易懂，有亲和力，像一位耐心的老师',
    lecture: '讲座风格，口语化，有互动感，像在和学生对话',
    casual: '轻松风格，像朋友聊天，自然随意',
  };

  const intensityGuide = {
    light: '保持原有结构和大部分表达，只做微调',
    medium: '适度改写，保持核心内容不变，改变表达方式',
    heavy: '大幅改写，重新组织语言，使用完全不同的表达',
  };

  return `你是一位资深教育工作者，擅长将内容改写得像真人撰写的教材。

## 任务
将以下内容改写，使其更像人类写作，能够通过 AI 检测。

## 写作风格
${styleGuide[options.style]}

## 改写强度
${intensityGuide[options.intensity]}

## 核心要求
1. **打破模板化**：避免使用"首先、其次、最后"等 AI 常用过渡词
2. **增加多样性**：使用不同的句式和词汇，避免重复
3. **添加人类特征**：
   - 加入自然的口语化表达（如"简单来说"、"举个例子"）
   - 适当使用情感词汇（如"令人惊讶的是"）
   - 增加互动感（如"你是否想过"、"试想一下"）
   - 表达适度的不确定性（如"可能是"、"某种程度上"）
4. **保持专业性**：${options.keepProfessional ? '保持学术准确性，但用更自然的方式表达' : '可以用更轻松的方式解释专业概念'}
5. **加入个人视角**：适当加入"我们可以看到"、"这让我想到"等个人化表达

## 需要改写的内容

${content}

## 改写后的内容（直接输出改写结果，不要解释）`;
}

/**
 * 基于规则的内容人类化（降级方案）
 */
function humanizeByRules(
  content: string,
  options: HumanizeOptions = {}
): string {
  let result = content;
  const { intensity = 'medium' } = options;

  // 1. 替换 AI 常用过渡词
  const transitionReplacements: Record<string, string[]> = {
    '首先': ['让我们先来看', '一开始我们', '第一步'],
    '其次': ['接下来', '然后', '再看'],
    '最后': ['最终', '到头来', '归根结底'],
    '总之': ['简单来说', '概括一下', '总结起来'],
    '综上所述': ['总的来说', '综合来看', '回过头来看'],
  };

  for (const [pattern, replacements] of Object.entries(transitionReplacements)) {
    if (intensity === 'heavy') {
      // 随机选择替换
      const replacement = replacements[Math.floor(Math.random() * replacements.length)];
      result = result.replace(new RegExp(pattern, 'g'), replacement);
    }
  }

  // 2. 打破过于规整的段落结构
  const paragraphs = result.split('\n\n');
  const humanizedParagraphs = paragraphs.map((para, index) => {
    // 在某些段落开头添加自然的过渡
    if (index > 0 && Math.random() > 0.7) {
      const openers = HUMAN_FEATURES.casualPhrases;
      const opener = openers[Math.floor(Math.random() * openers.length)];
      return `${opener}，${para}`;
    }
    return para;
  });
  result = humanizedParagraphs.join('\n\n');

  // 3. 添加一些"不完美"的人类特征
  // 在适当位置加入括号注释（人类的习惯）
  if (intensity !== 'light') {
    result = result.replace(
      /(\d+)年/g,
      (match, year) => {
        if (Math.random() > 0.5) {
          return `${year}年（那时候${year > 2000 ? '已经是新世纪了' : '还是上个世纪'}）`;
        }
        return match;
      }
    );
  }

  return result;
}

/**
 * 检测内容的"AI 味"程度
 */
export function detectAIFeatures(content: string): {
  score: number; // 0-1, 越高越像 AI
  issues: {
    type: string;
    count: number;
    examples: string[];
  }[];
} {
  const issues: { type: string; count: number; examples: string[] }[] = [];

  // 1. 检测模板化过渡词
  let transitionCount = 0;
  const transitionExamples: string[] = [];
  for (const pattern of AI_PATTERNS.transitions) {
    const matches = content.match(new RegExp(pattern, 'g'));
    if (matches) {
      transitionCount += matches.length;
      transitionExamples.push(...matches.slice(0, 3));
    }
  }
  if (transitionCount > 3) {
    issues.push({
      type: '模板化过渡词过多',
      count: transitionCount,
      examples: transitionExamples.slice(0, 5),
    });
  }

  // 2. 检测模板句式
  let templateCount = 0;
  const templateExamples: string[] = [];
  for (const pattern of AI_PATTERNS.templates) {
    const matches = content.match(pattern);
    if (matches) {
      templateCount++;
      templateExamples.push(matches[0]);
    }
  }
  if (templateCount > 2) {
    issues.push({
      type: '模板句式过多',
      count: templateCount,
      examples: templateExamples.slice(0, 5),
    });
  }

  // 3. 检测句子长度分布（AI 倾向于均匀）
  const sentences = content.split(/[。！？]/).filter(s => s.trim().length > 5);
  const lengths = sentences.map(s => s.length);
  const avgLength = lengths.reduce((a, b) => a + b, 0) / lengths.length;
  const variance = lengths.reduce((sum, len) => sum + Math.pow(len - avgLength, 2), 0) / lengths.length;
  
  if (variance < 100) {
    issues.push({
      type: '句子长度过于均匀',
      count: sentences.length,
      examples: ['句子长度变化小，缺乏人类写作的自然波动'],
    });
  }

  // 4. 检测是否有人类特征
  let humanFeatureCount = 0;
  for (const features of Object.values(HUMAN_FEATURES)) {
    for (const feature of features) {
      if (content.includes(feature)) {
        humanFeatureCount++;
      }
    }
  }
  if (humanFeatureCount < 3) {
    issues.push({
      type: '缺少自然表达',
      count: 0,
      examples: ['建议添加口语化表达、情感词汇或互动式表达'],
    });
  }

  // 计算总分
  const score = Math.min(1, issues.length * 0.2 + (1 - humanFeatureCount / 20));
  
  return { score, issues };
}

/**
 * 内容改写建议生成
 */
export function generateHumanizeSuggestions(content: string): string[] {
  const suggestions: string[] = [];
  const detection = detectAIFeatures(content);

  for (const issue of detection.issues) {
    switch (issue.type) {
      case '模板化过渡词过多':
        suggestions.push(`💡 替换模板化过渡词：将"${issue.examples.join('、')}"改为更自然的表达`);
        break;
      case '模板句式过多':
        suggestions.push(`💡 避免使用模板句式：如"${issue.examples[0]}"`);
        break;
      case '句子长度过于均匀':
        suggestions.push('💡 增加句子长度变化：穿插使用长短句，增加节奏感');
        break;
      case '缺少自然表达':
        suggestions.push('💡 添加自然表达：如"简单来说"、"举个例子"、"有趣的是"等');
        break;
    }
  }

  if (suggestions.length === 0) {
    suggestions.push('✅ 内容自然度良好，已具备人类写作特征');
  }

  return suggestions;
}
