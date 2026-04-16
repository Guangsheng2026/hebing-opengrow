/**
 * 道具组件库 - 集成OpenMAIC能力
 * 
 * 道具类型：
 * 1. 静态道具：文档、图片、代码（纯展示）
 * 2. 交互道具：表单、计算器、工具（可操作）
 * 3. 仿真道具：轻量级应用模拟（OpenMAIC组件）
 * 
 * OpenMAIC组件能力：
 * - 白板（wb_*）：绘图、文本、图表、公式、表格
 * - 代码编辑器：语法高亮、运行预览
 * - 表单生成：动态表单、数据验证
 * - 数据可视化：图表、仪表盘
 */

import type { TrainingProp } from '../types';

/**
 * 道具组件类型
 */
export type PropComponentType =
  // 静态展示
  | 'document'           // 文档（Markdown/富文本）
  | 'image'              // 图片
  | 'video'              // 视频
  | 'code'               // 代码展示
  
  // 交互工具
  | 'form'               // 表单
  | 'calculator'         // 计算器
  | 'spreadsheet'        // 电子表格
  | 'timer'              // 计时器
  
  // 仿真应用（OpenMAIC组件）
  | 'whiteboard'         // 白板
  | 'code_editor'        // 代码编辑器（可运行）
  | 'chart'              // 图表
  | 'mockup'             // UI原型/仿真界面
  | 'simulator';         // 业务流程仿真

/**
 * 道具组件模板
 */
export interface PropComponentTemplate {
  // 组件ID
  id: string;
  
  // 组件名称
  name: string;
  
  // 组件类型
  type: PropComponentType;
  
  // 描述
  description: string;
  
  // 是否需要AI生成内容
  requiresAIContent: boolean;
  
  // 内容生成提示模板
  contentPromptTemplate?: string;
  
  // OpenMAIC组件配置
  openmaicConfig?: {
    // 对应的OpenMAIC action类型
    actionType: string;
    // 默认参数
    defaultParams: Record<string, any>;
  };
  
  // 触发时机
  triggerOptions: {
    // 可选的触发阶段
    phases: number[];
    // 可选的触发事件
    events: ('on_start' | 'after_dialogue' | 'on_task_start' | 'manual')[];
  };
  
  // 交互配置
  interactionConfig?: {
    // 是否可编辑
    editable: boolean;
    // 是否可提交
    submittable: boolean;
    // 评分配置
    scoring?: {
      enabled: boolean;
      criteria: string[];
    };
  };
}

/**
 * 预定义道具组件库
 */
