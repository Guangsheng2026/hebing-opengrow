/**
 * 实训动作系统（简化版）
 * 
 * ⭐ 核心设计：直接复用 OpenMAIC 的动作类型，不重复造轮子！
 * 
 * 复用来源：
 * - Action 类型：来自 lib/types/action.ts
 * - 动作解析：来自 lib/generation/action-parser.ts
 * - 白板组件：来自 components/whiteboard/
 * 
 * 实训特有能力：
 * - html_render：万能 HTML 渲染（工具界面、仿真、图表等）
 */

// ⭐ 直接从 OpenMAIC 导入动作类型
export type { Action, ActionType } from '@/lib/types/action';

// ⭐ 复用 OpenMAIC 的动作解析器
export { parseActionsFromStructuredOutput } from '@/lib/generation/action-parser';

/**
 * 实训系统动作输出格式
 */
export type TrainingActionOutput = 
  | { type: 'text'; content: string }
  | { type: 'action'; name: string; params?: Record<string, any> };

/**
 * 实训支持的动作名称
 */
export type TrainingActionName = 
  // 白板动作（复用 OpenMAIC）
  | 'wb_open'
  | 'wb_close'
  | 'wb_draw_text'
  | 'wb_draw_shape'
  | 'wb_draw_chart'
  | 'wb_draw_table'
  | 'wb_draw_line'
  | 'wb_draw_diagram'  // 兼容旧代码
  | 'wb_clear'
  | 'wb_delete'
  // 工具动作
  | 'tool_open'
  | 'tool_update'
  | 'tool_close'
  // 万能 HTML 渲染
  | 'html_render'
  // 其他
  | 'spotlight'
  | 'show_message'
  | 'play_audio'
  | 'play_video';

/**
 * 获取动作描述（用于 NPC 系统提示词）
 */
export function getTrainingActionDescriptions(): string {
  return `
## 可用动作

### 1. 白板动作（用于可视化解释）

- **wb_open**: 打开白板
- **wb_draw_text**: 绘制文字 {"text": "内容", "x": 100, "y": 50}
- **wb_draw_chart**: 绘制图表 {"chartType": "bar", "data": {...}}
- **wb_clear**: 清空白板
- **wb_close**: 关闭白板

### 2. HTML 渲染（万能能力）⭐ 最强大

可以渲染任意 HTML + CSS + JavaScript，实现：
- 表单、表格、图表
- 物理仿真、化学实验
- 计算器、代码编辑器
- 任何交互组件

格式：{"type":"action","name":"html_render","params":{"html":"<your-html>","css":"<optional-css>","js":"<optional-js>"}}

### 3. 工具动作

- **tool_open**: 打开工具 {"toolId": "工具ID"}

### 4. 其他动作

- **spotlight**: 聚焦元素 {"elementId": "元素ID"}
- **show_message**: 显示消息 {"message": "消息内容"}
`;
}

/**
 * 获取动作示例（用于 NPC 系统提示词）
 */
export function getTrainingActionExamples(): string {
  return `
示例1：绘制柱状图
{"type":"action","name":"wb_draw_chart","params":{"chartType":"bar","x":100,"y":100,"width":400,"height":300,"data":{"labels":["Q1","Q2","Q3"],"legends":["销售额"],"series":[[100,150,120]]}}}

示例2：渲染交互表单
{"type":"action","name":"html_render","params":{"html":"<div style='padding:20px'><h3>客户查询</h3><input id='customerId' placeholder='输入客户ID'/><button onclick='query()'>查询</button></div>","js":"function query(){const id=document.getElementById('customerId').value;alert('查询客户:'+id);}"}}

示例3：打开工具
{"type":"action","name":"tool_open","params":{"toolId":"customer-database"}}
`;
}

/**
 * 获取默认允许的动作列表
 */
export function getDefaultAllowedActions(): TrainingActionName[] {
  return [
    'wb_open',
    'wb_close',
    'wb_draw_text',
    'wb_draw_chart',
    'wb_clear',
    'html_render',
    'tool_open',
    'show_message',
  ];
}
