/**
 * 使用 OpenMAIC 能力生成实训道具
 *
 * 优势：
 * 1. 统一的生成流程（与工具共享 OpenMAIC 适配器）
 * 2. 支持交互式图表、可编辑文档、动态白板
 * 3. LaTeX + KaTeX 支持数学公式
 * 4. 自包含 HTML，无依赖
 * 5. iframe 安全隔离
 * 6. MutationObserver 动态渲染
 *
 * 生成流程：
 * Step 1: 科学建模（可选）- 提取公式、机制、约束、禁忌错误
 * Step 2: HTML 生成 - 生成完整的交互式 HTML5 文档
 * Step 3: 后处理 - LaTeX 转换 + KaTeX 注入
 */

import { nanoid } from 'nanoid';
import { createLogger } from '@/lib/logger';
import { createCozeModel } from '@/lib/ai/coze-adapter';
import { getQuickModelId } from '@/lib/server/model-config-service';
import { callLLM } from '@/lib/ai/llm';
import { generateInteractiveContent } from '@/lib/generation/scene-generator';
import type { SceneOutline } from '@/lib/types/generation';

const log = createLogger('training-prop-generator-openmaic');

/**
 * 道具大纲（简化的道具定义）
 */
export interface PropOutline {
  id?: string;
  capability: 'document' | 'code' | 'image' | 'whiteboard' | 'chart' | 'form';
  title: string;
  description: string;
  content?: string;
  language?: string;
}

/**
 * 道具内容（HTML 格式）
 */
export interface PropContentHTML {
  type: string;
  html: string;
  css?: string;
  js?: string;
}

/**
 * 完整道具
 */
export interface GeneratedProp extends PropOutline {
  id: string;
  interactiveContent: PropContentHTML; // 使用 interactiveContent 避免与父类 content 冲突
}

/**
 * 使用 OpenMAIC 生成单个道具
 */
export async function generatePropWithOpenMAIC(
  prop: PropOutline,
  context: {
    scenarioTitle: string;
    scenarioDescription: string;
    tasks: Array<{ title: string; description: string }>;
  }
): Promise<PropContentHTML> {
  log.info(`[OpenMAIC] 开始生成道具: ${prop.title} (${prop.capability})`);

  // 创建 Coze 模型
  const modelId = await getQuickModelId('llm');
  const model = createCozeModel({ modelId });

  // 创建 AI 调用函数（与 OpenMAIC 兼容）
  const aiCall = async (systemPrompt: string, userPrompt: string): Promise<string> => {
    const result = await callLLM(
      {
        model,
        system: systemPrompt,
        prompt: userPrompt,
      },
      'training-prop-generator-openmaic'
    );
    return result.text;
  };

  // 转换道具大纲为场景大纲（OpenMAIC 兼容格式）
  const outline = convertPropToSceneOutline(prop, context);

  // 调用 OpenMAIC 的交互式内容生成
  const result = await generateInteractiveContent(outline, aiCall, 'zh-CN');

  if (!result || !result.html) {
    throw new Error('OpenMAIC 交互式内容生成失败');
  }

  log.info(`[OpenMAIC] ✅ 道具生成成功: ${prop.title} (${result.html.length} chars)`);

  return {
    type: prop.capability,
    html: result.html,
    // OpenMAIC 生成的 HTML 已经包含 CSS 和 JS，无需分离
  };
}

/**
 * 批量生成道具（使用 OpenMAIC）
 */
