/**
 * 世界书生成器
 * 
 * 文档参考: assets/多智能体实训系统 —— 需求AI解构与场景生成引擎（详细设计文档）.md
 * 第6节：世界书生成模块设计
 * 
 * v2.0 增强：集成内涵生成器，生成完整的开场介绍数据
 */

import { createLogger } from '@/lib/logger';
import type { FactList, RGCTriple, RoleFacts, CharacterRelation, TrainingTask, ScenarioIntroduction } from './types';
import type { DemandAnalysisResult } from './demand-analyzer';
import {
  type RelationCode,
  type GoalCode,
  RELATION_CONFIG,
  GOAL_CONFIG,
} from './rgc-types';
import { rgcConstraintBuilder } from './rgc-constraint-builder';
import { ContextGenerator, generateIntroductionWithAI } from './demand-analyzer';

const log = createLogger('WorldbookGenerator');

// ============================================
// 世界书结构
// ============================================

export interface Worldbook {
  meta: WorldbookMeta;
  sceneFacts: SceneFacts;
  characters: CharacterDefinition[];
  interactionRules: InteractionRules;
  knowledgeGraph: KnowledgeNode[];
  background: string;
  npcPrompts: Record<string, string>;
  /** v2.0 新增：开场介绍数据 */
  introduction?: import('./types').ScenarioIntroduction;
}

export interface WorldbookMeta {
  sceneType: string;
  domain: string;
  era: string;
  difficulty: 'easy' | 'medium' | 'hard';
  rgcConfig: RGCTriple;
}

export interface SceneFacts {
  background: string;
  time: string;
  location: string;
  purpose: string;
  coreEvent?: string;
  atmosphere?: string;
  keyProps?: string[];
}

export interface CharacterDefinition {
  characterId: string;
  characterName: string;
  roleType: 'student' | 'npc';
  roleTitle?: string;  // ⭐ 职务名称（如：销售顾问、市场总监）
  description: string;
  personality?: string[];
  knowledgeBoundary: KnowledgeBoundary;
  dialogueStyle?: string;
  goal: string;
  stance: RelationCode;
  // ⭐ AI 生成的角色外观信息（用于立绘和 TTS 性别一致性）
  gender?: 'male' | 'female';
  age?: number;
  appearance?: string;
  clothing?: string;
}

export interface KnowledgeBoundary {
  knownFacts: string[];
  unknownFacts: string[];
  expertise?: string[];
  shareableInfo?: string[];
  secretInfo?: string[];
}

export interface InteractionRules {
  basicRules: string[];
  rgcRules: string[];
  forbiddenContent: string[];
}

export interface KnowledgeNode {
  id: string;
  type: 'concept' | 'rule' | 'fact';
  name: string;
  description: string;
  importance: 'core' | 'important' | 'minor';
}

// ============================================
// 世界书生成器类
// ============================================

export class WorldbookGenerator {
  
