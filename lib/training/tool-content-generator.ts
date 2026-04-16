/**
 * 工具内容生成器（v2 - 生成真正的 HTML 交互界面）
 * 
 * 核心改变：
 * - v1: 生成 JSON 数据结构 → 前端只能显示 JSON
 * - v2: 生成 HTML + CSS + JS → 前端可以真正交互
 * 
 * 工具类型：
 * - reference: 参考文档（可折叠章节、搜索）
 * - manipulation: 表单工具（可填写、可提交）
 * - simulation: 系统界面（可操作、有反馈）
 * - communication: 沟通工具（电话、邮件界面）
 * - analysis: 分析工具（图表、对比）
 */

import { createLogger } from '@/lib/logger';
import { callLLM } from '@/lib/ai/llm';
import { createCozeModel } from '@/lib/ai/coze-adapter';
import { getQuickModelId } from '@/lib/server/model-config-service';

const log = createLogger('tool-content-generator-v2');

/**
 * 调用 LLM 生成内容（带超时保护）
 */
async function callLLMForContent(prompt: string, timeoutMs = 30000): Promise<string> {
  const modelId = await getQuickModelId('llm');
  const model = createCozeModel({ modelId });
  
  // 使用 Promise.race 添加超时保护
  const timeoutPromise = new Promise<string>((_, reject) => {
    setTimeout(() => reject(new Error('LLM 调用超时')), timeoutMs);
  });
  
  const llmPromise = callLLM(
    {
      model,
      prompt,
    },
    'tool-content-generator'
  ).then(result => result.text);
  
  return Promise.race([llmPromise, timeoutPromise]) as Promise<string>;
}

/**
 * 工具大纲
 */
interface ToolOutline {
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
 * 完整工具（大纲 + HTML 内容）
 */
export interface GeneratedToolV2 extends ToolOutline {
  id: string;
  content: ToolContentHTML;
}

/**
 * 批量生成工具 HTML 内容
 */
export async function generateToolsHTML(
  tools: ToolOutline[],
  context: {
    scenarioTitle: string;
    scenarioDescription: string;
    tasks: Array<{ title: string; description: string }>;
  }
): Promise<GeneratedToolV2[]> {
  const results: GeneratedToolV2[] = [];
  
  for (let i = 0; i < tools.length; i++) {
    const tool = tools[i];
    try {
      log.info(`[生成工具HTML] ${tool.title}`);
      
      const content = await generateToolHTML(tool, context);
      
      results.push({
        ...tool,
        id: tool.id || `tool-${i + 1}`,
        content,
      });
    } catch (error) {
      log.error(`[生成工具HTML失败] ${tool.title}`, { error });
      // 失败时生成基础 HTML
      results.push({
        ...tool,
        id: tool.id || `tool-${i + 1}`,
        content: generateFallbackHTML(tool),
      });
    }
  }
  
  return results;
}

/**
 * 生成单个工具的 HTML
 */
async function generateToolHTML(
  tool: ToolOutline,
  context: { scenarioTitle: string; scenarioDescription: string; tasks: any[] }
): Promise<ToolContentHTML> {
  const { capability, title, description, renderHint } = tool;
  
  // 根据工具类型设计具体的交互方案
  const designSpec = buildToolDesignSpec(tool, context);
  
  const prompt = `你是专业的交互式教学工具开发工程师。请为以下实训场景创建一个完整、精美的交互式工具界面。

## 场景信息
- 场景标题：${context.scenarioTitle}
- 场景描述：${context.scenarioDescription}
- 工具名称：${title}
- 工具描述：${description}

## 工具类型
**类型：${capability}**

## 交互设计规范
${designSpec}

## 设计要求

### 核心原则
1. **以用户为中心**：界面要易用、美观，符合直觉
2. **即时反馈**：用户操作后立即显示结果
3. **真实数据**：使用与场景相关的真实数据，不是占位符
4. **精致细节**：边框、阴影、动画都要考虑

### 技术要求
- 使用 Tailwind CSS CDN
- 纯 JavaScript，无外部依赖
- 自包含 HTML，所有 CSS/JS 内联
- 支持移动端响应式布局

### 输出格式
直接输出 HTML 代码，不需要 JSON 包装。

### 示例参考

**好的参考（精致实用）**：
- 参考文档：折叠面板 + 搜索高亮 + 书签功能
- 操作表单：多步骤向导 + 实时验证 + 进度指示
- 模拟界面：仿真后台 + 可操作按钮 + 数据展示
- 沟通工具：聊天界面 + 表情选择 + 发送动画
- 分析工具：图表切换 + 数据筛选 + 导出功能

**差的参考（敷衍简陋）**：
- 纯文本列表无交互
- 占位符文字如"待填充内容"
- 按钮点了没反应
- 样式粗糙无美感

---

请生成完整的、可运行的 HTML 界面代码：`;

  try {
    const response = await callLLMForContent(prompt);
    
    // 解析 LLM 返回的 HTML
    let html = response.trim();
    let css = '';
    let js = '';
    
    // 如果直接返回 HTML
    if (html.includes('<html') || html.includes('<div') || html.includes('<!DOCTYPE')) {
      return { type: capability, html, css, js };
    }
    
    // 尝试从 markdown JSON 块中提取
    const jsonMatch = html.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[1]);
        html = parsed.html || parsed.content || html;
        css = parsed.css || '';
        js = parsed.js || '';
      } catch {
        // 解析失败，使用原始响应
      }
    }
    
    // 尝试直接解析 JSON
    if (html.startsWith('{')) {
      try {
        const parsed = JSON.parse(html);
        html = parsed.html || parsed.content || html;
        css = parsed.css || '';
        js = parsed.js || '';
      } catch {
        // 解析失败
      }
    }
    
    return {
      type: capability,
      html,
      css,
      js,
    };
  } catch (error) {
    log.error('[生成工具HTML失败]', { error });
    return generateFallbackHTML(tool);
  }
}

