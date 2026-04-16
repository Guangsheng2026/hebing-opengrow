/**
 * 工具能力定义
 * 
 * 核心设计思想：
 * - 定义"能力边界"而非"组件枚举"
 * - LLM 根据场景需求动态选择能力类型
 * - 工具内容动态生成，符合场景上下文
 */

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
 * 工具能力描述（用于提示词）
 */
export const TOOL_CAPABILITY_DESCRIPTIONS: Record<ToolCapability, {
  name: string;
  description: string;
  useCases: string[];
  examples: string[];
}> = {
  reference: {
    name: '参考资料',
    description: '为学生提供决策参考的文档、手册、指南',
    useCases: [
      '需要查阅标准、规范、流程',
      '需要参考评估标准',
      '需要查看操作手册',
    ],
    examples: [
      '分诊评估标准卡',
      '产品操作手册',
      '合同条款参考',
      '服务规范指南',
    ],
  },
  
  manipulation: {
    name: '操作工具',
    description: '让学生输入、计算、记录的工具',
    useCases: [
      '需要记录信息',
      '需要进行计算',
      '需要填写表单',
    ],
    examples: [
      '分诊记录表',
      '费用计算器',
      '客户信息表',
      '反馈收集表',
    ],
  },
  
  simulation: {
    name: '仿真环境',
    description: '模拟真实工作环境的系统界面',
    useCases: [
      '需要在系统中查询信息',
      '需要在系统中操作',
      '需要模拟真实工作流程',
    ],
    examples: [
      '医院信息系统',
      'CRM 客户管理系统',
      '银行柜台系统',
      '电商后台管理',
    ],
  },
  
  communication: {
    name: '沟通渠道',
    description: '与 NPC 进行异步沟通的渠道',
    useCases: [
      '需要接听电话',
      '需要发送邮件',
      '需要使用聊天工具',
    ],
    examples: [
      '急救电话',
      '客服热线',
      '工作邮箱',
      '企业微信',
    ],
  },
  
  analysis: {
    name: '分析工具',
    description: '数据可视化、思路整理的工具',
    useCases: [
      '需要对比分析',
      '需要绘制图表',
      '需要整理思路',
    ],
    examples: [
      '对比分析表',
      '数据图表',
      '思维导图',
      '流程白板',
    ],
  },
};

/**
 * 工具渲染类型
 */
export type ToolRenderType =
  // reference 类型
  | 'reference_card'     // 参考卡（分块展示）
  | 'document'           // 文档（Markdown）
  
  // manipulation 类型
  | 'form'               // 表单
  | 'calculator'         // 计算器
  | 'record_table'       // 记录表
  
  // simulation 类型
  | 'interactive_html'   // 交互式 HTML（iframe）
  | 'system_interface'   // 系统界面（预设组件）
  
  // communication 类型
  | 'phone_interface'    // 电话界面
  | 'email_client'       // 邮件客户端
  | 'chat_window'        // 聊天窗口
  
  // analysis 类型
  | 'chart'              // 图表
  | 'whiteboard'         // 白板
  | 'comparison_table';  // 对比表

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
 * 工具渲染配置（联合类型）
 */
export type ToolRenderConfig = 
  | ReferenceCardConfig
  | DocumentConfig
  | FormConfig
  | CalculatorConfig
  | RecordTableConfig
  | InteractiveHtmlConfig
  | SystemInterfaceConfig
  | PhoneInterfaceConfig
  | EmailClientConfig
  | ChatWindowConfig
  | ChartConfig
  | WhiteboardConfig
  | ComparisonTableConfig;

/**
 * 参考卡配置
 */
export interface ReferenceCardConfig {
  type: 'reference_card';
  // 分块内容
  sections: Array<{
    title: string;
    content: string;
    color?: 'red' | 'yellow' | 'green' | 'blue' | 'default';
  }>;
}

/**
 * 文档配置
 */
export interface DocumentConfig {
  type: 'document';
  // Markdown 内容
  content: string;
}

/**
 * 表单配置
 */
