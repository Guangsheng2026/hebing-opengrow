/**
 * 知识图谱引擎 - 能力边界服务
 * 
 * 提供工具和角色的能力边界验证服务
 * 核心规则：角色只能提出学生有对应工具能完成的请求
 */

import { getSupabaseClient } from '@/storage/database';
import type {
  ToolCapabilityBoundary,
  CharacterCapabilityBoundary,
  NPCRequestValidation,
} from './capability-types';

// ============================================================
// 工具能力边界服务
// ============================================================

export class ToolCapabilityService {
  /**
   * 创建工具能力边界
   */
  async createToolCapability(capability: Omit<ToolCapabilityBoundary, 'id' | 'createdAt'>): Promise<ToolCapabilityBoundary> {
    const supabase = getSupabaseClient();
    
    const { data, error } = await supabase
      .from('tool_capability_boundaries')
      .insert({
        tool_id: capability.toolId,
        scenario_id: capability.scenarioId,
        capabilities: capability.capabilities,
        prerequisites: capability.prerequisites,
        related_knowledge_ids: capability.relatedKnowledgeIds,
      })
      .select()
      .single();

    if (error) throw error;
    
    return {
      id: data.id,
      toolId: data.tool_id,
      scenarioId: data.scenario_id,
      capabilities: data.capabilities,
      prerequisites: data.prerequisites,
      relatedKnowledgeIds: data.related_knowledge_ids,
      createdAt: new Date(data.created_at),
    };
  }

  /**
   * 批量创建工具能力边界
   */
  async createToolCapabilities(capabilities: Array<Omit<ToolCapabilityBoundary, 'id' | 'createdAt'>>): Promise<ToolCapabilityBoundary[]> {
    const results: ToolCapabilityBoundary[] = [];
    for (const cap of capabilities) {
      results.push(await this.createToolCapability(cap));
    }
    return results;
  }

  /**
   * 获取场景的工具能力边界
   */
  async getToolCapabilitiesByScenario(scenarioId: string): Promise<ToolCapabilityBoundary[]> {
    const supabase = getSupabaseClient();
    
    const { data, error } = await supabase
      .from('tool_capability_boundaries')
      .select('*')
      .eq('scenario_id', scenarioId);

    if (error) throw error;

    return (data || []).map(item => ({
      id: item.id,
      toolId: item.tool_id,
      scenarioId: item.scenario_id,
      capabilities: item.capabilities,
      prerequisites: item.prerequisites,
      relatedKnowledgeIds: item.related_knowledge_ids,
      createdAt: new Date(item.created_at),
    }));
  }

  /**
   * 检查工具是否支持某个操作
   */
  canPerform(capability: ToolCapabilityBoundary, operation: string): boolean {
    const lowerOp = operation.toLowerCase();
    return capability.capabilities.canDo.some(cap => 
      cap.toLowerCase().includes(lowerOp)
    );
  }

  /**
   * 检查工具是否不能执行某个操作
   */
  cannotPerform(capability: ToolCapabilityBoundary, operation: string): boolean {
    const lowerOp = operation.toLowerCase();
    return capability.capabilities.cannotDo.some(cap => 
      cap.toLowerCase().includes(lowerOp)
    );
  }
}

// ============================================================
// 角色能力边界服务
// ============================================================

export class CharacterCapabilityService {
  /**
   * 创建角色能力边界
   */
  async createCharacterCapability(capability: Omit<CharacterCapabilityBoundary, 'id' | 'createdAt'>): Promise<CharacterCapabilityBoundary> {
    const supabase = getSupabaseClient();
    
    const { data, error } = await supabase
      .from('character_capability_boundaries')
      .insert({
        character_id: capability.characterId,
        scenario_id: capability.scenarioId,
        expertise_area_ids: capability.expertiseAreaIds,
        available_tool_ids: capability.availableToolIds,
        can_request: capability.canRequest,
        can_provide: capability.canProvide,
      })
      .select()
      .single();

    if (error) throw error;
    
    return {
      id: data.id,
      characterId: data.character_id,
      scenarioId: data.scenario_id,
      expertiseAreaIds: data.expertise_area_ids,
      availableToolIds: data.available_tool_ids,
      canRequest: data.can_request,
      canProvide: data.can_provide,
      createdAt: new Date(data.created_at),
    };
  }

