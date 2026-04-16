/**
 * 任务生成器
 * 
 * 文档参考: assets/多智能体实训系统 —— 需求AI解构与场景生成引擎（详细设计文档）.md
 * 第7节：任务生成与OBE能力映射
 * 
 * v2.0 增强：为任务添加内涵数据（定位、目标、动机、引导、评估、角色交互）
 */

import { createLogger } from '@/lib/logger';
import type { TrainingTask, RGCTriple, TaskType, TaskStatus, ChoiceTaskConfig, InputTaskConfig, DiscussionTaskConfig, ChoiceOption, CompletionCriteria, ScoringDimension } from './types';
import type { DemandAnalysisResult } from './demand-analyzer';
import type { Worldbook } from './worldbook-generator';
import { getToolsForTask, type ToolComponent } from './task-tool-mapping';
import {
  RELATION_CONFIG,
  GOAL_CONFIG,
  CONSTRAINT_CONFIG,
} from './rgc-types';
import type { TrainingTool, ToolCapability, ToolTriggerCondition } from './types';

const log = createLogger('TaskGenerator');

// ============================================
// ToolComponent → TrainingTool 转换
// ============================================

/**
 * 将 ToolComponent (component/label/description/icon) 转换为 TrainingTool (id/capability/title/description/triggerCondition)
 *
 * ToolComponent 是任务-工具映射表的轻量格式，
 * TrainingTool 是存储和前端渲染的完整格式。
 */
function convertToolComponentsToTrainingTools(
  components: ToolComponent[],
  taskSequenceIndex: number,
): TrainingTool[] {
  // component → capability 映射
  const COMPONENT_TO_CAPABILITY: Record<string, ToolCapability> = {
    'reference_card': 'reference',
    'document': 'reference',
    'form': 'manipulation',
    'calculator': 'manipulation',
    'record_table': 'manipulation',
    'interactive_html': 'simulation',
    'system_interface': 'simulation',
    'phone_interface': 'communication',
    'email_client': 'communication',
    'chat_window': 'communication',
    'chart': 'analysis',
    'whiteboard': 'analysis',
    'comparison_table': 'analysis',
    'formula': 'analysis',
    'flowchart': 'analysis',
  };

  return components.map((comp, index) => ({
    id: `tool-${taskSequenceIndex}-${index}`,
    capability: COMPONENT_TO_CAPABILITY[comp.component] || 'reference',
    title: comp.label,
    description: comp.description,
    triggerCondition: {
      taskPhase: taskSequenceIndex,
      triggerType: 'manual' as const,
      eventDescription: `在任务${taskSequenceIndex + 1}中可使用${comp.label}`,
    },
    icon: comp.icon,
  }));
}

// ============================================
// OBE 能力维度
// ============================================

export interface OBEDimension {
  id: string;
  name: string;
  description: string;
  weight: number;
}

export const OBE_DIMENSIONS: OBEDimension[] = [
  { id: 'practical_operation', name: '实践操作能力', description: '实验操作、工具使用', weight: 0.35 },
  { id: 'innovation_design', name: '创新设计能力', description: '创新思维、方案设计', weight: 0.25 },
  { id: 'teamwork', name: '团队协作能力', description: '沟通协调、任务分工', weight: 0.15 },
  { id: 'project_management', name: '项目管理能力', description: '计划制定、进度控制', weight: 0.12 },
  { id: 'communication', name: '沟通表达能力', description: '口头表达、文档撰写', weight: 0.08 },
  { id: 'problem_solving', name: '问题解决能力', description: '问题分析、方案制定', weight: 0.05 },
];

export interface TaskOBEMapping {
  taskId: string;
  dimensionWeights: { dimensionId: string; weight: number }[];
  totalWeight: number;
}

export interface TaskGenerationConfig {
  taskCount: number;
  difficultyDistribution: { easy: number; medium: number; hard: number };
  includeChallengeTask: boolean;
}

