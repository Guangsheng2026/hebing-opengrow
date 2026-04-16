/**
 * 使用 OpenMAIC 能力生成实训工具
 *
 * 优势：
 * 1. 科学建模确保工具准确性
 * 2. LaTeX + KaTeX 支持数学公式
 * 3. 自包含 HTML，无依赖
 * 4. iframe 安全隔离
 * 5. MutationObserver 动态渲染
 *
 * 生成流程：
 * Step 1: 科学建模（可选）- 提取公式、机制、约束、禁忌错误
 * Step 2: HTML 生成 - 生成完整的交互式 HTML5 文档
 * Step 3: 后处理 - LaTeX 转换 + KaTeX 注入
 */

import { nanoid } from 'nanoid';
import { createLogger } from '@/lib/logger';
import { createCozeModel } from '@/lib/ai/coze-adapter';
import { callLLM } from '@/lib/ai/llm';
import { generateInteractiveContent } from '@/lib/generation/scene-generator';
import type { SceneOutline } from '@/lib/types/generation';
import { getQuickModelId } from '@/lib/server/model-config-service';

const log = createLogger('training-tool-generator-openmaic');

// ============ 类型定义 ============

/**
 * 工具大纲
 */
export interface ToolOutline {
  id?: string;
  capability: 'reference' | 'manipulation' | 'simulation' | 'communication' | 'analysis';
  title: string;
  description: string;
  renderHint: string;
  triggerCondition: {
    taskPhase: number;
    triggerType: 'auto' | 'manual' | 'on_event';
    eventDescription?: string;
  };
}

/**
 * 工具内容（HTML 格式）
 */
export interface ToolContentHTML {
  type: string;
  html: string;
  css?: string;
  js?: string;
}

/**
 * 完整工具
 */
export interface GeneratedTool extends ToolOutline {
  id: string;
  content: ToolContentHTML;
}

/**
 * 工具生成结果
 */
export interface ToolGenerationResult {
  success: boolean;
  tools: GeneratedTool[];
  failedTools: Array<{ id: string; title: string; error: string }>;
  partialSuccess: boolean;
}

/**
 * 工具类型到 OpenMAIC 交互配置的映射
 */
interface ToolInteractiveConfig {
  conceptName: string;
  subject: string;
  conceptOverview: string;
  keyPoints: string[];
  designIdea: string;
}

/**
 * 使用 OpenMAIC 生成单个工具
 */
export async function generateToolWithOpenMAIC(
  tool: ToolOutline,
  context: {
    scenarioTitle: string;
    scenarioDescription: string;
    tasks: Array<{ title: string; description: string }>;
  }
): Promise<ToolContentHTML> {
  log.info(`[OpenMAIC] 开始生成工具: ${tool.title} (${tool.capability})`);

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
      'training-tool-generator-openmaic'
    );
    return result.text;
  };

  // 转换工具大纲为场景大纲（OpenMAIC 兼容格式）
  const outline = convertToolToSceneOutline(tool, context);

  // 调用 OpenMAIC 的交互式内容生成
  const result = await generateInteractiveContent(outline, aiCall, 'zh-CN');

  if (!result || !result.html) {
    throw new Error('OpenMAIC 交互式内容生成失败');
  }

  log.info(`[OpenMAIC] ✅ 工具生成成功: ${tool.title} (${result.html.length} chars)`);

  return {
    type: tool.capability,
    html: result.html,
    // OpenMAIC 生成的 HTML 已经包含 CSS 和 JS，无需分离
  };
}

/**
 * 将工具大纲转换为场景大纲（OpenMAIC 兼容格式）
 */
function convertToolToSceneOutline(
  tool: ToolOutline,
  context: {
    scenarioTitle: string;
    scenarioDescription: string;
    tasks: Array<{ title: string; description: string }>;
  },
  order: number = 0
): SceneOutline {
  const config = buildToolInteractiveConfig(tool, context);

  return {
    id: tool.id || nanoid(),
    order, // 添加 order 字段
    title: tool.title,
    description: tool.description,
    type: 'interactive',
    language: 'zh-CN',
    interactiveConfig: config,
    // OpenMAIC 需要的额外字段
    keyPoints: config.keyPoints,
  };
}

/**
 * 构建工具的交互配置
 */
function buildToolInteractiveConfig(
  tool: ToolOutline,
  context: {
    scenarioTitle: string;
    scenarioDescription: string;
    tasks: Array<{ title: string; description: string }>;
  }
): ToolInteractiveConfig {
  // 从工具描述和渲染提示中提取关键点
  const keyPoints: string[] = [];

  // 添加场景的关键点
  context.tasks.forEach((task, index) => {
    keyPoints.push(`${index + 1}. ${task.title}`);
  });

  // 根据工具类型添加特定的设计指导
  const designIdea = buildToolDesignIdea(tool, context);

  return {
    conceptName: tool.title,
    subject: context.scenarioTitle,
    conceptOverview: tool.description,
    keyPoints,
    designIdea,
  };
}

