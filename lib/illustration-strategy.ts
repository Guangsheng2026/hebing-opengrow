/**
 * 教学插图设计策略
 * 
 * 核心原则：图片应该补充文字，而非重复文字内容
 * 不同类型的内容需要不同类型的插图
 */

// 插图类型定义
export type IllustrationType = 
  | 'concept_diagram'      // 概念示意图：抽象概念的视觉化
  | 'flowchart'            // 流程图：步骤、过程
  | 'mind_map'             // 思维导图：知识结构
  | 'real_photo'           // 实物照片：真实案例
  | 'technical_drawing'    // 技术图纸：工程图、CAD
  | 'anatomical_diagram'   // 解剖图：结构分解
  | 'timeline'             // 时间线：历史事件
  | 'comparison_chart'     // 对比图：概念对比
  | 'infographic'          // 信息图：数据可视化
  | 'scenario_illustration'// 场景插图：情境描述
  | 'symbol_icon';         // 符号图标：简单标识

// 内容类型分析
export interface ContentAnalysis {
  hasProcess: boolean;       // 是否包含流程/步骤
  hasStructure: boolean;     // 是否包含结构/组成
  hasComparison: boolean;    // 是否包含对比
  hasHistory: boolean;       // 是否包含历史/时间线
  hasData: boolean;          // 是否包含数据/统计
  hasRealWorld: boolean;     // 是否包含真实案例
  hasAbstract: boolean;      // 是否包含抽象概念
  hasTechnical: boolean;     // 是否包含技术细节
  keyConcepts: string[];     // 核心概念
  examples: string[];        // 案例列表
}

// 插图建议
export interface IllustrationSuggestion {
  type: IllustrationType;
  topic: string;
  purpose: string;
  position: 'beginning' | 'middle' | 'end';
  prompt: string;
  priority: 'high' | 'medium' | 'low';
}

/**
 * 分析章节内容，识别需要配图的部分
 */
export function analyzeContentForIllustrations(
  chapterTitle: string,
  content: string,
  subjectType: string
): ContentAnalysis {
  const analysis: ContentAnalysis = {
    hasProcess: false,
    hasStructure: false,
    hasComparison: false,
    hasHistory: false,
    hasData: false,
    hasRealWorld: false,
    hasAbstract: false,
    hasTechnical: false,
    keyConcepts: [],
    examples: [],
  };

  // 流程检测
  const processPatterns = [
    /步骤[一二三四五六七八九十]/g,
    /第[一二三四五六七八九十\d]+[步阶段]/g,
    /首先[，,].*?然后[，,].*?最后/g,
    /流程/g,
    /过程/g,
    /依次/g,
  ];
  analysis.hasProcess = processPatterns.some(p => p.test(content));

  // 结构检测
  const structurePatterns = [
    /由[^\n]+组成/g,
    /包括[^\n]+部分/g,
    /结构/g,
    /构成/g,
    /分为[^\n]+类/g,
  ];
  analysis.hasStructure = structurePatterns.some(p => p.test(content));

  // 对比检测
  const comparisonPatterns = [
    /与[^\n]+相比/g,
    /区别[是为]/g,
    /不同[之点]/g,
    /相同[之点]/g,
    /对比/g,
    /比较/g,
  ];
  analysis.hasComparison = comparisonPatterns.some(p => p.test(content));

  // 历史检测
  const historyPatterns = [
    /\d{4}年/g,
    /公元[前]?\d+/g,
    /历史/g,
    /发展历程/g,
    /演变/g,
    /起源/g,
  ];
  analysis.hasHistory = historyPatterns.some(p => p.test(content));

  // 数据检测
  const dataPatterns = [
    /\d+[.%％]/g,
    /统计/g,
    /调查/g,
    /数据/g,
    /图表/g,
    /比例/g,
  ];
  analysis.hasData = dataPatterns.some(p => p.test(content));

  // 实例检测
  const realWorldPatterns = [
    /例如/g,
    /比如/g,
    /案例/g,
    /实例/g,
    /实际/g,
    /应用/g,
  ];
  analysis.hasRealWorld = realWorldPatterns.some(p => p.test(content));

  // 抽象概念检测
  const abstractPatterns = [
    /概念/g,
    /原理/g,
    /理论/g,
    /本质/g,
    /内涵/g,
    /定义/g,
  ];
  analysis.hasAbstract = abstractPatterns.some(p => p.test(content));

  // 技术检测
  const technicalPatterns = [
    /技术/g,
    /工程/g,
    /设计/g,
    /制造/g,
    /工艺/g,
    /参数/g,
    /规格/g,
  ];
  analysis.hasTechnical = technicalPatterns.some(p => p.test(content));

  // 提取关键概念（从标题和加粗文字）
  const conceptPatterns = [
    /#*\s*([^#\n]{2,10})[：:]/g,  // 标题后冒号
    /\*\*([^*]+)\*\*/g,           // 加粗文字
    /「([^」]+)」/g,               // 引号内容
  ];
  
  for (const pattern of conceptPatterns) {
    let match;
    while ((match = pattern.exec(content)) !== null) {
      const concept = match[1].trim();
      if (concept.length >= 2 && concept.length <= 10) {
        analysis.keyConcepts.push(concept);
      }
    }
  }

  // 提取案例
  const examplePatterns = [
    /例如[：:]?\s*([^。\n]{5,30})/g,
    /比如[：:]?\s*([^。\n]{5,30})/g,
    /案例[一二三四五六七八九十\d]*[：:]?\s*([^。\n]{5,30})/g,
  ];
  
  for (const pattern of examplePatterns) {
    let match;
    while ((match = pattern.exec(content)) !== null) {
      analysis.examples.push(match[1].trim());
    }
  }

  return analysis;
}

