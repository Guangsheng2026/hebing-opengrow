/**
 * PTC 类型 ↔ 旧类型适配器
 *
 * 核心原则：
 * - PTC → 旧类型：将 PTC 校验通过的数据转换为 job-runner 可直接使用的旧类型格式
 * - 旧类型 → PTC Demand：将 job-runner 的输入参数转换为 PTC 需求解析层输入
 * - 双向转换确保新旧系统可以并行运行
 */

import type {
  PTC_ValidatedScene,
  PTC_RuntimeConfig,
  PTC_TrainingPackage,
  PTC_DemandInput,
  PTC_MaterialDef,
  PTC_CharacterDef,
  PTC_TaskDef,
  PTC_ImagePrompts,
  PTC_ScoringDef,
  PTC_UnlockRule,
  PTC_ProgressMonitor,
  PTC_ScoringEngine,
  PTC_NPCDialogueConfig,
} from './ptc-types';

import type {
  TrainingScenario,
  TrainingCharacter,
  TrainingTask,
  TrainingTool,
  TrainingProp,
  SceneBackground,
  CharacterPortrait,
  VoiceConfig,
  ScoringDimension,
  CompletionCriteria,
  DialogueMessage,
} from '../types';

import type { Worldbook, CharacterDefinition } from '../worldbook-generator';
import type { DemandAnalysisResult, DemandAnalysisInput } from '../demand-analyzer';
import type { RGCCConstraintResult } from '../rgc-constraint-builder';
import type { TaskOBEMapping } from '../task-generator';

// ============================================
// 旧类型 → PTC 需求解析层输入
// ============================================

/**
 * 将 job-runner 的 GenerationJob.input 转换为 PTC_DemandInput
 */
export function adaptLegacyToPTCDemand(input: {
  topic: string;
  userRole?: string;
  majorTag?: string;
  scenarioType?: string;
  majorTagId?: string;
  majorTagName?: string;
  majorTagPath?: string;
  taskCount?: number;
  customHeaders?: Record<string, string>;
}): PTC_DemandInput {
  return {
    userInput: input.topic,
    userRole: input.userRole || '学员',
    majorTag: input.majorTag || input.scenarioType,
    majorTagId: input.majorTagId,
    majorTagName: input.majorTagName,
    majorTagPath: input.majorTagPath,
    taskCount: input.taskCount || 4,
    customHeaders: input.customHeaders,
  };
}

// ============================================
// PTC → 旧类型（核心适配：PTC_TrainingPackage → job-runner 可用数据）
// ============================================

/**
 * PTC 适配结果（job-runner 直接使用）
 */
export interface PTCAdaptedResult {
  /** 场景标题 */
  title: string;
  /** 场景描述 */
  description: string;
  /** Worldbook 格式（兼容旧代码） */
  worldbook: Worldbook;
  /** 旧格式任务列表 */
  tasks: TrainingTask[];
  /** 旧格式工具列表（从 PTC 材料转换） */
  tools: TrainingTool[];
  /** OBE 能力映射 */
  taskOBEMapping: TaskOBEMapping[];
  /** NPC 提示词映射 */
  npcPrompts: Record<string, string>;
  /** 学生提示词 */
  studentPrompt: string;
  /** 角色关系 */
  characterRelations: Array<{
    source: string;
    target: string;
    type: string;
    description: string;
  }>;
  /** 需求分析结果（兼容旧代码） */
  demandAnalysis: DemandAnalysisResult;
  /** RGC 约束文本（PTC 模式下不再使用） */
  rgcConstraints?: RGCCConstraintResult;
  /** 生成元数据 */
  meta: {
    generationTime: number;
    generationMode: 'ai' | 'rule';
    intentConfidence: number;
    sceneType: string;
    difficulty: 'easy' | 'medium' | 'hard';
  };
  /** PTC 特有数据（前端新功能使用） */
  ptcData: {
    validatedScene: PTC_ValidatedScene;
    runtimeConfig: PTC_RuntimeConfig;
  };
}

/**
 * 将 PTC_TrainingPackage 适配为旧 job-runner 可用的格式
 *
 * 这是核心适配函数，确保 PTC 输出可以无缝对接现有流程
 */
