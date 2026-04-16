/**
 * 知识图谱引擎 V2 - 核心服务
 * 
 * 提供知识图谱的 CRUD 操作和复杂查询能力
 */

import { getSupabaseClient } from '@/storage/database';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  KnowledgeEntity,
  KnowledgeDomain,
  KnowledgeRelation,
  SkillDefinition,
  ToolDefinition,
  CharacterCapabilityBoundary,
  CharacterRelation,
  TaskRequirements,
  EvaluationDimension,
  BehaviorEvaluationMapping,
  TrainingScenarioDefinition,
  ScenarioValidationResult,
  NPCDialogueContext,
  ToolContentContext,
  StudentEvaluationContext,
  EvaluationResult,
} from './types';

// ============================================================
// 领域知识服务
// ============================================================

export class KnowledgeService {
  private supabase: SupabaseClient;

  constructor() {
    this.supabase = getSupabaseClient();
  }

  // ========== 领域管理 ==========

  async createDomain(domain: Omit<KnowledgeDomain, 'id' | 'createdAt' | 'updatedAt'>): Promise<KnowledgeDomain> {
    const { data, error } = await this.supabase
      .from('knowledge_domains')
      .insert(domain)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getDomain(id: string): Promise<KnowledgeDomain | null> {
    const { data, error } = await this.supabase
      .from('knowledge_domains')
      .select('*')
      .eq('id', id)
      .single();

    if (error) return null;
    return data;
  }

  async listDomains(parentId?: string): Promise<KnowledgeDomain[]> {
    let query = this.supabase.from('knowledge_domains').select('*');
    
    if (parentId) {
      query = query.eq('parent_domain_id', parentId);
    } else {
      query = query.is('parent_domain_id', null);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  // ========== 知识实体管理 ==========

  async createEntity(entity: Omit<KnowledgeEntity, 'id' | 'createdAt' | 'updatedAt'>): Promise<KnowledgeEntity> {
    const { data, error } = await this.supabase
      .from('knowledge_entities')
      .insert(entity)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getEntity(id: string): Promise<KnowledgeEntity | null> {
    const { data, error } = await this.supabase
      .from('knowledge_entities')
      .select('*')
      .eq('id', id)
      .single();

    if (error) return null;
    return data;
  }

  async listEntities(domainId?: string, type?: string): Promise<KnowledgeEntity[]> {
    let query = this.supabase.from('knowledge_entities').select('*');
    
    if (domainId) {
      query = query.eq('domain_id', domainId);
    }
    if (type) {
      query = query.eq('type', type);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  async searchEntities(keyword: string, tags?: string[]): Promise<KnowledgeEntity[]> {
    let query = this.supabase
      .from('knowledge_entities')
      .select('*')
      .or(`name.ilike.%${keyword}%,description.ilike.%${keyword}%`);

    if (tags && tags.length > 0) {
      query = query.contains('tags', tags);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  // ========== 知识关系管理 ==========

  async createRelation(relation: Omit<KnowledgeRelation, 'id'>): Promise<KnowledgeRelation> {
    const { data, error } = await this.supabase
      .from('knowledge_relations')
      .insert(relation)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getPrerequisites(knowledgeId: string): Promise<KnowledgeEntity[]> {
    const { data, error } = await this.supabase
      .from('knowledge_relations')
      .select('source_id, knowledge_entities!knowledge_relations_source_id_fkey(*)')
      .eq('target_id', knowledgeId)
      .eq('type', 'prerequisite');

    if (error) throw error;
    return (data || []).map((item: any) => item.knowledge_entities).filter(Boolean);
  }

  async getDependents(knowledgeId: string): Promise<KnowledgeEntity[]> {
    const { data, error } = await this.supabase
      .from('knowledge_relations')
      .select('target_id, knowledge_entities!knowledge_relations_target_id_fkey(*)')
      .eq('source_id', knowledgeId)
      .eq('type', 'prerequisite');

    if (error) throw error;
    return (data || []).map((item: any) => item.knowledge_entities).filter(Boolean);
  }

  /**
   * 获取知识点的前置链（递归获取所有前置知识）
   */
  async getPrerequisiteChain(knowledgeId: string): Promise<Array<KnowledgeEntity & { level: number }>> {
    const { data, error } = await this.supabase
      .rpc('get_prerequisite_chain', { knowledge_id: knowledgeId });

    if (error) throw error;
    return data || [];
  }

  /**
   * 获取知识点子图
   */
  async getKnowledgeSubgraph(rootId: string, depth: number = 3): Promise<{
    nodes: KnowledgeEntity[];
    edges: KnowledgeRelation[];
  }> {
    const nodes: KnowledgeEntity[] = [];
    const edges: KnowledgeRelation[] = [];
    const visited = new Set<string>();

    const traverse = async (id: string, currentDepth: number) => {
      if (currentDepth > depth || visited.has(id)) return;
      visited.add(id);

      const entity = await this.getEntity(id);
      if (entity) nodes.push(entity);

      // 获取所有关系
      const { data: relations } = await this.supabase
        .from('knowledge_relations')
        .select('*')
        .or(`source_id.eq.${id},target_id.eq.${id}`);

      if (relations) {
        edges.push(...relations);
        
        // 递归遍历
        for (const rel of relations) {
          if (rel.source_id !== id) await traverse(rel.source_id, currentDepth + 1);
          if (rel.target_id !== id) await traverse(rel.target_id, currentDepth + 1);
        }
      }
    };

    await traverse(rootId, 0);

    return { nodes, edges };
  }
}

// ============================================================
// 技能服务
// ============================================================

export class SkillService {
  private supabase: SupabaseClient;

  constructor() {
    this.supabase = getSupabaseClient();
  }

  async createSkill(skill: Omit<SkillDefinition, 'id' | 'createdAt' | 'updatedAt'>): Promise<SkillDefinition> {
    const { data, error } = await this.supabase
      .from('skill_definitions')
      .insert(skill)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getSkill(id: string): Promise<SkillDefinition | null> {
    const { data, error } = await this.supabase
      .from('skill_definitions')
      .select('*')
      .eq('id', id)
      .single();

    if (error) return null;
    return data;
  }

  async listSkills(domainId?: string): Promise<SkillDefinition[]> {
    let query = this.supabase.from('skill_definitions').select('*');
    
    if (domainId) {
      query = query.contains('domain_ids', [domainId]);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }
}

// ============================================================
// 工具能力服务
// ============================================================

export class ToolService {
  private supabase: SupabaseClient;

  constructor() {
    this.supabase = getSupabaseClient();
  }

  async createTool(tool: Omit<ToolDefinition, 'id' | 'createdAt' | 'updatedAt'>): Promise<ToolDefinition> {
    const { data, error } = await this.supabase
      .from('tool_definitions')
      .insert(tool)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getTool(id: string): Promise<ToolDefinition | null> {
    const { data, error } = await this.supabase
      .from('tool_definitions')
      .select('*')
      .eq('id', id)
      .single();

    if (error) return null;
    return data;
  }

  async listTools(type?: string): Promise<ToolDefinition[]> {
    let query = this.supabase.from('tool_definitions').select('*');
    
    if (type) {
      query = query.eq('type', type);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  /**
   * 检查工具是否支持某个操作
   */
  canPerform(tool: ToolDefinition, operation: string): boolean {
    return tool.capabilities.canDo.some(cap => 
      cap.toLowerCase().includes(operation.toLowerCase())
    );
  }

  /**
   * 获取工具的完整信息（包含关联的知识和技能）
   */
  async getToolWithContext(id: string): Promise<{
    tool: ToolDefinition;
    relatedKnowledge: KnowledgeEntity[];
    relatedSkills: SkillDefinition[];
  } | null> {
    const tool = await this.getTool(id);
    if (!tool) return null;

    const knowledgeService = new KnowledgeService();
    const skillService = new SkillService();

    const relatedKnowledge = await Promise.all(
      tool.relatedKnowledge.map(kid => knowledgeService.getEntity(kid))
    );

    const relatedSkills = await Promise.all(
      tool.relatedSkills.map(sid => skillService.getSkill(sid))
    );

    return {
      tool,
      relatedKnowledge: relatedKnowledge.filter(Boolean) as KnowledgeEntity[],
      relatedSkills: relatedSkills.filter(Boolean) as SkillDefinition[],
    };
  }
}

// ============================================================
// 角色能力边界服务
// ============================================================

export class CharacterCapabilityService {
  private supabase: SupabaseClient;

  constructor() {
    this.supabase = getSupabaseClient();
  }

  async createCapabilityBoundary(
    boundary: Omit<CharacterCapabilityBoundary, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<CharacterCapabilityBoundary> {
    const { data, error } = await this.supabase
      .from('character_capability_boundaries')
      .insert(boundary)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getCapabilityBoundary(characterId: string, scenarioId?: string): Promise<CharacterCapabilityBoundary | null> {
    let query = this.supabase
      .from('character_capability_boundaries')
      .select('*')
      .eq('character_id', characterId);

    if (scenarioId) {
      query = query.eq('scenario_id', scenarioId);
    } else {
      query = query.is('scenario_id', null);
    }

    const { data, error } = await query.single();
    if (error) return null;
    return data;
  }

  /**
   * 获取角色可以提出的有效请求
   */
  async getValidRequests(
    characterId: string,
    studentAvailableTools: string[],
    scenarioId?: string
  ): Promise<Array<{ description: string; requiresTool: string; isValid: boolean }>> {
    const boundary = await this.getCapabilityBoundary(characterId, scenarioId);
    if (!boundary) return [];

    return boundary.canRequest.map(req => ({
      description: req.description,
      requiresTool: req.requiresStudentTool,
      isValid: studentAvailableTools.includes(req.requiresStudentTool),
    }));
  }

  /**
   * 验证角色请求是否合理
   */
  async validateRequest(
    characterId: string,
    requestDescription: string,
    studentAvailableTools: string[],
    scenarioId?: string
  ): Promise<{ isValid: boolean; reason: string }> {
    const validRequests = await this.getValidRequests(characterId, studentAvailableTools, scenarioId);
    
    const matchedRequest = validRequests.find(req => 
      requestDescription.toLowerCase().includes(req.description.toLowerCase())
    );

    if (!matchedRequest) {
      return {
        isValid: false,
        reason: '此请求不在角色的能力范围内',
      };
    }

    if (!matchedRequest.isValid) {
      return {
        isValid: false,
        reason: `学生缺少必需的工具：${matchedRequest.requiresTool}`,
      };
    }

    return {
      isValid: true,
      reason: '请求合理',
    };
  }

  /**
   * 创建角色关系
   */
  async createCharacterRelation(relation: Omit<CharacterRelation, 'id'>): Promise<CharacterRelation> {
    const { data, error } = await this.supabase
      .from('character_relations')
      .insert(relation)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * 获取角色关系网络
   */
  async getCharacterRelationNetwork(characterId: string, scenarioId?: string): Promise<CharacterRelation[]> {
    let query = this.supabase
      .from('character_relations')
      .select('*')
      .or(`source_character_id.eq.${characterId},target_character_id.eq.${characterId}`);

    if (scenarioId) {
      query = query.eq('scenario_id', scenarioId);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }
}

// ============================================================
// 任务需求服务
// ============================================================

export class TaskRequirementService {
  private supabase: SupabaseClient;

  constructor() {
    this.supabase = getSupabaseClient();
  }

  async createTaskRequirements(
    requirements: Omit<TaskRequirements, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<TaskRequirements> {
    const { data, error } = await this.supabase
      .from('task_requirements')
      .insert(requirements)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getTaskRequirements(taskId: string, scenarioId?: string): Promise<TaskRequirements | null> {
    let query = this.supabase
      .from('task_requirements')
      .select('*')
      .eq('task_id', taskId);

    if (scenarioId) {
      query = query.eq('scenario_id', scenarioId);
    }

    const { data, error } = await query.single();
    if (error) return null;
    return data;
  }

  /**
   * 检查任务是否可以执行
   */
  async checkTaskFeasibility(
    taskId: string,
    availableTools: string[],
    scenarioId?: string
  ): Promise<{
    canExecute: boolean;
    missingTools: string[];
    missingKnowledge: string[];
    missingSkills: string[];
  }> {
    const requirements = await this.getTaskRequirements(taskId, scenarioId);
    if (!requirements) {
      return {
        canExecute: false,
        missingTools: [],
        missingKnowledge: [],
        missingSkills: [],
      };
    }

    const missingTools = requirements.requiredTools.filter(t => !availableTools.includes(t));
    const missingKnowledge = requirements.requiredKnowledge; // 知识需要通过其他方式验证
    const missingSkills = requirements.requiredSkills; // 技能需要通过其他方式验证

    return {
      canExecute: missingTools.length === 0,
      missingTools,
      missingKnowledge,
      missingSkills,
    };
  }
}

// ============================================================
// 评价服务
// ============================================================

export class EvaluationService {
  private supabase: SupabaseClient;

  constructor() {
    this.supabase = getSupabaseClient();
  }

  async getEvaluationDimension(id: string): Promise<EvaluationDimension | null> {
    const { data, error } = await this.supabase
      .from('evaluation_dimensions')
      .select('*')
      .eq('id', id)
      .single();

    if (error) return null;
    return data;
  }

  async listEvaluationDimensions(): Promise<EvaluationDimension[]> {
    const { data, error } = await this.supabase
      .from('evaluation_dimensions')
      .select('*')
      .order('weight', { ascending: false });

    if (error) throw error;
    return data || [];
  }

  async createBehaviorMapping(mapping: Omit<BehaviorEvaluationMapping, 'id' | 'createdAt'>): Promise<BehaviorEvaluationMapping> {
    const { data, error } = await this.supabase
      .from('behavior_evaluation_mappings')
      .insert(mapping)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getBehaviorMappings(behaviorType?: string): Promise<BehaviorEvaluationMapping[]> {
    let query = this.supabase.from('behavior_evaluation_mappings').select('*');
    
    if (behaviorType) {
      query = query.eq('behavior_type', behaviorType);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  /**
   * 记录学生行为
   */
  async recordStudentBehavior(
    studentId: string,
    scenarioId: string,
    behaviorType: 'dialogue' | 'tool_usage' | 'choice' | 'task_completion',
    content: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    const { error } = await this.supabase
      .from('student_behavior_records')
      .insert({
        student_id: studentId,
        scenario_id: scenarioId,
        behavior_type: behaviorType,
        content,
        metadata: metadata || {},
      });

    if (error) throw error;
  }

  /**
   * 获取学生行为记录
   */
  async getStudentBehaviors(
    studentId: string,
    scenarioId: string,
    behaviorType?: string
  ): Promise<Array<{
    id: string;
    behaviorType: string;
    content: string;
    metadata: Record<string, unknown>;
    timestamp: Date;
  }>> {
    let query = this.supabase
      .from('student_behavior_records')
      .select('*')
      .eq('student_id', studentId)
      .eq('scenario_id', scenarioId)
      .order('timestamp', { ascending: true });

    if (behaviorType) {
      query = query.eq('behavior_type', behaviorType);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map(item => ({
      id: item.id,
      behaviorType: item.behavior_type,
      content: item.content,
      metadata: item.metadata,
      timestamp: new Date(item.timestamp),
    }));
  }

  /**
   * 评价学生表现
   */
  async evaluateStudentPerformance(
    studentId: string,
    scenarioId: string
  ): Promise<EvaluationResult> {
    // 获取评价维度
    const dimensions = await this.listEvaluationDimensions();
    
    // 获取行为映射规则
    const behaviorMappings = await this.getBehaviorMappings();
    
    // 获取学生行为记录
    const behaviors = await this.getStudentBehaviors(studentId, scenarioId);

    // 计算各维度得分
    const dimensionScores = await Promise.all(
      dimensions.map(async (dim) => {
        const evidence: Array<{ behavior: string; scoreImpact: number; timestamp: Date }> = [];
        let score = 0;

        for (const behavior of behaviors) {
          // 查找匹配的行为映射
          const matchedMapping = behaviorMappings.find(
            mapping => 
              mapping.dimensionId === dim.id &&
              mapping.behaviorType === behavior.behaviorType &&
              behavior.content.toLowerCase().includes(mapping.behaviorPattern.toLowerCase())
          );

          if (matchedMapping) {
            evidence.push({
              behavior: behavior.content,
              scoreImpact: matchedMapping.scoreImpact,
              timestamp: behavior.timestamp,
            });
            score += matchedMapping.scoreImpact;
          }
        }

        // 归一化得分
        const maxScore = dim.scoringCriteria.reduce((max, c) => Math.max(max, c.score), 0);
        const normalizedScore = Math.max(0, Math.min(maxScore, score));

        return {
          dimensionId: dim.id,
          dimensionName: dim.name,
          score: normalizedScore,
          maxScore,
          weight: dim.weight,
          evidence,
        };
      })
    );

    // 计算总分
    const totalWeight = dimensionScores.reduce((sum, d) => sum + d.weight, 0);
    const totalScore = dimensionScores.reduce(
      (sum, d) => sum + (d.score / d.maxScore) * d.weight,
      0
    );

    // 生成优势和建议
    const strengths: string[] = [];
    const improvements: Array<{
      area: string;
      currentLevel: string;
      suggestion: string;
      relatedKnowledge?: string[];
      relatedSkills?: string[];
    }> = [];

    for (const dimScore of dimensionScores) {
      const percentage = (dimScore.score / dimScore.maxScore) * 100;
      
      if (percentage >= 80) {
        strengths.push(`${dimScore.dimensionName}表现优秀`);
      } else if (percentage < 60) {
        const dim = dimensions.find(d => d.id === dimScore.dimensionId);
        improvements.push({
          area: dimScore.dimensionName,
          currentLevel: `${Math.round(percentage)}%`,
          suggestion: '需要加强练习',
          relatedKnowledge: dim?.relatedKnowledge,
          relatedSkills: dim?.relatedSkills,
        });
      }
    }

    const result: EvaluationResult = {
      studentId,
      scenarioId,
      dimensionScores,
      totalScore,
      maxTotalScore: 100,
      strengths,
      improvements,
      recommendations: improvements.map(i => `建议加强${i.area}的学习和练习`),
      evaluatedAt: new Date(),
    };

    // 保存评价结果
    const { error } = await this.supabase
      .from('evaluation_results')
      .insert({
        student_id: studentId,
        scenario_id: scenarioId,
        dimension_scores: dimensionScores,
        total_score: totalScore,
        strengths,
        improvements,
        recommendations: result.recommendations,
      });

    if (error) throw error;

    return result;
  }
}

// ============================================================
// 场景服务
// ============================================================

export class ScenarioService {
  private supabase: SupabaseClient;

  constructor() {
    this.supabase = getSupabaseClient();
  }

  async createScenario(
    scenario: Omit<TrainingScenarioDefinition, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<TrainingScenarioDefinition> {
    const { data, error } = await this.supabase
      .from('training_scenario_definitions')
      .insert(scenario)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getScenario(id: string): Promise<TrainingScenarioDefinition | null> {
    const { data, error } = await this.supabase
      .from('training_scenario_definitions')
      .select('*')
      .eq('id', id)
      .single();

    if (error) return null;
    return data;
  }

  async listScenarios(validationStatus?: string): Promise<TrainingScenarioDefinition[]> {
    let query = this.supabase.from('training_scenario_definitions').select('*');
    
    if (validationStatus) {
      query = query.eq('validation_status', validationStatus);
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  }

  /**
   * 验证场景
   */
  async validateScenario(scenarioId: string): Promise<ScenarioValidationResult> {
    const { data, error } = await this.supabase
      .rpc('validate_scenario', { p_scenario_id: scenarioId });

    if (error) throw error;
    return data;
  }

  /**
   * 获取场景的完整上下文（用于生成）
   */
  async getScenarioContext(scenarioId: string): Promise<{
    scenario: TrainingScenarioDefinition;
    knowledge: KnowledgeEntity[];
    tools: ToolDefinition[];
    characters: CharacterCapabilityBoundary[];
    tasks: TaskRequirements[];
    evaluationDimensions: EvaluationDimension[];
  } | null> {
    const scenario = await this.getScenario(scenarioId);
    if (!scenario) return null;

    const knowledgeService = new KnowledgeService();
    const toolService = new ToolService();
    const characterService = new CharacterCapabilityService();
    const taskService = new TaskRequirementService();
    const evaluationService = new EvaluationService();

    const [
      knowledge,
      tools,
      characters,
      tasks,
      evaluationDimensions,
    ] = await Promise.all([
      Promise.all(scenario.knowledgeSlice.map(kid => knowledgeService.getEntity(kid))),
      Promise.all(scenario.availableTools.map(tid => toolService.getTool(tid))),
      this.getScenarioCharacters(scenarioId),
      this.getScenarioTasks(scenarioId),
      Promise.all(scenario.evaluationDimensions.map(eid => evaluationService.getEvaluationDimension(eid))),
    ]);

    return {
      scenario,
      knowledge: knowledge.filter(Boolean) as KnowledgeEntity[],
      tools: tools.filter(Boolean) as ToolDefinition[],
      characters,
      tasks,
      evaluationDimensions: evaluationDimensions.filter(Boolean) as EvaluationDimension[],
    };
  }

  private async getScenarioCharacters(scenarioId: string): Promise<CharacterCapabilityBoundary[]> {
    const { data, error } = await this.supabase
      .from('character_capability_boundaries')
      .select('*')
      .eq('scenario_id', scenarioId);

    if (error) throw error;
    return data || [];
  }

  private async getScenarioTasks(scenarioId: string): Promise<TaskRequirements[]> {
    const { data, error } = await this.supabase
      .from('task_requirements')
      .select('*')
      .eq('scenario_id', scenarioId);

    if (error) throw error;
    return data || [];
  }
}

// ============================================================
// NPC 对话生成上下文服务
// ============================================================

export class NPCDialogueContextService {
  private knowledgeService: KnowledgeService;
  private toolService: ToolService;
  private characterService: CharacterCapabilityService;
  private taskService: TaskRequirementService;
  private scenarioService: ScenarioService;

  constructor() {
    this.knowledgeService = new KnowledgeService();
    this.toolService = new ToolService();
    this.characterService = new CharacterCapabilityService();
    this.taskService = new TaskRequirementService();
    this.scenarioService = new ScenarioService();
  }

  /**
   * 构建 NPC 对话生成上下文
   */
  async buildNPCDialogueContext(params: {
    scenarioId: string;
    taskId: string;
    characterId: string;
    studentAvailableTools: string[];
    dialogueHistory: Array<{
      speakerId: string;
      speakerName: string;
      content: string;
      timestamp: Date;
    }>;
  }): Promise<NPCDialogueContext | null> {
    const { scenarioId, taskId, characterId, studentAvailableTools, dialogueHistory } = params;

    // 获取场景
    const scenario = await this.scenarioService.getScenario(scenarioId);
    if (!scenario) return null;

    // 获取角色能力边界
    const capabilityBoundary = await this.characterService.getCapabilityBoundary(characterId, scenarioId);
    if (!capabilityBoundary) return null;

    // 获取任务需求
    const taskRequirements = await this.taskService.getTaskRequirements(taskId, scenarioId);
    if (!taskRequirements) return null;

    // 获取相关知识点
    const relevantKnowledge = await Promise.all(
      taskRequirements.requiredKnowledge.map(kid => this.knowledgeService.getEntity(kid))
    );

    return {
      scenarioId,
      taskId,
      characterId,
      characterName: capabilityBoundary.characterName,
      characterRole: capabilityBoundary.characterRole,
      capabilityBoundary,
      taskRequirements,
      studentAvailableTools,
      dialogueHistory,
      relevantKnowledge: relevantKnowledge.filter(Boolean) as KnowledgeEntity[],
    };
  }

  /**
   * 生成增强的 NPC 对话提示
   */
  async generateEnhancedNPCPrompt(context: NPCDialogueContext): Promise<string> {
    const {
      characterName,
      characterRole,
      capabilityBoundary,
      taskRequirements,
      studentAvailableTools,
      relevantKnowledge,
    } = context;

    // 过滤出有效的请求（学生有对应工具能完成）
    const validRequests = capabilityBoundary.canRequest.filter(
      req => studentAvailableTools.includes(req.requiresStudentTool)
    );

    // 构建知识背景
    const knowledgeBackground = relevantKnowledge
      .map(k => `- ${k.name}: ${k.description}`)
      .join('\n');

    // 构建能力边界约束
    const capabilityConstraints = `
【重要约束】你只能提出学生有能力完成的请求：
${validRequests.length > 0 
  ? validRequests.map(r => `- ${r.description}（需要工具：${r.requiresStudentTool}）`).join('\n')
  : '当前没有可提出的请求，请通过对话引导或提供帮助'
}

【禁止事项】：
- 不要提出学生无法完成的请求
- 不要要求学生使用他们没有的工具
- 不要超出你的专业领域讨论话题
`;

    return `
你是一位${characterRole === 'mentor' ? '导师' : characterRole === 'stakeholder' ? '客户' : '同事'}，名叫${characterName}。

【你的专业领域】
${capabilityBoundary.expertiseAreas.join('、')}

【你能提供的帮助】
${capabilityBoundary.canProvide.join('、')}

【你的性格】
${capabilityBoundary.personality || '专业、友善'}

【当前任务背景】
任务目标：${taskRequirements.requiredKnowledge.map(k => relevantKnowledge.find(r => r.id === k)?.name).join('、')}

【相关知识点】
${knowledgeBackground}

${capabilityConstraints}

【对话要求】
1. 基于你的角色和专业领域发言
2. 每次发言都要有明确目的
3. 引导学生完成任务目标
4. 保持角色一致性
5. 严格遵守能力边界约束
`;
  }
}

// ============================================================
// 导出
// ============================================================

export const knowledgeService = new KnowledgeService();
export const skillService = new SkillService();
export const toolService = new ToolService();
export const characterCapabilityService = new CharacterCapabilityService();
export const taskRequirementService = new TaskRequirementService();
export const evaluationService = new EvaluationService();
export const scenarioService = new ScenarioService();
export const npcDialogueContextService = new NPCDialogueContextService();
