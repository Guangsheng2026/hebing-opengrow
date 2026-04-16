/**
 * 实训系统类型定义
 * 
 * 核心原则：完全独立于课堂系统（Stage/Scene），不复用任何类型
 * 
 * 实训 = 沉浸式角色扮演场景
 * - 场景背景：全屏图片，营造氛围
 * - AI 角色：有立绘、有声音、有性格
 * - 任务驱动：学生需要完成具体任务
 * - 对话交互：角色会主动说话，学生可以回复
 */

// ============================================
// 核心数据模型
// ============================================

/**
 * 实训场景（顶层容器）
 */
export interface TrainingScenario {
  id: string;
  title: string;
  description: string;
  
  // 场景背景
  background: SceneBackground;
  
  // 环境氛围
  atmosphere?: string;
  
  // 参与的角色
  characters: TrainingCharacter[];
  
  // ⭐ 当前在场角色 ID 列表（运行时状态）
  activeCharacterIds?: string[];
  
  // ⭐ 进场/离场历史（用于回放和显示）
  presenceHistory?: PresenceEvent[];
  
  // 任务列表
  tasks: TrainingTask[];
  
  // 道具列表（展示给学生的资料）- 保留向后兼容
  props: TrainingProp[];
  
  // 工具列表（v2.0 动态生成）
  tools?: TrainingTool[];
  
  // 对话历史
  dialogues: DialogueMessage[];
  
  // 场景状态
  status: ScenarioStatus;
  
  // 当前任务索引
  currentTaskIndex: number;
  
  // ⭐ 开场介绍（实训开始时播放）
  introduction?: ScenarioIntroduction;
  
  // 学生角色
  userRole?: string;
  
  // 学生名称
  userName?: string;
  
  // 难度
  difficulty?: 'easy' | 'medium' | 'hard';
  
  // 创建时间
  createdAt: string;
  updatedAt?: string;
  
  // ===== 新增：评估配置 =====
  
  /**
   * 实训评估配置
   * 在创建实训时设定，用于指导评估系统
   */
  evaluationConfig?: TrainingEvaluationConfig;
  
  // ===== 新增：R/G/C 元维度（文档第3节） =====

  /**
   * R/G/C 元维度配置
   * 决定场景的立场关系、核心目标、规则约束
   */
  rgcConfig?: RGCConfig;
  
  /**
   * 基本事实清单（世界书）
   * 所有角色互动的唯一基准
   * 文档第3节定义
   */
  factList?: FactList;
  
  /**
   * 知识图谱（可选）
   * 场景相关的知识实体和关系
   */
  knowledgeGraph?: any;

  // ===== PTC-Agent 数据 =====

  /**
   * PTC 实训数据（PTC-Agent 生成场景专用）
   * 包含材料分层、量化任务、评分规则、运行时配置
   */
  ptcData?: {
    /** 校验通过的场景数据 */
    validatedScene: any; // PTC_ValidatedScene
    /** 运行时配置 */
    runtimeConfig: any; // PTC_RuntimeConfig
    /** 已解锁的关键材料 ID 列表 */
    unlockedMaterialIds?: string[];
  };
}

/**
 * 实训评估配置
 */
export interface TrainingEvaluationConfig {
  /**
   * 重点评估的能力维度
   * 从10维能力模型中选择，权重总和为1
   */
  focusDimensions: Array<{
    /** 能力维度ID */
    dimensionId: string;
    /** 权重 */
    weight: number;
  }>;
  
  /**
   * 评估触发时机
   */
  triggers: {
    /** 最少互动轮次才触发评估 */
    minInteractionRounds: number;
    /** 检查点任务ID列表 */
    checkpointTasks: string[];
    /** 是否进行最终评估 */
    finalEvaluation: boolean;
  };
  
  /**
   * 及格标准
   */
  passingScore: number;
  
  /**
   * 评估等级划分
   */
  gradeThresholds: {
    excellent: number;  // 优秀
    good: number;       // 良好
    pass: number;       // 及格
  };
}

/**
 * 进场/离场事件
 */
export interface PresenceEvent {
  // 角色ID
  characterId: string;
  
  // 角色名称
  characterName?: string;
  
  // 事件类型
  type: 'enter' | 'exit';
  
  // 触发原因
  reason: string;
  
  // 时间戳
  timestamp: string;
  
  // 进场/离场台词（如果有）
  dialogue?: string;
}

/**
 * 实训道具（展示给学生的资料）- v3.0 支持交互式能力
 */
export interface TrainingProp {
  id: string;

  // 道具名称（兼容 name 和 title）
  name?: string;
  title?: string;

  // 道具类型（v3.0 扩展，支持交互式能力）
  type: 'document' | 'code' | 'image' | 'whiteboard' | 'chart' | 'form';

  // 道具描述
  description?: string;

  // 道具内容（v3.0：可以是文本或 HTML）
  content?: string;

  // ⭐ v3.0：交互式 HTML 内容（OpenMAIC 生成）
  interactiveContent?: {
    type: string;
    html: string;
    css?: string;
    js?: string;
    // ⭐ v3.1：结构化渲染指令（基于 Component Registry）
    command?: {
      component: string;
      params: Record<string, unknown>;
      description?: string;
    };
  };

  // 用途说明
  usage?: string;

  // 是否默认展开
  defaultExpanded?: boolean;

  // 语言（仅代码类型）
  language?: string;
  