export async function generatePropsWithOpenMAIC(
  props: PropOutline[],
  context: {
    scenarioTitle: string;
    scenarioDescription: string;
    tasks: Array<{ title: string; description: string }>;
  },
  options: {
    timeout?: number;
    maxRetries?: number;
    onProgress?: (current: number, total: number, propTitle: string) => void;
  } = {}
): Promise<{
  success: boolean;
  props: GeneratedProp[];
  failedProps: Array<{ id: string; title: string; error: string }>;
}> {
  const { timeout = 30000, maxRetries = 3, onProgress } = options;

  log.info(`[OpenMAIC] 开始批量生成 ${props.length} 个道具`);

  const results: GeneratedProp[] = [];
  const failedProps: Array<{ id: string; title: string; error: string }> = [];

  for (let i = 0; i < props.length; i++) {
    const prop = props[i];
    const propId = prop.id || `prop-${i + 1}`;

    let retries = 0;
    let lastError: string = '';

    while (retries < maxRetries) {
      try {
        log.info(`[OpenMAIC] [${i + 1}/${props.length}] 生成中: ${prop.title} (尝试 ${retries + 1}/${maxRetries})`);
        onProgress?.(i + 1, props.length, prop.title);

        // 带超时的生成
        const content = await Promise.race([
          generatePropWithOpenMAIC(prop, context),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`OpenMAIC 道具生成超时 (${timeout}ms)`)), timeout)
          ),
        ]);

        // 质量验证
        if (!content || !content.html || content.html.trim().length < 100) {
          throw new Error('生成内容为空或过短，质量不符合要求');
        }

        // 检查是否包含占位符
        if (content.html.includes('开发中') || content.html.includes('TODO') || content.html.includes('待完善')) {
          throw new Error('生成内容包含占位符，不符合质量要求');
        }

        // 验证通过
        results.push({
          ...prop,
          id: propId,
          interactiveContent: content,
        });

        log.info(`[OpenMAIC] [${i + 1}/${props.length}] ✅ 成功: ${prop.title}`);
        break; // 成功，退出重试循环

      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        retries++;

        log.warn(`[OpenMAIC] [${i + 1}/${props.length}] ❌ 失败: ${prop.title} - ${lastError}`);

        if (retries >= maxRetries) {
          // 重试次数用尽，标记为失败
          failedProps.push({
            id: propId,
            title: prop.title,
            error: lastError,
          });
          break;
        }

        // 等待一段时间后重试
        await sleep(2000 * retries);
      }
    }
  }

  // 评估生成结果
  if (failedProps.length === 0) {
    log.info(`[OpenMAIC] ✅ 所有道具生成成功: ${results.length}/${props.length}`);
    return {
      success: true,
      props: results,
      failedProps: [],
    };
  } else if (results.length > 0) {
    log.error(`[OpenMAIC] ❌ 部分道具生成失败: ${results.length}/${props.length} 成功，${failedProps.length} 失败`);
    return {
      success: false,
      props: results,
      failedProps,
    };
  } else {
    log.error(`[OpenMAIC] ❌ 所有道具生成失败: ${failedProps.length}/${props.length}`);
    return {
      success: false,
      props: [],
      failedProps,
    };
  }
}

/**
 * 道具类型到 OpenMAIC 交互配置的映射
 */
interface PropInteractiveConfig {
  conceptName: string;
  subject: string;
  conceptOverview: string;
  keyPoints: string[];
  designIdea: string;
}

/**
 * 将道具大纲转换为场景大纲（OpenMAIC 兼容格式）
 */
function convertPropToSceneOutline(
  prop: PropOutline,
  context: {
    scenarioTitle: string;
    scenarioDescription: string;
    tasks: Array<{ title: string; description: string }>;
  }
): SceneOutline {
  const config = buildPropInteractiveConfig(prop, context);

  return {
    id: prop.id || nanoid(),
    order: 0,
    title: prop.title,
    description: prop.description,
    type: 'interactive',
    language: 'zh-CN',
    interactiveConfig: config,
    keyPoints: config.keyPoints,
  };
}

/**
 * 构建道具的交互配置
 */
function buildPropInteractiveConfig(
  prop: PropOutline,
  context: {
    scenarioTitle: string;
    scenarioDescription: string;
    tasks: Array<{ title: string; description: string }>;
  }
): PropInteractiveConfig {
  // 从道具描述中提取关键点
  const keyPoints: string[] = [];

  // 添加场景的关键点
  context.tasks.forEach((task, index) => {
    keyPoints.push(`${index + 1}. ${task.title}`);
  });

  // 根据道具类型添加特定的设计指导
  const designIdea = buildPropDesignIdea(prop, context);

  return {
    conceptName: prop.title,
    subject: context.scenarioTitle,
    conceptOverview: prop.description,
    keyPoints,
    designIdea,
  };
}

/**
 * 根据道具类型构建设计思路
 */
function buildPropDesignIdea(
  prop: PropOutline,
  context: {
    scenarioTitle: string;
    scenarioDescription: string;
    tasks: Array<{ title: string; description: string }>;
  }
): string {
  const typeSpecificHints: Record<string, string> = {
    document: `创建一个可交互的文档工具，支持章节导航、关键词搜索、内容折叠展开。文档应该结构化，便于快速查找和阅读。`,

    code: `创建一个代码展示工具，支持语法高亮、代码折叠、一键复制。代码示例应该清晰易读，包含注释说明。`,

    image: `创建一个图片展示工具，支持缩放、拖拽、标注功能。图片应该清晰展示，支持交互式标注和说明。`,

    whiteboard: `创建一个动态白板工具，支持绘制、擦除、添加文本、图形绘制。白板应该支持多种颜色、笔刷粗细、撤销重做功能。`,

    chart: `创建一个交互式图表工具，支持数据输入、实时更新、图表类型切换（柱状图、折线图、饼图）。图表应该支持数据可视化、动画效果、交互提示。`,

    form: `创建一个表单工具，支持输入验证、实时反馈、提交保存。表单应该支持多种输入类型、数据校验、格式化显示。`,
  };

  const baseHint = `道具内容：${prop.content || prop.description}\n\n场景背景：${context.scenarioDescription}`;

  return `${typeSpecificHints[prop.capability] || typeSpecificHints.document}\n\n${baseHint}`;
}