export function adaptPTCToLegacy(
  pkg: PTC_TrainingPackage,
  demandAnalysis: DemandAnalysisResult,
): PTCAdaptedResult {
  const { validatedScene: scene, runtimeConfig } = pkg;

  // 1. 转换 Worldbook
  const worldbook = adaptPTCToWorldbook(scene, demandAnalysis);

  // 2. 转换任务
  const tasks = adaptPTCTasks(scene);

  // 3. 转换材料为工具
  const tools = adaptPTCMaterialsToTools(scene);

  // 4. 构建 NPC 提示词
  const npcPrompts = adaptPTCNPCPrompts(runtimeConfig.npcDialogueConfigs);

  // 5. 构建学生提示词
  const studentPrompt = runtimeConfig.studentPrompt;

  // 6. 构建角色关系
  const characterRelations = adaptPTCCharacterRelations(scene);

  // 7. 构建 OBE 映射
  const taskOBEMapping = adaptPTCOBEMapping(scene);

  return {
    title: scene.scene.title,
    description: scene.scene.background,
    worldbook,
    tasks,
    tools,
    taskOBEMapping,
    npcPrompts,
    studentPrompt,
    characterRelations,
    demandAnalysis,
    meta: {
      generationTime: pkg.meta.generationTime,
      generationMode: pkg.meta.generationMode,
      intentConfidence: demandAnalysis.parsedIntent?.confidence || 0.5,
      sceneType: scene.domain,
      difficulty: scene.difficulty,
    },
    ptcData: {
      validatedScene: scene,
      runtimeConfig,
    },
  };
}

// ============================================
// 内部适配函数
// ============================================

/**
 * PTC 场景 → Worldbook 格式
 */
function adaptPTCToWorldbook(
  scene: PTC_ValidatedScene,
  demandAnalysis: DemandAnalysisResult,
): Worldbook {
  // 转换 NPC 角色定义为 CharacterDefinition 格式
  const characterDefs: CharacterDefinition[] = scene.characters.map((char, idx) => ({
    characterId: char.id,
    characterName: char.name,
    roleType: 'npc' as const,
    roleTitle: char.roleTitle,
    description: char.description,
    personality: char.personality.split(/[、,，]/).filter(Boolean),
    goal: char.goal,
    knowledgeBoundary: {
      knownFacts: char.exclusiveKnowledge,
      unknownFacts: char.unknownTopics,
      expertise: [char.roleType],
      shareableInfo: [],  // ⭐ 不再将"持有材料"放入可分享信息，避免NPC主动提及材料
      secretInfo: [],
    },
    dialogueStyle: char.speakingStyle,
    stance: demandAnalysis.rCode as any,
    gender: char.gender,
  }));

  // 转换学生角色
  const studentDef: CharacterDefinition = {
    characterId: 'student',
    characterName: scene.studentRole.name,
    roleType: 'student' as const,
    roleTitle: scene.studentRole.roleTitle,
    description: scene.studentRole.description,
    personality: [],
    goal: scene.studentRole.goal,
    knowledgeBoundary: {
      knownFacts: [],
      unknownFacts: [],
      expertise: [],
      shareableInfo: [],
      secretInfo: [],
    },
    dialogueStyle: '',
    stance: 'cooperative' as any,
    gender: scene.studentRole.gender,
  };

  return {
    meta: {
      sceneType: scene.domain,
      domain: scene.domain,
      era: '现代',
      difficulty: scene.difficulty,
      rgcConfig: {
        rCode: demandAnalysis.rCode,
        gCodes: demandAnalysis.gCodes,
        cCode: demandAnalysis.cCode,
      },
    },
    background: scene.scene.background,
    sceneFacts: {
      purpose: scene.scene.title,
      background: scene.scene.background,
      time: scene.scene.time,
      location: scene.scene.location,
      atmosphere: scene.scene.atmosphere,
    },
    characters: [studentDef, ...characterDefs],
    interactionRules: {
      basicRules: ['保持专业', '尊重他人'],
      rgcRules: [`立场关系: ${demandAnalysis.rCode}`, `核心目标: ${demandAnalysis.gCodes.join(',')}`, `规则约束: ${demandAnalysis.cCode}`],
      forbiddenContent: demandAnalysis.factListFrame?.interactionBoundary?.forbiddenContent || [],
    },
    knowledgeGraph: [],
    npcPrompts: {},
    introduction: {
      text: `${scene.scene.background}\n\n你是${scene.studentRole.roleTitle}${scene.studentRole.name}，${scene.studentRole.description}`,
      sceneContext: {
        time: { label: scene.scene.time, description: '' },
        location: { label: scene.scene.location, description: '' },
        event: { trigger: '', summary: scene.scene.title, background: scene.scene.background, urgency: 'medium' as const },
        atmosphere: { visual: scene.scene.atmosphere, emotional: scene.scene.atmosphere },
      },
      studentProfile: {
        identity: { title: scene.studentRole.roleTitle, level: '', description: scene.studentRole.description },
        responsibilities: [],
        backstory: scene.studentRole.description,
        personalGoals: [scene.studentRole.goal],
        gender: scene.studentRole.gender,
      },
      npcProfiles: scene.characters.map(char => ({
        name: char.name,
        role: char.roleTitle,
        firstImpression: char.initialEmotion,
        emotion: char.initialEmotion,
        expression: char.initialExpression || '平静',
        demand: char.goal,
        bottomLine: char.bottomLine,
        personality: char.personality,
        gender: char.gender,
      })),
      taskMotivation: {
        businessContext: { title: scene.scene.title, description: scene.scene.background },
        personalImpact: { positive: [], negative: [] },
        longTermValue: scene.scoring.knowledgePoints,
      },
      learningObjectives: {
        coreSkills: scene.scoring.capabilityDimensions.map(d => ({
          skill: d.dimensionName,
          level: 'application' as const,
          realWorldApplication: '',
        })),
        successCriteria: { quantitative: [], qualitative: [] },
        knowledgePoints: scene.scoring.knowledgePoints,
      },
      taskBreakdown: scene.tasks.map(t => ({
        phase: t.sequence,
        title: t.title,
        objective: t.objective,
        hints: t.keyPoints,
      })),
      guidance: {
        showTaskHints: true,
        showKnowledgeCards: true,
        showRealtimeFeedback: true,
        feedbackDelay: 0,
      },
    },
  };
}

