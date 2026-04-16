/**
 * 工具服务
 * 
 * 整合工具触发管理和内容生成，提供完整的工具生命周期管理：
 * 1. 注册工具大纲
 * 2. 检查触发条件
 * 3. 生成工具内容
 * 4. 管理工具状态
 */

import { createToolTriggerManager, ToolTriggerManager, TriggerContext } from './tool-trigger-service';
import { generateToolsHTML } from './tool-content-generator';
import type { 
  TrainingTool, 
  TrainingToolOutline,
  TrainingCharacter,
  TrainingTask 
} from './types';

/**
 * 工具服务配置
 */
export interface ToolServiceConfig {
  scenarioContext: {
    title: string;
    description: string;
    topic: string;
    userRole: string;
    characters: TrainingCharacter[];
    tasks: TrainingTask[];
    currentTaskIndex: number;
  };
}

/**
 * 工具服务
 */
export class ToolService {
  private triggerManager: ToolTriggerManager;
  private scenarioContext: ToolServiceConfig['scenarioContext'];
  private tools: Map<string, TrainingTool> = new Map();
  
  constructor(config: ToolServiceConfig) {
    this.scenarioContext = config.scenarioContext;
    this.triggerManager = createToolTriggerManager();
  }
  
  /**
   * 注册工具大纲
   */
  registerToolOutlines(outlines: TrainingToolOutline[]): void {
    outlines.forEach(outline => {
      const toolId = outline.title.toLowerCase().replace(/\s+/g, '-');
      const tool: TrainingTool = {
        id: toolId,
        capability: outline.capability,
        title: outline.title,
        description: outline.description,
        triggerCondition: outline.triggerCondition,
        renderHint: outline.renderHint,
      };
      this.tools.set(toolId, tool);
    });
    
    // 注册到触发管理器
    this.triggerManager.registerTools(outlines);
  }
  
  /**
   * 检查触发
   */
  checkTrigger(context: TriggerContext): { toolId: string; triggered: boolean }[] {
    const results: { toolId: string; triggered: boolean }[] = [];
    
    this.tools.forEach((tool, toolId) => {
      const result = this.triggerManager.checkTrigger(toolId, context);
      results.push({ toolId, triggered: result.triggered });
    });
    
    return results;
  }
  
  /**
   * 获取工具内容（如果没有内容则生成）
   */
  async getToolContent(toolId: string): Promise<TrainingTool | null> {
    const tool = this.tools.get(toolId);
    if (!tool) return null;
    
    // 如果已有内容，直接返回
    if (tool.content) return tool;
    
    // 生成 HTML 内容（真正可交互）
    const tools = await generateToolsHTML(
      [{
        id: tool.id || `tool-${Date.now()}`,
        capability: tool.capability,
        title: tool.title,
        description: tool.description,
        triggerCondition: tool.triggerCondition,
        renderHint: tool.renderHint || '',
      }],
      {
        scenarioTitle: this.scenarioContext.title,
        scenarioDescription: this.scenarioContext.description,
        tasks: this.scenarioContext.tasks || [],
      }
    );
    
    const updatedTool = tools[0];
    if (updatedTool && updatedTool.content) {
      const fullTool: TrainingTool = {
        ...tool,
        content: updatedTool.content,
      };
      this.tools.set(toolId, fullTool);
      return fullTool;
    }
    
    return tool;
  }
  
  /**
   * 获取所有工具
   */
  getAllTools(): TrainingTool[] {
    return Array.from(this.tools.values());
  }
}

/**
 * 创建工具服务
 */
export function createToolService(config: ToolServiceConfig): ToolService {
  return new ToolService(config);
}