/**
 * 延迟函数
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ============================================
// v4.0 新增：基于任务工具生成道具
// ============================================

import type { TrainingTask, TrainingTool } from './types';

/**
 * 基于任务工具生成道具内容
 * 
 * 流程：
 * 1. 提取所有任务的 tools 字段
 * 2. 根据 tool.component 类型生成对应道具
 * 3. 使用 OpenMAIC 生成交互式道具内容
 */
export async function generatePropsForTasks(
  tasks: TrainingTask[],
  context: {
    scenarioTitle: string;
    scenarioDescription: string;
  },
  options: {
    timeout?: number;
    maxRetries?: number;
    onProgress?: (current: number, total: number, toolLabel: string) => void;
  } = {}
): Promise<{
  success: boolean;
  props: GeneratedProp[];
  failedProps: Array<{ tool: string; title: string; error: string }>;
}> {
  log.info(`[Task-Tools] 开始基于任务工具生成道具，共 ${tasks.length} 个任务`);

  // 收集所有任务的工具
  const allTools: Array<{ taskId: string; tool: TrainingTool }> = [];
  for (const task of tasks) {
    if (task.tools) {
      for (const tool of task.tools) {
        allTools.push({ taskId: task.id, tool });
      }
    }
  }

  if (allTools.length === 0) {
    log.info('[Task-Tools] 没有任务工具需要生成道具');
    return { success: true, props: [], failedProps: [] };
  }

  log.info(`[Task-Tools] 共有 ${allTools.length} 个工具需要生成道具`);

  const results: GeneratedProp[] = [];
  const failedProps: Array<{ tool: string; title: string; error: string }> = [];
  const { timeout = 30000, maxRetries = 3, onProgress } = options;

  for (let i = 0; i < allTools.length; i++) {
    const { taskId, tool } = allTools[i];
    const toolId = `prop-${taskId}-${tool.capability || tool.id || i}`;

    let retries = 0;
    let lastError: string = '';

    while (retries < maxRetries) {
      try {
        log.info(`[Task-Tools] [${i + 1}/${allTools.length}] 生成中: ${tool.title} (尝试 ${retries + 1}/${maxRetries})`);
        onProgress?.(i + 1, allTools.length, tool.title);

        // 根据工具组件类型创建道具大纲
        const propOutline: PropOutline = {
          id: toolId,
          capability: (tool.capability || 'reference') as PropOutline['capability'],
          title: tool.title,
          description: tool.description || `任务道具：${tool.title}`,
          content: tool.description,
        };

        // 使用 OpenMAIC 生成道具内容
        const content = await Promise.race([
          generatePropWithOpenMAIC(propOutline, {
            scenarioTitle: context.scenarioTitle,
            scenarioDescription: context.scenarioDescription,
            tasks: tasks.map(t => ({ title: t.title, description: t.description })),
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`道具生成超时 (${timeout}ms)`)), timeout)
          ),
        ]);

        // 质量验证
        if (!content || !content.html || content.html.trim().length < 100) {
          throw new Error('生成内容为空或过短');
        }

        results.push({
          id: propOutline.id || toolId,
          capability: propOutline.capability,
          title: propOutline.title,
          description: propOutline.description,
          interactiveContent: content,
        });

        log.info(`[Task-Tools] [${i + 1}/${allTools.length}] ✅ 成功: ${tool.title}`);
        break;

      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        retries++;

        log.warn(`[Task-Tools] [${i + 1}/${allTools.length}] ❌ 失败: ${tool.title} - ${lastError}`);

        if (retries >= maxRetries) {
          failedProps.push({
            tool: tool.capability || tool.id || 'unknown',
            title: tool.title,
            error: lastError,
          });
          break;
        }

        await sleep(2000 * retries);
      }
    }
  }

  if (failedProps.length === 0) {
    return { success: true, props: results, failedProps: [] };
  } else if (results.length > 0) {
    return { success: false, props: results, failedProps };
  } else {
    return { success: false, props: [], failedProps };
  }
}

/**
 * 将工具组件类型映射为道具能力类型
 */
function mapComponentToCapability(component: string): PropOutline['capability'] {
  const mapping: Record<string, PropOutline['capability']> = {
    knowledge_base: 'document',
    document_analyzer: 'document',
    operation_manual: 'document',
    case_library: 'document',
    practice_record: 'form',
    work_order: 'form',
    checklist: 'form',
    template: 'document',
    communication_script: 'document',
    role_card: 'document',
    whiteboard: 'whiteboard',
    calculator: 'chart',
    report_generator: 'chart',
    summary_template: 'document',
  };

  return mapping[component] || 'document';
}
