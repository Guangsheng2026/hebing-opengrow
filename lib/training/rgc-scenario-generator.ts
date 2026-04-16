/**
 * RGC 驱动的实训场景生成器（入口模块）
 * 
 * v3.1 重构：AI 主导生成流程
 * 
 * 核心变化：
 * 1. 需求解构由 AI 主导（analyzeDemandWithAI），规则引擎兜底
 * 2. 世界书由 AI 主导（generateWorldbookWithAI），规则引擎兜底
 * 3. 任务生成由 AI 主导（generateTasksWithAI），规则引擎兜底
 * 4. 开场介绍由 AI 主导（generateIntroductionWithAI），硬编码兜底
 * 
 * 每一步都有规则引擎作为 fallback，确保系统健壮性。
 */

import { createLogger } from '@/lib/logger';
import type { TrainingTask, FactList, RGCTriple, CharacterRelation, TaskType, TaskStatus, CharacterStance } from './types';
import { analyzeDemand, analyzeDemandWithAI, type DemandAnalysisInput, type DemandAnalysisResult } from './demand-analyzer';
import { buildRGCText, type RGCCConstraintResult } from './rgc-constraint-builder';
import { generateWorldbook, generateWorldbookWithAI, type Worldbook } from './worldbook-generator';
import { generateTasks, generateTasksWithAI, type TaskGenerationConfig, type TaskOBEMapping } from './task-generator';
import { validateGenerationResult, type FullValidationResult } from './generation-validator';

const log = createLogger('RGCScenarioGenerator');

// ============================================
// RGC 场景生成请求
// ============================================

export interface RGCScenarioGenerateRequest {
  userInput: string;
  userRole?: string;
  majorTag?: string;
  cognitiveLevel?: string;
  knowledgeContext?: string;
  duration?: number;
  taskCount?: number;
  includeChallengeTask?: boolean;
  customHeaders?: Record<string, string>;
  /** 是否使用 AI 主导生成（默认 true） */
  useAI?: boolean;
}

// ============================================
// RGC 场景生成结果
// ============================================

export interface RGCScenarioGenerateResult {
  demandAnalysis: DemandAnalysisResult;
  rgcConstraints: RGCCConstraintResult;
  worldbook: Worldbook;
  tasks: TrainingTask[];
  taskOBEMapping: TaskOBEMapping[];
  characterRelations: CharacterRelation[];
  npcPrompts: Record<string, string>;
  studentPrompt: string;
  meta: {
    generationTime: number;
    intentConfidence: number;
    sceneType: string;
    difficulty: 'easy' | 'medium' | 'hard';
    /** 生成模式：ai 或 rule */
    generationMode: 'ai' | 'rule';
  };
  /** 成果物验证结果 */
  validation?: FullValidationResult;
}

// ============================================
// RGC 场景生成器类
// ============================================

export class RGCScenarioGenerator {
  