  // ⭐ 组件类型标识（用于前端渲染，从 OpenMAIC 白名单选择）
  componentType?: string;
  
  // ⭐ 是否可交互（用于前端判断渲染方式）
  interactive?: boolean;
}

// ============================================
// 动态工具系统（v2.0）
// ============================================

/**
 * 工具能力类型（语义边界）
 */
export type ToolCapability = 
  | 'reference'      // 参考资料：文档、手册、指南、标准卡
  | 'manipulation'   // 操作工具：表单、计算器、记录表
  | 'simulation'     // 仿真环境：系统界面、操作面板、仪表盘
  | 'communication'  // 沟通渠道：电话、邮件、聊天窗口
  | 'analysis';      // 分析工具：图表、白板、对比工具

/**
 * 触发类型
 */
export type ToolTriggerType = 
  | 'auto'       // 自动触发（满足条件时自动展示）
  | 'manual'     // 手动触发（学生点击使用）
  | 'on_event';  // 事件触发（NPC 对话中触发）

/**
 * 工具触发条件
 */
export interface ToolTriggerCondition {
  // 所属任务阶段
  taskPhase: number;
  
  // 触发类型
  triggerType: ToolTriggerType;
  
  // 触发事件描述（用于 LLM 理解何时触发）
  eventDescription?: string;
  
  // 触发延迟（毫秒）
  delay?: number;
  
  // 关键词触发（当对话中出现这些关键词时触发）
  keywords?: string[];
}

/**
 * 工具能力边界（核心概念！）
 * 定义工具"能做什么"和"不能做什么"
 */
export interface ToolCapabilityBoundary {
  // 能做什么
  canDo: string[];
  
  // 不能做什么
  cannotDo: string[];
  
  // 使用前提
  prerequisites?: string[];
}

/**
 * 角色可提出的请求定义
 * 用于约束 NPC 只能提出学生有对应工具能完成的请求
 */
export interface CharacterRequestDefinition {
  id: string;
  
  // 请求描述
  description: string;
  
  // 学生需要的工具 ID
  requiresStudentToolId: string;
  
  // 学生需要的技能（可选）
  requiresStudentSkill?: string;
  
  // 是否有效（学生有对应工具时为 true）
  isValid: boolean;
}

/**
 * 实训工具（v2.0 动态生成）
 * 
 * 设计原则：
 * - 能力边界：定义"能做什么"而非"是什么组件"
 * - 动态生成：内容根据场景上下文动态生成
 * - 智能触发：LLM 决定何时展示工具
 */
export interface TrainingTool {
  id?: string;
  
  // 工具能力类型
  capability: ToolCapability;
  
  // 工具名称
  title: string;
  
  // 工具描述
  description: string;
  
  // 触发条件
  triggerCondition: ToolTriggerCondition;
  
  // 渲染提示（来自 LLM 生成的工具大纲）
  renderHint?: string;
  
  // ⭐ 能力边界（新增！定义工具能做什么/不能做什么）
  capabilityBoundary?: ToolCapabilityBoundary;
  
  // ⭐ 生成的具体内容（HTML 格式，真正可交互）
  content?: {
    type: string;
    html: string;
    css?: string;
    js?: string;
  };
  
  // 工具状态
  status?: 'locked' | 'available' | 'active' | 'used';
  
  // 图标（可选）
  icon?: string;
}

/**
 * 工具大纲（LLM 生成的简化结构）
 */
export interface TrainingToolOutline {
  // 工具能力类型
  capability: ToolCapability;
  
  // 工具名称
  title: string;
  
  // 工具描述
  description: string;
  
  // 触发条件
  triggerCondition: {
    taskPhase: number;
    triggerType: ToolTriggerType;
    eventDescription?: string;
  };
  
  // 渲染提示（LLM 描述如何渲染）
  renderHint: string;
}

/**
 * 场景背景
 */
export interface SceneBackground {
  // 背景名称
  name?: string;
  
  // 背景图片 URL
  imageUrl?: string;
  
  // 图片 OSS Key
  imageOssKey?: string;
  
  // 场景描述（用于生成背景图）
  description: string;
  
  // 图片生成提示词
  imagePrompt?: string;
  
  // 环境氛围
  atmosphere: 'daylight' | 'evening' | 'night' | 'indoor' | 'outdoor';
}

/**
 * 角色能力边界
 * 定义角色"能要求什么"，确保只提出学生有对应工具能完成的请求
 */
export interface CharacterCapabilityBoundary {
  // 知识专长（该角色擅长的领域）
  expertiseAreas?: string[];
  
  // 可用的工具 ID 列表（该角色能操作的工具）
  availableToolIds?: string[];
  
  // 可提出的请求列表（核心！必须学生有对应工具）
  canRequest?: CharacterRequestDefinition[];
  
  // 能给予的帮助
  canProvide?: string[];
}

/**
 * 实训角色
 */
export interface TrainingCharacter {
  id: string;
  
  // 基本信息
  name: string;
  role: CharacterRole;
  
  // ⭐ 角色性别（必须，用于TTS音色匹配）
  gender?: 'male' | 'female';
  
  // ⭐ 角色年龄（用于立绘生成和角色塑造）
  age?: number;
  
  // 角色头衔（用于显示）
  roleName?: string;
  
  // 角色描述
  description?: string;
  
  // 视觉表现
  portrait: CharacterPortrait;
  
  // 性格和背景
  personality: string;
  background: string;
  
  // 外貌描述
  appearance?: string;
  
