/**
 * 工具触发服务
 * 
 * ⚠️ 注意：此服务目前未被使用，保留供将来重构参考
 * 
 * 当前实现问题：
 * - 定义的 `auto` 触发模式会在任务阶段开始时自动展示工具
 * - 这与实际需求不符：工具应该由剧情事件触发（NPC对话、学生操作等）
 * 
 * 正确的触发模式应该是：
 * - NPC 对话中提到某个工具 → 触发工具展示
 * - 学生完成某个操作 → 触发相关工具
 * - LLM 根据场景上下文决定是否输出动作（当前已实现的机制）
 * 
 * 当前的动作触发机制在 `chat-stream/route.ts` 中：
 * - NPC 输出 JSON 数组格式，包含 `{"type":"action","name":"tool_open","params":{...}}`
 * - 前端解析动作并执行
 * 
 * 根据触发条件管理工具的展示和激活：
 * - auto: 任务阶段开始时自动展示（⚠️ 不推荐使用）
 * - manual: 学生主动点击使用
 * - on_event: NPC 对话触发特定关键词
 */

import type { 
  TrainingTool, 
  TrainingToolOutline,
  ToolTriggerType 
} from './types';

/**
 * 触发上下文
 */
export interface TriggerContext {
  // 当前任务阶段（从1开始）
  currentTaskPhase: number;
  
  // 最近对话内容
  recentDialogue?: {
    speakerId: string;
    speakerName: string;
    content: string;
  };
  
  // 已触发的关键词
  triggeredKeywords?: string[];
}

/**
 * 触发结果
 */
export interface TriggerResult {
  // 是否触发
  triggered: boolean;
  
  // 触发原因
  reason?: string;
  
  // 匹配的关键词
  matchedKeywords?: string[];
}

/**
 * 工具触发管理器
 */
export class ToolTriggerManager {
  private tools: Map<string, TrainingToolOutline> = new Map();
  private toolStates: Map<string, {
    status: 'locked' | 'available' | 'active' | 'used';
    triggeredAt?: number;
    triggeredReason?: string;
  }> = new Map();

  /**
   * 注册工具
   */
  registerTools(tools: TrainingToolOutline[]): void {
    this.tools.clear();
    this.toolStates.clear();
    
    tools.forEach((tool, index) => {
      const toolId = `tool-${index + 1}`;
      this.tools.set(toolId, tool);
      
      // 根据触发类型初始化状态
      const triggerType = tool.triggerCondition.triggerType;
      this.toolStates.set(toolId, {
        status: triggerType === 'auto' ? 'available' : 'available',
      });
    });
  }

  /**
   * 检查工具是否应该触发
   */
  checkTrigger(toolId: string, context: TriggerContext): TriggerResult {
    const tool = this.tools.get(toolId);
    const state = this.toolStates.get(toolId);
    
    if (!tool || !state) {
      return { triggered: false, reason: '工具不存在' };
    }
    
    // 已使用的工具不再触发
    if (state.status === 'used') {
      return { triggered: false, reason: '工具已使用' };
    }
    
    // 已激活的工具不需要再次触发
    if (state.status === 'active') {
      return { triggered: false, reason: '工具已激活' };
    }
    
    const { triggerType, taskPhase, eventDescription } = tool.triggerCondition;
    
    // 1. 自动触发：任务阶段匹配
    if (triggerType === 'auto') {
      if (context.currentTaskPhase === taskPhase) {
        return {
          triggered: true,
          reason: `任务阶段 ${taskPhase} 开始，自动展示工具`,
        };
      }
      return {
        triggered: false,
        reason: `任务阶段不匹配（需要 ${taskPhase}，当前 ${context.currentTaskPhase}）`,
      };
    }
    
    // 2. 手动触发：学生主动使用
    if (triggerType === 'manual') {
      // 手动工具始终可用（由 UI 展示按钮）
      return {
        triggered: false,
        reason: '手动工具，等待学生主动使用',
      };
    }
    
    // 3. 事件触发：NPC 对话关键词
    if (triggerType === 'on_event') {
      if (!context.recentDialogue) {
        return { triggered: false, reason: '无对话内容' };
      }
      
      // 提取关键词（从 eventDescription 中解析）
      const keywords = this.extractKeywords(eventDescription || '');
      const matchedKeywords: string[] = [];
      
      // 检查对话中是否包含关键词
      const dialogueContent = context.recentDialogue.content.toLowerCase();
      for (const keyword of keywords) {
        if (dialogueContent.includes(keyword.toLowerCase())) {
          matchedKeywords.push(keyword);
        }
      }
      
      if (matchedKeywords.length > 0) {
        return {
          triggered: true,
          reason: `NPC "${context.recentDialogue.speakerName}" 提到了关键词：${matchedKeywords.join('、')}`,
          matchedKeywords,
        };
      }
      
      return {
        triggered: false,
        reason: '对话中未匹配到关键词',
      };
    }
    
    return { triggered: false, reason: '未知触发类型' };
  }