export const PROP_COMPONENT_LIBRARY: Record<string, PropComponentTemplate> = {
  // ==================== 静态展示类 ====================
  
  'doc-complaint-ticket': {
    id: 'doc-complaint-ticket',
    name: '投诉工单',
    type: 'document',
    description: '客户投诉工单，包含客户信息、投诉内容、处理历史等',
    requiresAIContent: true,
    contentPromptTemplate: `
请生成一份投诉工单，包含以下信息：
- 工单编号：自动生成
- 客户姓名：{customer_name}
- 投诉时间：当前时间
- 投诉内容：{complaint_content}
- 客户诉求：{customer_demands}
- 历史沟通记录：{communication_history}
- 当前状态：待处理

格式：Markdown文档
    `,
    triggerOptions: {
      phases: [0],
      events: ['on_task_start'],
    },
  },
  
  'doc-customer-profile': {
    id: 'doc-customer-profile',
    name: '客户档案',
    type: 'document',
    description: '客户基本信息和历史记录',
    requiresAIContent: true,
    contentPromptTemplate: `
请生成客户档案，包含：
- 客户基本信息
- 历史消费记录
- 会员等级
- 历史投诉记录
- 客户标签

客户角色：{customer_role}
    `,
    triggerOptions: {
      phases: [0],
      events: ['on_task_start'],
    },
  },
  
  'doc-contract': {
    id: 'doc-contract',
    name: '合同文档',
    type: 'document',
    description: '商务合同或协议文档',
    requiresAIContent: true,
    contentPromptTemplate: `
请生成合同文档，包含：
- 合同双方信息
- 条款内容
- 价格/费用
- 交付时间
- 违约责任

合同类型：{contract_type}
    `,
    triggerOptions: {
      phases: [1, 2],
      events: ['on_task_start', 'manual'],
    },
  },
  
  'doc-product-info': {
    id: 'doc-product-info',
    name: '产品资料',
    type: 'document',
    description: '产品说明书、规格参数等',
    requiresAIContent: true,
    contentPromptTemplate: `
请生成产品资料，包含：
- 产品名称和型号
- 产品描述
- 主要功能
- 规格参数
- 使用说明

产品类型：{product_type}
    `,
    triggerOptions: {
      phases: [0],
      events: ['on_task_start'],
    },
  },
  
  // ==================== 交互工具类 ====================
  
  'tool-form-feedback': {
    id: 'tool-form-feedback',
    name: '反馈表单',
    type: 'form',
    description: '客户满意度反馈表单',
    requiresAIContent: false,
    interactionConfig: {
      editable: true,
      submittable: true,
      scoring: {
        enabled: true,
        criteria: ['表单完整性', '内容准确性'],
      },
    },
    triggerOptions: {
      phases: [2, 3],
      events: ['manual'],
    },
  },
  
  'tool-calculator': {
    id: 'tool-calculator',
    name: '计算器',
    type: 'calculator',
    description: '通用计算工具',
    requiresAIContent: false,
    triggerOptions: {
      phases: [0, 1, 2, 3],
      events: ['manual'],
    },
  },
  
  'tool-spreadsheet': {
    id: 'tool-spreadsheet',
    name: '数据表格',
    type: 'spreadsheet',
    description: '用于数据整理和分析的表格工具',
    requiresAIContent: true,
    contentPromptTemplate: `
请生成数据表格，包含：
- 表头定义
- 示例数据行
- 计算公式（如需要）

表格用途：{spreadsheet_purpose}
    `,
    interactionConfig: {
      editable: true,
      submittable: true,
    },
    triggerOptions: {
      phases: [1, 2],
      events: ['on_task_start', 'manual'],
    },
  },
  
  // ==================== OpenMAIC仿真类 ====================
  
  'om-whiteboard': {
    id: 'om-whiteboard',
    name: '协作白板',
    type: 'whiteboard',
    description: '交互式白板，支持绘图、文本、图表',
    requiresAIContent: false,
    openmaicConfig: {
      actionType: 'wb_open',
      defaultParams: {
        width: 800,
        height: 600,
        tools: ['pen', 'text', 'shape', 'eraser'],
      },
    },
    interactionConfig: {
      editable: true,
      submittable: true,
      scoring: {
        enabled: true,
        criteria: ['内容相关性', '结构清晰度', '创新性'],
      },
    },
    triggerOptions: {
      phases: [1, 2],
      events: ['manual'],
    },
  },
  
  'om-code-editor': {
    id: 'om-code-editor',
    name: '代码编辑器',
    type: 'code_editor',
    description: '支持语法高亮和运行的代码编辑器',
    requiresAIContent: true,
    contentPromptTemplate: `
请生成代码模板，包含：
- 代码注释说明
- 主要逻辑框架
- 示例输入输出

编程语言：{programming_language}
代码用途：{code_purpose}
    `,
    openmaicConfig: {
      actionType: 'code_run',
      defaultParams: {
        language: 'javascript',
        theme: 'vs-dark',
      },
    },
    interactionConfig: {
      editable: true,
      submittable: true,
      scoring: {
        enabled: true,
        criteria: ['代码正确性', '代码风格', '效率'],
      },
    },
    triggerOptions: {
      phases: [1, 2],
      events: ['on_task_start', 'manual'],
    },
  },
  
  'om-chart': {
    id: 'om-chart',
    name: '数据图表',
    type: 'chart',
    description: '数据可视化图表',
    requiresAIContent: true,
    contentPromptTemplate: `
请生成图表数据，包含：
- 图表类型（柱状图/折线图/饼图等）
- 数据点
- 标签和标题
- 颜色配置

图表用途：{chart_purpose}
数据特点：{data_characteristics}
    `,
    openmaicConfig: {
      actionType: 'wb_draw_chart',
      defaultParams: {
        chartType: 'bar',
        width: 600,
        height: 400,
      },
    },
    triggerOptions: {
      phases: [1, 2],
      events: ['manual'],
    },
  },
  
  'om-crm-interface': {
    id: 'om-crm-interface',
    name: 'CRM系统界面',
    type: 'mockup',
    description: '客户关系管理系统的仿真界面',
    requiresAIContent: false,
    openmaicConfig: {
      actionType: 'simulate_interface',
      defaultParams: {
        interfaceType: 'crm',
        features: ['customer_list', 'ticket_view', 'notes', 'actions'],
      },
    },
    interactionConfig: {
      editable: false,
      submittable: true,
      scoring: {
        enabled: true,
        criteria: ['操作正确性', '流程规范性'],
      },
    },
    triggerOptions: {
      phases: [0, 1, 2],
      events: ['on_task_start'],
    },
  },
  
  'om-email-client': {
    id: 'om-email-client',
    name: '邮件客户端',
    type: 'mockup',
    description: '邮件系统的仿真界面',
    requiresAIContent: false,
    openmaicConfig: {
      actionType: 'simulate_interface',
      defaultParams: {
        interfaceType: 'email',
        features: ['inbox', 'compose', 'reply', 'forward'],
      },
    },
    interactionConfig: {
      editable: true,
      submittable: true,
      scoring: {
        enabled: true,
        criteria: ['邮件格式', '内容得体性', '回复及时性'],
      },
    },
    triggerOptions: {
      phases: [1, 2],
      events: ['manual'],
    },
  },
  
  'om-workflow-simulator': {
    id: 'om-workflow-simulator',
    name: '业务流程仿真',
    type: 'simulator',
    description: '业务流程的交互式仿真',
    requiresAIContent: true,
    contentPromptTemplate: `
请定义业务流程，包含：
- 流程步骤
- 每步的操作说明
- 决策点
- 预期结果

流程类型：{workflow_type}
    `,
    openmaicConfig: {
      actionType: 'simulate_workflow',
      defaultParams: {
        mode: 'guided',
        showHints: true,
      },
    },
    interactionConfig: {
      editable: false,
      submittable: true,
      scoring: {
        enabled: true,
        criteria: ['流程正确性', '决策合理性', '效率'],
      },
    },
    triggerOptions: {
      phases: [1, 2, 3],
      events: ['on_task_start'],
    },
  },
};