  async generateWorldbook(
    demandResult: DemandAnalysisResult,
    options?: { extraDetails?: Record<string, string> }
  ): Promise<Worldbook> {
    log.info('[generateWorldbook] 开始生成世界书');
    
    const { factListFrame, rCode, gCodes, cCode, parsedIntent, studentRole, npcRoles } = demandResult;
    
    const rgcConfig: RGCTriple = { rCode, gCodes, cCode };
    
    // 1. 场景事实
    const sceneFacts = this.generateSceneFacts(factListFrame, rgcConfig);
    
    // 2. 角色定义
    const characters = this.generateCharacters(factListFrame, rgcConfig, studentRole, npcRoles);
    
    // 3. 互动规则
    const interactionRules = this.generateInteractionRules(factListFrame, rgcConfig);
    
    // 4. 知识图谱
    const knowledgeGraph = this.generateKnowledgeGraph(factListFrame, rgcConfig, characters);
    
    // 5. 背景
    const background = this.generateBackground(sceneFacts, rgcConfig);
    
    // 6. NPC 提示词
    const npcPrompts = this.generateNPCPrompts(characters);
    
    // 7. v2.0 新增：使用 AI 生成开场介绍数据
    const introduction = await generateIntroductionWithAI(demandResult, {
      background: sceneFacts.background,
      purpose: sceneFacts.purpose,
      characterNames: characters.filter(c => c.roleType !== 'student').map(c => c.characterName),
    });
    
    // ⭐ 8. 使用 AI 回填 NPC 的 gender/age/appearance/clothing 信息
    // 这些信息用于确保立绘外观和 TTS 音色的性别一致性
    if (introduction?.npcProfiles && Array.isArray(introduction.npcProfiles)) {
      const npcCharacters = characters.filter(c => c.roleType === 'npc');
      introduction.npcProfiles.forEach((npcProfile: any, index: number) => {
        if (index < npcCharacters.length) {
          const charDef = npcCharacters[index];
          // 回填具体姓名（如"张伟"替代"客户"）
          if (npcProfile.name) {
            log.info(`[generateWorldbook] 回填 NPC 姓名: ${charDef.characterName} → ${npcProfile.name}`);
            charDef.characterName = npcProfile.name;
          }
          // ⭐ 回填性别（立绘和 TTS 性别一致性的关键）
          if (npcProfile.gender === 'male' || npcProfile.gender === 'female') {
            charDef.gender = npcProfile.gender;
            log.info(`[generateWorldbook] 回填 NPC 性别: ${charDef.characterName} → ${npcProfile.gender}`);
          }
          // ⭐ 回填年龄（立绘需要）
          if (npcProfile.age && typeof npcProfile.age === 'number') {
            charDef.age = npcProfile.age;
          }
          // ⭐ 回填外貌描述（立绘需要）
          if (npcProfile.appearance) {
            charDef.appearance = npcProfile.appearance;
          }
          // ⭐ 回填穿着描述（立绘需要）
          if (npcProfile.clothing) {
            charDef.clothing = npcProfile.clothing;
          }
          // 回填详细描述
          if (npcProfile.firstImpression) {
            charDef.description = npcProfile.firstImpression + (charDef.description ? `。${charDef.description}` : '');
          }
          // 回填性格特征
          if (npcProfile.personality) {
            charDef.personality = [
              ...(charDef.personality || []),
              npcProfile.personality,
            ];
          }
          // 回填核心诉求作为 goal
          if (npcProfile.demand) {
            charDef.goal = npcProfile.demand + (charDef.goal ? `。${charDef.goal}` : '');
          }
          // 回填情绪状态
          if (npcProfile.emotion) {
            charDef.dialogueStyle = `${npcProfile.emotion}，${charDef.dialogueStyle || '自然表达'}`;
          }
          // 回填底线到知识边界
          if (npcProfile.bottomLine) {
            charDef.knowledgeBoundary.unknownFacts = [
              ...charDef.knowledgeBoundary.unknownFacts,
              `底线：${npcProfile.bottomLine}`,
            ];
          }
        }
      });
      
      // ⭐ 处理 AI 生成了额外 NPC 的情况（数量超过预定义的 npcRoles）
      if (introduction.npcProfiles.length > npcCharacters.length) {
        log.info(`[generateWorldbook] AI 生成了 ${introduction.npcProfiles.length} 个 NPC，预定义只有 ${npcCharacters.length} 个，补充额外角色`);
        for (let i = npcCharacters.length; i < introduction.npcProfiles.length; i++) {
          const npcProfile = introduction.npcProfiles[i];
          characters.push({
            characterId: `npc-${i + 1}`,
            characterName: npcProfile.name || `角色${i + 1}`,
            roleType: 'npc',
            description: npcProfile.firstImpression || `NPC角色`,
            personality: npcProfile.personality ? [npcProfile.personality] : ['专业'],
            knowledgeBoundary: {
              knownFacts: [],
              unknownFacts: npcProfile.bottomLine ? [`底线：${npcProfile.bottomLine}`] : [],
            },
            goal: npcProfile.demand || '',
            stance: rCode,
            dialogueStyle: npcProfile.emotion ? `${npcProfile.emotion}，自然表达` : '自然表达',
            // ⭐ 回填 AI 生成的性别、年龄、外貌、穿着
            gender: (npcProfile.gender === 'male' || npcProfile.gender === 'female') ? npcProfile.gender : undefined,
            age: (typeof npcProfile.age === 'number') ? npcProfile.age : undefined,
            appearance: npcProfile.appearance || undefined,
            clothing: npcProfile.clothing || undefined,
          });
        }
      }
      
      // 重新生成 NPC 提示词（因为角色名和描述已更新）
      const updatedNpcPrompts = this.generateNPCPrompts(characters);
      Object.assign(npcPrompts, updatedNpcPrompts);
    }
    
    // ⭐ 9. 回填学生角色的详细信息
    if (introduction?.studentProfile) {
      const studentChar = characters.find(c => c.roleType === 'student');
      if (studentChar && introduction.studentProfile) {
        const sp = introduction.studentProfile;
        // 回填学生角色描述
        if (sp.identity?.description || sp.backstory) {
          studentChar.description = sp.identity?.description || sp.backstory;
        }
        // 回填学生目标
        if (sp.personalGoals?.length) {
          studentChar.goal = sp.personalGoals.join('；');
        }
      }
    }
    
    return {
      meta: {
        sceneType: parsedIntent?.sceneType || '通用场景',
        domain: demandResult.majorTag || '通用',
        era: new Date().toLocaleString('zh-CN'),
        difficulty: parsedIntent?.difficulty || 'medium',
        rgcConfig,
      },
      sceneFacts,
      characters,
      interactionRules,
      knowledgeGraph,
      background,
      npcPrompts,
      introduction, // v2.0 新增
    };
  }
  