  /**
   * 批量检查所有工具的触发状态
   */
  checkAllTriggers(context: TriggerContext): Array<{
    toolId: string;
    tool: TrainingToolOutline;
    state: { status: string; triggeredAt?: number; triggeredReason?: string };
    triggerResult: TriggerResult;
  }> {
    const results: Array<{
      toolId: string;
      tool: TrainingToolOutline;
      state: { status: string; triggeredAt?: number; triggeredReason?: string };
      triggerResult: TriggerResult;
    }> = [];
    
    this.tools.forEach((tool, toolId) => {
      const state = this.toolStates.get(toolId)!;
      const triggerResult = this.checkTrigger(toolId, context);
      
      // 如果触发成功，更新状态
      if (triggerResult.triggered) {
        this.toolStates.set(toolId, {
          ...state,
          status: 'active',
          triggeredAt: Date.now(),
          triggeredReason: triggerResult.reason,
        });
      }
      
      results.push({
        toolId,
        tool,
        state: this.toolStates.get(toolId)!,
        triggerResult,
      });
    });
    
    return results;
  }

  /**
   * 标记工具为已使用
   */
  markAsUsed(toolId: string): void {
    const state = this.toolStates.get(toolId);
    if (state) {
      this.toolStates.set(toolId, {
        ...state,
        status: 'used',
      });
    }
  }

  /**
   * 获取工具状态
   */
  getToolStatus(toolId: string): 'locked' | 'available' | 'active' | 'used' | undefined {
    return this.toolStates.get(toolId)?.status;
  }

  /**
   * 获取所有可用工具
   */
  getAvailableTools(): Array<{ toolId: string; tool: TrainingToolOutline }> {
    const available: Array<{ toolId: string; tool: TrainingToolOutline }> = [];
    
    this.tools.forEach((tool, toolId) => {
      const state = this.toolStates.get(toolId);
      if (state && (state.status === 'available' || state.status === 'active')) {
        available.push({ toolId, tool });
      }
    });
    
    return available;
  }

  /**
   * 获取所有激活的工具
   */
  getActiveTools(): Array<{ toolId: string; tool: TrainingToolOutline }> {
    const active: Array<{ toolId: string; tool: TrainingToolOutline }> = [];
    
    this.tools.forEach((tool, toolId) => {
      const state = this.toolStates.get(toolId);
      if (state && state.status === 'active') {
        active.push({ toolId, tool });
      }
    });
    
    return active;
  }

  /**
   * 提取关键词
   */
  private extractKeywords(description: string): string[] {
    // 简单的关键词提取逻辑
    // 可以根据需要增强，例如使用 NLP
    const keywords: string[] = [];
    
    // 提取引号内的内容作为关键词
    const quotedMatches = description.match(/["「『]([^"」』]+)["」』]/g);
    if (quotedMatches) {
      keywords.push(...quotedMatches.map(m => m.replace(/["「」『』]/g, '')));
    }
    
    // 如果没有引号，按逗号/顿号分割
    if (keywords.length === 0 && description) {
      const parts = description.split(/[,，、;；]/);
      keywords.push(...parts.map(p => p.trim()).filter(p => p.length > 0));
    }
    
    return keywords;
  }
}

/**
 * 创建工具触发管理器
 */
export function createToolTriggerManager(): ToolTriggerManager {
  return new ToolTriggerManager();
}