// ============================================
// RGC → 任务类型映射
// ============================================

const RGC_TASK_TYPES: Record<string, TaskType[]> = {
  'R1_G1': ['discussion', 'analysis'],       // 原 operation → discussion（学生只能对话）
  'R1_G3': ['discussion', 'input'],          // 原 operation → input
  'R1_G4': ['input', 'discussion'],          // 原 operation → input
  'R2_G2': ['choice', 'analysis'],
  'R2_G3': ['discussion', 'choice'],
  'R2_G5': ['choice', 'discussion'],
  'R3_G2': ['analysis', 'choice'],
  'R4_G4': ['input', 'analysis'],            // 原 operation → input
};

// ============================================
// 任务生成器类
// ============================================

export class TaskGenerator {
  generateTasks(
    demandResult: DemandAnalysisResult,
    worldbook: Worldbook,
    config?: Partial<TaskGenerationConfig>
  ): { tasks: TrainingTask[]; obeMapping: TaskOBEMapping[] } {
    log.info('[generateTasks] 开始生成任务');
    
    const { rCode, gCodes } = demandResult;
    const taskCount = config?.taskCount || 4;
    const tasks: TrainingTask[] = [];
    
    // 获取任务类型
    const rgcKey = `${rCode}_${gCodes[0]}`;
    const taskTypes = RGC_TASK_TYPES[rgcKey] || ['discussion', 'analysis'];
    
    // 1. 开场任务（讨论类型）
    tasks.push(this.createDiscussionTask('task-1', '场景介绍', '了解场景背景和角色关系', 0));
    
    // 2. 核心任务
    const coreCount = taskCount - 2 - (config?.includeChallengeTask ? 1 : 0);
    for (let i = 0; i < Math.min(coreCount, taskTypes.length); i++) {
      const difficulty = this.selectDifficulty(config?.difficultyDistribution);
      const taskType = taskTypes[i];
      
      if (taskType === 'choice') {
        tasks.push(this.createChoiceTask(`task-${i + 2}`, `核心任务 ${i + 1}`, `选择题任务${i + 1}`, i + 1, difficulty));
      } else if (taskType === 'discussion') {
        tasks.push(this.createDiscussionTask(`task-${i + 2}`, `核心任务 ${i + 1}`, `讨论任务${i + 1}`, i + 1));
      } else if (taskType === 'analysis') {
        tasks.push(this.createDiscussionTask(`task-${i + 2}`, `核心任务 ${i + 1}`, `分析任务${i + 1}`, i + 1));
      } else {
        tasks.push(this.createDiscussionTask(`task-${i + 2}`, `核心任务 ${i + 1}`, `任务${i + 1}`, i + 1));
      }
    }
    
    // 3. 收尾任务
    tasks.push(this.createDiscussionTask(`task-${tasks.length + 1}`, '总结反思', '总结本次实训', tasks.length));
    
    // 4. 挑战任务
    if (config?.includeChallengeTask) {
      tasks.push(this.createDiscussionTask(`task-${tasks.length + 1}`, '综合挑战', '综合运用所有能力', tasks.length));
    }
    
    // 生成 OBE 映射
    const obeMapping = this.generateOBEMapping(tasks);
    
    log.info(`[generateTasks] 生成了 ${tasks.length} 个任务`);
    return { tasks, obeMapping };
  }
  
