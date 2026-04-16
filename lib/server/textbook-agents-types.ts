/**
 * 教材生成多智能体系统 - 类型定义
 * 
 * 设计理念：
 * 1. 先设计再实施：每个章节先生成"设计稿"，规划好图片类型、位置、数量
 * 2. 多智能体协同：内容作者、图片设计师、排版编辑各司其职
 * 3. 学科适配：根据学科特点自动调整图片策略
 */

import type { TextbookGenerationStep } from './textbook-generation-types';

// ==================== 学科类型与图片策略 ====================

/** 学科类型 */
export type SubjectType = 
  | 'mathematics'      // 数学
  | 'physics'          // 物理
  | 'chemistry'        // 化学
  | 'mechanics'        // 力学/机械
  | 'engineering'      // 工程学
  | 'art'              // 美术
  | 'music'            // 音乐
  | 'literature'       // 文学
  | 'history'          // 历史
  | 'geography'        // 地理
  | 'biology'          // 生物
  | 'computer_science' // 计算机科学
  | 'economics'        // 经济学
  | 'medicine'         // 医学
  | 'general';         // 通用

/** 图片类型 */
export type IllustrationType = 
  | 'diagram'          // 示意图/原理图
  | 'flowchart'        // 流程图
  | 'mindmap'          // 思维导图
  | 'graph'            // 函数图/数据图
  | 'geometry'         // 几何图
  | 'anatomy'          // 解剖图
  | 'artwork'          // 艺术作品
  | 'photo'            // 照片
  | 'screenshot'       // 截图
  | 'timeline'         // 时间线
  | 'map'              // 地图
  | 'formula'          // 公式推导图
  | 'mechanism'        // 机械结构图
  | 'circuit'          // 电路图
  | 'molecular'        // 分子结构图
  | 'example';         // 例题配图

/** 图片需求（设计阶段产出） */
export interface IllustrationRequirement {
  id: string;
  type: IllustrationType;
  position: 'after_intro' | 'after_concept' | 'after_example' | 'after_summary' | 'embedded';
  context: string;           // 图片要说明的内容
  description: string;       // 图片的具体描述
  caption: string;           // 图片标题
  priority: 'essential' | 'recommended' | 'optional';
  estimatedComplexity: 'simple' | 'medium' | 'complex';
}

/** 学科图片策略 */
export interface SubjectIllustrationStrategy {
  subjectType: SubjectType;
  defaultImagesPerChapter: { min: number; max: number };
  preferredTypes: IllustrationType[];
  guidelines: string[];
  examples: {
    scenario: string;
    recommendedTypes: IllustrationType[];
  }[];
}

// ==================== 章节设计稿 ====================

/** 章节设计稿（设计阶段产出） */
export interface ChapterDesign {
  chapterId: string;
  chapterTitle: string;
  chapterLevel: number;
  
  // 内容规划
  contentOutline: {
    section: string;
    keyPoints: string[];
    estimatedWords: number;
    difficulty: 'basic' | 'intermediate' | 'advanced';
  }[];
  
  // 图片规划
  illustrationPlan: IllustrationRequirement[];
  totalImages: number;
  
  // 特殊需求
  specialRequirements?: {
    needMathFormulas?: boolean;
    needCodeBlocks?: boolean;
    needTables?: boolean;
    needInteractive?: boolean;
    customInstructions?: string;
  };
  
  // 元信息
  designRationale: string;    // 设计理由
  targetAudience: string;     // 目标读者
  teachingStyle: string;      // 教学风格
  languageStyle: string;      // 语言风格
}

// ==================== 多智能体角色 ====================

/** 智能体角色 */
export type AgentRole = 'architect' | 'author' | 'illustrator' | 'editor';

/** 智能体信息 */
export interface TextbookAgent {
  id: string;
  role: AgentRole;
  name: string;
  description: string;
  capabilities: string[];
}

/** 架构师（Architect）- 负责章节设计 */
export const ArchitectAgent: TextbookAgent = {
  id: 'architect',
  role: 'architect',
  name: '课程架构师',
  description: '负责章节的整体设计，包括内容大纲、图片规划、教学策略',
  capabilities: [
    '分析学科特点和教学目标',
    '规划章节结构和内容深度',
    '确定图片类型、数量和位置',
    '制定教学策略和风格指南',
  ],
};

/** 作者（Author）- 负责内容生成 */
export const AuthorAgent: TextbookAgent = {
  id: 'author',
  role: 'author',
  name: '内容作者',
  description: '根据设计稿生成教材正文内容',
  capabilities: [
    '编写清晰易懂的教学内容',
    '插入图片占位符和说明',
    '编写例题和习题',
    '保持风格一致性',
  ],
};