  // ⭐ 穿着打扮（用于立绘生成）
  clothing?: string;
  
  // 立绘生成提示词
  portraitPrompt?: string;
  
  // 语音设置
  voice: VoiceConfig;
  
  // 知识配置（用于AI角色）
  knowledgeConfig?: {
    systemPrompt?: string;
    temperature?: number;
  };
  
  // ⭐ 角色专属知识（该角色知道什么，用于 NPC 对话约束）
  exclusiveKnowledge?: string[];
  
  // ⭐ 角色未知领域（该角色不知道什么，用于 NPC 对话约束）
  cannotAnswer?: string[];
  
  // ⭐ 角色系统提示词（完整的对话约束，用于 NPC 对话生成）
  systemPrompt?: string;
  
  // 任务描述（该角色的任务）
  taskDescription?: string;
  
  // 态度立场
  stance?: 'friendly' | 'neutral' | 'hostile' | 'cooperative';
  
  // 说话风格
  speakingStyle?: string;
  
  // ⭐ 初始诉求/目标（该角色一开始就想要什么，推动对话的动力）
  initialGoal?: string;
  
  // ⭐ 核心诉求（该角色最在意什么，职场仿真用）
  coreDemand?: string;
  
  // ⭐ 底线（该角色绝不让步的条件）
  bottomLine?: string;
  
  // ⭐ 初始情绪（calm/satisfied/hesitant/demanding/confident/patient）
  initialEmotion?: string;
  
  // ⭐ 人性缺陷（如：固执、胆小、自私、傲慢）
  humanFlaw?: string;
  
  // 触发条件（用于AI自动发言）
  triggers?: string[];
  
  // 动机（什么会触发该角色发言）
  motivation?: string;
  
  // 知识领域（该角色知道什么）
  knows?: string[];
  
  // 未知领域（该角色不知道什么）
  doesNotKnow?: string[];
  
  // ⭐ 能力边界（新增！定义该角色能要求什么）
  capabilityBoundary?: CharacterCapabilityBoundary;
  
  // 在场景中的位置（百分比）
  position: {
    x: number; // 0-100，0=最左，100=最右
    y: number; // 0-100，0=最上，100=最下
  };
  
  // 立绘层级（数值越大越靠前）
  zIndex: number;
  
  // ⭐ 运行时记忆（任务完成后清空）
  memory?: CharacterMemory;
  
  // ⭐ 新增：在场状态（可选，默认在场）
  scenePresence?: CharacterScenePresence;
}

/**
 * 角色运行时记忆
 * 
 * 用于记录角色在当前任务中的对话历史
 * 任务成功或失败后清空，重新开始
 */
export interface CharacterMemory {
  // 对话摘要：学生说了什么关键的话
  dialogueSummary?: string;
  
  // 对学生的印象
  impressionOfStudent?: string;
  
  // 已达成/未达成的共识
  agreements?: string[];
  disagreements?: string[];
  
  // 情绪历史（最近3条）
  emotionHistory?: string[];
}

/**
 * 角色在场状态
 */
export interface CharacterScenePresence {
  // 是否在场
  isInScene: boolean;
  
  // 进场时机（什么条件下进场）
  enterCondition?: ScenePresenceCondition;
  
  // 离场时机（什么条件下离场）
  exitCondition?: ScenePresenceCondition;
  
  // 进场动画（淡入、滑入等）
  enterAnimation?: 'fade_in' | 'slide_left' | 'slide_right' | 'appear';
  
  // 离场动画（淡出、滑出等）
  exitAnimation?: 'fade_out' | 'slide_left' | 'slide_right' | 'disappear';
  
  // 进场时的台词（可选）
  enterDialogue?: string;
  
  // 离场时的台词（可选）
  exitDialogue?: string;
  
  // 进场时间点（任务索引、对话索引等）
  enterAt?: {
    taskIndex?: number;       // 在第几个任务时进场
    dialogueIndex?: number;   // 在第几条对话后进场
    afterEvent?: string;      // 在某个事件后进场
  };
  
  // 离场时间点
  exitAt?: {
    taskIndex?: number;       // 在第几个任务时离场
    dialogueIndex?: number;   // 在第几条对话后离场
    afterEvent?: string;      // 在某个事件后离场
  };
}

/**
 * 进场/离场条件
 */
export interface ScenePresenceCondition {
  // 条件类型
  type: 'task_start'       // 任务开始时
       | 'task_end'         // 任务结束时
       | 'dialogue_count'   // 对话数量达到
       | 'student_action'   // 学生执行某个动作
       | 'story_progress'   // 剧情进度
       | 'manual';          // 手动控制
  
  // 条件参数
  params?: {
    taskIndex?: number;        // 任务索引
    dialogueCount?: number;    // 对话数量
    studentAction?: string;    // 学生动作 ID
    storyStage?: string;       // 剧情阶段
  };
  
  // 条件描述（用于 LLM 理解）
  description?: string;
}

/**
 * 角色类型
 */
export type CharacterRole = 
  | 'evaluator'      // 评审专家
  | 'collaborator'   // 协作者
  | 'stakeholder'    // 需求方
  | 'expert'         // 领域专家
  | 'mentor';        // 导师

/**
 * 角色立绘
 */
export interface CharacterPortrait {
  // 立绘图片 URL（已抠像的透明 PNG）
  imageUrl?: string;
  
  // 图片 OSS Key
  imageOssKey?: string;
  