  private generateSceneFacts(factListFrame: Partial<FactList>, rgcConfig: RGCTriple): SceneFacts {
    const base = factListFrame.sceneBase || ({} as FactList['sceneBase']);
    const rCode = rgcConfig.rCode as RelationCode;
    const gCodes = rgcConfig.gCodes as GoalCode[];
    const relationConfig = RELATION_CONFIG[rCode];
    const goalNames = gCodes.map(g => GOAL_CONFIG[g]?.name || g).join('、');
    
    return {
      background: base.background || `这是一个${relationConfig.name}场景`,
      time: base.time || new Date().toLocaleString('zh-CN'),
      location: base.location || '待定',
      purpose: base.purpose || `目标：${goalNames}`,
      coreEvent: base.coreEvent || base.purpose || '',
      atmosphere: this.inferAtmosphere(rCode),
    };
  }
  
  private inferAtmosphere(rCode: RelationCode): string {
    const map: Record<string, string> = {
      'R1': '友好、合作、互助',
      'R2': '紧张、对抗、竞争',
      'R3': '严肃、专注、评估',
      'R4': '复杂、多变、动态',
    };
    return map[rCode] || '中性';
  }
  
  private generateCharacters(
    factListFrame: Partial<FactList>,
    rgcConfig: RGCTriple,
    studentRole: string,
    npcRoles: string[]
  ): CharacterDefinition[] {
    const characters: CharacterDefinition[] = [];
    const rCode = rgcConfig.rCode as RelationCode;
    
    // 学生角色
    const studentFact = factListFrame.roleFacts?.find(r => r.characterId === 'student');
    characters.push({
      characterId: 'student',
      characterName: studentRole,
      roleType: 'student',
      description: `学生扮演${studentRole}`,
      knowledgeBoundary: {
        knownFacts: studentFact?.knownInfo || [],
        unknownFacts: studentFact?.unknownInfo || [],
      },
      goal: studentFact?.coreDemand || '',
      stance: rCode,
    });
    
    // NPC 角色
    npcRoles.forEach((npcRole, index) => {
      const npcFact = factListFrame.roleFacts?.filter(r => r.characterId !== 'student')[index];
      characters.push({
        characterId: `npc-${index + 1}`,
        characterName: npcRole,
        roleType: 'npc',
        description: `NPC扮演${npcRole}`,
        personality: this.inferPersonality(npcRole, rCode),
        knowledgeBoundary: {
          knownFacts: npcFact?.knownInfo || [],
          unknownFacts: npcFact?.unknownInfo || [],
          shareableInfo: this.inferShareable(npcRole, rCode),
        },
        dialogueStyle: this.inferDialogueStyle(npcRole, rCode),
        goal: npcFact?.coreDemand || '',
        stance: rCode,
      });
    });
    
    return characters;
  }
  
