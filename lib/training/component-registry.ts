/**
 * 道具组件注册表
 *
 * 这是 OpenMAIC 架构的核心：
 * - 规定所有可用的前端交互组件
 * - 规划阶段只能从这个列表中选择
 * - 杜绝 AI 乱生成 HTML
 */

export interface ComponentCapability {
  /** 支持的操作列表 */
  supportedOps: string[];
  /** 参数模板 */
  paramSchema: Record<string, {
    type: 'string' | 'number' | 'boolean' | 'array' | 'object';
    description: string;
    required: boolean;
    default?: unknown;
  }>;
}

/**
 * 道具组件注册表
 */
export const PropComponentRegistry: Record<string, ComponentCapability> = {
  // 文档查看器
  'doc-viewer': {
    supportedOps: ['navigate', 'search', 'collapse', 'expand', 'bookmark'],
    paramSchema: {
      title: { type: 'string', description: '文档标题', required: true },
      sections: { type: 'array', description: '章节列表', required: true },
      keywords: { type: 'array', description: '关键词（用于搜索高亮）', required: false },
    },
  },

  // 代码展示器
  'code-display': {
    supportedOps: ['highlight', 'fold', 'copy', 'run'],
    paramSchema: {
      language: { type: 'string', description: '编程语言', required: true },
      code: { type: 'string', description: '代码内容', required: true },
      filename: { type: 'string', description: '文件名', required: false },
      highlightLines: { type: 'array', description: '高亮行号', required: false },
    },
  },

  // 图片展示器
  'image-viewer': {
    supportedOps: ['zoom', 'pan', 'annotate', 'compare'],
    paramSchema: {
      src: { type: 'string', description: '图片URL', required: true },
      alt: { type: 'string', description: '图片描述', required: true },
      annotations: { type: 'array', description: '标注点 [{x, y, label}]', required: false },
    },
  },

  // 交互式图表
  'chart': {
    supportedOps: ['plot', 'switchType', 'annotate', 'export'],
    paramSchema: {
      chartType: { type: 'string', description: '图表类型: bar|line|pie|scatter', required: true },
      data: { type: 'object', description: '图表数据', required: true },
      title: { type: 'string', description: '图表标题', required: false },
      animate: { type: 'boolean', description: '是否动画', required: false, default: true },
    },
  },

  // 动态白板
  'whiteboard': {
    supportedOps: ['draw', 'erase', 'addText', 'addShape', 'undo', 'redo', 'clear'],
    paramSchema: {
      initialContent: { type: 'array', description: '初始内容', required: false },
      tools: { type: 'array', description: '可用工具', required: false },
    },
  },

  // 表单工具
  'form': {
    supportedOps: ['input', 'validate', 'submit', 'reset'],
    paramSchema: {
      fields: { type: 'array', description: '表单字段定义', required: true },
      validationRules: { type: 'object', description: '验证规则', required: false },
      onSubmit: { type: 'string', description: '提交处理函数名', required: false },
    },
  },

  // 流程图
  'flowchart': {
    supportedOps: ['navigate', 'highlight', 'animate'],
    paramSchema: {
      nodes: { type: 'array', description: '节点列表', required: true },
      edges: { type: 'array', description: '边列表', required: true },
      direction: { type: 'string', description: '方向: TB|LR|RL|BT', required: false, default: 'LR' },
    },
  },

  // 时间线
  'timeline': {
    supportedOps: ['navigate', 'expand', 'highlight'],
    paramSchema: {
      events: { type: 'array', description: '事件列表', required: true },
      direction: { type: 'string', description: '方向: horizontal|vertical', required: false, default: 'horizontal' },
    },
  },

  // 对比表格
  'compare-table': {
    supportedOps: ['sort', 'filter', 'highlight'],
    paramSchema: {
      columns: { type: 'array', description: '列定义', required: true },
      rows: { type: 'array', description: '行数据', required: true },
    },
  },

  // 公式编辑器
  'formula': {
    supportedOps: ['render', 'edit'],
    paramSchema: {
      formula: { type: 'string', description: 'LaTeX 公式', required: true },
      mode: { type: 'string', description: '模式: display|inline', required: false, default: 'display' },
    },
  },
};

/**
 * 道具类型到组件的默认映射
 */
export const PropTypeToComponent: Record<string, string> = {
  document: 'doc-viewer',
  code: 'code-display',
  image: 'image-viewer',
  whiteboard: 'whiteboard',
  chart: 'chart',
  form: 'form',
};

/**
 * 验证组件是否在注册表中
 */
export function isComponentSupported(component: string): boolean {
  return component in PropComponentRegistry;
}

/**
 * 获取组件能力
 */
export function getComponentCapability(component: string): ComponentCapability | undefined {
  return PropComponentRegistry[component];
}

/**
 * 验证参数是否符合 schema
 */
export function validateParams(
  component: string,
  params: Record<string, unknown>
): { valid: boolean; errors: string[] } {
  const capability = PropComponentRegistry[component];
  if (!capability) {
    return { valid: false, errors: [`组件 ${component} 不在注册表中`] };
  }

  const errors: string[] = [];

  for (const [key, schema] of Object.entries(capability.paramSchema)) {
    const value = params[key];

    if (schema.required && value === undefined) {
      errors.push(`参数 ${key} 是必需的`);
      continue;
    }

    if (value !== undefined) {
      const actualType = Array.isArray(value) ? 'array' : typeof value;
      if (actualType !== schema.type) {
        errors.push(`参数 ${key} 类型错误，期望 ${schema.type}，实际 ${actualType}`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
