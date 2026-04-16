/**
 * 能力边界生成器
 * 
 * 在场景创建时自动生成：
 * 1. 工具能力边界（能做什么/不能做什么）
 * 2. 角色能力边界（能要求什么）
 * 
 * 核心规则：角色只能提出学生有对应工具能完成的请求
 */

import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { getQuickModelId } from '@/lib/server/model-config-service';
import type {
  CharacterRequestDefinition,
} from './capability-types';
import type {
  TrainingTool,
  TrainingCharacter,
  TrainingTask,
  ToolCapabilityBoundary,
} from '@/lib/training/types';

// ============================================================
// 类型定义
// ============================================================

/**
 * 简化的工具能力边界（用于生成结果）
 */
export interface SimplifiedToolCapabilityBoundary {
  canDo: string[];
  cannotDo: string[];
  prerequisites: string[];
}

/**
 * 生成的工具能力边界
 */
export interface GeneratedToolCapability {
  toolId: string;
  toolTitle: string;
  capabilityBoundary: SimplifiedToolCapabilityBoundary;
}

/**
 * 生成的角色能力边界
 */
export interface GeneratedCharacterCapability {
  characterId: string;
  characterName: string;
  expertiseAreas: string[];
  availableToolIds: string[];
  canRequest: CharacterRequestDefinition[];
  canProvide: string[];
}

/**
 * 生成请求参数
 */
export interface CapabilityGenerationRequest {
  scenarioId: string;
  topic: string;
  description: string;
  tools: TrainingTool[];
  characters: TrainingCharacter[];
  tasks: TrainingTask[];
}

/**
 * 生成结果
 */
export interface CapabilityGenerationResult {
  toolCapabilities: GeneratedToolCapability[];
  characterCapabilities: GeneratedCharacterCapability[];
}

// ============================================================
// 能力边界生成器
// ============================================================

export class CapabilityBoundaryGenerator {
  private llmClient: LLMClient;

  constructor(customHeaders?: Record<string, string>) {
    const config = new Config();
    this.llmClient = new LLMClient(config, customHeaders);
  }

  /**
   * 生成完整的能力边界
   */
  async generateCapabilities(request: CapabilityGenerationRequest): Promise<CapabilityGenerationResult> {
    // 1. 生成工具能力边界
    const toolCapabilities = await this.generateToolCapabilities(request);

    // 2. 生成角色能力边界（依赖工具能力）
    const characterCapabilities = await this.generateCharacterCapabilities(request, toolCapabilities);

    return {
      toolCapabilities,
      characterCapabilities,
    };
  }