/**
 * 根据工具类型构建设计思路
 */
function buildToolDesignIdea(
  tool: ToolOutline,
  context: {
    scenarioTitle: string;
    scenarioDescription: string;
    tasks: Array<{ title: string; description: string }>;
  }
): string {
  const typeSpecificHints: Record<string, string> = {
    reference: `创建一个可折叠的参考文档工具，支持章节导航和关键词搜索。内容应该结构化，便于快速查找。`,

    manipulation: `创建一个表单式交互工具，包含输入字段、验证逻辑和提交反馈。用户应该能够填写数据、查看结果，并获得即时反馈。`,

    simulation: `创建一个仿真界面，模拟真实的系统操作。应该有可点击的按钮、可拖拽的元素、动态数据显示和实时状态更新。使用 Canvas 或 SVG 实现复杂交互。`,

    communication: `创建一个沟通界面（如电话、邮件、消息），模拟真实的沟通场景。应该有联系人列表、消息历史、输入区域和发送功能。`,

    analysis: `创建一个数据分析工具，包含数据输入、处理逻辑和可视化展示。支持图表、对比、统计等功能，使用图表库（如 ECharts）或 Canvas 实现。`,
  };

  const baseHint = `渲染提示：${tool.renderHint}\n\n场景背景：${context.scenarioDescription}`;

  return `${typeSpecificHints[tool.capability] || typeSpecificHints.manipulation}\n\n${baseHint}`;
}

/**
 * 批量生成工具（使用 OpenMAIC）
 *
 * 保持与原有 generateToolsStrict 相同的接口，便于无缝替换
 */
export async function generateToolsWithOpenMAIC(
  tools: ToolOutline[],
  context: {
    scenarioTitle: string;
    scenarioDescription: string;
    tasks: Array<{ title: string; description: string }>;
  },
  options: {
    timeout?: number;
    maxRetries?: number;
    onProgress?: (current: number, total: number, toolTitle: string) => void;
  } = {}
): Promise<{
  success: boolean;
  tools: GeneratedTool[];
  failedTools: Array<{ id: string; title: string; error: string }>;
}> {
  const { timeout = 300000, maxRetries = 3, onProgress } = options; // 默认超时 5 分钟

  log.info(`[OpenMAIC] 开始批量生成 ${tools.length} 个工具`);

  const results: GeneratedTool[] = [];
  const failedTools: Array<{ id: string; title: string; error: string }> = [];

  for (let i = 0; i < tools.length; i++) {
    const tool = tools[i];
    const toolId = tool.id || `tool-${i + 1}`;

    let retries = 0;
    let lastError: string = '';

    while (retries < maxRetries) {
      try {
        log.info(`[OpenMAIC] [${i + 1}/${tools.length}] 生成中: ${tool.title} (尝试 ${retries + 1}/${maxRetries})`);
        onProgress?.(i + 1, tools.length, tool.title);

        // 带超时的生成
        const content = await Promise.race([
          generateToolWithOpenMAIC(tool, context),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`OpenMAIC 工具生成超时 (${timeout}ms)`)), timeout)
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
          ...tool,
          id: toolId,
          content,
        });

        log.info(`[OpenMAIC] [${i + 1}/${tools.length}] ✅ 成功: ${tool.title}`);
        break; // 成功，退出重试循环

      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        retries++;

        log.warn(`[OpenMAIC] [${i + 1}/${tools.length}] ❌ 失败: ${tool.title} - ${lastError}`);

        if (retries >= maxRetries) {
          // 重试次数用尽，标记为失败
          failedTools.push({
            id: toolId,
            title: tool.title,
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
  if (failedTools.length === 0) {
    log.info(`[OpenMAIC] ✅ 所有工具生成成功: ${results.length}/${tools.length}`);
    return {
      success: true,
      tools: results,
      failedTools: [],
    };
  } else if (results.length > 0) {
    log.error(`[OpenMAIC] ❌ 部分工具生成失败: ${results.length}/${tools.length} 成功，${failedTools.length} 失败`);
    return {
      success: false,
      tools: results,
      failedTools,
    };
  } else {
    log.error(`[OpenMAIC] ❌ 所有工具生成失败: ${failedTools.length}/${tools.length}`);
    return {
      success: false,
      tools: [],
      failedTools,
    };
  }
}

/**
 * 延迟函数
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