  private createChoiceTask(
    id: string,
    title: string,
    description: string,
    sequenceIndex: number,
    difficulty?: 'easy' | 'medium' | 'hard'
  ): TrainingTask {
    const status: TaskStatus = sequenceIndex === 0 ? 'available' : 'locked';
    
    // 创建选择题配置
    const options: ChoiceOption[] = [
      { id: 'A', text: '选项A', isCorrect: true },
      { id: 'B', text: '选项B', isCorrect: false },
      { id: 'C', text: '选项C', isCorrect: false },
      { id: 'D', text: '选项D', isCorrect: false },
    ];
    
    const choiceConfig: ChoiceTaskConfig = {
      type: 'choice',
      question: description,
      options,
      multiSelect: false,
    };
    
    const completionCriteria: CompletionCriteria = {
      type: 'submission',
      value: true,
    };
    
    const scoringDimensions: ScoringDimension[] = [
      { name: '知识准确性', description: '回答是否正确', maxScore: 30, weight: 0.3 },
      { name: '沟通能力', description: '表达清晰度', maxScore: 25, weight: 0.25 },
      { name: '任务完成度', description: '完成质量', maxScore: 25, weight: 0.25 },
      { name: '职业素养', description: '态度专业性', maxScore: 20, weight: 0.2 },
    ];
    
    return {
      id,
      title,
      description,
      type: 'choice',
      status,
      config: choiceConfig,
      completionCriteria,
      scoringDimensions,
      required: true,
      successConditions: ['完成选择题'],
      // v2.0 新增：任务内涵
      positioning: {
        sequence: sequenceIndex,
        type: sequenceIndex === 0 ? 'opening' : sequenceIndex === 1 ? 'core' : 'checkpoint',
      },
      objective: {
        immediate: '选择正确答案',
        intermediate: ['回顾知识点', '分析选项'],
        ultimate: '巩固所学知识',
      },
      motivation: {
        importance: '通过练习巩固知识',
        consequences: ['知识点掌握不牢固'],
        benefits: ['加深理解', '为后续任务打基础'],
      },
      guidance: {
        correctApproach: ['仔细阅读题目', '回忆相关知识点', '分析每个选项'],
        commonMistakes: ['粗心看错题', '不分析直接选'],
        knowledgeCards: [],
        guidanceTriggers: {
          silenceTooLong: false,
          deviationDetected: false,
          mistakeDetected: false,
        },
      },
      evaluation: {
        quantitative: [{ metric: '正确率', target: '100%', weight: 1 }],
        qualitative: [],
        successIndicators: ['选择正确'],
        failureIndicators: ['选择错误'],
      },
      npcBehavior: {
        initialEmotion: '期待',
        npcGoal: '完成互动',
        expectedStudentBehavior: '积极参与讨论',
      },
      // v4.0 新增：动态工具分配
      tools: convertToolComponentsToTrainingTools(getToolsForTask('choice'), sequenceIndex),
    };
  }
  
  private createDiscussionTask(
    id: string,
    title: string,
    description: string,
    sequenceIndex: number
  ): TrainingTask {
    const status: TaskStatus = sequenceIndex === 0 ? 'available' : 'locked';
    
    const discussionConfig: DiscussionTaskConfig = {
      type: 'discussion',
      topic: description,
      keyPoints: ['要点1', '要点2'],
      minContributions: 2,
    };
    
    const completionCriteria: CompletionCriteria = {
      type: 'submission',
      value: true,
    };
    
    const scoringDimensions: ScoringDimension[] = [
      { name: '沟通表达能力', description: '表达清晰度', maxScore: 30, weight: 0.3 },
      { name: '任务完成度', description: '完成质量', maxScore: 30, weight: 0.3 },
      { name: '知识准确性', description: '回答是否正确', maxScore: 25, weight: 0.25 },
      { name: '职业素养', description: '态度专业性', maxScore: 15, weight: 0.15 },
    ];
    
    return {
      id,
      title,
      description,
      type: 'discussion',
      status,
      config: discussionConfig,
      completionCriteria,
      scoringDimensions,
      required: true,
      successConditions: ['完成讨论'],
      // v2.0 新增：任务内涵
      positioning: {
        sequence: sequenceIndex,
        type: sequenceIndex === 0 ? 'opening' : 'core',
      },
      objective: {
        immediate: description,
        intermediate: ['表达观点', '倾听反馈'],
        ultimate: '完成讨论任务',
      },
      motivation: {
        importance: '通过讨论深入理解问题',
        consequences: ['理解不深入'],
        benefits: ['提升沟通能力', '深化认知'],
      },
      guidance: {
        correctApproach: ['清晰表达观点', '倾听对方意见', '基于事实讨论'],
        commonMistakes: ['偏离主题', '情绪化表达'],
        knowledgeCards: [],
        guidanceTriggers: {
          silenceTooLong: true,
          deviationDetected: true,
          mistakeDetected: false,
        },
      },
      evaluation: {
        quantitative: [],
        qualitative: [
          { dimension: '表达清晰度', indicators: ['逻辑清晰', '语言流畅'], weight: 0.3 },
          { dimension: '内容深度', indicators: ['观点明确', '论据充分'], weight: 0.4 },
        ],
        successIndicators: ['完成讨论'],
        failureIndicators: ['未参与讨论'],
      },
      npcBehavior: {
        initialEmotion: '期待',
        npcGoal: '与学生深入讨论',
        expectedStudentBehavior: '表达观点、倾听反馈',
      },
      // v4.0 新增：动态工具分配
      tools: convertToolComponentsToTrainingTools(getToolsForTask('discussion'), sequenceIndex),
    };
  }