/**
 * 根据任务类型推荐道具
 */
export function recommendPropsForTask(
  taskType: string,
  taskDescription: string
): PropComponentTemplate[] {
  const recommendations: PropComponentTemplate[] = [];
  
  // 根据任务关键词匹配
  const lower = taskDescription.toLowerCase();
  
  if (lower.includes('投诉') || lower.includes('工单')) {
    recommendations.push(PROP_COMPONENT_LIBRARY['doc-complaint-ticket']);
    recommendations.push(PROP_COMPONENT_LIBRARY['doc-customer-profile']);
    recommendations.push(PROP_COMPONENT_LIBRARY['om-crm-interface']);
  }
  
  if (lower.includes('合同') || lower.includes('谈判')) {
    recommendations.push(PROP_COMPONENT_LIBRARY['doc-contract']);
    recommendations.push(PROP_COMPONENT_LIBRARY['tool-spreadsheet']);
  }
  
  if (lower.includes('演示') || lower.includes('展示')) {
    recommendations.push(PROP_COMPONENT_LIBRARY['om-whiteboard']);
    recommendations.push(PROP_COMPONENT_LIBRARY['om-chart']);
  }
  
  if (lower.includes('代码') || lower.includes('编程')) {
    recommendations.push(PROP_COMPONENT_LIBRARY['om-code-editor']);
  }
  
  if (lower.includes('邮件') || lower.includes('回复')) {
    recommendations.push(PROP_COMPONENT_LIBRARY['om-email-client']);
  }
  
  if (lower.includes('流程') || lower.includes('操作')) {
    recommendations.push(PROP_COMPONENT_LIBRARY['om-workflow-simulator']);
  }
  
  // 默认添加计算器
  if (recommendations.length === 0) {
    recommendations.push(PROP_COMPONENT_LIBRARY['tool-calculator']);
    recommendations.push(PROP_COMPONENT_LIBRARY['om-whiteboard']);
  }
  
  return recommendations;
}

/**
 * 生成道具内容
 */
export function generatePropContent(
  template: PropComponentTemplate,
  variables: Record<string, any>
): string {
  if (!template.requiresAIContent || !template.contentPromptTemplate) {
    return '';
  }
  
  let prompt = template.contentPromptTemplate;
  
  // 替换变量
  for (const [key, value] of Object.entries(variables)) {
    prompt = prompt.replace(`{${key}}`, String(value));
  }
  
  return prompt;
}

/**
 * 获取道具组件模板
 */
export function getPropComponentTemplate(id: string): PropComponentTemplate | null {
  return PROP_COMPONENT_LIBRARY[id] || null;
}

/**
 * 获取所有道具组件类型
 */
export function getAllPropTypes(): PropComponentType[] {
  return [
    'document', 'image', 'video', 'code',
    'form', 'calculator', 'spreadsheet', 'timer',
    'whiteboard', 'code_editor', 'chart', 'mockup', 'simulator',
  ];
}
