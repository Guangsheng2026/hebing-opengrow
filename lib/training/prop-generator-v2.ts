/**
 * 道具生成器 v2 - 基于 Component Registry 的结构化生成
 *
 * 核心改进：
 * 1. 不再让 AI 直接生成 HTML（容易卡住/乱生成）
 * 2. 而是让 AI 生成结构化指令 { component, params }
 * 3. 通过 Component Registry 白名单校验
 * 4. 前端根据指令渲染对应组件
 */

import { nanoid } from 'nanoid';
import { createLogger } from '@/lib/logger';
import {
  PropComponentRegistry,
  PropTypeToComponent,
  isComponentSupported,
  getComponentCapability,
  type ComponentCapability,
} from './component-registry';

const log = createLogger('training-prop-generator-v2');

/**
 * 道具生成指令（结构化）
 */
export interface PropGenerationCommand {
  component: string;
  params: Record<string, unknown>;
  description: string;
}

/**
 * 生成的道具（包含渲染指令）
 */
export interface GeneratedPropV2 {
  id: string;
  title: string;
  description: string;
  type: string;
  command: PropGenerationCommand;
}

/**
 * 道具规划请求
 */
export interface PropPlanningRequest {
  prop: {
    type: 'document' | 'code' | 'image' | 'whiteboard' | 'chart' | 'form';
    title: string;
    description: string;
    content?: string;
  };
  context: {
    scenarioTitle: string;
    scenarioDescription: string;
    tasks: Array<{ title: string; description: string }>;
  };
}

/**
 * 根据道具类型获取默认组件
 */
function getDefaultComponent(type: string): string {
  return PropTypeToComponent[type] || 'doc-viewer';
}

/**
 * 根据道具信息生成结构化指令
 *
 * 不再调用 AI 生成 HTML，而是基于规则生成确定性的指令
 * 这避免了 AI 生成的不确定性问题
 */
export function generatePropCommand(
  request: PropPlanningRequest
): PropGenerationCommand {
  const { prop, context } = request;
  const component = getDefaultComponent(prop.type);
  const capability = getComponentCapability(component);

  log.info(`[PropGenerator] 生成指令: ${prop.title} -> ${component}`);

  // 根据组件类型生成对应参数
  const params = generateComponentParams(prop, context, component, capability);

  return {
    component,
    params,
    description: prop.description,
  };
}

/**
 * 根据组件类型生成参数
 */
function generateComponentParams(
  prop: PropPlanningRequest['prop'],
  context: PropPlanningRequest['context'],
  component: string,
  capability: ComponentCapability | undefined
): Record<string, unknown> {
  switch (component) {
    case 'doc-viewer':
      return {
        title: prop.title,
        sections: generateSections(prop, context),
        keywords: extractKeywords(prop.description),
      };

    case 'code-display':
      return {
        language: inferLanguage(prop.content || prop.description),
        code: prop.content || generatePlaceholderCode(prop.description),
        filename: `${prop.title}.txt`,
      };

    case 'image-viewer':
      return {
        src: '/api/placeholder/image', // 后续替换为实际图片
        alt: prop.title,
        annotations: [],
      };

    case 'chart':
      return {
        chartType: 'bar',
        data: generateChartData(prop, context),
        title: prop.title,
        animate: true,
      };

    case 'whiteboard':
      return {
        initialContent: [],
        tools: ['draw', 'text', 'shape', 'eraser', 'undo', 'redo'],
      };

    case 'form':
      return {
        fields: generateFormFields(prop),
        validationRules: {},
      };

    case 'flowchart':
      return {
        nodes: generateFlowNodes(prop, context),
        edges: generateFlowEdges(prop, context),
        direction: 'LR',
      };

    case 'timeline':
      return {
        events: generateTimelineEvents(prop, context),
        direction: 'horizontal',
      };

    case 'compare-table':
      return {
        columns: [
          { key: 'item', label: '项目' },
          { key: 'value', label: '内容' },
        ],
        rows: generateCompareRows(prop),
      };

    case 'formula':
      return {
        formula: convertToLatex(prop.content || prop.description),
        mode: 'display',
      };

    default:
      return {
        title: prop.title,
        description: prop.description,
      };
  }
}

/**
 * 生成文档章节
 */
function generateSections(
  prop: PropPlanningRequest['prop'],
  context: PropPlanningRequest['context']
): Array<{ id: string; title: string; content: string; collapsed?: boolean }> {
  const sections: Array<{ id: string; title: string; content: string; collapsed?: boolean }> = [];

  // 主内容作为第一个章节
  sections.push({
    id: nanoid(8),
    title: '概述',
    content: prop.description,
  });

  // 如果有详细内容
  if (prop.content) {
    sections.push({
      id: nanoid(8),
      title: '详细内容',
      content: prop.content,
    });
  }

  // 添加相关任务
  context.tasks.slice(0, 3).forEach((task) => {
    sections.push({
      id: nanoid(8),
      title: task.title,
      content: task.description,
      collapsed: true,
    });
  });

  return sections;
}

/**
 * 提取关键词
 */
function extractKeywords(text: string): string[] {
  // 简单的关键词提取
  const words = text.split(/[,，、。.]/).filter((w) => w.length > 2);
  return [...new Set(words)].slice(0, 10);
}

/**
 * 推断编程语言
 */