/** 插画师（Illustrator）- 负责图片生成 */
export const IllustratorAgent: TextbookAgent = {
  id: 'illustrator',
  role: 'illustrator',
  name: '插画设计师',
  description: '根据需求生成教学插图',
  capabilities: [
    '生成示意图、流程图、思维导图',
    '生成几何图、函数图',
    '搜索或创作艺术作品图片',
    '优化图片风格适配教材主题',
  ],
};

/** 编辑（Editor）- 负责整合和润色 */
export const EditorAgent: TextbookAgent = {
  id: 'editor',
  role: 'editor',
  name: '排版编辑',
  description: '整合内容和图片，进行最终润色',
  capabilities: [
    '检查内容和图片的一致性',
    '优化段落结构和排版',
    '添加过渡和衔接',
    '最终质量检查',
  ],
};

// ==================== 生成管道状态 ====================

/** 管道阶段 */
export type PipelinePhase = 
  | 'initializing'
  | 'analyzing_subject'
  | 'designing_chapters'
  | 'generating_content'
  | 'generating_illustrations'
  | 'integrating'
  | 'completed';

/** 章节状态 */
export interface ChapterState {
  chapterId: string;
  phase: 'pending' | 'designing' | 'designed' | 'authoring' | 'authored' | 'illustrating' | 'illustrated' | 'editing' | 'completed' | 'failed';
  design?: ChapterDesign;
  content?: string;
  illustrations?: Map<string, string>; // illustrationId -> imageUrl
  finalContent?: string;
  error?: string;
}

/** 管道状态 */
export interface PipelineState {
  textbookId: string;
  phase: PipelinePhase;
  progress: number;
  message: string;
  
  // 学科分析结果
  subjectAnalysis?: {
    detectedType: SubjectType;
    strategy: SubjectIllustrationStrategy;
  };
  
  // 章节状态
  chapters: ChapterState[];
  currentChapterIndex: number;
  
  // 统计
  stats: {
    chaptersDesigned: number;
    chaptersAuthored: number;
    illustrationsGenerated: number;
    errors: number;
  };
  
  // 控制
  abortController?: AbortController;
  isStopped: boolean;
}

// ==================== 进度回调 ====================

/** 进度详情 */
export interface TextbookPipelineProgress {
  step: TextbookGenerationStep | PipelinePhase;
  progress: number;
  message: string;
  chapterIndex: number;
  totalChapters: number;
  currentChapterTitle?: string;
  currentPhase?: string;
  stats?: PipelineState['stats'];
}

// ==================== 学科检测规则 ====================

/** 学科关键词映射 */
export const SUBJECT_KEYWORDS: Record<SubjectType, string[]> = {
  mathematics: ['数学', '微积分', '线性代数', '概率', '统计', '函数', '极限', '导数', '积分', '矩阵', '数学分析', '高等数学', 'mathematics', 'calculus', 'algebra'],
  physics: ['物理', '力学', '电磁', '光学', '热学', '量子', '相对论', 'physics', 'mechanics', 'electromagnetic'],
  chemistry: ['化学', '有机化学', '无机化学', '物理化学', '分析化学', '分子', '化学反应', 'chemistry', 'organic', 'inorganic'],
  mechanics: ['力学', '机械', '机械设计', '理论力学', '材料力学', '结构力学', '机械原理', 'mechanics', 'mechanical', 'engineering mechanics'],
  engineering: ['工程', '土木', '电子', '通信', '自动化', 'engineering', 'civil', 'electronic'],
  art: ['美术', '绘画', '设计', '艺术', '素描', '色彩', '构图', 'art', 'painting', 'design', 'drawing'],
  music: ['音乐', '乐理', '作曲', '音乐史', 'music', 'composition'],
  literature: ['文学', '诗歌', '小说', '散文', '写作', 'literature', 'poetry', 'novel', 'writing'],
  history: ['历史', '古代史', '近代史', '现代史', 'history', 'ancient', 'modern'],
  geography: ['地理', '地貌', '气候', '人口', '地理信息系统', 'geography', 'climate', 'terrain'],
  biology: ['生物', '生态', '遗传', '进化', '细胞', 'biology', 'ecology', 'genetics', 'cell'],
  computer_science: ['计算机', '编程', '算法', '数据结构', '软件', '网络', '人工智能', 'computer', 'programming', 'algorithm', 'AI'],
  economics: ['经济', '金融', '投资', '市场', '宏观', '微观', 'economics', 'finance', 'market'],
  medicine: ['医学', '临床', '解剖', '病理', '药理', 'medicine', 'clinical', 'anatomy'],
  general: [],
};