  // 立绘描述（用于生成）
  description: string;
  
  // ⭐ 白底抠像标记：立绘已从白底抠像，为透明 PNG
  hasWhiteBackground?: boolean;
  
  // 表情变体（可选）
  expressions?: {
    neutral?: string;
    happy?: string;
    thinking?: string;
    concerned?: string;
  };
}

/**
 * 实训开场介绍（内涵核心 v2.0）
 * 
 * 在实训开始时逐步展示，帮助学生回答六个关键问题：
 * 1. 知道自己是谁（学生角色定位）
 * 2. 知道自己在哪（场景设定）
 * 3. 知道跟谁在一起（NPC角色）
 * 4. 知道要解决什么问题（事件来龙去脉）
 * 5. 知道为什么要解决这个问题（任务动机）
 * 6. 知道要锻炼什么能力（学习目标）
 */
export interface ScenarioIntroduction {
  // 是否已播放
  played?: boolean;
  
  // 场景概览图（可选）
  overviewImage?: {
    url: string;
    ossKey?: string;
  };
  
  // 介绍音频（可选）
  audio?: {
    url: string;
    duration: number; // 秒
    ossKey?: string;
  };
  
  // 介绍文本（用于显示和 TTS）- 兼容旧版
  text: string;
  
  // ===== v2.0 结构化内涵 =====

  // 1. 场景设定：事件来龙去脉
  sceneContext: {
    // 时间：什么时候
    time: {
      label: string;        // "周一上午10点"
      description: string;  // "客服中心最忙碌的时段之一"
    };
    
    // 地点：在哪里
    location: {
      label: string;        // "XX电商客户服务中心"
      description: string;  // "一间开放式的客服大厅，有20个工位"
    };
    
    // 事件：发生了什么
    event: {
      trigger: string;      // "电话响了"
      summary: string;      // "一位女士打来投诉电话"
      background: string;   // "她上周在网上买了一件衣服..."
      urgency: 'low' | 'medium' | 'high';  // 紧急程度
    };
    
    // 氛围：什么感觉
    atmosphere: {
      visual: string;       // "忙碌的办公室，键盘声此起彼伏"
      emotional: string;    // "紧张但有序，需要快速响应"
    };
  };
  
  // 2. 学生角色：你是谁
  studentProfile: {
    // 身份
    identity: {
      title: string;        // "电商客服"
      level: string;        // "新入职员工"
      description: string;  // "今天是你第一天独立接电话"
    };
    
    // 职责
    responsibilities: string[];  // ["处理客户投诉", "维护客户满意度", "记录工单"]
    
    // 角色背景故事
    backstory: string;           // "你刚完成3个月的培训..."
    
    // 角色目标
    personalGoals: string[];      // ["今天争取拿到第一个好评", "学习处理各种投诉类型"]
    
    // ⭐ AI 生成的角色外观信息
    gender?: 'male' | 'female';  // 性别
    age?: number;                // 年龄
    appearance?: string;         // 外貌描述
    clothing?: string;           // 穿着描述
  };
  
  // 3. NPC角色：跟谁在一起
  npcProfiles: Array<{
    name: string;                // "张女士"
    role: string;               // "客户"
    firstImpression: string;     // "声音焦急，但语气还算克制"
    emotion: string;            // "焦虑、期待"
    expression?: string;        // "皱眉" "板脸" "冷笑" — 影响立绘表情展示
    demand: string;             // "希望尽快解决问题"
    bottomLine?: string;         // "至少退款，不接受换货"
    personality?: string;       // "急性子，但对事不对人"
    // ⭐ AI 生成的角色外观信息（用于立绘和 TTS 性别一致性）
    gender?: 'male' | 'female'; // ⭐ 必填：确保立绘和 TTS 音色性别一致
    age?: number;               // 年龄（立绘提示词需要）
    appearance?: string;        // 外貌描述（立绘提示词需要）
    clothing?: string;          // 穿着描述（立绘提示词需要）
  }>;
  
  // 4. 任务动机：为什么要解决这个问题
  taskMotivation: {
    // 业务背景
    businessContext: {
      title: string;             // "客户满意度 = 店铺生命线"
      description: string;       // "一个差评会导致搜索排名下降..."
      data?: {                   // 可视化数据
        satisfactionRate: string;    // "98%"
        revenueImpact: string;       // "每降低1%，月营收减少XX万"
      };
    };
    
    // 个人影响
    personalImpact: {
      positive: string[];        // ["获得好评", "提升绩效", "获得客户感谢"]
      negative: string[];        // ["差评记录", "影响转正", "被主管约谈"]
    };
    
    // 长远价值
    longTermValue: string[];     // ["学会处理投诉的底层逻辑", "掌握情绪管理技巧"]
  };
  
  // 5. 学习目标：通过这个任务能学到什么
  learningObjectives: {
    // 核心能力
    coreSkills: Array<{
      skill: string;             // "投诉处理标准化流程"
      level: 'awareness' | 'application' | 'mastery';  // 目标层次
      realWorldApplication: string;  // "任何客户服务岗位都需要"
    }>;
    
    // 评估标准
    successCriteria: {
      quantitative: string[];    // ["3分钟内安抚情绪", "5分钟内给出方案"]
      qualitative: string[];     // ["表达清晰有耐心", "方案合理可行"]
    };
    
    // 知识要点
    knowledgePoints: string[];   // ["倾听-确认-共情-方案-跟进", "公司退换货政策"]
  };
  
