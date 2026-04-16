/**
 * 知识图谱引擎 V2
 * 
 * 知识图谱是实训世界的"操作系统内核"，定义了：
 * 1. 领域知识体系 - 场景涉及的专业知识
 * 2. 能力工具边界 - 可用的技能和工具，以及它们能做什么/不能做什么
 * 3. 角色能力边界 - 每个角色能做什么、能要求什么
 * 4. 评价标准体系 - 如何从学生行为推断能力水平
 */

// ============================================================
// 类型导出
// ============================================================

export type {
  // 第一层：领域知识层
  KnowledgeEntity,
  KnowledgeDomain,
  KnowledgeRelation,
  KnowledgeType,
  KnowledgeRelationType,
  
  // 第二层：能力工具层
  SkillDefinition,
  ToolType,
  ToolCapabilityBoundary,
  ToolPrerequisite,
  ToolDefinition,
  
  // 第三层：角色能力边界层
  CharacterRoleType,
  CharacterRequest,
  CharacterCapabilityBoundary,
  CharacterRelationType,
  CharacterRelation,
  
  // 第四层：任务需求映射层
  SubTaskDefinition,
  TaskObstacle,
  TaskRequirements,
  
  // 第五层：评价标准层
  EvidenceSourceType,
  EvidenceSource,
  ScoringCriteria,
  EvaluationDimension,
  BehaviorEvaluationMapping,
  
  // 场景定义
  TrainingScenarioDefinition,
  ScenarioGenerationRequest,
  ScenarioValidationResult,
  
  // 运行时上下文
  NPCDialogueContext,
  ToolContentContext,
  StudentEvaluationContext,
  EvaluationResult,
} from './types';

// ============================================================
// 服务导出
// ============================================================

export {
  // 领域知识服务
  KnowledgeService,
  knowledgeService,
  
  // 技能服务
  SkillService,
  skillService,
  
  // 工具能力服务
  ToolService,
  toolService,
  
  // 角色能力边界服务
  CharacterCapabilityService,
  characterCapabilityService,
  
  // 任务需求服务
  TaskRequirementService,
  taskRequirementService,
  
  // 评价服务
  EvaluationService,
  evaluationService,
  
  // 场景服务
  ScenarioService,
  scenarioService,
  
  // NPC 对话上下文服务
  NPCDialogueContextService,
  npcDialogueContextService,
} from './knowledge-graph-service';

// ============================================================
// 场景生成器导出
// ============================================================

export {
  ScenarioGenerator,
  scenarioGenerator,
} from './scenario-generator';

// ============================================================
// 评价引擎导出
// ============================================================

export {
  BehaviorAnalyzer,
  EvaluationEngine,
  evaluationEngine,
  behaviorAnalyzer,
  DEFAULT_BEHAVIOR_MAPPINGS,
  initializeDefaultBehaviorMappings,
} from './evaluation-engine';

// ============================================================
// 使用示例
// ============================================================

/**
 * 示例1：从主题生成完整场景
 * 
 * ```typescript
 * import { scenarioGenerator } from '@/lib/knowledge-graph-v2';
 * 
 * const result = await scenarioGenerator.generateFromTopic({
 *   topic: '电商系统支付模块开发',
 *   description: '学生需要完成支付功能的开发和测试',
 *   options: {
 *     taskCount: 3,
 *     characterCount: 2,
 *   },
 * });
 * 
 * console.log('场景创建完成:', result.scenario.id);
 * console.log('验证结果:', result.validation);
 * ```
 */

/**
 * 示例2：获取 NPC 对话上下文
 * 
 * ```typescript
 * import { npcDialogueContextService } from '@/lib/knowledge-graph-v2';
 * 
 * const context = await npcDialogueContextService.buildNPCDialogueContext({
 *   scenarioId: 'scenario-001',
 *   taskId: 'task-001',
 *   characterId: 'mentor-zhang',
 *   studentAvailableTools: ['tool-code-editor', 'tool-document-viewer'],
 *   dialogueHistory: [],
 * });
 * 
 * if (context) {
 *   const prompt = await npcDialogueContextService.generateEnhancedNPCPrompt(context);
 *   console.log('NPC 对话提示:', prompt);
 * }
 * ```
 */

/**
 * 示例3：评价学生表现
 * 
 * ```typescript
 * import { evaluationEngine, evaluationService } from '@/lib/knowledge-graph-v2';
 * 
 * // 记录学生行为
 * await evaluationService.recordStudentBehavior(
 *   'student-001',
 *   'scenario-001',
 *   'dialogue',
 *   '我认为这个问题是由于异步处理不当导致的',
 *   { mentionedConcepts: ['异步', 'Promise'] }
 * );
 * 
 * // 执行评价
 * const result = await evaluationEngine.evaluate({
 *   scenarioId: 'scenario-001',
 *   studentId: 'student-001',
 *   behaviors: await evaluationService.getStudentBehaviors('student-001', 'scenario-001'),
 *   evaluationDimensions: await evaluationService.listEvaluationDimensions(),
 *   behaviorMappings: [],
 *   knowledgeGraph: {
 *     knowledge: new Map(),
 *     skills: new Map(),
 *     tools: new Map(),
 *   },
 * });
 * 
 * console.log('评价得分:', result.totalScore);
 * console.log('评价报告:', evaluationEngine.generateReport(result));
 * ```
 */

/**
 * 示例4：验证角色请求是否合理
 * 
 * ```typescript
 * import { characterCapabilityService } from '@/lib/knowledge-graph-v2';
 * 
 * // 学生当前可用的工具
 * const studentTools = ['tool-code-editor', 'tool-document-viewer'];
 * 
 * // 验证导师要求学生修改代码是否合理
 * const validation = await characterCapabilityService.validateRequest(
 *   'mentor-zhang',
 *   '请修改这段代码',
 *   studentTools
 * );
 * 
 * console.log('请求是否合理:', validation.isValid);
 * // 输出: true（学生有代码编辑器）
 * 
 * // 验证客户要求学生退款是否合理
 * const validation2 = await characterCapabilityService.validateRequest(
 *   'client-wang',
 *   '请处理这个退款',
 *   studentTools
 * );
 * 
 * console.log('请求是否合理:', validation2.isValid);
 * // 输出: false（学生没有支付系统工具）
 * console.log('原因:', validation2.reason);
 * // 输出: 学生缺少必需的工具：tool-payment-system
 * ```
 */

/**
 * 示例5：检查任务是否可执行
 * 
 * ```typescript
 * import { taskRequirementService } from '@/lib/knowledge-graph-v2';
 * 
 * const feasibility = await taskRequirementService.checkTaskFeasibility(
 *   'task-fix-bug',
 *   ['tool-code-editor', 'tool-document-viewer']
 * );
 * 
 * if (!feasibility.canExecute) {
 *   console.log('缺少工具:', feasibility.missingTools);
 *   console.log('缺少知识:', feasibility.missingKnowledge);
 * }
 * ```
 */