  private createInputTask(
    id: string,
    title: string,
    description: string,
    sequenceIndex: number
  ): TrainingTask {
    const status: TaskStatus = sequenceIndex === 0 ? 'available' : 'locked';
    
    const inputConfig: InputTaskConfig = {
      type: 'input',
      question: description,
      placeholder: '请输入你的回答...',
      minLength: 10,
      maxLength: 500,
    };
    
    const completionCriteria: CompletionCriteria = {
      type: 'submission',
      value: true,
    };
    
    const scoringDimensions: ScoringDimension[] = [
      { name: '沟通表达能力', description: '表达清晰度', maxScore: 30, weight: 0.3 },
      { name: '知识准确性', description: '回答是否正确', maxScore: 30, weight: 0.3 },
      { name: '任务完成度', description: '完成质量', maxScore: 25, weight: 0.25 },
      { name: '职业素养', description: '态度专业性', maxScore: 15, weight: 0.15 },
    ];
    
    return {
      id,
      title,
      description,
      type: 'input',
      status,
      config: inputConfig,
      completionCriteria,
      scoringDimensions,
      required: true,
      successConditions: ['完成输入'],
      // v2.0 新增：任务内涵
      positioning: {
        sequence: sequenceIndex,
        type: 'core',
      },
      objective: {
        immediate: description,
        intermediate: ['组织语言', '清晰表达'],
        ultimate: '完成输入任务',
      },
      motivation: {
        importance: '通过输入表达想法',
        consequences: ['表达不清晰'],
        benefits: ['锻炼表达能力', '梳理思路'],
      },
      guidance: {
        correctApproach: ['明确观点', '条理清晰', '语言简练'],
        commonMistakes: ['内容空洞', '逻辑混乱'],
        knowledgeCards: [],
        guidanceTriggers: {
          silenceTooLong: true,
          deviationDetected: false,
          mistakeDetected: false,
        },
      },
      evaluation: {
        quantitative: [],
        qualitative: [
          { dimension: '表达清晰度', indicators: ['语言流畅', '逻辑清晰'], weight: 0.4 },
          { dimension: '内容质量', indicators: ['观点明确', '论据充分'], weight: 0.6 },
        ],
        successIndicators: ['完成输入'],
        failureIndicators: ['未完成输入'],
      },
      npcBehavior: {
        initialEmotion: '期待',
        npcGoal: '等待学生输入',
        expectedStudentBehavior: '清晰表达观点',
      },
      // v4.0 新增：动态工具分配
      tools: convertToolComponentsToTrainingTools(getToolsForTask('input'), sequenceIndex),
    };
  }

