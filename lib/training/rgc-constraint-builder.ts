/**
 * RGC 约束构建器
 * 
 * 文档参考: assets/多智能体实训系统 —— 需求AI解构与场景生成引擎（详细设计文档）.md
 * 第5节：约束构建（C层）核心逻辑
 */

import { createLogger } from '@/lib/logger';
import type { RGCTriple, FactList } from './types';
import type { RelationCode, GoalCode, ConstraintCode } from './rgc-types';
import {
  RELATION_CONFIG,
  GOAL_CONFIG,
  CONSTRAINT_CONFIG,
} from './rgc-types';

const log = createLogger('RGCCConstraintBuilder');

// ============================================
// RGC 约束结果
// ============================================

export interface RGCCConstraintResult {
  // 约束条件文本
  knowledgeBoundary: string;
  dialogueRules: string;
  forbiddenContent: string[];
  // 任务目标
  taskGoal: string;
  // 评估标准
  evaluationCriteria: string;
  // NPC 角色设定
  npcRoleSettings: string;
}

// ============================================
// RGC 约束构建器
// ============================================

export class RGCCConstraintBuilder {
  
  /**
   * 构建 RGC 约束文本
   */
  buildRGCText(rgcTriple: RGCTriple, factList: Partial<FactList>): RGCCConstraintResult {
    log.info('[buildRGCText] 构建 RGC 约束', { rCode: rgcTriple.rCode, gCodes: rgcTriple.gCodes, cCode: rgcTriple.cCode });
    
    const { rCode, gCodes, cCode } = rgcTriple;
    const relationConfig = RELATION_CONFIG[rCode as RelationCode];
    const goalConfigs = gCodes.map(g => GOAL_CONFIG[g as GoalCode]).filter(Boolean);
    const constraintConfig = CONSTRAINT_CONFIG[cCode as ConstraintCode];
    
    // 1. 知识边界
    const knowledgeBoundary = this.buildKnowledgeBoundary(rCode as RelationCode, factList);
    
    // 2. 对话规则
    const dialogueRules = this.buildDialogueRules(rCode as RelationCode);
    
    // 3. 禁止内容
    const forbiddenContent = this.buildForbiddenContent(constraintConfig, factList);
    
    // 4. 任务目标
    const taskGoal = this.buildTaskGoal(gCodes as GoalCode[], relationConfig, goalConfigs);
    
    // 5. 评估标准
    const evaluationCriteria = this.buildEvaluationCriteria(gCodes as GoalCode[], goalConfigs);
    
    // 6. NPC 角色设定
    const npcRoleSettings = this.buildNPCRoleSettings(rCode as RelationCode, relationConfig);
    
    return {
      knowledgeBoundary,
      dialogueRules,
      forbiddenContent,
      taskGoal,
      evaluationCriteria,
      npcRoleSettings,
    };
  }
  
  private buildKnowledgeBoundary(rCode: RelationCode, factList: Partial<FactList>): string {
    const relationConfig = RELATION_CONFIG[rCode];
    const roleFacts = factList.roleFacts || [];
    
    // NPC 应该知道的信息
    const npcKnown = roleFacts
      .filter(r => r.characterId !== 'student')
      .flatMap(r => r.knownInfo)
      .concat(['场景背景', '互动规则', '你的角色定位']);
    
    // NPC 不应该主动透露的信息
    const npcForbidden = roleFacts
      .filter(r => r.characterId !== 'student')
      .flatMap(r => r.unknownInfo);
    
    return `【NPC 知识边界】
      
应知信息（可以讨论）：
${npcKnown.map(f => `- ${f}`).join('\n')}

应不知信息（不可主动透露）：
${npcForbidden.length > 0 ? npcForbidden.map(f => `- ${f}`).join('\n') : '- 无特定限制'}

角色定位：${relationConfig.name}
互动模式：${relationConfig.description}`;
  }
  