/**
 * 根据内容分析生成插图建议
 */
export function suggestIllustrations(
  chapterTitle: string,
  content: string,
  analysis: ContentAnalysis,
  subjectType: string
): IllustrationSuggestion[] {
  const suggestions: IllustrationSuggestion[] = [];
  
  // 概念示意图 - 用于抽象概念
  if (analysis.hasAbstract && analysis.keyConcepts.length > 0) {
    const concept = analysis.keyConcepts[0];
    suggestions.push({
      type: 'concept_diagram',
      topic: concept,
      purpose: `将"${concept}"概念可视化，帮助理解`,
      position: 'beginning',
      prompt: buildConceptDiagramPrompt(concept, subjectType),
      priority: 'high',
    });
  }

  // 流程图 - 用于过程描述
  if (analysis.hasProcess) {
    suggestions.push({
      type: 'flowchart',
      topic: `${chapterTitle}流程`,
      purpose: '展示操作步骤或过程',
      position: 'middle',
      prompt: buildFlowchartPrompt(chapterTitle, subjectType),
      priority: 'high',
    });
  }

  // 思维导图 - 用于知识结构
  if (analysis.hasStructure && analysis.keyConcepts.length > 2) {
    suggestions.push({
      type: 'mind_map',
      topic: `${chapterTitle}知识结构`,
      purpose: '展示知识点之间的关系',
      position: 'beginning',
      prompt: buildMindMapPrompt(chapterTitle, analysis.keyConcepts, subjectType),
      priority: 'medium',
    });
  }

  // 时间线 - 用于历史内容
  if (analysis.hasHistory) {
    suggestions.push({
      type: 'timeline',
      topic: `${chapterTitle}发展历程`,
      purpose: '展示时间线和重要事件',
      position: 'middle',
      prompt: buildTimelinePrompt(chapterTitle, subjectType),
      priority: 'medium',
    });
  }

  // 对比图 - 用于对比内容
  if (analysis.hasComparison) {
    suggestions.push({
      type: 'comparison_chart',
      topic: `${chapterTitle}对比`,
      purpose: '直观展示差异和共同点',
      position: 'middle',
      prompt: buildComparisonPrompt(chapterTitle, subjectType),
      priority: 'medium',
    });
  }

  // 实物照片 - 用于真实案例
  if (analysis.hasRealWorld && analysis.examples.length > 0) {
    const example = analysis.examples[0];
    suggestions.push({
      type: 'real_photo',
      topic: example,
      purpose: '展示真实案例，增强代入感',
      position: 'middle',
      prompt: buildRealPhotoPrompt(example, subjectType),
      priority: 'high',
    });
  }

  // 技术图纸 - 用于工程/技术内容
  if (analysis.hasTechnical) {
    suggestions.push({
      type: 'technical_drawing',
      topic: `${chapterTitle}技术图`,
      purpose: '展示技术细节和参数',
      position: 'middle',
      prompt: buildTechnicalDrawingPrompt(chapterTitle, subjectType),
      priority: 'medium',
    });
  }

  // 数据信息图 - 用于统计数据
  if (analysis.hasData) {
    suggestions.push({
      type: 'infographic',
      topic: `${chapterTitle}数据图`,
      purpose: '可视化数据和信息',
      position: 'middle',
      prompt: buildInfographicPrompt(chapterTitle, subjectType),
      priority: 'medium',
    });
  }

  // 按优先级排序
  suggestions.sort((a, b) => {
    const priorityOrder = { high: 0, medium: 1, low: 2 };
    return priorityOrder[a.priority] - priorityOrder[b.priority];
  });

  // 限制数量
  return suggestions.slice(0, 3);
}