  // 6. 任务分解：具体要做什么
  taskBreakdown: Array<{
    phase: number;               // 1, 2, 3, 4
    title: string;               // "了解情况"
    objective: string;           // "倾听客户描述，确认问题细节"
    hints: string[];             // ["注意记录订单号", "询问破损情况"]
  }>;
  
  // 7. 引导配置
  guidance: {
    // 是否显示任务提示
    showTaskHints: boolean;
    // 是否显示知识卡片
    showKnowledgeCards: boolean;
    // 是否显示实时反馈
    showRealtimeFeedback: boolean;
    // 反馈延迟（毫秒）
    feedbackDelay: number;
  };
  
  // ===== 兼容旧版 sections =====
  sections?: {
    background: {
      time: string;
      location: string;
      event: string;
    };
    characters: Array<{
      name: string;
      roleName: string;
      responsibility: string;
    }>;
    studentRole: {
      identity: string;
      responsibilities: string[];
    };
    objectives: {
      primary: string;
      secondary?: string[];
    };
    successConditions: string[];
    availableResources: {
      tools?: string[];
      materials?: string[];
    };
    assessment: {
      knowledge: string[];
      skills: string[];
      professionalism: string[];
    };
  };
}

/**
 * 语音配置
 */
export interface VoiceConfig {
  // TTS 提供商
  provider: 'coze' | 'browser' | 'openai';
  
  // 音色 ID
  voiceId: string;
  
  // 语速（0.5-2.0）
  speed: number;
  
  // 语调（0.5-2.0）
  pitch: number;
}

/**
 * 实训任务（v2.0 内涵增强版）
 * 
 * 每个任务都有完整的内涵：
 * 1. 任务定位：在整个实训中的位置
 * 2. 任务目标：具体要达成什么
 * 3. 任务动机：为什么要做这个
 * 4. 任务引导：怎么做是对的
 * 5. 评估标准：做得好不好怎么判断
 */
export interface TrainingTask {
  id: string;
  
  // 任务描述
  title: string;
  description: string;
  
  // 任务类型
  type: TaskType;
  
  // 任务状态
  status: TaskStatus;
  
  // 任务配置（根据类型不同）
  config: TaskConfig;
  
  // 任务工具（根据任务类型自动分配，v4.0 新增）
  tools?: TrainingTool[];
  
  // 任务要求
  requirements?: string[];
  
  // 完成条件
  completionCriteria: CompletionCriteria;
  
  // 成功条件（用于判断任务是否完成）
  successConditions?: string[];
  
  // 评分维度
  scoringDimensions: ScoringDimension[];
  
  // 是否必须完成
  required: boolean;
  
  // ===== v2.0 任务内涵 =====
  
  // 1. 任务定位（这个任务在整个实训中的位置）
  positioning?: {
    // 第几个任务（从0开始）
    sequence: number;
    
    // 任务类型
    type: 'opening' | 'core' | 'checkpoint' | 'challenge' | 'closing';
    
    // 前置任务
    prerequisiteTaskId?: string;
    
    // 后续任务
    followUpTaskId?: string;
  };
  
  // 2. 任务目标（具体要达成什么）
  objective?: {
    // 立即目标
    immediate: string;          // "确认客户的问题和诉求"
    
    // 中间目标
    intermediate?: string[];     // ["安抚情绪", "收集信息", "确认方案"]
    
    // 最终目标
    ultimate?: string;           // "让客户满意离开，获得好评"
  };
  
  // 3. 任务动机（为什么要做这个）
  motivation?: {
    // 为什么重要
    importance: string;          // "只有准确了解问题，才能给出合适的解决方案"
    
    // 做不好会怎样
    consequences: string[];      // ["客户更焦急", "后续沟通更困难", "可能升级投诉"]
    
    // 做好了会怎样
    benefits: string[];          // ["建立信任", "为后续方案打基础", "客户会更配合"]
  };
  
  // 4. 任务引导（怎么做是对的）
  guidance?: {
    // 正确的做法
    correctApproach: string[];   // ["先倾听，不要打断", "用开放式问题引导"]
    
    // 常见错误
    commonMistakes: string[];    // ["急于给方案", "质疑客户", "推卸责任"]
    
    // 知识卡片（可查看的参考资料）
    knowledgeCards: Array<{
      title: string;             // "投诉处理第一原则：先处理情绪，再处理问题"
      content: string;           // "客户投诉时往往带有负面情绪..."
    }>;
    
    // 引导时机
    guidanceTriggers: {
      silenceTooLong: boolean;   // 沉默太久时提示
      deviationDetected: boolean; // 偏离主题时提示
      mistakeDetected: boolean;  // 检测到错误时提示
    };
  };
  
  // 5. 评估标准（做得好不好怎么判断）
  evaluation?: {
    // 定量标准
    quantitative: Array<{
      metric: string;            // "响应时间"
      target: string;            // "<30秒"
      weight: number;            // 权重
    }>;
    
    // 定性标准
    qualitative: Array<{
      dimension: string;         // "情绪管理"
      indicators: string[];      // ["是否保持冷静", "是否展现同理心"]
      weight: number;
    }>;
    
    // 成功标志
    successIndicators: string[]; // ["客户情绪缓和", "获得关键信息", "开始配合"]
    
    // 失败标志
    failureIndicators: string[]; // ["客户情绪升级", "陷入争执", "无法给出方案"]
  };
  