/**
 * 根据工具类型构建详细的设计规范
 */
function buildToolDesignSpec(
  tool: ToolOutline,
  context: { scenarioTitle: string; scenarioDescription: string; tasks: any[] }
): string {
  const { capability, title, description, renderHint } = tool;
  
  // 获取场景相关任务作为上下文
  const taskContext = context.tasks.length > 0
    ? `\n相关任务：\n${context.tasks.map((t, i) => `  ${i + 1}. ${t.title}`).join('\n')}`
    : '';
  
  const specs: Record<string, string> = {
    reference: `
【参考文档工具】
要求：创建一个精美的知识手册界面，帮助学生快速查找信息。

设计要点：
1. 顶部标题 + 简介
2. 可折叠的章节面板（支持展开/收起动画）
3. 侧边目录导航（可点击跳转）
4. 搜索框（带高亮匹配）
5. 相关标签

数据要求：
- 至少 3 个章节
- 每个章节有实质性内容
- 章节内容与场景任务相关${taskContext}
${renderHint ? `\n展示要求：${renderHint}` : ''}`,

    manipulation: `
【操作表单工具】
要求：创建一个专业的表单界面，模拟真实的工作流程。

设计要点：
1. 表单标题 + 说明文字
2. 合理的字段布局（标签、输入框、对齐）
3. 输入验证（实时反馈）
4. 进度指示器（多步骤表单）
5. 提交按钮（带加载状态）
6. 提交成功/失败的反馈

数据要求：
- 字段标签要与场景相关
- 占位提示要自然
- 提交后显示确认信息${taskContext}
${renderHint ? `\n展示要求：${renderHint}` : ''}`,

    simulation: `
【模拟系统工具】
要求：创建一个高度仿真的系统界面，让学生体验真实操作。

设计要点：
1. 仿真界面外壳（模拟真实系统）
2. 侧边导航菜单
3. 数据表格（可排序、分页）
4. 操作按钮（增删改查）
5. 详情弹窗
6. 状态切换动画

数据要求：
- 使用场景相关的模拟数据
- 表格要有真实数据行
- 按钮操作要有反馈${taskContext}
${renderHint ? `\n展示要求：${renderHint}` : ''}`,

    communication: `
【沟通工具】
要求：创建一个真实的沟通界面（电话、邮件、消息等）。

设计要点：
1. 仿真沟通界面
2. 联系人/收件人列表
3. 消息输入框
4. 发送动画效果
5. 消息历史记录
6. 时间戳显示

数据要求：
- 有历史消息作为参考
- 输入内容可发送
- 发送后显示在历史中${taskContext}
${renderHint ? `\n展示要求：${renderHint}` : ''}`,

    analysis: `
【分析工具】
要求：创建一个数据分析仪表盘，展示关键指标。

设计要点：
1. 数据概览卡片（统计数字）
2. 图表展示（柱状图、饼图、折线图）
3. 数据筛选器
4. 导出/分享按钮
5. 趋势指示器

数据要求：
- 使用场景相关的数据
- 数据要有实际意义
- 图表要有动态效果${taskContext}
${renderHint ? `\n展示要求：${renderHint}` : ''}`,
  };
  
  return specs[capability] || specs.manipulation;
}

/**
 * 生成兜底 HTML（简单但可用）
 */