  private selectDifficulty(distribution?: { easy: number; medium: number; hard: number }): 'easy' | 'medium' | 'hard' {
    if (!distribution) return 'medium';
    const rand = Math.random();
    if (rand < distribution.easy) return 'easy';
    if (rand < distribution.easy + distribution.medium) return 'medium';
    return 'hard';
  }
  
  private generateOBEMapping(tasks: TrainingTask[]): TaskOBEMapping[] {
    return tasks.map((task, index) => {
      let weights: { dimensionId: string; weight: number }[] = [];
      
      if (index < 2) {
        weights = [
          { dimensionId: 'problem_solving', weight: 0.4 },
          { dimensionId: 'communication', weight: 0.3 },
          { dimensionId: 'practical_operation', weight: 0.3 },
        ];
      } else if (index < tasks.length - 1) {
        weights = [
          { dimensionId: 'teamwork', weight: 0.3 },
          { dimensionId: 'communication', weight: 0.3 },
          { dimensionId: 'problem_solving', weight: 0.2 },
          { dimensionId: 'practical_operation', weight: 0.2 },
        ];
      } else {
        weights = OBE_DIMENSIONS.map(dim => ({ dimensionId: dim.id, weight: dim.weight }));
      }
      
      return {
        taskId: task.id,
        dimensionWeights: weights,
        totalWeight: 1,
      };
    });
  }
}

// ============================================
// AI 主导任务生成（新增 v3.1）
// ============================================

/**
 * AI 生成的任务数据结构
 */
interface AITaskOutput {
  id: string;
  title: string;
  description: string;
  type: string;
  positioning: { sequence: number; type: string };
  objective: { immediate: string; intermediate: string[]; ultimate: string };
  motivation: { importance: string; consequences: string[]; benefits: string[] };
  guidance: {
    correctApproach: string[];
    commonMistakes: string[];
    knowledgeCards: string[];
    guidanceTriggers: { silenceTooLong: boolean; deviationDetected: boolean; mistakeDetected: boolean };
  };
  evaluation: {
    quantitative: Array<{ metric: string; target: string; weight: number }>;
    qualitative: Array<{ dimension: string; indicators: string[]; weight: number }>;
    successIndicators: string[];
    failureIndicators: string[];
  };
  npcBehavior: { initialEmotion: string; npcGoal: string; expectedStudentBehavior: string };
  completionCriteria: { type: string; value: string | number | boolean };
  scoringDimensions: Array<{ name: string; description: string; maxScore: number; weight: number }>;
  successConditions: string[];
  obeMapping: Array<{ dimensionId: string; weight: number }>;
}

/**
 * AI 主导任务生成
 * 
 * 使用 LLM 基于场景信息生成有内涵的任务序列，
 * 替代规则引擎的模板填充。如果 AI 调用失败则回退到规则引擎版本。
 */