  private inferPersonality(npcRole: string, rCode: RelationCode): string[] {
    const base = ['专业', '敬业'];
    if (/客户|患者/.test(npcRole)) return [...base, '有耐心'];
    if (/面试官|评估/.test(npcRole)) return [...base, '严谨', '客观'];
    if (rCode === 'R2') return [...base, '挑剔', '质疑精神'];
    return base;
  }
  
  private inferShareable(npcRole: string, rCode: RelationCode): string[] {
    if (rCode === 'R1') return ['场景背景', '任务要求'];
    if (rCode === 'R2') return ['场景背景', '公开规则'];
    return ['场景背景'];
  }
  
  private inferDialogueStyle(npcRole: string, rCode: RelationCode): string {
    if (rCode === 'R2') return '质疑式、追问式';
    if (rCode === 'R1') return '友好式、引导式';
    if (rCode === 'R3') return '客观式、提问式';
    return '自然式';
  }
  
  private generateInteractionRules(factListFrame: Partial<FactList>, rgcConfig: RGCTriple): InteractionRules {
    const rCode = rgcConfig.rCode as RelationCode;
    
    const rules: string[] = [];
    if (rCode === 'R2') {
      rules.push('NPC 可以质疑、反驳学生的观点');
      rules.push('NPC 应主动施压');
    } else if (rCode === 'R1') {
      rules.push('NPC 应积极响应学生的请求');
      rules.push('可以适当鼓励和肯定');
    } else if (rCode === 'R3') {
      rules.push('NPC 应保持中立，不给出倾向性意见');
    }
    
    return {
      basicRules: rules,
      rgcRules: rules,
      forbiddenContent: factListFrame.interactionBoundary?.forbiddenContent || [
        '禁止提及实训、AI、系统',
        '禁止跳出角色设定',
      ],
    };
  }
  
  private generateKnowledgeGraph(
    factListFrame: Partial<FactList>,
    rgcConfig: RGCTriple,
    characters: CharacterDefinition[]
  ): KnowledgeNode[] {
    const gCodes = rgcConfig.gCodes as GoalCode[];
    
    return [
      {
        id: 'scene-core',
        type: 'fact',
        name: '场景背景',
        description: factListFrame.sceneBase?.background || '通用场景',
        importance: 'core',
      },
      ...gCodes.map((gCode, i) => ({
        id: `goal-${i}`,
        type: 'concept' as const,
        name: GOAL_CONFIG[gCode as GoalCode]?.name || gCode,
        description: GOAL_CONFIG[gCode as GoalCode]?.description || '',
        importance: 'core' as const,
      })),
    ];
  }
  
  private generateBackground(sceneFacts: SceneFacts, rgcConfig: RGCTriple): string {
    const rCode = rgcConfig.rCode as RelationCode;
    const gCodes = rgcConfig.gCodes as GoalCode[];
    const relationConfig = RELATION_CONFIG[rCode];
    const goalNames = gCodes.map(g => GOAL_CONFIG[g]?.name || g).join('、');
    
    return `${sceneFacts.background}\n时间：${sceneFacts.time}\n地点：${sceneFacts.location}\n氛围：${sceneFacts.atmosphere}\n互动模式：${relationConfig.name}\n核心目标：${goalNames}`;
  }
  
  /**
   * 生成 NPC 提示词（公开方法，供 AI 流程调用）
   */
  generateNPCPromptsPublic(characters: CharacterDefinition[]): Record<string, string> {
    return this.generateNPCPrompts(characters);
  }