  private buildDialogueRules(rCode: RelationCode): string {
    const relationConfig = RELATION_CONFIG[rCode];
    const baseRules = [
      '1. 保持角色设定，不跳出角色',
      '2. 使用自然对话语言，避免机械式回答',
      '3. 根据学生表现灵活调整互动策略',
      '4. 积极推动剧情发展',
      '5. ⚠️ 学生只能通过文字对话交流，不能要求学生操作任何系统/设备/软件。需要信息由NPC口述，需要决策让学生用语言表达',
    ];
    
    // 根据关系类型添加特定规则
    if (rCode === 'R2') {
      baseRules.push('5. 适当质疑和挑战学生的观点', '6. 保持专业但有压力的互动氛围');
    } else if (rCode === 'R1') {
      baseRules.push('5. 积极响应学生的合理需求', '6. 给予适当的鼓励和肯定');
    } else if (rCode === 'R3') {
      baseRules.push('5. 保持客观中立，不给出倾向性意见', '6. 以提问引导思考');
    }
    
    return baseRules.join('\n');
  }
  
  private buildForbiddenContent(constraintConfig: { requirements?: string[] } | undefined, factList: Partial<FactList>): string[] {
    const base = [
      '禁止提及"实训"、"AI"、"系统"、"考试"等外部信息',
      '禁止跳出角色设定',
      '禁止透露自己是 AI',
    ];
    
    const custom = factList.interactionBoundary?.forbiddenContent || [];
    return [...base, ...custom];
  }
  
  private buildTaskGoal(
    gCodes: GoalCode[],
    relationConfig: { name: string; description: string },
    goalConfigs: ({ name?: string; description?: string; steps?: string[] })[]
  ): string {
    const goalTexts = goalConfigs
      .map((g, i) => {
        const code = gCodes[i];
        const name = g?.name || code;
        const desc = g?.description || '';
        const steps = g?.steps?.map((s, j) => `  ${j + 1}. ${s}`).join('\n') || '';
        return `【${name}】${desc}\n${steps}`;
      })
      .join('\n\n');
    
    return `任务目标：
${goalTexts}

互动模式：${relationConfig.name}
${relationConfig.description}`;
  }
  
  private buildEvaluationCriteria(
    gCodes: GoalCode[],
    goalConfigs: ({ name?: string; description?: string })[]
  ): string {
    const criteria = [
      '## 评估维度',
      '',
      '### 1. 知识准确性（30%）',
      '- 专业知识点是否正确',
      '- 回答是否有事实依据',
      '',
      '### 2. 沟通表达能力（25%）',
      '- 表达是否清晰有条理',
      '- 是否积极响应对方',
      '- 语言是否得体专业',
      '',
      '### 3. 任务完成度（25%）',
      '- 是否达到任务目标',
      '- 完成质量如何',
      '',
      '### 4. 职业素养（20%）',
      '- 态度是否认真端正',
      '- 是否遵守互动规则',
    ];
    
    return criteria.join('\n');
  }
  
  private buildNPCRoleSettings(rCode: RelationCode, relationConfig: { name: string; description: string }): string {
    const stanceMap: Record<string, string> = {
      R1: '合作、支持、引导',
      R2: '质疑、挑战、评估',
      R3: '中立、提问、观察',
      R4: '灵活应变、多角色协作',
    };
    
    return `## NPC 角色设定

**立场关系**：${relationConfig.name}
**互动风格**：${stanceMap[rCode] || '中性'}
**核心定位**：${relationConfig.description}

**行为准则**：
1. 始终保持角色定位
2. 根据学生表现动态调整策略
3. 推动剧情向目标方向发展
4. 维护场景沉浸感
5. ⚠️ **学生只能通过文字对话交流**：不能要求学生操作任何系统/设备/软件。需要信息由你自己口述，需要决策让学生用语言表达。不能说"请登录XX系统""请使用XX工具""请操作XX设备"`;
  }
}

// ============================================
// 便捷导出
// ============================================

export const rgcConstraintBuilder = new RGCCConstraintBuilder();

export function buildRGCText(rgcTriple: RGCTriple, factList: Partial<FactList>): RGCCConstraintResult {
  return rgcConstraintBuilder.buildRGCText(rgcTriple, factList);
}