/**
 * PTC 任务 → 旧 TrainingTask 格式
 */
function adaptPTCTasks(scene: PTC_ValidatedScene): TrainingTask[] {
  return scene.tasks.map((task, idx) => ({
    id: task.id,
    title: task.title,
    description: task.description,
    type: task.type,
    status: (idx === 0 ? 'available' : 'locked') as TrainingTask['status'],
    config: adaptPTCTaskConfig(task),
    completionCriteria: {
      type: 'score' as const,
      value: task.passScore,
    },
    successConditions: task.successConditions,
    scoringDimensions: task.scoringDimensions.map(sd => ({
      name: sd.name,
      description: sd.description,
      maxScore: sd.maxScore,
      weight: sd.weight,
    })),
    required: true,
    positioning: {
      sequence: task.sequence - 1,
      type: (idx === 0 ? 'opening' : idx === scene.tasks.length - 1 ? 'closing' : 'core') as 'opening' | 'core' | 'closing',
      prerequisiteTaskId: task.prerequisiteTaskId,
    },
    objective: {
      immediate: task.objective,
      ultimate: task.successConditions[0] || task.objective,
    },
    motivation: {
      importance: task.description,
      consequences: task.failureConditions,
      benefits: task.successConditions,
    },
    assessesCapabilities: task.assessesCapabilities,
    completionCriteriaDetailed: task.passConditions.map(pc => ({
      type: pc.type === 'material_acquired' ? 'interaction' as const
            : pc.type === 'task_scored' ? 'quality' as const
            : pc.type === 'npc_interacted' ? 'interaction' as const
            : 'output' as const,
      description: pc.description,
      scoringRules: [{
        condition: pc.description,
        score: 10,
        assessmentMethod: 'auto' as const,
      }],
    })),
    // ⭐ PTC 特有：量化过关条件
    ptcPassConditions: task.passConditions,
    ptcPassScore: task.passScore,
    ptcRequiredMaterials: task.requiredMaterials,
  } as TrainingTask & {
    ptcPassConditions?: typeof task.passConditions;
    ptcPassScore?: number;
    ptcRequiredMaterials?: string[];
  }));
}

/**
 * PTC 任务配置适配
 */
function adaptPTCTaskConfig(task: PTC_TaskDef): TrainingTask['config'] {
  switch (task.type) {
    case 'choice':
      return {
        type: 'choice',
        question: task.description,
        options: task.keyPoints.map((kp, i) => ({
          id: `opt-${i}`,
          text: kp,
        })),
        multiSelect: false,
      };
    case 'input':
      return {
        type: 'input',
        question: task.description,
        placeholder: `请输入${task.title}的答案...`,
        minLength: 10,
        maxLength: 2000,
      };
    case 'discussion':
      return {
        type: 'discussion',
        topic: task.title,
        keyPoints: task.keyPoints,
        minContributions: 3,
      };
    case 'operation':
      // ⚠️ operation 类型已弃用，降级为 discussion（学生只能打字对话）
      return {
        type: 'discussion',
        topic: task.description,
        keyPoints: task.keyPoints,
        minContributions: 3,
      };
    case 'analysis':
      return {
        type: 'analysis',
        material: { type: 'document', content: task.description },
        requirements: task.keyPoints,
      };
    default:
      return {
        type: 'discussion',
        topic: task.title,
        keyPoints: task.keyPoints,
        minContributions: 3,
      };
  }
}