  /**
   * 批量创建角色能力边界
   */
  async createCharacterCapabilities(capabilities: Array<Omit<CharacterCapabilityBoundary, 'id' | 'createdAt'>>): Promise<CharacterCapabilityBoundary[]> {
    const results: CharacterCapabilityBoundary[] = [];
    for (const cap of capabilities) {
      results.push(await this.createCharacterCapability(cap));
    }
    return results;
  }

  /**
   * 获取场景的角色能力边界
   */
  async getCharacterCapabilitiesByScenario(scenarioId: string): Promise<CharacterCapabilityBoundary[]> {
    const supabase = getSupabaseClient();
    
    const { data, error } = await supabase
      .from('character_capability_boundaries')
      .select('*')
      .eq('scenario_id', scenarioId);

    if (error) throw error;

    return (data || []).map(item => ({
      id: item.id,
      characterId: item.character_id,
      scenarioId: item.scenario_id,
      expertiseAreaIds: item.expertise_area_ids,
      availableToolIds: item.available_tool_ids,
      canRequest: item.can_request,
      canProvide: item.can_provide,
      createdAt: new Date(item.created_at),
    }));
  }

  /**
   * 获取角色的有效请求列表
   */
  async getValidRequests(
    characterId: string,
    scenarioId: string,
    studentAvailableTools: string[]
  ): Promise<Array<{ description: string; requiresToolId: string; isValid: boolean }>> {
    const capabilities = await this.getCharacterCapabilitiesByScenario(scenarioId);
    const charCapability = capabilities.find(c => c.characterId === characterId);
    
    if (!charCapability) return [];

    return charCapability.canRequest.map(req => ({
      description: req.description,
      requiresToolId: req.requiresStudentToolId,
      isValid: studentAvailableTools.includes(req.requiresStudentToolId),
    }));
  }

  /**
   * 验证角色请求是否合理（核心方法！）
   */
  async validateRequest(
    characterId: string,
    scenarioId: string,
    requestDescription: string,
    studentAvailableTools: string[]
  ): Promise<NPCRequestValidation> {
    const validRequests = await this.getValidRequests(characterId, scenarioId, studentAvailableTools);
    
    // 尝试匹配请求
    const matchedRequest = validRequests.find(req => 
      requestDescription.toLowerCase().includes(req.description.toLowerCase())
    );

    if (!matchedRequest) {
      // 没有找到匹配的请求定义，可能是新请求
      // 这里需要更智能的匹配逻辑
      return {
        isValid: true, // 默认允许
        reason: '未找到请求定义，默认允许',
      };
    }

    if (!matchedRequest.isValid) {
      return {
        isValid: false,
        reason: `学生缺少必需的工具来完成此请求`,
        suggestion: `可以建议学生使用其他方式或寻求帮助`,
      };
    }

    return {
      isValid: true,
      reason: '请求合理，学生有对应的工具可以完成',
    };
  }

  /**
   * 构建角色能力约束提示词（用于 LLM）
   */
  buildCapabilityPrompt(
    characterId: string,
    scenarioId: string,
    studentAvailableTools: string[]
  ): string {
    // 同步获取有效请求（避免 async）
    return `
【重要约束】作为场景中的角色，你只能提出学生有能力完成的请求。

学生当前可用的工具：
${studentAvailableTools.map(t => `- ${t}`).join('\n') || '（无）'}

规则：
1. 如果要求学生执行某个操作，必须确保学生有对应的工具
2. 例如：要求学生修改代码 → 学生需要有代码编辑器
3. 例如：要求学生处理退款 → 学生需要有支付系统
4. 如果学生没有对应的工具，你应该：
   - 改变请求方式
   - 提供替代方案
   - 或通过对话引导而非直接要求操作

请严格遵守以上约束，确保对话的合理性。
`;
  }
}

// ============================================================
// 导出单例
// ============================================================

export const toolCapabilityService = new ToolCapabilityService();
export const characterCapabilityService = new CharacterCapabilityService();