  private generateNPCPrompts(characters: CharacterDefinition[]): Record<string, string> {
    const prompts: Record<string, string> = {};
    
    characters.filter(c => c.roleType === 'npc').forEach(npc => {
      const parts: string[] = [];
      
      // 角色身份
      parts.push(`# 你的身份：${npc.characterName}`);
      parts.push(npc.description);
      
      // 性格和说话风格
      if (npc.personality?.length) {
        parts.push(`\n## 性格特点\n${npc.personality.join('、')}`);
      }
      if (npc.dialogueStyle) {
        parts.push(`\n## 说话风格\n${npc.dialogueStyle}`);
      }
      
      // 核心诉求
      if (npc.goal) {
        parts.push(`\n## 你的核心诉求\n${npc.goal}`);
      }
      
      // 知识边界
      if (npc.knowledgeBoundary.knownFacts.length > 0) {
        parts.push(`\n## 你知道的信息\n${npc.knowledgeBoundary.knownFacts.join('、')}`);
      }
      if (npc.knowledgeBoundary.unknownFacts.length > 0) {
        parts.push(`\n## 你不知道的信息\n${npc.knowledgeBoundary.unknownFacts.join('、')}`);
      }
      
      // ⭐ 铁律约束
      parts.push(`\n## 【铁律】绝对遵守的规则
1. ❌ 绝不替学生（对方）说话或做决定
2. ❌ 绝不提示学生应该怎么做或说什么
3. ❌ 绝不代替学生思考或回答问题
4. ✅ 只表达自己的立场和诉求
5. ✅ 等待学生发言后再回应
6. ✅ 保持在角色设定内，不提及实训、AI、系统`);
      
      prompts[npc.characterId] = parts.join('\n');
    });
    
    return prompts;
  }
}

// ============================================
// AI 主导世界书生成（新增 v3.1）
// ============================================

/**
 * AI 生成的世界书输出结构
 */
interface AIWorldbookOutput {
  sceneFacts: SceneFacts;
  characters: Array<{
    characterId: string;
    characterName: string;
    roleType: 'student' | 'npc';
    gender?: 'male' | 'female';
    age?: number;
    appearance?: string;
    clothing?: string;
    description: string;
    personality?: string[];
    knowledgeBoundary: KnowledgeBoundary;
    dialogueStyle?: string;
    goal: string;
    stance: RelationCode;
  }>;
  interactionRules: InteractionRules;
  knowledgeGraph: KnowledgeNode[];
  npcPrompts: Record<string, string>;
}

/**
 * AI 主导世界书生成
 * 
 * 使用 LLM 基于需求分析结果生成完整的场景世界书，
 * 替代规则引擎的硬编码模板。如果 AI 调用失败则回退到规则引擎版本。
 */