  /**
   * 生成 RGC 驱动的实训场景
   * 
   * v3.1: AI 主导生成，每步都有规则引擎兜底
   */
  async generate(request: RGCScenarioGenerateRequest): Promise<RGCScenarioGenerateResult> {
    const startTime = Date.now();
    const useAI = request.useAI !== false; // 默认使用 AI
    
    log.info('[RGCScenarioGenerator] 开始生成场景', {
      userInput: request.userInput,
      useAI,
    });
    
    // Step 1: 需求解构（AI 主导 or 规则引擎）
    const demandInput: DemandAnalysisInput = {
      userDemand: request.userInput,
      userRole: request.userRole || '学员',
      majorTag: request.majorTag,
      cognitiveLevel: request.cognitiveLevel,
    };
    
    let demandResult: DemandAnalysisResult;
    if (useAI) {
      demandResult = await analyzeDemandWithAI(demandInput);
      log.info('[Step 1] AI 需求解构完成', {
        rCode: demandResult.rCode,
        gCodes: demandResult.gCodes,
        cCode: demandResult.cCode,
        confidence: demandResult.parsedIntent?.confidence,
      });
    } else {
      demandResult = analyzeDemand(demandInput);
      log.info('[Step 1] 规则引擎需求解构完成', {
        rCode: demandResult.rCode,
        gCodes: demandResult.gCodes,
        cCode: demandResult.cCode,
      });
    }
    
    // Step 2: 准备 FactList
    const factList: FactList = {
      sceneBase: demandResult.factListFrame.sceneBase || {
        background: '',
        time: new Date().toLocaleString('zh-CN'),
        location: '待补充',
        purpose: request.userInput,
        sceneType: '',
        coreEvent: '',
      },
      roleFacts: demandResult.factListFrame.roleFacts || [],
      interactionBoundary: demandResult.factListFrame.interactionBoundary || {
        forbiddenContent: [],
        bottomLines: [],
        interactionRules: [],
        extendBoundary: '',
      },
      coreInfo: demandResult.factListFrame.coreInfo || {
        professionalKnowledge: [],
        keyData: {},
      },
      extendRules: demandResult.factListFrame.extendRules || {
        extendRange: '',
        extendBasis: '',
        checkStandard: '',
      },
    };
    
    // Step 3: 生成 RGC 约束文本
    const rgcConfig: RGCTriple = {
      rCode: demandResult.rCode,
      gCodes: demandResult.gCodes,
      cCode: demandResult.cCode,
    };
    const rgcConstraints = buildRGCText(rgcConfig, factList);
    
    // Step 4: 生成世界书（AI 主导 or 规则引擎）
    let worldbook: Worldbook;
    if (useAI) {
      worldbook = await generateWorldbookWithAI(demandResult);
      log.info('[Step 4] AI 世界书生成完成');
    } else {
      worldbook = await generateWorldbook(demandResult);
      log.info('[Step 4] 规则引擎世界书生成完成');
    }
    
    // Step 5: 生成任务（AI 主导 or 规则引擎）
    const taskConfig: TaskGenerationConfig = {
      taskCount: request.taskCount || 4,
      difficultyDistribution: { easy: 0.2, medium: 0.5, hard: 0.3 },
      includeChallengeTask: request.includeChallengeTask || false,
    };
    
    let taskResult: { tasks: TrainingTask[]; obeMapping: TaskOBEMapping[] };
    if (useAI) {
      taskResult = await generateTasksWithAI(demandResult, worldbook, taskConfig);
      log.info('[Step 5] AI 任务生成完成', { taskCount: taskResult.tasks.length });
    } else {
      taskResult = generateTasks(demandResult, worldbook, taskConfig);
      log.info('[Step 5] 规则引擎任务生成完成', { taskCount: taskResult.tasks.length });
    }
    
    // Step 6: 生成角色关系
    const characterRelations = this.generateCharacterRelations(demandResult);
    
    // Step 7: 生成提示词
    const npcPrompts = this.generateNPCPrompts(worldbook, rgcConstraints);
    const studentPrompt = this.generateStudentPrompt(worldbook, rgcConstraints, demandResult);
    
    // Step 8: 成果物验证
    const validation = validateGenerationResult(demandResult, worldbook, taskResult.tasks);
    if (!validation.overall.valid) {
      log.warn('[Step 8] 成果物验证发现问题', {
        totalErrors: validation.overall.totalErrors,
        totalWarnings: validation.overall.totalWarnings,
      });
    } else {
      log.info('[Step 8] 成果物验证通过');
    }
    
    const generationTime = Date.now() - startTime;
    log.info('[RGCScenarioGenerator] 场景生成完成', { generationTime, useAI });
    
    return {
      demandAnalysis: demandResult,
      rgcConstraints,
      worldbook,
      tasks: taskResult.tasks,
      taskOBEMapping: taskResult.obeMapping,
      characterRelations,
      npcPrompts,
      studentPrompt,
      meta: {
        generationTime,
        intentConfidence: demandResult.parsedIntent?.confidence || 0.5,
        sceneType: demandResult.parsedIntent?.sceneType || '通用场景',
        difficulty: demandResult.parsedIntent?.difficulty || 'medium',
        generationMode: useAI ? 'ai' : 'rule',
      },
      validation,
    };
  }
  
  private generateCharacterRelations(demandResult: DemandAnalysisResult): CharacterRelation[] {
    const { rCode, gCodes, studentRole, npcRoles } = demandResult;
    const relations: CharacterRelation[] = [];
    
    npcRoles.forEach((npcRole, index) => {
      // 根据 rCode 确定立场
      let stance: CharacterStance = 'participant';
      if (rCode === 'R2') {
        stance = 'evaluator';
      } else if (rCode === 'R3') {
        stance = 'proposer';
      } else if (rCode === 'R4') {
        stance = 'coordinator';
      }
      
      relations.push({
        characterId: `npc-${index + 1}`,
        characterName: npcRole,
        stance,
        publicFacts: [],
        privateFacts: [],
        availableRequests: [],
        stanceDescription: `${npcRole}的立场`,
        interest: this.getInterestForRole(npcRole),
      });
    });
    
    return relations;
  }
  
  private getInterestForRole(npcRole: string): string {
    if (/客户|患者/.test(npcRole)) return '获得满意的服务';
    if (/面试官|评估/.test(npcRole)) return '做出准确评价';
    if (/经理|领导/.test(npcRole)) return '达成业务目标';
    return '推进实训场景';
  }
  
  private generateNPCPrompts(worldbook: Worldbook, rgcConstraints: RGCCConstraintResult): Record<string, string> {
    const prompts: Record<string, string> = {};
    
    worldbook.characters
      .filter(c => c.roleType === 'npc')
      .forEach(npc => {
        prompts[npc.characterId] = `# 角色设定\n${npc.description}\n\n# 知识边界\n${rgcConstraints.knowledgeBoundary}\n\n# 互动规则\n${rgcConstraints.dialogueRules}`;
      });
    
    return prompts;
  }
  
  private generateStudentPrompt(worldbook: Worldbook, rgcConstraints: RGCCConstraintResult, demandResult: DemandAnalysisResult): string {
    return `# 你的角色\n你是${demandResult.studentRole}，正在参与实训。\n\n# 场景背景\n${worldbook.background}\n\n# 你的任务目标\n${rgcConstraints.taskGoal}\n\n# 评估标准\n${rgcConstraints.evaluationCriteria}`;
  }
}

// ============================================
// 便捷导出
// ============================================

export const rgcScenarioGenerator = new RGCScenarioGenerator();

export async function generateRGCScenario(request: RGCScenarioGenerateRequest): Promise<RGCScenarioGenerateResult> {
  return rgcScenarioGenerator.generate(request);
}