  // 6. 角色交互（这个任务中NPC的行为）
  npcBehavior?: {
    // NPC初始状态
    initialEmotion: string;     // "焦急"
    
    // NPC目标
    npcGoal: string;             // "让客服尽快解决问题"
    
    // 期望的学生行为
    expectedStudentBehavior: string;  // "先倾听确认，再给出方案"
  };
  
  // ===== 原有字段（保持兼容）=====
  
  /**
   * 该任务重点评估的能力指标
   * 从10维能力模型中选择
   */
  assessesCapabilities?: Array<{
    /** 能力维度ID */
    dimensionId: string;
    /** 具体指标ID */
    indicatorId: string;
    /** 权重（该指标在任务中的权重，总和为1） */
    weight: number;
  }>;
  
  /**
   * 任务达成条件（用于量化评估）
   */
  completionCriteriaDetailed?: Array<{
    /** 条件类型 */
    type: 'interaction' | 'output' | 'quality' | 'time';
    /** 条件描述 */
    description: string;
    /** 评分规则 */
    scoringRules: Array<{
      /** 条件描述 */
      condition: string;
      /** 满足条件获得的分数 */
      score: number;
      /** 评估方式 */
      assessmentMethod: 'auto' | 'ai' | 'manual';
      /** AI检测提示词 */
      detectionPrompt?: string;
    }>;
  }>;
}

/**
 * 任务类型
 */
export type TaskType =
  | 'choice'        // 选择题
  | 'input'         // 文本输入
  | 'operation'     // 操作任务
  | 'analysis'      // 分析任务
  | 'design'        // 设计任务
  | 'discussion';   // 讨论任务

/**
 * 工具组件类型（从 task-tool-mapping 导出）
 * @deprecated 请直接从 @/lib/training/task-tool-mapping 导入
 */
export type { ToolComponent, ToolComponentType } from './task-tool-mapping';

/**
 * 任务状态
 */
export type TaskStatus = 
  | 'locked'      // 未解锁
  | 'available'   // 可进行
  | 'in_progress' // 进行中
  | 'completed'   // 已完成
  | 'failed';     // 失败

/**
 * 任务配置（联合类型）
 */
export type TaskConfig = 
  | ChoiceTaskConfig
  | InputTaskConfig
  | OperationTaskConfig
  | AnalysisTaskConfig
  | DesignTaskConfig
  | DiscussionTaskConfig;

/**
 * 选择题配置
 */
export interface ChoiceTaskConfig {
  type: 'choice';
  
  // 问题描述
  question: string;
  
  // 选项列表
  options: ChoiceOption[];
  
  // 是否允许多选
  multiSelect: boolean;
}

/**
 * 选项
 */
export interface ChoiceOption {
  id: string;
  text: string;
  
  // 选择后的反馈
  feedback?: string;
  
  // 是否正确（用于评分）
  isCorrect?: boolean;
}

/**
 * 输入任务配置
 */
export interface InputTaskConfig {
  type: 'input';
  
  // 问题描述
  question: string;
  
  // 输入提示
  placeholder: string;
  
  // 最小字数
  minLength: number;
  
  // 最大字数
  maxLength: number;
}

/**
 * 操作任务配置
 */
export interface OperationTaskConfig {
  type: 'operation';
  
  // 操作说明
  instructions: string;
  
  // 操作目标（如代码编辑器、设计面板等）
  target: string;
  
  // 预期结果
  expectedResult?: string;
}

/**
 * 分析任务配置
 */
export interface AnalysisTaskConfig {
  type: 'analysis';
  
  // 分析材料
  material: {
    type: 'document' | 'code' | 'image' | 'video';
    url?: string;
    content?: string;
  };
  
  // 分析要求
  requirements: string[];
}

/**
 * 设计任务配置
 */
export interface DesignTaskConfig {
  type: 'design';
  
  // 设计要求
  requirements: string[];
  
  // 设计约束
  constraints: string[];
  
  // 参考资料
  references?: string[];
}

/**
 * 讨论任务配置
 */
export interface DiscussionTaskConfig {
  type: 'discussion';
  
  // 讨论主题
  topic: string;
  
  // 讨论要点
  keyPoints: string[];
  
  // 最少发言次数
  minContributions: number;
}

/**
 * 完成条件
 */
export interface CompletionCriteria {
  // 条件类型
  type: 'submission' | 'score' | 'consensus' | 'time';
  
  // 条件值
  value: number | string | boolean;
}

/**
 * 评分维度
 */
export interface ScoringDimension {
  name: string;
  description: string;
  maxScore: number;
  weight: number;
}

// ============================================
// 对话系统
// ============================================

/**
 * 对话消息
 */
export interface DialogueMessage {
  id: string;
  
  // 发言者
  speakerId: string; // 角色 ID 或 'student'
  speakerName: string;
  
  // 消息内容
  content: string;
  
  // 语音 URL（可选）
  audioUrl?: string;
  
  // 时间戳
  timestamp: string;
  
  // 消息类型
  type: 'dialogue' | 'system' | 'action' | 'mentor_feedback' | 'evaluator_feedback' | 'narration';
  
  // 关联的任务 ID（可选）
  taskId?: string;
  
  // 表情（可选）
  expression?: string;
  
  /**
   * 对话隐私级别（v4.0 新增）
   * - public: 公开讨论，所有在场者可见
   * - private: 仅学生可见（NPC 不可见）
   * - whisper: 耳语，仅目标 NPC 可见
   */
  privacy?: 'public' | 'private' | 'whisper';
  