export interface FormConfig {
  type: 'form';
  // 表单字段
  fields: Array<{
    id: string;
    label: string;
    type: 'text' | 'textarea' | 'select' | 'number' | 'date';
    required?: boolean;
    options?: string[]; // for select type
    placeholder?: string;
  }>;
  // 提交按钮文字
  submitText?: string;
}

/**
 * 计算器配置
 */
export interface CalculatorConfig {
  type: 'calculator';
  // 预设公式
  formula?: string;
  // 输入字段
  inputs: Array<{
    id: string;
    label: string;
    unit?: string;
    defaultValue?: number;
  }>;
  // 输出字段
  outputs: Array<{
    id: string;
    label: string;
    unit?: string;
  }>;
}

/**
 * 记录表配置
 */
export interface RecordTableConfig {
  type: 'record_table';
  // 表头
  columns: Array<{
    id: string;
    label: string;
    type: 'text' | 'number' | 'select';
    options?: string[];
  }>;
  // 预设行数
  rowCount?: number;
  // 可添加行
  canAddRow?: boolean;
}

/**
 * 交互式 HTML 配置
 */
export interface InteractiveHtmlConfig {
  type: 'interactive_html';
  // 生成提示词
  prompt: string;
  // 生成的 HTML 内容
  generatedHtml?: string;
}

/**
 * 系统界面配置（预设组件）
 */
export interface SystemInterfaceConfig {
  type: 'system_interface';
  // 界面类型
  interfaceType: 'crm' | 'hospital' | 'bank' | 'ecommerce' | 'custom';
  // 功能模块
  features: string[];
  // 预设数据
  presetData?: Record<string, any>;
}

/**
 * 电话界面配置
 */
export interface PhoneInterfaceConfig {
  type: 'phone_interface';
  // 来电者
  caller: string;
  // 来电者身份
  callerRole?: string;
  // 预设消息（可选，NPC 会动态生成）
  presetMessages?: string[];
  // 通话目的
  purpose?: string;
}

/**
 * 邮件客户端配置
 */
export interface EmailClientConfig {
  type: 'email_client';
  // 收件箱邮件
  inbox?: Array<{
    from: string;
    subject: string;
    preview: string;
    content?: string;
  }>;
  // 是否可发送
  canSend?: boolean;
  // 预设收件人
  presetRecipient?: string;
}

/**
 * 聊天窗口配置
 */
export interface ChatWindowConfig {
  type: 'chat_window';
  // 聊天对象
  contact: string;
  // 聊天对象身份
  contactRole?: string;
  // 预设消息
  presetMessages?: Array<{
    sender: 'contact' | 'student';
    content: string;
  }>;
}

/**
 * 图表配置
 */
export interface ChartConfig {
  type: 'chart';
  // 图表类型
  chartType: 'bar' | 'line' | 'pie' | 'radar' | 'scatter';
  // 数据
  data: {
    labels: string[];
    series: Array<{
      name: string;
      values: number[];
    }>;
  };
  // 标题
  title?: string;
}

/**
 * 白板配置
 */
export interface WhiteboardConfig {
  type: 'whiteboard';
  // 初始内容
  initialContent?: string;
  // 工具
  tools?: Array<'pen' | 'text' | 'shape' | 'eraser'>;
  // 是否可编辑
  editable?: boolean;
}

/**
 * 对比表配置
 */
export interface ComparisonTableConfig {
  type: 'comparison_table';
  // 对比项
  items: string[];
  // 对比维度
  dimensions: string[];
  // 数据
  data?: Record<string, string[]>;
}

/**
 * 获取能力类型的描述（用于提示词）
 */
export function getCapabilityPrompt(): string {
  const capabilities = Object.entries(TOOL_CAPABILITY_DESCRIPTIONS)
    .map(([key, value]) => {
      return `### ${key}（${value.name}）
${value.description}
- 用途：${value.useCases.join('、')}
- 示例：${value.examples.join('、')}`;
    })
    .join('\n\n');
  
  return `## 可用工具能力

根据场景需求，为学生设计合适的工具。每种能力有不同的用途：

${capabilities}`;
}