function generateFallbackHTML(tool: ToolOutline): ToolContentHTML {
  const { capability, title, description, renderHint } = tool;
  
  // 根据类型生成不同的兜底界面
  switch (capability) {
    case 'reference':
      return {
        type: 'reference',
        html: `
<div style="padding: 20px; font-family: system-ui;">
  <h2 style="margin: 0 0 16px 0; color: #1e293b;">${title}</h2>
  <p style="color: #64748b; margin-bottom: 24px;">${description}</p>
  
  <div style="border: 1px solid #e2e8f0; border-radius: 8px;">
    <div style="padding: 16px; border-bottom: 1px solid #e2e8f0; cursor: pointer;" onclick="this.nextElementSibling.style.display = this.nextElementSibling.style.display === 'none' ? 'block' : 'none'">
      <strong>📚 第一章：概述</strong>
    </div>
    <div style="padding: 16px; background: #f8fafc;">
      <p>这是参考资料的示例内容。实际内容由场景生成时动态生成。</p>
      <p style="margin-top: 8px; color: #64748b;">展示要求：${renderHint}</p>
    </div>
  </div>
</div>`,
        css: '',
        js: '',
      };
      
    case 'manipulation':
      return {
        type: 'manipulation',
        html: `
<div style="padding: 20px; font-family: system-ui; max-width: 500px;">
  <h2 style="margin: 0 0 16px 0; color: #1e293b;">${title}</h2>
  <p style="color: #64748b; margin-bottom: 24px;">${description}</p>
  
  <form id="toolForm" style="display: flex; flex-direction: column; gap: 16px;">
    <div>
      <label style="display: block; margin-bottom: 4px; font-weight: 500;">备注</label>
      <textarea style="width: 100%; padding: 8px; border: 1px solid #e2e8f0; border-radius: 4px; min-height: 80px;" placeholder="请输入..."></textarea>
    </div>
    <button type="submit" style="padding: 10px 20px; background: #3b82f6; color: white; border: none; border-radius: 6px; cursor: pointer;">提交</button>
  </form>
</div>`,
        css: '',
        js: `
document.getElementById('toolForm').addEventListener('submit', function(e) {
  e.preventDefault();
  alert('表单已提交！实际场景中会将数据发送给 NPC。');
});`,
      };
      
    case 'simulation':
      return {
        type: 'simulation',
        html: `
<div style="font-family: system-ui; height: 400px; display: flex; flex-direction: column;">
  <div style="padding: 16px; background: #1e293b; color: white;">
    <strong>${title}</strong>
  </div>
  <div style="flex: 1; display: flex;">
    <div style="width: 200px; background: #f1f5f9; padding: 16px; border-right: 1px solid #e2e8f0;">
      <div style="padding: 8px; background: #3b82f6; color: white; border-radius: 4px; margin-bottom: 8px;">首页</div>
      <div style="padding: 8px; cursor: pointer;">数据管理</div>
      <div style="padding: 8px; cursor: pointer;">系统设置</div>
    </div>
    <div style="flex: 1; padding: 16px; overflow: auto;">
      <p style="color: #64748b;">${description}</p>
      <p style="color: #94a3b8; margin-top: 8px;">展示要求：${renderHint}</p>
    </div>
  </div>
</div>`,
        css: '',
        js: '',
      };
      
    case 'communication':
      return {
        type: 'communication',
        html: `
<div style="font-family: system-ui; height: 400px; display: flex; flex-direction: column; background: #f8fafc;">
  <div style="padding: 16px; background: #3b82f6; color: white;">
    <strong>📞 ${title}</strong>
  </div>
  <div id="messages" style="flex: 1; padding: 16px; overflow: auto;">
    <div style="text-align: center; color: #94a3b8;">开始对话...</div>
  </div>
  <div style="padding: 16px; border-top: 1px solid #e2e8f0; display: flex; gap: 8px;">
    <input id="msgInput" type="text" style="flex: 1; padding: 8px; border: 1px solid #e2e8f0; border-radius: 4px;" placeholder="输入消息...">
    <button onclick="sendMessage()" style="padding: 8px 16px; background: #3b82f6; color: white; border: none; border-radius: 4px; cursor: pointer;">发送</button>
  </div>
</div>`,
        css: '',
        js: `
function sendMessage() {
  const input = document.getElementById('msgInput');
  const messages = document.getElementById('messages');
  const text = input.value.trim();
  if (!text) return;
  
  messages.innerHTML += '<div style="margin: 8px 0; text-align: right;"><span style="background: #3b82f6; color: white; padding: 6px 12px; border-radius: 12px;">' + text + '</span></div>';
  input.value = '';
  messages.scrollTop = messages.scrollHeight;
}
document.getElementById('msgInput').addEventListener('keypress', function(e) {
  if (e.key === 'Enter') sendMessage();
});`,
      };
      
    case 'analysis':
      return {
        type: 'analysis',
        html: `
<div style="padding: 20px; font-family: system-ui;">
  <h2 style="margin: 0 0 16px 0; color: #1e293b;">📊 ${title}</h2>
  <p style="color: #64748b; margin-bottom: 24px;">${description}</p>
  
  <div style="display: flex; gap: 16px; margin-bottom: 24px;">
    <button onclick="showChart('bar')" style="padding: 8px 16px; background: #3b82f6; color: white; border: none; border-radius: 4px; cursor: pointer;">柱状图</button>
    <button onclick="showChart('pie')" style="padding: 8px 16px; background: #e2e8f0; border: none; border-radius: 4px; cursor: pointer;">饼图</button>
  </div>
  
  <div id="chartArea" style="height: 200px; background: #f8fafc; border-radius: 8px; display: flex; align-items: flex-end; justify-content: center; gap: 16px; padding: 16px;">
    <div style="width: 60px; background: #3b82f6; border-radius: 4px 4px 0 0;" title="数据1: 75"> </div>
    <div style="width: 60px; background: #10b981; border-radius: 4px 4px 0 0;" title="数据2: 50"> </div>
    <div style="width: 60px; background: #f59e0b; border-radius: 4px 4px 0 0;" title="数据3: 90"> </div>
  </div>
</div>`,
        css: '',
        js: `
function showChart(type) {
  const area = document.getElementById('chartArea');
  if (type === 'bar') {
    area.innerHTML = '<div style="width: 60px; height: 150px; background: #3b82f6; border-radius: 4px 4px 0 0;"></div><div style="width: 60px; height: 100px; background: #10b981; border-radius: 4px 4px 0 0;"></div><div style="width: 60px; height: 180px; background: #f59e0b; border-radius: 4px 4px 0 0;"></div>';
  } else {
    area.innerHTML = '<div style="width: 200px; height: 200px; border-radius: 50%; background: conic-gradient(#3b82f6 0% 40%, #10b981 40% 70%, #f59e0b 70% 100%);"></div>';
  }
}`,
      };
      
    default:
      return {
        type: 'unknown',
        html: `
<div style="padding: 20px; font-family: system-ui;">
  <h2 style="margin: 0 0 16px 0; color: #1e293b;">${title}</h2>
  <p style="color: #64748b;">${description}</p>
</div>`,
        css: '',
        js: '',
      };
  }
}