  /**
   * 私密目标（当 privacy 为 whisper 时使用）
   */
  targetId?: string;
  targetName?: string;
  
  // 元数据（可选，用于标记重要消息等）
  metadata?: {
    isImportant?: boolean;
    type?: string;
    action?: string;
    data?: Record<string, any>;
    [key: string]: any;
  };
}

/**
 * 对话状态
 */
export interface DialogueState {
  // 当前发言的角色 ID
  currentSpeakerId: string | null;
  
  // 是否正在播放
  isPlaying: boolean;
  
  // 是否正在生成回复
  isGenerating: boolean;
  
  // 等待学生输入
  waitingForInput: boolean;
  
  // 输入类型
  inputType: 'choice' | 'text' | 'none';
  
  // 输入选项（如果是选择题）
  choices?: ChoiceOption[];
}

// ============================================
// 场景状态
// ============================================

/**
 * 场景状态
 */
export type ScenarioStatus =
  | 'initializing'   // 初始化中
  | 'ready'          // 准备就绪
  | 'in_progress'    // 进行中
  | 'paused'         // 已暂停
  | 'completed'      // 已完成
  | 'failed';        // 失败

/**
 * 实训会话（学生参与实训的记录）
 */
export interface TrainingSession {
  id: string;
  
  // 关联的场景
  scenarioId: string;
  
  // 学生 ID
  studentId: string;
  
  // 会话状态
  status: ScenarioStatus;
  
  // 当前任务索引
  currentTaskIndex: number;
  
  // 对话历史
  dialogues: DialogueMessage[];
  
  // 学生回答记录
  answers: StudentAnswer[];
  
  // 总分
  totalScore: number;
  
  // 各维度得分
  dimensionScores: Record<string, number>;
  
  // 时间记录
  startedAt: string;
  completedAt?: string;
  
  // AI 评估报告
  evaluationReport?: EvaluationReport;
}

/**
 * 学生回答
 */
export interface StudentAnswer {
  taskId: string;
  
  // 回答内容
  answer: string | string[] | Record<string, unknown>;
  
  // 提交时间
  submittedAt: string;
  
  // 得分
  score?: number;
  
  // 反馈
  feedback?: string;
}

/**
 * 评估报告
 */
export interface EvaluationReport {
  // 总分
  totalScore: number;
  
  // 各维度得分
  dimensionScores: Record<string, number>;
  
  // 优势
  strengths: string[];
  
  // 待改进
  improvements: string[];
  
  // 建议
  suggestions: string[];
  
  // 生成时间
  generatedAt: string;
}

// ============================================
// API 请求/响应类型
// ============================================

/**
 * 创建实训场景请求
 */
export interface CreateScenarioRequest {
  // 主题
  topic: string;
  
  // 场景描述
  description: string;
  
  // 角色数量
  characterCount: number;
  
  // 任务数量
  taskCount: number;
  
  // 难度
  difficulty: 'easy' | 'medium' | 'hard';
}

/**
 * 获取实训场景响应
 */
export interface GetScenarioResponse {
  scenario: TrainingScenario;
  session?: TrainingSession;
}

/**
 * 提交选择请求
 */
export interface SubmitChoiceRequest {
  sessionId: string;
  taskId: string;
  choiceIds: string[];
}

/**
 * 提交输入请求
 */
export interface SubmitInputRequest {
  sessionId: string;
  taskId: string;
  input: string;
}

/**
 * 学生发言请求
 */
export interface StudentSpeakRequest {
  sessionId: string;
  message: string;
}

/**
 * AI 角色响应
 */
export interface CharacterResponse {
  // 发言的角色
  characterId: string;
  
  // 回复内容
  content: string;
  
  // 语音 URL
  audioUrl?: string;
  
  // 表情
  expression?: string;
  
  // 是否触发新任务
  triggerTask?: string;
}

// ============================================
// 基本事实清单（世界书）- 文档第3节定义
// ============================================

/**
 * 基本事实清单（World Book / 世界书）
 * 
 * 核心作用：作为所有角色（用户+所有智能体）互动的唯一基准
 * 
 * 5个必含模块：
 * 1. sceneBase - 场景基础事实
 * 2. roleFacts - 角色专属事实
 * 3. interactionBoundary - 互动边界事实
 * 4. coreInfo - 核心信息事实
 * 5. extendRules - 延展规则事实
 */
export interface FactList {
  /**
   * 场景基础事实
   * 所有角色共享，不可修改，是场景的"底层设定"
   */
  sceneBase: SceneBaseFacts;
  
  /**
   * 角色专属事实
   * 每个角色的身份、背景、立场、核心诉求、已知/未知信息
   */
  roleFacts: RoleFacts[];
  
  /**
   * 互动边界事实
   * 禁止讨论的内容、不可突破的行为底线
   */
  interactionBoundary: InteractionBoundary;
  
  /**
   * 核心信息事实
   * 场景相关的关键数据、证据、规则细节
   */
  coreInfo: CoreInfo;
  
  /**
   * 延展规则事实
   * 允许延展的范围、依据、校验标准
   */
  extendRules: ExtendRules;
}

/**
 * 场景基础事实
 */
export interface SceneBaseFacts {
  /** 场景背景描述 */
  background: string;
  
  /** 场景时间 */
  time: string;
  
  /** 场景地点 */
  location: string;
  