/**
 * PTC 材料 → 旧 TrainingTool 格式
 *
 * 核心改进：区分 basic（开场发放）和 key（NPC持有）材料
 */
function adaptPTCMaterialsToTools(scene: PTC_ValidatedScene): TrainingTool[] {
  return scene.materials.map((mat, idx) => ({
    id: mat.id,
    capability: 'reference' as const,
    title: mat.title,
    description: `${mat.type} - ${mat.keyPoints?.slice(0, 2).join('、') || ''}`,
    triggerCondition: {
      taskPhase: 0,
      triggerType: mat.layer === 'basic' ? 'auto' as const : 'on_event' as const,
      eventDescription: mat.layer === 'basic'
        ? '开场自动发放'
        : `与 ${mat.heldByNPC || 'NPC'} 对话获取`,
    },
    content: {
      type: 'html',
      html: markdownToHTML(mat.content, mat.title, mat.keyPoints),
    },
    status: mat.layer === 'basic' ? 'available' as const : 'locked' as const,
    icon: 'file',
    // ⭐ PTC 特有字段
    ptcMaterialLayer: mat.layer,
    ptcHeldByNPC: mat.heldByNPC,
    ptcAcquireCondition: mat.acquireCondition,
    ptcDeliveredAtStart: mat.deliveredAtStart,
  } as TrainingTool & {
    ptcMaterialLayer?: 'basic' | 'key';
    ptcHeldByNPC?: string;
    ptcAcquireCondition?: string;
    ptcDeliveredAtStart?: boolean;
  }));
}

/**
 * Markdown → 简单 HTML
 */
function markdownToHTML(content: string, title: string, keyPoints?: string[]): string {
  let html = content
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/^(\d+)\. (.+)$/gm, '<li>$2</li>')
    .replace(/\n\n/g, '</p><p>')
    .replace(/\n/g, '<br>');

  return `<div class="material-content">
    <h2>${title}</h2>
    <p>${html}</p>
    ${keyPoints?.length ? `
      <h3>关键要点</h3>
      <ul>${keyPoints.map(kp => `<li>${kp}</li>`).join('')}</ul>
    ` : ''}
  </div>`;
}

/**
 * PTC NPC 对话配置 → NPC 提示词映射
 */
function adaptPTCNPCPrompts(
  configs: PTC_NPCDialogueConfig[],
): Record<string, string> {
  const prompts: Record<string, string> = {};
  for (const config of configs) {
    prompts[config.npcId] = config.systemPrompt;
  }
  return prompts;
}

/**
 * PTC 角色 → 角色关系
 */
function adaptPTCCharacterRelations(
  scene: PTC_ValidatedScene,
): Array<{ source: string; target: string; type: string; description: string }> {
  const relations: Array<{ source: string; target: string; type: string; description: string }> = [];
  // 每个NPC与学生建立关系
  for (const char of scene.characters) {
    relations.push({
      source: char.id,
      target: 'student',
      type: char.roleType,
      description: `${char.name}（${char.roleTitle}）与学生的互动关系`,
    });
  }
  // NPC之间如果持有相同任务相关材料，建立协作关系
  for (let i = 0; i < scene.characters.length; i++) {
    for (let j = i + 1; j < scene.characters.length; j++) {
      const charA = scene.characters[i];
      const charB = scene.characters[j];
      const sharedTasks = scene.tasks.filter(t =>
        t.requiredMaterials.some(m => charA.heldMaterials.includes(m)) &&
        t.requiredMaterials.some(m => charB.heldMaterials.includes(m))
      );
      if (sharedTasks.length > 0) {
        relations.push({
          source: charA.id,
          target: charB.id,
          type: 'collaborative',
          description: `${charA.name} 和 ${charB.name} 在任务 "${sharedTasks[0].title}" 中有协作关系`,
        });
      }
    }
  }
  return relations;
}

/**
 * PTC 任务 → OBE 映射
 */
function adaptPTCOBEMapping(
  scene: PTC_ValidatedScene,
): TaskOBEMapping[] {
  return scene.tasks.map(task => ({
    taskId: task.id,
    dimensionWeights: task.assessesCapabilities.map(cap => ({
      dimensionId: cap.dimensionId,
      weight: cap.weight,
    })),
    totalWeight: task.assessesCapabilities.reduce((sum, cap) => sum + cap.weight, 0),
  }));
}