/**
 * 从 LLM 响应中提取 JSON
 */
function extractJSON(text: string): any {
  // 尝试提取 ```json 块
  const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/);
  if (jsonMatch) {
    return JSON.parse(jsonMatch[1]);
  }
  
  // 尝试直接解析
  const jsonStart = text.indexOf('{');
  const jsonEnd = text.lastIndexOf('}');
  if (jsonStart !== -1 && jsonEnd !== -1) {
    return JSON.parse(text.slice(jsonStart, jsonEnd + 1));
  }
  
  throw new Error('无法从响应中提取 JSON');
}

/**
 * 旧版兼容类型和函数（已废弃，请使用 GeneratedToolV2 和 generateToolsHTML）
 * @deprecated 使用 v2 版本
 */

// 旧版类型定义（兼容用）
export interface ToolContent {
  type: string;
  data: Record<string, any>;
}

export interface GeneratedTool {
  id: string;
  capability: 'reference' | 'manipulation' | 'simulation' | 'communication' | 'analysis';
  title: string;
  description: string;
  renderHint: string;
  triggerCondition: {
    taskPhase: number;
    triggerType: 'auto' | 'manual' | 'on_event';
    eventDescription?: string;
  };
  content: ToolContent;
}

/**
 * @deprecated 请使用 generateToolsHTML
 */
export async function generateToolsContent(
  tools: any[],
  context: { scenarioTitle: string; scenarioDescription: string; tasks: any[] }
): Promise<GeneratedTool[]> {
  console.warn('[已废弃] generateToolsContent 已废弃，请使用 generateToolsHTML');
  
  // 转换为 v2 格式
  const v2Tools = tools.map(t => ({
    id: t.id,
    capability: t.capability,
    title: t.title,
    description: t.description,
    renderHint: t.renderHint || '',
    triggerCondition: t.triggerCondition || { taskPhase: 1, triggerType: 'manual' as const },
  }));
  
  const v2Results = await generateToolsHTML(v2Tools, context);
  
  // 转换回 v1 格式
  return v2Results.map(t => ({
    id: t.id,
    capability: t.capability,
    title: t.title,
    description: t.description,
    renderHint: t.renderHint,
    triggerCondition: t.triggerCondition,
    content: {
      type: t.content.type,
      data: {
        html: t.content.html,
        css: t.content.css,
        js: t.content.js,
      },
    },
  }));
}