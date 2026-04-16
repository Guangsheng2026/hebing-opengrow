/**
 * 任务类型 → 工具组件映射表
 * 
 * 设计原则：
 * 1. 任务类型决定需要什么类型的工具
 * 2. 简洁直观，直接可用
 * 3. 每个工具包含完整信息（component、label、description、icon）
 */

import type { TaskType, MajorTag } from './types';
import type { RelationCode, GoalCode, ConstraintCode } from './rgc-types';

/**
 * 工具组件类型标识
 */
export type ToolComponentType = 
  | 'reference_card' | 'document'      // 参考资料
  | 'form' | 'calculator' | 'record_table'  // 操作工具
  | 'interactive_html' | 'system_interface' // 仿真环境
  | 'phone_interface' | 'email_client' | 'chat_window'  // 沟通渠道
  | 'chart' | 'whiteboard' | 'comparison_table' | 'formula' | 'flowchart'  // 分析工具
  | 'operation_manual' | 'checklist' | 'report_generator' | 'summary_template';  // 扩展工具

/**
 * 工具组件对象
 */
export interface ToolComponent {
  /** 工具组件类型 */
  component: ToolComponentType;
  
  /** 工具标签名称 */
  label: string;
  
  /** 工具描述 */
  description: string;
  
  /** 工具图标 */
  icon: string;
}

/**
 * 工具建议结果
 */
export interface ToolSuggestResult {
  /** 推荐的工具组件列表 */
  components: ToolComponentType[];
  
  /** 建议的工具用途描述 */
  usage: string;
  
  /** 优先级排序的工具 */
  priority: ToolComponentType[];
}

/**
 * 组件白名单（兼容旧版）
 */
export const COMPONENT_WHITELIST = {
  // 可交互组件
  interactive: [
    'doc-viewer', 'form', 'checklist', 'code-editor', 'whiteboard',
    'chart', 'mind-map', 'calculator', 'timeline'
  ] as string[],
  // 只读组件
  readonly: [
    'reference-card', 'image-viewer', 'video-player', 'pdf-viewer'
  ] as string[],
};

/**
 * 基于 RGC 范式推荐工具组件（兼容旧版 API）
 * 
 * @param r - 关系代码
 * @param g - 目标代码数组
 * @param c - 约束代码
 * @returns 推荐的工具组件类型列表
 */
export function getRecommendedComponents(
  r: string,
  g: string[],
  c: string
): string[] {
  const suggestions: string[] = [];
  
  // R1: 服务关系 → 需要参考工具、沟通工具
  if (r === 'R1') {
    suggestions.push('reference-card', 'doc-viewer');
  }
  
  // R2: 对抗关系 → 需要分析工具、记录工具
  if (r === 'R2') {
    suggestions.push('chart', 'comparison-table');
  }
  
  // R3: 评估关系 → 需要分析工具、文档工具
  if (r === 'R3') {
    suggestions.push('chart', 'doc-viewer');
  }
  
  // R4: 合作竞争 → 需要白板、沟通工具
  if (r === 'R4') {
    suggestions.push('whiteboard', 'mind-map');
  }
  
  // G1: 操作执行 → 需要操作手册
  if (g.includes('G1')) {
    suggestions.push('checklist');
  }
  
  // G2: 分析评估 → 需要分析工具
  if (g.includes('G2')) {
    suggestions.push('chart', 'calculator');
  }
  
  // G3: 决策选择 → 需要计算器、对比表
  if (g.includes('G3')) {
    suggestions.push('calculator', 'comparison-table');
  }
  
  // G4: 协作沟通 → 需要白板
  if (g.includes('G4')) {
    suggestions.push('whiteboard');
  }
  
  // G5: 设计创造 → 需要流程图、白板
  if (g.includes('G5')) {
    suggestions.push('mind-map', 'whiteboard');
  }
  
  // C1: 低约束 → 简化工具
  if (c === 'C1') {
    suggestions.push('reference-card');
  }
  
  // C2: 中约束 → 标准工具
  if (c === 'C2') {
    suggestions.push('doc-viewer', 'calculator');
  }
  
  // C3: 高约束 → 完整工具
  if (c === 'C3') {
    suggestions.push('checklist', 'timeline');
  }
  
  // 去重
  return [...new Set(suggestions)];
}

/**
 * 任务类型 → 核心工具类型标识
 */
const TASK_TOOL_TYPES: Record<TaskType, ToolComponentType[]> = {
  choice: ['reference_card', 'calculator'],
  input: ['document', 'whiteboard'],
  operation: ['interactive_html', 'record_table', 'form'],
  analysis: ['document', 'chart', 'comparison_table', 'whiteboard'],
  design: ['flowchart', 'whiteboard', 'document'],
  discussion: ['chat_window', 'document', 'reference_card'],
};

/**
 * 基于 RGC 范式推荐工具组件
 * 
 * @param r - 关系代码（R1-R4）
 * @param g - 目标代码（G1-G5）
 * @param c - 约束代码（C1-C3）
 * @param majorTag - 专业标签
 * @returns 工具建议结果
 */