  /**
   * 生成工具能力边界
   */
  private async generateToolCapabilities(
    request: CapabilityGenerationRequest
  ): Promise<GeneratedToolCapability[]> {
    if (!request.tools || request.tools.length === 0) {
      return [];
    }

    const prompt = this.buildToolCapabilityPrompt(request);

    try {
      const response = await this.llmClient.invoke([
        { role: 'system', content: TOOL_CAPABILITY_SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ], {
        model: await getQuickModelId('llm'),
        temperature: 0.3,
      });

      return this.parseToolCapabilities(response.content, request.tools);
    } catch (error) {
      console.error('[CapabilityBoundaryGenerator] 工具能力边界生成失败:', error);
      // 返回默认能力边界
      return this.getDefaultToolCapabilities(request.tools);
    }
  }

  /**
   * 生成角色能力边界
   */
  private async generateCharacterCapabilities(
    request: CapabilityGenerationRequest,
    toolCapabilities: GeneratedToolCapability[]
  ): Promise<GeneratedCharacterCapability[]> {
    if (!request.characters || request.characters.length === 0) {
      return [];
    }

    const prompt = this.buildCharacterCapabilityPrompt(request, toolCapabilities);

    try {
      const response = await this.llmClient.invoke([
        { role: 'system', content: CHARACTER_CAPABILITY_SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ], {
        model: await getQuickModelId('llm'),
        temperature: 0.3,
      });

      return this.parseCharacterCapabilities(response.content, request.characters, toolCapabilities);
    } catch (error) {
      console.error('[CapabilityBoundaryGenerator] 角色能力边界生成失败:', error);
      // 返回默认能力边界
      return this.getDefaultCharacterCapabilities(request.characters, toolCapabilities);
    }
  }

  // ============================================================
  // 提示词构建
  // ============================================================

  private buildToolCapabilityPrompt(request: CapabilityGenerationRequest): string {
    const toolsInfo = request.tools.map((tool, index) => `
${index + 1}. ${tool.title}（ID: ${tool.id || `tool-${index}`}）
   - 类型: ${tool.capability}
   - 描述: ${tool.description}
   - 用途: ${tool.renderHint || '根据场景动态生成'}
`).join('\n');

    return `
请为以下实训场景中的工具定义"能力边界"。

## 场景信息
- 主题: ${request.topic}
- 描述: ${request.description}

## 工具列表
${toolsInfo}

## 输出要求

为每个工具定义能力边界（JSON数组格式）：
\`\`\`json
[
  {
    "toolId": "工具ID",
    "toolTitle": "工具名称",
    "capabilityBoundary": {
      "canDo": ["能做的事情1", "能做的事情2"],
      "cannotDo": ["不能做的事情1", "不能做的事情2"],
      "prerequisites": ["使用前提1", "使用前提2"]
    }
  }
]
\`\`\`

## 能力边界定义原则

1. **canDo（能做什么）**：
   - 明确列出该工具支持的操作
   - 例如：代码编辑器 → "编写代码", "修改代码", "语法高亮"

2. **cannotDo（不能做什么）**：
   - 明确列出该工具不支持的操作（重要！）
   - 例如：代码编辑器 → "自动修复bug", "自动生成完整功能"
   - 支付系统 → "修改订单金额", "删除交易记录"

3. **prerequisites（使用前提）**：
   - 使用该工具需要的条件
   - 例如：代码编辑器 → "需要有代码文件"

请直接输出JSON数组。
`;
  }

  private buildCharacterCapabilityPrompt(
    request: CapabilityGenerationRequest,
    toolCapabilities: GeneratedToolCapability[]
  ): string {
    const charactersInfo = request.characters.map((char, index) => `
${index + 1}. ${char.name}（ID: ${char.id}）
   - 角色: ${char.roleName || char.role}
   - 性格: ${char.personality}
   - 背景: ${char.background}
`).join('\n');

    const toolsInfo = toolCapabilities.map(tc => `
- ${tc.toolTitle}（ID: ${tc.toolId}）
  能做: ${tc.capabilityBoundary.canDo.join(', ')}
  不能做: ${tc.capabilityBoundary.cannotDo.join(', ')}
`).join('\n');

    return `
请为以下实训场景中的角色定义"能力边界"。

## 场景信息
- 主题: ${request.topic}
- 描述: ${request.description}

## 角色列表
${charactersInfo}

## 场景中的工具（学生可用）
${toolsInfo}

## 输出要求

为每个角色定义能力边界（JSON数组格式）：
\`\`\`json
[
  {
    "characterId": "角色ID",
    "characterName": "角色名称",
    "expertiseAreas": ["专业领域1", "专业领域2"],
    "availableToolIds": ["该角色能操作的工具ID"],
    "canRequest": [
      {
        "id": "req-001",
        "description": "请修改这段代码",
        "requiresStudentToolId": "学生需要的工具ID",
        "requiresStudentSkill": "学生需要的技能（可选）",
        "isValid": true
      }
    ],
    "canProvide": ["能给予的帮助1", "能给予的帮助2"]
  }
]
\`\`\`

## ⭐ 核心规则：角色请求验证

**角色只能提出学生有对应工具能完成的请求！**

示例：
- 导师要求学生修改代码 → 学生需要有"代码编辑器"工具 → isValid: true
- 客户要求学生退款 → 学生需要有"支付系统"工具 → 如果没有，isValid: false

请确保：
1. 每个请求都关联到学生需要的工具
2. isValid 字段反映学生是否有对应的工具
3. 不要提出学生无法完成的请求

请直接输出JSON数组。
`;
  }

  // ============================================================
  // 解析方法
  // ============================================================

  private parseToolCapabilities(
    content: string,
    tools: TrainingTool[]
  ): GeneratedToolCapability[] {
    try {
      const jsonMatch = content.match(/\[[\s\S]*\]/);
      if (!jsonMatch) {
        return this.getDefaultToolCapabilities(tools);
      }

      const parsed = JSON.parse(jsonMatch[0]);
      return parsed.map((item: any, index: number) => ({
        toolId: item.toolId || tools[index]?.id || `tool-${index}`,
        toolTitle: item.toolTitle || tools[index]?.title || '',
        capabilityBoundary: {
          canDo: item.capabilityBoundary?.canDo || [],
          cannotDo: item.capabilityBoundary?.cannotDo || [],
          prerequisites: item.capabilityBoundary?.prerequisites || [],
        },
      }));
    } catch (error) {
      console.error('[parseToolCapabilities] 解析失败:', error);
      return this.getDefaultToolCapabilities(tools);
    }
  }

  private parseCharacterCapabilities(
    content: string,
    characters: TrainingCharacter[],
    toolCapabilities: GeneratedToolCapability[]
  ): GeneratedCharacterCapability[] {
    try {
      const jsonMatch = content.match(/\[[\s\S]*\]/);
      if (!jsonMatch) {
        return this.getDefaultCharacterCapabilities(characters, toolCapabilities);
      }

      const parsed = JSON.parse(jsonMatch[0]);
      return parsed.map((item: any, index: number) => ({
        characterId: item.characterId || characters[index]?.id || `npc-${index}`,
        characterName: item.characterName || characters[index]?.name || '',
        expertiseAreas: item.expertiseAreas || [],
        availableToolIds: item.availableToolIds || [],
        canRequest: (item.canRequest || []).map((req: any, reqIndex: number) => ({
          id: req.id || `req-${reqIndex}`,
          description: req.description || '',
          requiresStudentToolId: req.requiresStudentToolId || '',
          requiresStudentSkill: req.requiresStudentSkill,
          isValid: req.isValid ?? true,
        })),
        canProvide: item.canProvide || [],
      }));
    } catch (error) {
      console.error('[parseCharacterCapabilities] 解析失败:', error);
      return this.getDefaultCharacterCapabilities(characters, toolCapabilities);
    }
  }

  // ============================================================
  // 默认值
  // ============================================================

  private getDefaultToolCapabilities(tools: TrainingTool[]): GeneratedToolCapability[] {
    return tools.map((tool, index) => ({
      toolId: tool.id || `tool-${index}`,
      toolTitle: tool.title,
      capabilityBoundary: {
        canDo: [`使用${tool.title}`],
        cannotDo: [],
        prerequisites: [],
      },
    }));
  }

  private getDefaultCharacterCapabilities(
    characters: TrainingCharacter[],
    _toolCapabilities: GeneratedToolCapability[]
  ): GeneratedCharacterCapability[] {
    return characters.map((char, index) => ({
      characterId: char.id || `npc-${index}`,
      characterName: char.name,
      expertiseAreas: [],
      availableToolIds: [],
      canRequest: [],
      canProvide: ['提供信息', '回答问题'],
    }));
  }
}

// ============================================================
// System Prompts
// ============================================================

const TOOL_CAPABILITY_SYSTEM_PROMPT = `
你是一位专业的工具设计师，擅长定义工具的能力边界。

你的任务是为每个工具定义：
1. 能做什么（canDo）：该工具支持的操作
2. 不能做什么（cannotDo）：该工具不支持的操作（这很重要！）
3. 使用前提（prerequisites）：使用该工具需要的条件

注意：明确定义"不能做什么"可以避免用户误用工具。
`;

const CHARACTER_CAPABILITY_SYSTEM_PROMPT = `
你是一位专业的角色设计师，擅长定义角色的能力边界。

你的核心任务是确保角色只能提出学生有对应工具能完成的请求。

【核心规则】
- 角色请求 → 检查学生是否有对应工具 → 有效/无效
- 如果学生没有对应的工具，角色不应该提出该请求

这是保证实训场景合理性的关键！
`;

// ============================================================
// 导出
// ============================================================

export function createCapabilityBoundaryGenerator(customHeaders?: Record<string, string>): CapabilityBoundaryGenerator {
  return new CapabilityBoundaryGenerator(customHeaders);
}