// === 提示词构建函数 ===
// 风格规范：借鉴互动课堂高质量提示词特点
// 1. 简洁直接：直接描述图片内容，避免过多风格修饰词
// 2. 视觉元素明确：指定具体的视觉元素和组成
// 3. 语言要求：根据课程语言自动适配
// 4. 内容安全：避免人物细节、暴力、政治敏感内容

/**
 * 构建概念示意图提示词
 * 特点：简洁描述核心概念的可视化表达
 */
function buildConceptDiagramPrompt(concept: string, subjectType: string): string {
  return `A clean educational diagram visualizing the concept of "${concept}". 
Central icon representing the core idea, surrounded by related visual elements showing connections.
Simple geometric shapes, soft colors, clear visual hierarchy.
No text or words in the image.
Educational illustration style suitable for textbook.`;
}

/**
 * 构建流程图提示词
 * 特点：明确展示步骤和流向
 */
function buildFlowchartPrompt(topic: string, subjectType: string): string {
  return `A clear step-by-step flowchart diagram for "${topic}".
Connected boxes or circles showing sequential stages, with arrows indicating direction.
Clean modern infographic style, soft professional colors.
No text or words - use icons and symbols only.
Educational diagram suitable for textbook.`;
}

/**
 * 构建思维导图提示词
 * 特点：展示知识结构关系
 */
function buildMindMapPrompt(topic: string, concepts: string[], subjectType: string): string {
  return `A radial mind map diagram for "${topic}".
Central node connected to ${concepts.length} surrounding nodes showing related concepts.
Organic branching connections, balanced composition.
Soft gradient colors from center to edges.
No text or words - use abstract shapes and icons.
Educational diagram suitable for textbook.`;
}

/**
 * 构建时间线提示词
 * 特点：展示时间发展脉络
 */
function buildTimelinePrompt(topic: string, subjectType: string): string {
  return `A horizontal timeline diagram showing the development of "${topic}".
Timeline line with milestone markers at key points.
Visual icons at each milestone representing events.
Clean professional style, historical aesthetic.
No text or words - use visual symbols only.
Educational diagram suitable for textbook.`;
}

/**
 * 构建对比图提示词
 * 特点：直观展示异同
 */
function buildComparisonPrompt(topic: string, subjectType: string): string {
  return `A side-by-side comparison diagram for "${topic}".
Two columns with matching visual elements for direct comparison.
Clear visual distinction between the two sides.
Contrasting but harmonious color scheme.
No text or words - use visual metaphors and icons.
Educational diagram suitable for textbook.`;
}

/**
 * 构建实物照片提示词
 * 特点：真实感强，代入感
 */
function buildRealPhotoPrompt(example: string, subjectType: string): string {
  // 根据学科类型调整场景描述
  const settingMap: Record<string, string> = {
    'physics': 'laboratory or scientific setting',
    'chemistry': 'laboratory environment with scientific equipment',
    'biology': 'natural environment or biological specimen context',
    'mathematics': 'educational or academic setting',
    'history': 'historical or museum setting',
    'geography': 'outdoor landscape or geographical feature',
    'literature': 'library or cultural setting',
    'art': 'art studio or gallery environment',
    'technology': 'modern technology or engineering environment',
    'default': 'professional educational context',
  };
  
  const setting = settingMap[subjectType.toLowerCase()] || settingMap['default'];
  
  return `A professional photograph of "${example}" in ${setting}.
Realistic documentary style, authentic and educational.
Natural lighting, clear focus on the subject.
High quality, suitable for educational textbook.
No text or labels overlaid on the image.`;
}

/**
 * 构建技术图纸提示词
 * 特点：精确、专业
 */
function buildTechnicalDrawingPrompt(topic: string, subjectType: string): string {
  return `A technical illustration of "${topic}".
Clean engineering drawing style with precise lines.
Technical components clearly outlined, cross-sections where relevant.
Professional blue-gray color palette with accent highlights.
No text or labels - focus on visual clarity.
Educational technical diagram suitable for textbook.`;
}

/**
 * 构建信息图提示词
 * 特点：数据可视化
 */
function buildInfographicPrompt(topic: string, subjectType: string): string {
  return `An educational infographic visualizing data for "${topic}".
Charts, graphs, and visual data representations.
Modern clean design with clear visual hierarchy.
Professional color palette with good contrast.
No text or numbers - use visual representations only.
Educational diagram suitable for textbook.`;
}

/**
 * 完整的插图生成流程
 */
export function generateIllustrationPrompts(
  chapterTitle: string,
  content: string,
  subjectType: string,
  maxImages: number = 3
): string[] {
  // 分析内容
  const analysis = analyzeContentForIllustrations(chapterTitle, content, subjectType);
  
  // 获取插图建议
  const suggestions = suggestIllustrations(chapterTitle, content, analysis, subjectType);
  
  // 提取提示词
  return suggestions.slice(0, maxImages).map(s => s.prompt);
}