export async function generateTasksWithAI(
  demandResult: DemandAnalysisResult,
  worldbook: Worldbook,
  config?: Partial<TaskGenerationConfig>,
): Promise<{ tasks: TrainingTask[]; obeMapping: TaskOBEMapping[] }> {
  // 先用规则引擎生成兜底
  const fallback = taskGenerator.generateTasks(demandResult, worldbook, config);
  
  try {
    const { callLLM } = await import('@/lib/ai/llm');
    const { resolveModel } = await import('@/lib/server/resolve-model');
    const { buildPrompt } = await import('./prompts/loader');
    
    const resolved = resolveModel({});
    const { rCode, gCodes, cCode, parsedIntent, studentRole, npcRoles, majorTag } = demandResult;
    
    // 构建变量
    const npcRolesInfo = worldbook.characters
      .filter(c => c.roleType === 'npc')
      .map(c => `- ${c.characterName}（${c.description}）：诉求=${c.goal}，性格=${c.personality?.join('、')}`)
      .join('\n');
    
    const rDescription = RELATION_CONFIG[rCode]?.name || rCode;
    const gDescription = gCodes.map(g => GOAL_CONFIG[g]?.name || g).join('、');
    const cDescription = CONSTRAINT_CONFIG[cCode]?.name || cCode;
    
    const knowledgePoints = demandResult.factListFrame.coreInfo?.professionalKnowledge || [];
    const skillPoints = demandResult.parsedIntent?.impliedRGC?.gCodes
      ? demandResult.parsedIntent.impliedRGC.gCodes.map(g => GOAL_CONFIG[g]?.name || g)
      : [];
    
    // 使用 Prompt 模板构建提示词
    const prompt = buildPrompt('task-generation', {
      sceneType: parsedIntent?.sceneType || '通用场景',
      sceneDescription: demandResult.factListFrame.sceneBase?.background || '',
      majorTag: majorTag || '通用',
      difficulty: parsedIntent?.difficulty || 'medium',
      rCode,
      rDescription,
      gDescription,
      cCode,
      cDescription,
      studentRole: studentRole || '学员',
      npcRolesInfo: npcRolesInfo || '待定',
      knowledgePoints: knowledgePoints.join('、') || '通用知识',
      skillPoints: skillPoints.join('、') || '通用技能',
      props: demandResult.toolSuggest.join('、') || '无',
      taskCount: String(config?.taskCount || 4),
    });
    
    if (!prompt) {
      log.warn('[generateTasksWithAI] Prompt 模板加载失败，使用规则引擎兜底');
      return fallback;
    }
    
    const result = await callLLM(
      {
        model: resolved.model,
        system: prompt.system,
        prompt: prompt.user,
        maxOutputTokens: 8192,
      },
      'generate-tasks-ai',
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
    
    const aiTasks: AITaskOutput[] = JSON.parse(text);
    
    // 将 AI 输出转换为 TrainingTask 格式
    const tasks = convertAITasksToTrainingTasks(aiTasks, config);
    
    // 生成 OBE 映射
    const obeMapping = generateOBEMappingFromAI(aiTasks);
    
    log.info(`[generateTasksWithAI] AI 生成了 ${tasks.length} 个任务`);
    return { tasks, obeMapping };
  } catch (err) {
    log.warn('[generateTasksWithAI] AI 生成失败，使用规则引擎兜底', { error: err instanceof Error ? err.message : String(err) });
    return fallback;
  }
}

/**
 * 将 AI 任务输出转换为 TrainingTask 格式
 */
function convertAITasksToTrainingTasks(
  aiTasks: AITaskOutput[],
  config?: Partial<TaskGenerationConfig>,
): TrainingTask[] {
  return aiTasks.map((aiTask, index) => {
    const validTypes = ['choice', 'discussion', 'input', 'analysis'] as const;
    // operation 类型降级为 discussion（学生只能打字对话）
    let taskType = validTypes.includes(aiTask.type as typeof validTypes[number])
      ? aiTask.type as TaskType
      : 'discussion';
    if (aiTask.type === 'operation') taskType = 'discussion';
    
    const status: TaskStatus = index === 0 ? 'available' : 'locked';
    
    // 构建 config
    let taskConfig: TrainingTask['config'];
    if (taskType === 'choice') {
      taskConfig = {
        type: 'choice',
        question: aiTask.description,
        options: [
          { id: 'A', text: '选项A（AI生成待完善）', isCorrect: true },
          { id: 'B', text: '选项B（AI生成待完善）', isCorrect: false },
          { id: 'C', text: '选项C（AI生成待完善）', isCorrect: false },
          { id: 'D', text: '选项D（AI生成待完善）', isCorrect: false },
        ],
        multiSelect: false,
      } as ChoiceTaskConfig;
    } else if (taskType === 'input') {
      taskConfig = {
        type: 'input',
        question: aiTask.description,
        placeholder: '请输入你的回答...',
        minLength: 10,
        maxLength: 500,
      } as InputTaskConfig;
    } else if (taskType === 'discussion') {
      taskConfig = {
        type: 'discussion',
        topic: aiTask.description,
        keyPoints: aiTask.guidance?.correctApproach || [],
        minContributions: 2,
      } as DiscussionTaskConfig;
    } else {
      // analysis / operation(已弃用) → use discussion as fallback
      taskConfig = {
        type: 'discussion',
        topic: aiTask.description,
        keyPoints: aiTask.guidance?.correctApproach || [],
        minContributions: 2,
      } as DiscussionTaskConfig;
    }
    
    return {
      id: aiTask.id || `task-${index + 1}`,
      title: aiTask.title,
      description: aiTask.description,
      type: taskType,
      status,
      config: taskConfig,
      completionCriteria: {
        type: (aiTask.completionCriteria?.type as CompletionCriteria['type']) || 'submission',
        value: aiTask.completionCriteria?.value ?? true,
      },
      scoringDimensions: (aiTask.scoringDimensions || []).map(sd => ({
        name: sd.name,
        description: sd.description,
        maxScore: sd.maxScore,
        weight: sd.weight,
      })),
      required: true,
      successConditions: aiTask.successConditions || ['完成任务'],
      // v2.0 任务内涵（从 AI 输出映射）
      positioning: {
        sequence: aiTask.positioning?.sequence ?? index,
        type: (aiTask.positioning?.type as TrainingTask['positioning'] extends { type: infer T } | undefined ? T : never)
          || (index === 0 ? 'opening' : index === aiTasks.length - 1 ? 'closing' : 'core'),
      },
      objective: aiTask.objective || {
        immediate: aiTask.description,
        intermediate: [],
        ultimate: aiTask.title,
      },
      motivation: aiTask.motivation || {
        importance: '完成实训任务',
        consequences: [],
        benefits: [],
      },
      guidance: {
        correctApproach: aiTask.guidance?.correctApproach || [],
        commonMistakes: aiTask.guidance?.commonMistakes || [],
        knowledgeCards: (aiTask.guidance?.knowledgeCards || []).map((card, i) =>
          typeof card === 'string' ? { title: `知识卡片 ${i + 1}`, content: card } : card
        ),
        guidanceTriggers: aiTask.guidance?.guidanceTriggers || { silenceTooLong: true, deviationDetected: true, mistakeDetected: false },
      },
      evaluation: aiTask.evaluation || {
        quantitative: [],
        qualitative: [],
        successIndicators: [],
        failureIndicators: [],
      },
      npcBehavior: aiTask.npcBehavior || {
        initialEmotion: '期待',
        npcGoal: '与学生互动',
        expectedStudentBehavior: '积极参与',
      },
      // v4.0 动态工具分配
      tools: convertToolComponentsToTrainingTools(getToolsForTask(taskType), index),
    };
  });
}

/**
 * 从 AI 任务输出生成 OBE 映射
 */
function generateOBEMappingFromAI(aiTasks: AITaskOutput[]): TaskOBEMapping[] {
  return aiTasks.map(aiTask => ({
    taskId: aiTask.id,
    dimensionWeights: aiTask.obeMapping?.length
      ? aiTask.obeMapping.map(m => ({ dimensionId: m.dimensionId, weight: m.weight }))
      : OBE_DIMENSIONS.map(dim => ({ dimensionId: dim.id, weight: dim.weight })),
    totalWeight: 1,
  }));
}

// ============================================
// 便捷导出
// ============================================

export const taskGenerator = new TaskGenerator();

export function generateTasks(
  demandResult: DemandAnalysisResult,
  worldbook: Worldbook,
  config?: Partial<TaskGenerationConfig>
): { tasks: TrainingTask[]; obeMapping: TaskOBEMapping[] } {
  return taskGenerator.generateTasks(demandResult, worldbook, config);
}