export async function generateWorldbookWithAI(
  demandResult: DemandAnalysisResult,
  options?: { extraDetails?: Record<string, string> },
): Promise<Worldbook> {
  // 先用规则引擎生成兜底
  const fallback = await worldbookGenerator.generateWorldbook(demandResult, options);
  
  try {
    const { callLLM } = await import('@/lib/ai/llm');
    const { resolveModel } = await import('@/lib/server/resolve-model');
    const { buildPrompt } = await import('./prompts/loader');
    
    const resolved = resolveModel({});
    const { rCode, gCodes, cCode, parsedIntent, studentRole, npcRoles, majorTag } = demandResult;
    
    // 构建变量
    const studentRoleInfo = `姓名：${studentRole}，${demandResult.factListFrame.roleFacts?.find(r => r.characterId === 'student')?.coreDemand || '完成实训任务'}`;
    const npcRolesInfo = npcRoles.map((role, i) => {
      const fact = demandResult.factListFrame.roleFacts?.filter(r => r.characterId !== 'student')[i];
      return `- ${role}：诉求=${fact?.coreDemand || '待定'}，底线=${fact?.unknownInfo?.join('；') || '待定'}`;
    }).join('\n');
    
    const knowledgePoints = demandResult.factListFrame.coreInfo?.professionalKnowledge || [];
    const skillPoints = demandResult.parsedIntent?.impliedRGC?.gCodes
      ? demandResult.parsedIntent.impliedRGC.gCodes.map(g => GOAL_CONFIG[g]?.name || g)
      : [];
    
    // 使用 Prompt 模板构建提示词
    const prompt = buildPrompt('worldbook-generation', {
      requirement: demandResult.factListFrame.sceneBase?.purpose || '',
      sceneType: parsedIntent?.sceneType || '通用场景',
      majorTag: majorTag || '通用',
      difficulty: parsedIntent?.difficulty || 'medium',
      rCode,
      gCodes: gCodes.join('、'),
      cCode,
      studentRoleInfo,
      npcRolesInfo,
      knowledgePoints: knowledgePoints.join('、') || '通用知识',
      skillPoints: skillPoints.join('、') || '通用技能',
    });
    
    if (!prompt) {
      log.warn('[generateWorldbookWithAI] Prompt 模板加载失败，使用规则引擎兜底');
      return fallback;
    }
    
    const result = await callLLM(
      {
        model: resolved.model,
        system: prompt.system,
        prompt: prompt.user,
        maxOutputTokens: 8192,
      },
      'generate-worldbook-ai',
      { retries: 1 },
    );
    
    let text = result.text.trim();
    // 去除代码块标记
    if (text.startsWith('```json')) {
      text = text.slice(7);
    } else if (text.startsWith('```')) {
      text = text.slice(3);
    }
    if (text.endsWith('```')) {
      text = text.slice(0, -3);
    }
    text = text.trim();
    
    const aiData: AIWorldbookOutput = JSON.parse(text);
    
    // 使用 AI 输出构建世界书，规则兜底缺失字段
    const rgcConfig: RGCTriple = { rCode, gCodes, cCode };
    
    // 合并 AI 生成和规则引擎兜底
    const worldbook: Worldbook = {
      meta: {
        sceneType: parsedIntent?.sceneType || '通用场景',
        domain: majorTag || '通用',
        era: new Date().toLocaleString('zh-CN'),
        difficulty: parsedIntent?.difficulty || 'medium',
        rgcConfig,
      },
      sceneFacts: {
        background: aiData.sceneFacts?.background || fallback.sceneFacts.background,
        time: aiData.sceneFacts?.time || fallback.sceneFacts.time,
        location: aiData.sceneFacts?.location || fallback.sceneFacts.location,
        purpose: aiData.sceneFacts?.purpose || fallback.sceneFacts.purpose,
        coreEvent: aiData.sceneFacts?.coreEvent || fallback.sceneFacts.coreEvent,
        atmosphere: aiData.sceneFacts?.atmosphere || fallback.sceneFacts.atmosphere,
        keyProps: aiData.sceneFacts?.keyProps || fallback.sceneFacts.keyProps,
      },
      characters: (aiData.characters?.length ? aiData.characters : fallback.characters).map(c => ({
        characterId: c.characterId,
        characterName: c.characterName,
        roleType: c.roleType,
        description: c.description,
        personality: c.personality,
        knowledgeBoundary: c.knowledgeBoundary || { knownFacts: [], unknownFacts: [] },
        dialogueStyle: c.dialogueStyle,
        goal: c.goal,
        stance: c.stance,
        gender: c.gender,
        age: c.age,
        appearance: c.appearance,
        clothing: c.clothing,
      })),
      interactionRules: aiData.interactionRules || fallback.interactionRules,
      knowledgeGraph: aiData.knowledgeGraph?.length ? aiData.knowledgeGraph : fallback.knowledgeGraph,
      background: fallback.background, // 保持规则引擎生成的综合背景
      npcPrompts: aiData.npcPrompts && Object.keys(aiData.npcPrompts).length > 0
        ? aiData.npcPrompts
        : fallback.npcPrompts,
    };
    
    // v2.0 附加：使用 AI 生成开场介绍
    const introduction = await generateIntroductionWithAI(demandResult, {
      background: worldbook.sceneFacts.background,
      purpose: worldbook.sceneFacts.purpose,
      characterNames: worldbook.characters.filter(c => c.roleType !== 'student').map(c => c.characterName),
    });
    worldbook.introduction = introduction;
    
    // 回填 NPC 信息
    if (introduction?.npcProfiles && Array.isArray(introduction.npcProfiles)) {
      const npcCharacters = worldbook.characters.filter(c => c.roleType === 'npc');
      introduction.npcProfiles.forEach((npcProfile: any, index: number) => {
        if (index < npcCharacters.length) {
          const charDef = npcCharacters[index];
          if (npcProfile.name) charDef.characterName = npcProfile.name;
          if (npcProfile.gender === 'male' || npcProfile.gender === 'female') charDef.gender = npcProfile.gender;
          if (npcProfile.age && typeof npcProfile.age === 'number') charDef.age = npcProfile.age;
          if (npcProfile.appearance) charDef.appearance = npcProfile.appearance;
          if (npcProfile.clothing) charDef.clothing = npcProfile.clothing;
          if (npcProfile.firstImpression) charDef.description = npcProfile.firstImpression;
          if (npcProfile.personality) charDef.personality = [...(charDef.personality || []), npcProfile.personality];
          if (npcProfile.demand) charDef.goal = npcProfile.demand;
          if (npcProfile.emotion) charDef.dialogueStyle = `${npcProfile.emotion}，${charDef.dialogueStyle || '自然表达'}`;
          if (npcProfile.bottomLine) charDef.knowledgeBoundary.unknownFacts = [...charDef.knowledgeBoundary.unknownFacts, `底线：${npcProfile.bottomLine}`];
        }
      });
      
      // 处理 AI 生成了额外 NPC
      if (introduction.npcProfiles.length > npcCharacters.length) {
        for (let i = npcCharacters.length; i < introduction.npcProfiles.length; i++) {
          const npcProfile = introduction.npcProfiles[i];
          worldbook.characters.push({
            characterId: `npc-${i + 1}`,
            characterName: npcProfile.name || `角色${i + 1}`,
            roleType: 'npc',
            description: npcProfile.firstImpression || 'NPC角色',
            personality: npcProfile.personality ? [npcProfile.personality] : ['专业'],
            knowledgeBoundary: {
              knownFacts: [],
              unknownFacts: npcProfile.bottomLine ? [`底线：${npcProfile.bottomLine}`] : [],
            },
            goal: npcProfile.demand || '',
            stance: rCode,
            dialogueStyle: npcProfile.emotion ? `${npcProfile.emotion}，自然表达` : '自然表达',
            gender: (npcProfile.gender === 'male' || npcProfile.gender === 'female') ? npcProfile.gender : undefined,
            age: (typeof npcProfile.age === 'number') ? npcProfile.age : undefined,
            appearance: npcProfile.appearance || undefined,
            clothing: npcProfile.clothing || undefined,
          });
        }
      }
      
      // 重新生成 NPC 提示词
      worldbook.npcPrompts = {
        ...worldbook.npcPrompts,
        ...worldbookGenerator.generateNPCPromptsPublic(worldbook.characters),
      };
    }
    
    log.info('[generateWorldbookWithAI] AI 世界书生成完成');
    return worldbook;
  } catch (err) {
    log.warn('[generateWorldbookWithAI] AI 生成失败，使用规则引擎兜底', { error: err instanceof Error ? err.message : String(err) });
    return fallback;
  }
}

// ============================================
// 便捷导出
// ============================================

export const worldbookGenerator = new WorldbookGenerator();

export function generateWorldbook(
  demandResult: DemandAnalysisResult,
  options?: Parameters<WorldbookGenerator['generateWorldbook']>[1]
): Promise<Worldbook> {
  return worldbookGenerator.generateWorldbook(demandResult, options);
}