function inferLanguage(content: string): string {
  const lower = content.toLowerCase();
  if (lower.includes('function') || lower.includes('const ') || lower.includes('let ')) {
    return 'javascript';
  }
  if (lower.includes('def ') || lower.includes('import ')) {
    return 'python';
  }
  if (lower.includes('class ') && lower.includes('public')) {
    return 'java';
  }
  if (lower.includes('#include') || lower.includes('int main')) {
    return 'cpp';
  }
  if (lower.includes('<template>') || lower.includes('<script>')) {
    return 'vue';
  }
  return 'plaintext';
}

/**
 * 生成占位代码
 */
function generatePlaceholderCode(description: string): string {
  return `// ${description}\n\n// 请在下方填写代码内容\n\nfunction example() {\n  // TODO: 实现功能\n  return null;\n}`;
}

/**
 * 生成图表数据
 */
function generateChartData(
  prop: PropPlanningRequest['prop'],
  context: PropPlanningRequest['context']
): { labels: string[]; datasets: Array<{ label: string; data: number[] }> } {
  // 基于任务生成示例数据
  const labels = context.tasks.map((t) => t.title.substring(0, 10));
  const data = context.tasks.map(() => Math.floor(Math.random() * 100));

  return {
    labels: labels.length > 0 ? labels : ['数据1', '数据2', '数据3'],
    datasets: [
      {
        label: prop.title,
        data: data.length > 0 ? data : [65, 78, 90],
      },
    ],
  };
}

/**
 * 生成表单字段
 * 
 * 根据道具描述动态生成表单字段，而不是硬编码"答案"
 */
function generateFormFields(prop: PropPlanningRequest['prop']): Array<{
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'textarea';
  required: boolean;
  placeholder?: string;
}> {
  // 根据道具描述推断表单内容
  const desc = prop.description.toLowerCase();
  
  // 动态推断字段标签
  let fieldLabel = '内容';
  let fieldKey = 'content';
  let placeholder = '请输入内容...';
  
  if (desc.includes('方案') || desc.includes('计划')) {
    fieldLabel = '方案内容';
    fieldKey = 'plan';
    placeholder = '请输入您的方案...';
  } else if (desc.includes('反馈') || desc.includes('意见')) {
    fieldLabel = '反馈内容';
    fieldKey = 'feedback';
    placeholder = '请输入您的反馈意见...';
  } else if (desc.includes('记录') || desc.includes('日志')) {
    fieldLabel = '记录内容';
    fieldKey = 'record';
    placeholder = '请输入记录内容...';
  } else if (desc.includes('描述') || desc.includes('说明')) {
    fieldLabel = '描述内容';
    fieldKey = 'description';
    placeholder = '请详细描述...';
  } else if (desc.includes('分析')) {
    fieldLabel = '分析内容';
    fieldKey = 'analysis';
    placeholder = '请输入您的分析...';
  }
  
  // 如果有标题，用标题作为标签
  if (prop.title) {
    fieldLabel = prop.title;
  }
  
  return [
    {
      key: fieldKey,
      label: fieldLabel,
      type: 'textarea',
      required: true,
      placeholder,
    },
  ];
}

/**
 * 生成流程图节点
 */
function generateFlowNodes(
  prop: PropPlanningRequest['prop'],
  context: PropPlanningRequest['context']
): Array<{ id: string; label: string; type?: string }> {
  const nodes: Array<{ id: string; label: string; type?: string }> = [
    { id: 'start', label: '开始', type: 'start' },
  ];

  context.tasks.forEach((task, i) => {
    nodes.push({
      id: `step-${i + 1}`,
      label: task.title,
    });
  });

  nodes.push({ id: 'end', label: '结束', type: 'end' });

  return nodes;
}

/**
 * 生成流程图边
 */
function generateFlowEdges(
  prop: PropPlanningRequest['prop'],
  context: PropPlanningRequest['context']
): Array<{ from: string; to: string; label?: string }> {
  const edges: Array<{ from: string; to: string; label?: string }> = [
    { from: 'start', to: 'step-1' },
  ];

  for (let i = 1; i < context.tasks.length; i++) {
    edges.push({
      from: `step-${i}`,
      to: `step-${i + 1}`,
    });
  }

  if (context.tasks.length > 0) {
    edges.push({ from: `step-${context.tasks.length}`, to: 'end' });
  }

  return edges;
}

/**
 * 生成时间线事件
 */
function generateTimelineEvents(
  prop: PropPlanningRequest['prop'],
  context: PropPlanningRequest['context']
): Array<{ id: string; title: string; description: string; date?: string }> {
  return context.tasks.map((task, i) => ({
    id: `event-${i + 1}`,
    title: task.title,
    description: task.description,
    date: `步骤 ${i + 1}`,
  }));
}

/**
 * 生成对比表格行
 */
function generateCompareRows(prop: PropPlanningRequest['prop']): Array<{
  item: string;
  value: string;
}> {
  return [
    { item: '名称', value: prop.title },
    { item: '描述', value: prop.description },
    ...(prop.content
      ? [{ item: '详细内容', value: prop.content }]
      : []),
  ];
}

/**
 * 简单文本转 LaTeX
 */
function convertToLatex(text: string): string {
  // 简单的公式转换
  return text
    .replace(/\*/g, ' \\times ')
    .replace(/=/g, ' = ')
    .replace(/\//g, ' \\div ');
}

/**
 * 批量生成道具指令
 */
export function generatePropsCommands(
  props: PropPlanningRequest[]
): GeneratedPropV2[] {
  return props.map((req) => {
    const command = generatePropCommand(req);

    return {
      id: nanoid(10),
      title: req.prop.title,
      description: req.prop.description,
      type: req.prop.type,
      command,
    };
  });
}