  /** 场景目的 */
  purpose: string;
  
  /** 场景类型 */
  sceneType?: string;
  
  /** 核心事件起因 */
  coreEvent?: string;
  
  /** interactive_html 场景适配说明 */
  interactiveSceneDesc?: string;
}

/**
 * 角色专属事实
 */
export interface RoleFacts {
  /** 角色ID */
  characterId: string;
  
  /** 角色名称 */
  characterName: string;
  
  /** 角色身份 */
  roleName: string;
  
  /** 立场（R代码） */
  position: string;
  
  /** 核心诉求 */
  coreDemand: string;
  
  /** 已知信息列表 */
  knownInfo: string[];
  
  /** 未知信息列表 */
  unknownInfo: string[];
  
  /** 自身利益诉求 */
  selfInterest?: string;
  
  /** 对手弱点（对抗场景） */
  opponentWeakness?: string[];
  
  /** interactive_html 操作权限 */
  interactivePermission?: string;
}

/**
 * 互动边界事实
 */
export interface InteractionBoundary {
  /** 禁止讨论的内容 */
  forbiddenContent: string[];
  
  /** 不可突破的行为底线 */
  bottomLines: string[];
  
  /** 场景内的核心互动规则（非判定规则） */
  interactionRules: string[];
  
  /** 延展边界描述 */
  extendBoundary: string;
  
  /** interactive_html 交互边界 */
  interactiveBoundary?: string;
}

/**
 * 核心信息事实
 */
export interface CoreInfo {
  /** 专业知识要点 */
  professionalKnowledge: string[];
  
  /** 关键数据/证据 */
  keyData: Record<string, string | number>;
  
  /** 专业参数（供 interactive_html 调用） */
  professionalParams?: Record<string, number>;
  
  /** 规则细节 */
  ruleDetails?: string[];
}

/**
 * 延展规则事实
 */
export interface ExtendRules {
  /** 允许延展的范围 */
  extendRange: string;
  
  /** 延展的专业依据 */
  extendBasis: string;
  
  /** 延展校验标准 */
  checkStandard: string;
  
  /** 禁止的延展类型 */
  forbiddenExtensions?: string[];
}

// ============================================
// R/G/C 元维度关联（文档第3节）
// ============================================

/**
 * R/G/C 元维度配置
 */
export interface RGCConfig {
  /** 立场关系 */
  rCode: string;
  
  /** 核心目标（最多2个） */
  gCodes: string[];
  
  /** 规则约束 */
  cCode: string;
  
  /** 专业标签 */
  majorTag?: string;
  
  /** 布鲁姆认知层次 */
  cognitiveLevel?: string;
}

// ============================================
// 专业标签
// ============================================

/**
 * 专业标签
 */
export const MAJOR_TAGS = ['医学', '商科', '法学', '工科', '教育学', '通用'] as const;
export type MajorTag = typeof MAJOR_TAGS[number];

/**
 * 专业标签关键词映射
 */
export const MAJOR_TAG_KEYWORDS: Record<MajorTag, string[]> = {
  '医学': ['医生', '护士', '医院', '患者', '治疗', '诊断', '手术', '护理', '医学'],
  '商科': ['商务', '谈判', '竞标', '销售', '客户', '合同', '报价', '商业'],
  '法学': ['律师', '法官', '诉讼', '法律', '判决', '证据', '辩护', '法规'],
  '工科': ['工程师', '施工', '设计', '技术', '设备', '制造', '工艺', '工程'],
  '教育学': ['教师', '教学', '学生', '课程', '课件', '培训', '授课', '教育'],
  '通用': [],
};

/**
 * 根据关键词推断专业标签
 */
export function inferMajorTag(keywords: string[]): MajorTag {
  for (const [tag, kws] of Object.entries(MAJOR_TAG_KEYWORDS)) {
    if (kws.some(kw => keywords.includes(kw))) {
      return tag as MajorTag;
    }
  }
  return '通用';
}

// ============================================
// 角色关系和 RGC 三元组类型
// ============================================

/**
 * 角色立场类型
 */
export type CharacterStance = 'proposer' | 'evaluator' | 'coordinator' | 'participant';

/**
 * 可提请求类型
 */
export interface CharacterRequest {
  type: 'submit' | 'review' | 'evaluate' | 'discuss' | 'explain';
  description: string;
  targetCharacter: string;
}

/**
 * 角色关系（用于 NPC 提示词构建）
 * 
 * 定义角色之间的关系，决定 NPC 的对话策略
 */
export interface CharacterRelation {
  /** 角色 ID */
  characterId: string;
  
  /** 角色名称 */
  characterName: string;
  
  /** 立场关系 */
  stance: CharacterStance;
  
  /** 公开事实（所有在场者可见） */
  publicFacts: string[];
  
  /** 私密事实（仅该角色可见） */
  privateFacts: string[];
  
  /** 可向学生提起的请求 */
  availableRequests: CharacterRequest[];
  
  /** 立场描述（可选） */
  stanceDescription?: string;
  
  /** 利益诉求（可选） */
  interest?: string;
}

/**
 * RGC 三元组（立场-目标-约束）
 * 
 * 用于传递给 prompt-builder 的精简格式
 */
export interface RGCTriple {
  /** 立场关系代码 */
  rCode: string;
  
  /** 核心目标代码列表 */
  gCodes: string[];
  
  /** 规则约束代码 */
  cCode: string;
}