export function getToolSuggestByParadigm(
  r: RelationCode,
  g: GoalCode,
  c: ConstraintCode,
  majorTag?: MajorTag
): ToolSuggestResult {
  // 根据 RGC 组合推荐工具
  const suggestions: ToolComponentType[] = [];
  
  // R1: 服务关系 → 需要参考工具、沟通工具
  if (r === 'R1') {
    suggestions.push('reference_card', 'document');
  }
  
  // R2: 对抗关系 → 需要分析工具、记录工具
  if (r === 'R2') {
    suggestions.push('comparison_table', 'record_table');
  }
  
  // R3: 评估关系 → 需要分析工具、文档工具
  if (r === 'R3') {
    suggestions.push('chart', 'document');
  }
  
  // R4: 合作竞争 → 需要白板、沟通工具
  if (r === 'R4') {
    suggestions.push('whiteboard', 'chat_window');
  }
  
  // G1: 操作执行 → 需要操作手册、仿真界面
  if (g.includes('G1')) {
    suggestions.push('operation_manual', 'interactive_html');
  }
  
  // G2: 分析评估 → 需要分析工具、图表
  if (g.includes('G2')) {
    suggestions.push('chart', 'comparison_table');
  }
  
  // G3: 决策选择 → 需要计算器、对比表
  if (g.includes('G3')) {
    suggestions.push('calculator', 'comparison_table');
  }
  
  // G4: 协作沟通 → 需要沟通工具、白板
  if (g.includes('G4')) {
    suggestions.push('chat_window', 'whiteboard');
  }
  
  // G5: 设计创造 → 需要白板、流程图
  if (g.includes('G5')) {
    suggestions.push('flowchart', 'whiteboard');
  }
  
  // C1: 低约束 → 简化工具
  if (c === 'C1') {
    suggestions.push('reference_card');
  }
  
  // C2: 中约束 → 标准工具
  if (c === 'C2') {
    suggestions.push('document', 'calculator');
  }
  
  // C3: 高约束 → 完整工具
  if (c === 'C3') {
    suggestions.push('checklist', 'report_generator', 'summary_template');
  }
  
  // 去重
  const uniqueComponents = [...new Set(suggestions)];
  
  // 优先级排序：reference_card 优先级最高
  const priority = uniqueComponents.sort((a, b) => {
    if (a === 'reference_card') return -1;
    if (b === 'reference_card') return 1;
    return 0;
  });
  
  return {
    components: uniqueComponents,
    usage: `基于 ${r}-${g}-${c} 范式推荐工具`,
    priority,
  };
}

/**
 * 工具详细配置
 */
const TOOL_CONFIG: Record<ToolComponentType, Omit<ToolComponent, 'component'>> = {
  'reference_card': { 
    label: '参考卡片', 
    description: '提供任务相关的参考资料和知识点',
    icon: '📋' 
  },
  'document': { 
    label: '文档工具', 
    description: '用于查看文档、笔记和任务说明',
    icon: '📄' 
  },
  'form': { 
    label: '表单工具', 
    description: '填写和提交各类表单',
    icon: '📝' 
  },
  'calculator': { 
    label: '计算器', 
    description: '进行数据计算和分析',
    icon: '🧮' 
  },
  'record_table': { 
    label: '记录表', 
    description: '记录和整理数据信息',
    icon: '📊' 
  },
  'interactive_html': { 
    label: '仿真界面', 
    description: '模拟真实系统界面进行操作练习',
    icon: '💻' 
  },
  'system_interface': { 
    label: '系统界面', 
    description: '模拟真实业务系统界面',
    icon: '🖥️' 
  },
  'phone_interface': { 
    label: '电话沟通', 
    description: '模拟电话沟通场景',
    icon: '📞' 
  },
  'email_client': { 
    label: '邮件客户端', 
    description: '模拟邮件收发场景',
    icon: '✉️' 
  },
  'chat_window': { 
    label: '聊天窗口', 
    description: '模拟在线沟通场景',
    icon: '💬' 
  },
  'chart': { 
    label: '图表工具', 
    description: '生成和查看数据图表',
    icon: '📈' 
  },
  'whiteboard': { 
    label: '白板工具', 
    description: '绘制思路图、流程图等',
    icon: '🎨' 
  },
  'comparison_table': { 
    label: '对比表格', 
    description: '对比分析多个选项',
    icon: '⚖️' 
  },
  'formula': { 
    label: '公式工具', 
    description: '提供专业公式和计算方法',
    icon: '🔢' 
  },
  'flowchart': { 
    label: '流程图工具', 
    description: '绘制流程图和步骤图',
    icon: '🔀' 
  },
  'operation_manual': { 
    label: '操作手册', 
    description: '提供标准操作流程和步骤说明',
    icon: '📖' 
  },
  'checklist': { 
    label: '检查清单', 
    description: '逐项检查任务完成情况',
    icon: '☑️' 
  },
  'report_generator': { 
    label: '报告生成器', 
    description: '生成标准化报告和文档',
    icon: '📊' 
  },
  'summary_template': { 
    label: '总结模板', 
    description: '提供结构化的总结和归纳框架',
    icon: '📑' 
  },
};

/**
 * 根据任务类型获取工具对象列表
 */
export function getToolsForTask(taskType: TaskType): ToolComponent[] {
  const toolTypes = TASK_TOOL_TYPES[taskType] || [];
  return toolTypes.map(type => ({
    component: type,
    ...TOOL_CONFIG[type],
  }));
}

/**
 * 根据工具类型获取工具对象
 */
export function getToolByType(type: ToolComponentType): ToolComponent {
  return {
    component: type,
    ...TOOL_CONFIG[type],
  };
}

/**
 * 获取所有工具列表
 */
export function getAllTools(): ToolComponent[] {
  return Object.keys(TOOL_CONFIG).map(type => ({
    component: type as ToolComponentType,
    ...TOOL_CONFIG[type as ToolComponentType],
  }));
}