/** 默认学科图片策略 */
export const DEFAULT_SUBJECT_STRATEGIES: Record<SubjectType, SubjectIllustrationStrategy> = {
  mathematics: {
    subjectType: 'mathematics',
    defaultImagesPerChapter: { min: 2, max: 4 },
    preferredTypes: ['geometry', 'graph', 'formula', 'flowchart'],
    guidelines: [
      '几何概念必须配图说明',
      '函数图像帮助理解变化规律',
      '公式推导可用流程图展示思路',
      '抽象概念用示意图具象化',
    ],
    examples: [
      { scenario: '讲解函数性质', recommendedTypes: ['graph'] },
      { scenario: '证明定理', recommendedTypes: ['formula', 'flowchart'] },
      { scenario: '几何问题', recommendedTypes: ['geometry'] },
    ],
  },
  physics: {
    subjectType: 'physics',
    defaultImagesPerChapter: { min: 3, max: 6 },
    preferredTypes: ['diagram', 'flowchart', 'graph', 'mechanism'],
    guidelines: [
      '物理现象必须配示意图',
      '实验装置需要详细图解',
      '矢量分析配坐标图',
      '波动、场等概念用动画式图解',
    ],
    examples: [
      { scenario: '讲解力学原理', recommendedTypes: ['diagram', 'mechanism'] },
      { scenario: '电磁场分析', recommendedTypes: ['diagram', 'flowchart'] },
      { scenario: '实验操作', recommendedTypes: ['diagram', 'photo'] },
    ],
  },
  mechanics: {
    subjectType: 'mechanics',
    defaultImagesPerChapter: { min: 4, max: 8 },
    preferredTypes: ['mechanism', 'diagram', 'flowchart', 'geometry'],
    guidelines: [
      '机械结构必须有结构图',
      '受力分析配受力图',
      '运动过程配流程图',
      '机构原理配动画式分解图',
    ],
    examples: [
      { scenario: '讲解机构原理', recommendedTypes: ['mechanism', 'diagram'] },
      { scenario: '受力分析', recommendedTypes: ['diagram', 'geometry'] },
      { scenario: '设计流程', recommendedTypes: ['flowchart', 'mindmap'] },
    ],
  },
  art: {
    subjectType: 'art',
    defaultImagesPerChapter: { min: 6, max: 12 },
    preferredTypes: ['artwork', 'photo', 'diagram', 'example'],
    guidelines: [
      '艺术作品是核心教学内容',
      '技法讲解配步骤图',
      '历史演变配作品对比图',
      '创作过程配实例展示',
    ],
    examples: [
      { scenario: '讲解绘画技法', recommendedTypes: ['artwork', 'diagram'] },
      { scenario: '艺术史', recommendedTypes: ['artwork', 'timeline'] },
      { scenario: '设计原理', recommendedTypes: ['example', 'diagram'] },
    ],
  },
  computer_science: {
    subjectType: 'computer_science',
    defaultImagesPerChapter: { min: 2, max: 5 },
    preferredTypes: ['flowchart', 'diagram', 'screenshot', 'mindmap'],
    guidelines: [
      '算法流程必须配流程图',
      '数据结构配示意图',
      '代码示例配截图或代码块',
      '系统架构配架构图',
    ],
    examples: [
      { scenario: '讲解算法', recommendedTypes: ['flowchart', 'diagram'] },
      { scenario: '数据结构', recommendedTypes: ['diagram'] },
      { scenario: '编程实践', recommendedTypes: ['screenshot', 'example'] },
    ],
  },
  chemistry: {
    subjectType: 'chemistry',
    defaultImagesPerChapter: { min: 3, max: 6 },
    preferredTypes: ['molecular', 'diagram', 'flowchart', 'photo'],
    guidelines: [
      '分子结构必须有结构图',
      '化学反应配反应机理图',
      '实验操作配示意图',
      '物质性质配对比图',
    ],
    examples: [
      { scenario: '讲解分子结构', recommendedTypes: ['molecular'] },
      { scenario: '化学反应', recommendedTypes: ['flowchart', 'diagram'] },
    ],
  },
  biology: {
    subjectType: 'biology',
    defaultImagesPerChapter: { min: 4, max: 8 },
    preferredTypes: ['anatomy', 'diagram', 'photo', 'flowchart'],
    guidelines: [
      '生物结构配解剖图',
      '生理过程配流程图',
      '生态关系配关系图',
      '进化历程配时间线',
    ],
    examples: [
      { scenario: '讲解器官结构', recommendedTypes: ['anatomy'] },
      { scenario: '生理过程', recommendedTypes: ['flowchart', 'diagram'] },
    ],
  },
  history: {
    subjectType: 'history',
    defaultImagesPerChapter: { min: 3, max: 6 },
    preferredTypes: ['timeline', 'photo', 'map', 'artwork'],
    guidelines: [
      '历史事件配时间线',
      '历史人物配照片或画像',
      '地理变迁配地图',
      '历史场景配艺术作品',
    ],
    examples: [
      { scenario: '讲解历史进程', recommendedTypes: ['timeline'] },
      { scenario: '战争史', recommendedTypes: ['map', 'diagram'] },
    ],
  },
  geography: {
    subjectType: 'geography',
    defaultImagesPerChapter: { min: 4, max: 8 },
    preferredTypes: ['map', 'diagram', 'photo', 'graph'],
    guidelines: [
      '地理分布必须配地图',
      '自然现象配示意图',
      '数据统计配图表',
      '实地景观配照片',
    ],
    examples: [
      { scenario: '讲解气候分布', recommendedTypes: ['map', 'graph'] },
      { scenario: '地貌形成', recommendedTypes: ['diagram', 'photo'] },
    ],
  },
  engineering: {
    subjectType: 'engineering',
    defaultImagesPerChapter: { min: 4, max: 8 },
    preferredTypes: ['diagram', 'mechanism', 'flowchart', 'circuit'],
    guidelines: [
      '工程原理配原理图',
      '系统设计配架构图',
      '电路分析配电路图',
      '工艺流程配流程图',
    ],
    examples: [
      { scenario: '讲解系统设计', recommendedTypes: ['diagram', 'flowchart'] },
      { scenario: '电路分析', recommendedTypes: ['circuit'] },
    ],
  },
  music: {
    subjectType: 'music',
    defaultImagesPerChapter: { min: 2, max: 4 },
    preferredTypes: ['diagram', 'timeline', 'example'],
    guidelines: [
      '乐理知识配示意图',
      '音乐史配时间线',
      '乐器结构配解剖图',
      '演奏技法配步骤图',
    ],
    examples: [
      { scenario: '讲解乐理', recommendedTypes: ['diagram'] },
      { scenario: '音乐史', recommendedTypes: ['timeline', 'artwork'] },
    ],
  },
  literature: {
    subjectType: 'literature',
    defaultImagesPerChapter: { min: 1, max: 3 },
    preferredTypes: ['timeline', 'mindmap', 'artwork'],
    guidelines: [
      '文学流派配思维导图',
      '作家生平配时间线',
      '作品背景配历史图片',
      '情节分析配结构图',
    ],
    examples: [
      { scenario: '讲解文学流派', recommendedTypes: ['mindmap', 'timeline'] },
      { scenario: '作品分析', recommendedTypes: ['mindmap'] },
    ],
  },
  economics: {
    subjectType: 'economics',
    defaultImagesPerChapter: { min: 2, max: 4 },
    preferredTypes: ['graph', 'flowchart', 'diagram', 'example'],
    guidelines: [
      '经济模型配图表',
      '市场分析配流程图',
      '数据趋势配函数图',
      '案例分析配实例图',
    ],
    examples: [
      { scenario: '讲解经济模型', recommendedTypes: ['graph', 'diagram'] },
      { scenario: '市场分析', recommendedTypes: ['flowchart', 'example'] },
    ],
  },
  medicine: {
    subjectType: 'medicine',
    defaultImagesPerChapter: { min: 4, max: 8 },
    preferredTypes: ['anatomy', 'diagram', 'photo', 'flowchart'],
    guidelines: [
      '解剖结构必须配解剖图',
      '病理变化配示意图',
      '诊疗流程配流程图',
      '临床案例配图片',
    ],
    examples: [
      { scenario: '讲解解剖', recommendedTypes: ['anatomy'] },
      { scenario: '诊疗流程', recommendedTypes: ['flowchart'] },
    ],
  },
  general: {
    subjectType: 'general',
    defaultImagesPerChapter: { min: 2, max: 4 },
    preferredTypes: ['diagram', 'flowchart', 'mindmap', 'example'],
    guidelines: [
      '复杂概念配示意图',
      '流程步骤配流程图',
      '知识体系配思维导图',
      '实际应用配实例图',
    ],
    examples: [
      { scenario: '讲解概念', recommendedTypes: ['diagram'] },
      { scenario: '知识总结', recommendedTypes: ['mindmap'] },
    ],
  },
};
