/**
 * 知识图谱引擎 - 服务层
 * 
 * 提供知识图谱的 CRUD 操作和复杂查询能力
 */

import { getSupabaseClient } from '@/storage/database';
import type {
  KnowledgeEntity,
  KnowledgeEntityBase,
  KnowledgeRelation,
  EntityQueryFilter,
  RelationQueryFilter,
  KnowledgePath,
  KnowledgeSubgraph,
  NPCDialogueContext,
  ToolGenerationContext,
  GraphVisualizationData,
  KnowledgeGraphExport,
  KnowledgeGraphImportResult,
  KnowledgeEntityType,
  KnowledgeRelationType,
  NPCKnowledgeConfig,
  CharacterRelation,
} from './types';

// ==================== 实体操作 ====================

/**
 * 创建知识实体
 */
export async function createEntity(
  entity: Omit<KnowledgeEntityBase, 'id' | 'createdAt' | 'updatedAt'>
): Promise<KnowledgeEntity> {
  const supabase = getSupabaseClient();
  
  const { data, error } = await supabase
    .from('knowledge_entities')
    .insert({
      type: entity.type,
      name: entity.name,
      description: entity.description,
      parent_id: entity.parentId,
      tags: entity.tags || [],
      level: entity.level,
      importance: entity.importance,
      metadata: entity.metadata,
      source: 'manual',
    })
    .select()
    .single();
  
  if (error) throw new Error(`创建实体失败: ${error.message}`);
  
  return transformEntity(data);
}

/**
 * 批量创建知识实体
 */
export async function createEntities(
  entities: Array<Omit<KnowledgeEntityBase, 'id' | 'createdAt' | 'updatedAt'>>
): Promise<KnowledgeEntity[]> {
  const supabase = getSupabaseClient();
  
  const insertData = entities.map(e => ({
    type: e.type,
    name: e.name,
    description: e.description,
    parent_id: e.parentId,
    tags: e.tags || [],
    level: e.level,
    importance: e.importance,
    metadata: e.metadata,
    source: 'manual',
  }));
  
  const { data, error } = await supabase
    .from('knowledge_entities')
    .insert(insertData)
    .select();
  
  if (error) throw new Error(`批量创建实体失败: ${error.message}`);
  
  return data.map(transformEntity);
}

/**
 * 获取知识实体
 */
export async function getEntity(id: string): Promise<KnowledgeEntity | null> {
  const supabase = getSupabaseClient();
  
  const { data, error } = await supabase
    .from('knowledge_entities')
    .select('*')
    .eq('id', id)
    .single();
  
  if (error) {
    if (error.code === 'PGRST116') return null;
    throw new Error(`获取实体失败: ${error.message}`);
  }
  
  return transformEntity(data);
}

/**
 * 查询知识实体列表
 */
export async function queryEntities(filter: EntityQueryFilter = {}): Promise<KnowledgeEntity[]> {
  const supabase = getSupabaseClient();
  
  let query = supabase.from('knowledge_entities').select('*');
  
  // 类型过滤
  if (filter.type) {
    const types = Array.isArray(filter.type) ? filter.type : [filter.type];
    query = query.in('type', types);
  }
  
  // 父实体过滤
  if (filter.parentId !== undefined) {
    if (filter.parentId === null) {
      query = query.is('parent_id', null);
    } else {
      query = query.eq('parent_id', filter.parentId);
    }
  }
  
  // 名称搜索
  if (filter.nameContains) {
    query = query.ilike('name', `%${filter.nameContains}%`);
  }
  
  // 标签过滤
  if (filter.tags && filter.tags.length > 0) {
    query = query.contains('tags', filter.tags);
  }
  
  // 难度范围
  if (filter.levelRange) {
    query = query.gte('level', filter.levelRange[0]).lte('level', filter.levelRange[1]);
  }
  
  // 重要性范围
  if (filter.importanceRange) {
    query = query.gte('importance', filter.importanceRange[0]).lte('importance', filter.importanceRange[1]);
  }
  
  // 排序
  query = query.order('created_at', { ascending: false });
  
  // 分页
  if (filter.limit) {
    query = query.limit(filter.limit);
  }
  if (filter.offset) {
    query = query.range(filter.offset, filter.offset + (filter.limit || 100) - 1);
  }
  
  const { data, error } = await query;
  
  if (error) throw new Error(`查询实体失败: ${error.message}`);
  
  return data.map(transformEntity);
}

/**
 * 更新知识实体
 */
export async function updateEntity(
  id: string,
  updates: Partial<Omit<KnowledgeEntityBase, 'id' | 'createdAt' | 'updatedAt'>>
): Promise<KnowledgeEntity> {
  const supabase = getSupabaseClient();
  
  const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
  
  if (updates.name !== undefined) updateData.name = updates.name;
  if (updates.description !== undefined) updateData.description = updates.description;
  if (updates.parentId !== undefined) updateData.parent_id = updates.parentId;
  if (updates.tags !== undefined) updateData.tags = updates.tags;
  if (updates.level !== undefined) updateData.level = updates.level;
  if (updates.importance !== undefined) updateData.importance = updates.importance;
  if (updates.metadata !== undefined) updateData.metadata = updates.metadata;
  
  const { data, error } = await supabase
    .from('knowledge_entities')
    .update(updateData)
    .eq('id', id)
    .select()
    .single();
  
  if (error) throw new Error(`更新实体失败: ${error.message}`);
  
  // 失效相关缓存
  await invalidateCacheForEntity(id);
  
  return transformEntity(data);
}

/**
 * 删除知识实体
 */
export async function deleteEntity(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  
  // 先失效缓存
  await invalidateCacheForEntity(id);
  
  const { error } = await supabase
    .from('knowledge_entities')
    .delete()
    .eq('id', id);
  
  if (error) throw new Error(`删除实体失败: ${error.message}`);
}

// ==================== 关系操作 ====================

/**
 * 创建知识关系
 */
export async function createRelation(
  sourceId: string,
  targetId: string,
  type: KnowledgeRelationType,
  options?: {
    weight?: number;
    description?: string;
    evidence?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<KnowledgeRelation> {
  const supabase = getSupabaseClient();
  
  const { data, error } = await supabase
    .from('knowledge_relations')
    .insert({
      source_id: sourceId,
      target_id: targetId,
      type,
      weight: options?.weight?.toString(),
      description: options?.description,
      evidence: options?.evidence,
      metadata: options?.metadata,
      source_type: 'manual',
    })
    .select()
    .single();
  
  if (error) throw new Error(`创建关系失败: ${error.message}`);
  
  // 失效相关缓存
  await invalidateCacheForEntity(sourceId);
  await invalidateCacheForEntity(targetId);
  
  return transformRelation(data);
}

/**
 * 批量创建知识关系
 */
export async function createRelations(
  relations: Array<{
    sourceId: string;
    targetId: string;
    type: KnowledgeRelationType;
    weight?: number;
    description?: string;
  }>
): Promise<KnowledgeRelation[]> {
  const supabase = getSupabaseClient();
  
  const insertData = relations.map(r => ({
    source_id: r.sourceId,
    target_id: r.targetId,
    type: r.type,
    weight: r.weight?.toString(),
    description: r.description,
    source_type: 'manual',
  }));
  
  const { data, error } = await supabase
    .from('knowledge_relations')
    .insert(insertData)
    .select();
  
  if (error) throw new Error(`批量创建关系失败: ${error.message}`);
  
  // 失效相关缓存
  const entityIds = new Set<string>();
  relations.forEach(r => {
    entityIds.add(r.sourceId);
    entityIds.add(r.targetId);
  });
  for (const id of entityIds) {
    await invalidateCacheForEntity(id);
  }
  
  return data.map(transformRelation);
}

/**
 * 查询知识关系
 */
export async function queryRelations(filter: RelationQueryFilter = {}): Promise<KnowledgeRelation[]> {
  const supabase = getSupabaseClient();
  
  let query = supabase.from('knowledge_relations').select('*');
  
  if (filter.sourceId) {
    query = query.eq('source_id', filter.sourceId);
  }
  if (filter.targetId) {
    query = query.eq('target_id', filter.targetId);
  }
  if (filter.type) {
    const types = Array.isArray(filter.type) ? filter.type : [filter.type];
    query = query.in('type', types);
  }
  if (filter.minWeight !== undefined) {
    query = query.gte('weight', filter.minWeight.toString());
  }
  
  // 排序
  query = query.order('created_at', { ascending: false });
  
  // 分页
  if (filter.limit) {
    query = query.limit(filter.limit);
  }
  if (filter.offset) {
    query = query.range(filter.offset, filter.offset + (filter.limit || 100) - 1);
  }
  
  const { data, error } = await query;
  
  if (error) throw new Error(`查询关系失败: ${error.message}`);
  
  return data.map(transformRelation);
}

/**
 * 删除知识关系
 */
export async function deleteRelation(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  
  // 先获取关系信息以失效缓存
  const { data: relation } = await supabase
    .from('knowledge_relations')
    .select('source_id, target_id')
    .eq('id', id)
    .single();
  
  const { error } = await supabase
    .from('knowledge_relations')
    .delete()
    .eq('id', id);
  
  if (error) throw new Error(`删除关系失败: ${error.message}`);
  
  // 失效相关缓存
  if (relation) {
    await invalidateCacheForEntity(relation.source_id);
    await invalidateCacheForEntity(relation.target_id);
  }
}

// ==================== 复杂查询 ====================

/**
 * 获取实体的完整信息（包含关系和关联）
 */
export async function getEntityWithRelations(id: string): Promise<KnowledgeEntity | null> {
  const entity = await getEntity(id);
  if (!entity) return null;
  
  const supabase = getSupabaseClient();
  
  // 获取入边关系
  const { data: incomingData } = await supabase
    .from('knowledge_relations')
    .select('*, source:knowledge_entities!source_id(*)')
    .eq('target_id', id);
  
  // 获取出边关系
  const { data: outgoingData } = await supabase
    .from('knowledge_relations')
    .select('*, target:knowledge_entities!target_id(*)')
    .eq('source_id', id);
  
  // 获取子实体
  const { data: childrenData } = await supabase
    .from('knowledge_entities')
    .select('*')
    .eq('parent_id', id);
  
  // 获取关联的教材
  const { data: textbookLinks } = await supabase
    .from('entity_textbooks')
    .select('*, textbooks(*)')
    .eq('entity_id', id);
  
  // 获取关联的章节
  const { data: chapterLinks } = await supabase
    .from('entity_chapters')
    .select('*, chapters(*)')
    .eq('entity_id', id);
  
  // 获取关联的实训场景
  const { data: scenarioLinks } = await supabase
    .from('entity_scenarios')
    .select('*, training_scenarios(*)')
    .eq('entity_id', id);
  
  return {
    ...entity,
    incomingRelations: incomingData?.map(transformRelationWithSource) || [],
    outgoingRelations: outgoingData?.map(transformRelationWithTarget) || [],
    children: childrenData?.map(transformEntity) || [],
    textbooks: textbookLinks?.map(l => ({
      entityId: l.entity_id,
      textbookId: l.textbook_id,
      relevance: l.relevance ? parseFloat(l.relevance) : undefined,
      role: l.role,
    })) || [],
    chapters: chapterLinks?.map(l => ({
      entityId: l.entity_id,
      chapterId: l.chapter_id,
      relevance: l.relevance ? parseFloat(l.relevance) : undefined,
      position: l.position,
    })) || [],
    scenarios: scenarioLinks?.map(l => ({
      entityId: l.entity_id,
      scenarioId: l.scenario_id,
      role: l.role,
      relevance: l.relevance ? parseFloat(l.relevance) : undefined,
    })) || [],
  };
}

/**
 * 获取前置知识链
 * 从目标实体出发，递归查找所有前置知识
 */
export async function getPrerequisiteChain(
  targetId: string,
  maxDepth: number = 10
): Promise<KnowledgePath[]> {
  const supabase = getSupabaseClient();
  const paths: KnowledgePath[] = [];
  const visited = new Set<string>();
  
  async function dfs(currentId: string, path: KnowledgePath, depth: number): Promise<void> {
    if (depth > maxDepth || visited.has(currentId)) return;
    visited.add(currentId);
    
    // 获取当前实体的前置知识
    const { data: relations } = await supabase
      .from('knowledge_relations')
      .select('*, source:knowledge_entities!source_id(*)')
      .eq('target_id', currentId)
      .eq('type', 'prerequisite');
    
    if (!relations || relations.length === 0) {
      // 到达终点，记录路径
      if (path.entities.length > 0) {
        paths.push(path);
      }
      return;
    }
    
    for (const rel of relations) {
      const sourceEntity = transformEntity(rel.source);
      const relation = {
        id: rel.id,
        sourceId: rel.source_id,
        targetId: rel.target_id,
        type: rel.type as KnowledgeRelationType,
        weight: rel.weight ? parseFloat(rel.weight) : undefined,
        description: rel.description,
        evidence: rel.evidence,
        metadata: rel.metadata,
        createdAt: new Date(rel.created_at),
        source: sourceEntity,
      };
      
      await dfs(
        rel.source_id,
        {
          entities: [sourceEntity, ...path.entities],
          relations: [relation, ...path.relations],
          totalDistance: path.totalDistance + (relation.weight || 1),
        },
        depth + 1
      );
    }
  }
  
  // 获取目标实体
  const targetEntity = await getEntity(targetId);
  if (!targetEntity) return [];
  
  await dfs(targetId, { entities: [targetEntity], relations: [], totalDistance: 0 }, 0);
  
  // 按路径长度排序
  return paths.sort((a, b) => a.totalDistance - b.totalDistance);
}

/**
 * 获取知识子图
 * 以某个实体为中心，获取指定深度的子图
 */
export async function getSubgraph(
  centerId: string,
  depth: number = 2,
  options?: {
    relationTypes?: KnowledgeRelationType[];
    entityTypes?: KnowledgeEntityType[];
  }
): Promise<KnowledgeSubgraph> {
  const supabase = getSupabaseClient();
  const entityMap = new Map<string, KnowledgeEntity>();
  const relations: KnowledgeRelation[] = [];
  const visited = new Set<string>();
  
  async function bfs(startId: string, currentDepth: number): Promise<void> {
    if (currentDepth > depth) return;
    
    const toVisit: string[] = [];
    
    // 获取与当前实体相关的所有关系
    let query = supabase
      .from('knowledge_relations')
      .select(`
        *,
        source:knowledge_entities!source_id(*),
        target:knowledge_entities!target_id(*)
      `)
      .or(`source_id.eq.${startId},target_id.eq.${startId}`);
    
    if (options?.relationTypes) {
      query = query.in('type', options.relationTypes);
    }
    
    const { data: relData } = await query;
    
    if (!relData) return;
    
    for (const rel of relData) {
      const sourceEntity = transformEntity(rel.source);
      const targetEntity = transformEntity(rel.target);
      
      // 实体类型过滤
      if (options?.entityTypes) {
        if (!options.entityTypes.includes(sourceEntity.type)) continue;
        if (!options.entityTypes.includes(targetEntity.type)) continue;
      }
      
      // 添加实体
      if (!entityMap.has(sourceEntity.id)) {
        entityMap.set(sourceEntity.id, sourceEntity);
      }
      if (!entityMap.has(targetEntity.id)) {
        entityMap.set(targetEntity.id, targetEntity);
      }
      
      // 添加关系
      const relation: KnowledgeRelation = {
        id: rel.id,
        sourceId: rel.source_id,
        targetId: rel.target_id,
        type: rel.type as KnowledgeRelationType,
        weight: rel.weight ? parseFloat(rel.weight) : undefined,
        description: rel.description,
        evidence: rel.evidence,
        metadata: rel.metadata,
        createdAt: new Date(rel.created_at),
        source: sourceEntity,
        target: targetEntity,
      };
      
      const relationKey = `${rel.source_id}-${rel.type}-${rel.target_id}`;
      if (!relations.some(r => `${r.sourceId}-${r.type}-${r.targetId}` === relationKey)) {
        relations.push(relation);
      }
      
      // 收集下一层要访问的实体
      if (rel.source_id !== startId && !visited.has(rel.source_id)) {
        toVisit.push(rel.source_id);
      }
      if (rel.target_id !== startId && !visited.has(rel.target_id)) {
        toVisit.push(rel.target_id);
      }
    }
    
    // 继续下一层
    for (const nextId of toVisit) {
      visited.add(nextId);
      await bfs(nextId, currentDepth + 1);
    }
  }
  
  // 获取中心实体
  const centerEntity = await getEntity(centerId);
  if (!centerEntity) {
    return { entities: [], relations: [] };
  }
  
  entityMap.set(centerId, centerEntity);
  visited.add(centerId);
  await bfs(centerId, 1);
  
  return {
    entities: Array.from(entityMap.values()),
    relations,
    centerEntityId: centerId,
    depth,
  };
}

/**
 * 获取 NPC 对话上下文
 * 根据场景和角色，获取相关的知识背景
 */
export async function getNPCDialogueContext(
  scenarioId: string,
  roleId?: string
): Promise<NPCDialogueContext> {
  const supabase = getSupabaseClient();
  
  // 获取场景关联的知识实体
  const { data: scenarioEntities } = await supabase
    .from('entity_scenarios')
    .select('entity_id, role, relevance')
    .eq('scenario_id', scenarioId);
  
  if (!scenarioEntities || scenarioEntities.length === 0) {
    return {
      relevantEntities: [],
      prerequisiteChain: [],
      relatedSkills: [],
      availableTools: [],
      potentialProblems: [],
      recommendedResources: [],
    };
  }
  
  const entityIds = scenarioEntities.map(e => e.entity_id);
  
  // 批量获取实体详情
  const { data: entitiesData } = await supabase
    .from('knowledge_entities')
    .select('*')
    .in('id', entityIds);
  
  const entities = entitiesData?.map(transformEntity) || [];
  
  // 分类实体
  const relevantEntities = entities.filter(e => 
    ['knowledge', 'concept', 'principle'].includes(e.type)
  );
  const relatedSkills = entities.filter(e => e.type === 'skill');
  const availableTools = entities.filter(e => e.type === 'tool');
  const potentialProblems = entities.filter(e => e.type === 'problem');
  const recommendedResources = entities.filter(e => e.type === 'resource');
  
  // 获取前置知识链
  const prerequisiteChain: KnowledgeEntity[] = [];
  for (const entity of relevantEntities.slice(0, 3)) { // 限制数量
    const paths = await getPrerequisiteChain(entity.id, 3);
    for (const path of paths) {
      for (const e of path.entities) {
        if (!prerequisiteChain.some(p => p.id === e.id)) {
          prerequisiteChain.push(e);
        }
      }
    }
  }
  
  // 如果有角色配置，根据角色专长过滤
  if (roleId) {
    const { data: config } = await supabase
      .from('npc_knowledge_configs')
      .select('*')
      .eq('role_id', roleId)
      .eq('scenario_id', scenarioId)
      .single();
    
    if (config) {
      // 根据 NPC 的专长领域重新排序
      const expertiseSet = new Set(config.expertise_areas || []);
      relevantEntities.sort((a, b) => {
        const aIsExpert = expertiseSet.has(a.id) ? 1 : 0;
        const bIsExpert = expertiseSet.has(b.id) ? 1 : 0;
        return bIsExpert - aIsExpert;
      });
    }
  }
  
  return {
    relevantEntities,
    prerequisiteChain,
    relatedSkills,
    availableTools,
    potentialProblems,
    recommendedResources,
  };
}

/**
 * 获取工具生成上下文
 * 根据场景和任务，生成工具所需的上下文
 */
export async function getToolGenerationContext(scenarioId: string): Promise<ToolGenerationContext> {
  const supabase = getSupabaseClient();
  
  // 获取场景关联的知识实体
  const { data: scenarioEntities } = await supabase
    .from('entity_scenarios')
    .select('entity_id, role')
    .eq('scenario_id', scenarioId);
  
  if (!scenarioEntities || scenarioEntities.length === 0) {
    return {
      scenarioEntities: [],
      requiredSkills: [],
      availableMethods: [],
      relatedTools: [],
      applicationScenarios: [],
    };
  }
  
  const entityIds = scenarioEntities.map(e => e.entity_id);
  
  // 批量获取实体
  const { data: entitiesData } = await supabase
    .from('knowledge_entities')
    .select('*')
    .in('id', entityIds);
  
  const entities = entitiesData?.map(transformEntity) || [];
  
  // 分类
  const requiredSkills = entities.filter(e => e.type === 'skill');
  const availableMethods = entities.filter(e => e.type === 'method');
  const relatedTools = entities.filter(e => e.type === 'tool');
  const applicationScenarios = entities.filter(e => e.type === 'application');
  
  return {
    scenarioEntities: entities,
    requiredSkills,
    availableMethods,
    relatedTools,
    applicationScenarios,
  };
}

// ==================== 可视化 ====================

/**
 * 获取图谱可视化数据
 */
export async function getGraphVisualizationData(
  centerId?: string,
  depth: number = 2
): Promise<GraphVisualizationData> {
  let entities: KnowledgeEntity[];
  let relations: KnowledgeRelation[];
  
  if (centerId) {
    const subgraph = await getSubgraph(centerId, depth);
    entities = subgraph.entities;
    relations = subgraph.relations;
  } else {
    // 获取全图（限制数量）
    const supabase = getSupabaseClient();
    
    const { data: entitiesData } = await supabase
      .from('knowledge_entities')
      .select('*')
      .limit(100);
    
    const { data: relationsData } = await supabase
      .from('knowledge_relations')
      .select('*')
      .limit(200);
    
    entities = entitiesData?.map(transformEntity) || [];
    relations = relationsData?.map(transformRelation) || [];
  }
  
  // 转换为可视化格式
  const nodes = entities.map(e => ({
    id: e.id,
    label: e.name,
    type: e.type,
    level: e.level,
    importance: e.importance,
    parentId: e.parentId,
  }));
  
  const edges = relations.map(r => ({
    id: r.id,
    source: r.sourceId,
    target: r.targetId,
    type: r.type,
    label: r.description,
    weight: r.weight,
  }));
  
  return { nodes, edges };
}

// ==================== 导入导出 ====================

/**
 * 导出知识图谱
 */
export async function exportKnowledgeGraph(
  entityIds?: string[]
): Promise<KnowledgeGraphExport> {
  const supabase = getSupabaseClient();
  
  // 获取实体
  let entityQuery = supabase.from('knowledge_entities').select('*');
  if (entityIds) {
    entityQuery = entityQuery.in('id', entityIds);
  }
  const { data: entitiesData } = await entityQuery;
  
  const entities = entitiesData?.map(transformEntity) || [];
  const allEntityIds = entities.map(e => e.id);
  
  // 获取关系
  const { data: relationsData } = await supabase
    .from('knowledge_relations')
    .select('*')
    .or(`source_id.in.(${allEntityIds.join(',')}),target_id.in.(${allEntityIds.join(',')})`);
  
  const relations = relationsData?.map(transformRelation) || [];
  
  // 获取关联信息
  const { data: textbookLinks } = await supabase
    .from('entity_textbooks')
    .select('*')
    .in('entity_id', allEntityIds);
  
  const { data: chapterLinks } = await supabase
    .from('entity_chapters')
    .select('*')
    .in('entity_id', allEntityIds);
  
  const { data: scenarioLinks } = await supabase
    .from('entity_scenarios')
    .select('*')
    .in('entity_id', allEntityIds);
  
  return {
    version: '1.0',
    exportedAt: new Date(),
    entities: entities.map(e => ({
      id: e.id,
      type: e.type,
      name: e.name,
      description: e.description,
      parentId: e.parentId,
      tags: e.tags,
      level: e.level,
      importance: e.importance,
      metadata: e.metadata,
      createdAt: e.createdAt,
      updatedAt: e.updatedAt,
    })),
    relations: relations.map(r => ({
      id: r.id,
      sourceId: r.sourceId,
      targetId: r.targetId,
      type: r.type,
      weight: r.weight,
      description: r.description,
      evidence: r.evidence,
      metadata: r.metadata,
      createdAt: r.createdAt,
    })),
    textbookLinks: textbookLinks?.map(l => ({
      entityId: l.entity_id,
      textbookId: l.textbook_id,
      relevance: l.relevance ? parseFloat(l.relevance) : undefined,
      role: l.role,
    })),
    chapterLinks: chapterLinks?.map(l => ({
      entityId: l.entity_id,
      chapterId: l.chapter_id,
      relevance: l.relevance ? parseFloat(l.relevance) : undefined,
      position: l.position,
    })),
    scenarioLinks: scenarioLinks?.map(l => ({
      entityId: l.entity_id,
      scenarioId: l.scenario_id,
      role: l.role,
      relevance: l.relevance ? parseFloat(l.relevance) : undefined,
    })),
  };
}

/**
 * 导入知识图谱
 */
export async function importKnowledgeGraph(
  data: KnowledgeGraphExport
): Promise<KnowledgeGraphImportResult> {
  const result: KnowledgeGraphImportResult = {
    success: true,
    importedEntities: 0,
    importedRelations: 0,
    errors: [],
  };
  
  const supabase = getSupabaseClient();
  
  // 导入实体
  for (let i = 0; i < data.entities.length; i++) {
    const entity = data.entities[i];
    try {
      await supabase
        .from('knowledge_entities')
        .upsert({
          id: entity.id,
          type: entity.type,
          name: entity.name,
          description: entity.description,
          parent_id: entity.parentId,
          tags: entity.tags || [],
          level: entity.level,
          importance: entity.importance,
          metadata: entity.metadata,
          source: 'imported',
        });
      result.importedEntities++;
    } catch (error) {
      result.errors.push({
        row: i,
        message: `导入实体失败: ${entity.name} - ${error instanceof Error ? error.message : '未知错误'}`,
      });
    }
  }
  
  // 导入关系
  for (let i = 0; i < data.relations.length; i++) {
    const relation = data.relations[i];
    try {
      await supabase
        .from('knowledge_relations')
        .upsert({
          id: relation.id,
          source_id: relation.sourceId,
          target_id: relation.targetId,
          type: relation.type,
          weight: relation.weight?.toString(),
          description: relation.description,
          evidence: relation.evidence,
          metadata: relation.metadata,
          source_type: 'imported',
        });
      result.importedRelations++;
    } catch (error) {
      result.errors.push({
        row: i,
        message: `导入关系失败: ${relation.sourceId} -> ${relation.targetId} - ${error instanceof Error ? error.message : '未知错误'}`,
      });
    }
  }
  
  // 导入关联信息
  if (data.textbookLinks) {
    for (const link of data.textbookLinks) {
      try {
        await supabase.from('entity_textbooks').upsert({
          entity_id: link.entityId,
          textbook_id: link.textbookId,
          relevance: link.relevance?.toString(),
          role: link.role,
        });
      } catch (error) {
        result.errors.push({
          row: 0,
          message: `导入教材关联失败: ${link.entityId} - ${error instanceof Error ? error.message : '未知错误'}`,
        });
      }
    }
  }
  
  if (data.chapterLinks) {
    for (const link of data.chapterLinks) {
      try {
        await supabase.from('entity_chapters').upsert({
          entity_id: link.entityId,
          chapter_id: link.chapterId,
          relevance: link.relevance?.toString(),
          position: link.position,
        });
      } catch (error) {
        result.errors.push({
          row: 0,
          message: `导入章节关联失败: ${link.entityId} - ${error instanceof Error ? error.message : '未知错误'}`,
        });
      }
    }
  }
  
  if (data.scenarioLinks) {
    for (const link of data.scenarioLinks) {
      try {
        await supabase.from('entity_scenarios').upsert({
          entity_id: link.entityId,
          scenario_id: link.scenarioId,
          role: link.role,
          relevance: link.relevance?.toString(),
        });
      } catch (error) {
        result.errors.push({
          row: 0,
          message: `导入场景关联失败: ${link.entityId} - ${error instanceof Error ? error.message : '未知错误'}`,
        });
      }
    }
  }
  
  result.success = result.errors.length === 0;
  return result;
}

// ==================== 缓存管理 ====================

/**
 * 失效与实体相关的缓存
 */
async function invalidateCacheForEntity(entityId: string): Promise<void> {
  const supabase = getSupabaseClient();
  
  await supabase
    .from('knowledge_graph_cache')
    .delete()
    .contains('related_entity_ids', [entityId]);
}

/**
 * 获取缓存
 */
async function getCache<T>(key: string): Promise<T | null> {
  const supabase = getSupabaseClient();
  
  const { data } = await supabase
    .from('knowledge_graph_cache')
    .select('cache_data, expires_at')
    .eq('cache_key', key)
    .single();
  
  if (!data) return null;
  
  // 检查是否过期
  if (data.expires_at && new Date(data.expires_at) < new Date()) {
    await supabase.from('knowledge_graph_cache').delete().eq('cache_key', key);
    return null;
  }
  
  return data.cache_data as T;
}

/**
 * 设置缓存
 */
async function setCache(
  key: string,
  type: string,
  data: unknown,
  relatedEntityIds: string[],
  ttlMinutes: number = 60
): Promise<void> {
  const supabase = getSupabaseClient();
  
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);
  
  await supabase
    .from('knowledge_graph_cache')
    .upsert({
      cache_key: key,
      cache_type: type,
      cache_data: data,
      related_entity_ids: relatedEntityIds,
      expires_at: expiresAt.toISOString(),
    });
}

// ==================== 工具函数 ====================

/**
 * 转换数据库实体为前端格式
 */
function transformEntity(data: Record<string, unknown>): KnowledgeEntity {
  return {
    id: data.id as string,
    type: data.type as KnowledgeEntityType,
    name: data.name as string,
    description: data.description as string | undefined,
    parentId: data.parent_id as string | undefined,
    tags: data.tags as string[] | undefined,
    level: data.level as number | undefined,
    importance: data.importance as number | undefined,
    metadata: data.metadata as Record<string, unknown> | undefined,
    createdAt: new Date(data.created_at as string),
    updatedAt: new Date(data.updated_at as string),
  };
}

/**
 * 转换数据库关系为前端格式
 */
function transformRelation(data: Record<string, unknown>): KnowledgeRelation {
  return {
    id: data.id as string,
    sourceId: data.source_id as string,
    targetId: data.target_id as string,
    type: data.type as KnowledgeRelationType,
    weight: data.weight ? parseFloat(data.weight as string) : undefined,
    description: data.description as string | undefined,
    evidence: data.evidence as string | undefined,
    metadata: data.metadata as Record<string, unknown> | undefined,
    createdAt: new Date(data.created_at as string),
  };
}

/**
 * 转换关系（包含源实体）
 */
function transformRelationWithSource(data: Record<string, unknown>): KnowledgeRelation {
  const relation = transformRelation(data);
  if (data.source) {
    relation.source = transformEntity(data.source as Record<string, unknown>);
  }
  return relation;
}

/**
 * 转换关系（包含目标实体）
 */
function transformRelationWithTarget(data: Record<string, unknown>): KnowledgeRelation {
  const relation = transformRelation(data);
  if (data.target) {
    relation.target = transformEntity(data.target as Record<string, unknown>);
  }
  return relation;
}

// ==================== NPC 知识配置 ====================

/**
 * 创建或更新 NPC 知识配置
 */
export async function upsertNPCKnowledgeConfig(
  config: Omit<NPCKnowledgeConfig, 'id'> & { scenarioId?: string }
): Promise<void> {
  const supabase = getSupabaseClient();
  
  await supabase
    .from('npc_knowledge_configs')
    .upsert({
      role_id: config.roleId,
      scenario_id: config.scenarioId,
      expertise_areas: config.expertiseAreas,
      discussable_topics: config.discussableTopics,
      usable_tools: config.usableTools,
      answerable_questions: config.answerableQuestions,
    });
}

/**
 * 获取 NPC 知识配置
 */
export async function getNPCKnowledgeConfig(
  roleId: string,
  scenarioId?: string
): Promise<NPCKnowledgeConfig | null> {
  const supabase = getSupabaseClient();
  
  let query = supabase
    .from('npc_knowledge_configs')
    .select('*')
    .eq('role_id', roleId);
  
  if (scenarioId) {
    query = query.eq('scenario_id', scenarioId);
  }
  
  const { data, error } = await query.single();
  
  if (error) {
    if (error.code === 'PGRST116') return null;
    throw new Error(`获取NPC知识配置失败: ${error.message}`);
  }
  
  return {
    id: data.id,
    roleId: data.role_id,
    expertiseAreas: data.expertise_areas || [],
    discussableTopics: data.discussable_topics || [],
    usableTools: data.usable_tools || [],
    answerableQuestions: data.answerable_questions || [],
  };
}

// ==================== 角色关系操作 ====================

/**
 * 创建角色关系
 */
export async function createCharacterRelation(
  sourceCharacterId: string,
  targetCharacterId: string,
  type: string,
  options?: {
    description?: string;
    scenarioId?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<CharacterRelation> {
  const supabase = getSupabaseClient();
  
  const { data, error } = await supabase
    .from('character_relations')
    .insert({
      source_character_id: sourceCharacterId,
      target_character_id: targetCharacterId,
      type,
      description: options?.description,
      scenario_id: options?.scenarioId,
      metadata: options?.metadata,
    })
    .select()
    .single();
  
  if (error) throw new Error(`创建角色关系失败: ${error.message}`);
  
  return {
    id: data.id,
    sourceCharacterId: data.source_character_id,
    targetCharacterId: data.target_character_id,
    type: data.type,
    description: data.description,
    scenarioId: data.scenario_id,
    metadata: data.metadata,
    createdAt: new Date(data.created_at),
  };
}

/**
 * 查询角色关系
 */
export async function queryCharacterRelations(filter: {
  characterId?: string;
  scenarioId?: string;
  type?: string;
}): Promise<CharacterRelation[]> {
  const supabase = getSupabaseClient();
  
  let query = supabase.from('character_relations').select('*');
  
  if (filter.characterId) {
    query = query.or(`source_character_id.eq.${filter.characterId},target_character_id.eq.${filter.characterId}`);
  }
  if (filter.scenarioId) {
    query = query.eq('scenario_id', filter.scenarioId);
  }
  if (filter.type) {
    query = query.eq('type', filter.type);
  }
  
  const { data, error } = await query;
  
  if (error) throw new Error(`查询角色关系失败: ${error.message}`);
  
  return data.map(d => ({
    id: d.id,
    sourceCharacterId: d.source_character_id,
    targetCharacterId: d.target_character_id,
    type: d.type,
    description: d.description,
    scenarioId: d.scenario_id,
    metadata: d.metadata,
    createdAt: new Date(d.created_at),
  }));
}

/**
 * 获取角色的关系网络
 * 返回与指定角色相关的所有角色及其关系
 */
export async function getCharacterRelationNetwork(
  characterId: string,
  scenarioId?: string
): Promise<{
  characterId: string;
  relations: CharacterRelation[];
  relatedCharacters: Array<{ id: string; relationType: string; direction: 'outgoing' | 'incoming' }>;
}> {
  const supabase = getSupabaseClient();
  
  let query = supabase
    .from('character_relations')
    .select('*')
    .or(`source_character_id.eq.${characterId},target_character_id.eq.${characterId}`);
  
  if (scenarioId) {
    query = query.eq('scenario_id', scenarioId);
  }
  
  const { data, error } = await query;
  
  if (error) throw new Error(`获取角色关系网络失败: ${error.message}`);
  
  const relations: CharacterRelation[] = data.map(d => ({
    id: d.id,
    sourceCharacterId: d.source_character_id,
    targetCharacterId: d.target_character_id,
    type: d.type,
    description: d.description,
    scenarioId: d.scenario_id,
    metadata: d.metadata,
    createdAt: new Date(d.created_at),
  }));
  
  const relatedCharacters = relations.map(r => {
    if (r.sourceCharacterId === characterId) {
      return {
        id: r.targetCharacterId,
        relationType: r.type,
        direction: 'outgoing' as const,
      };
    } else {
      return {
        id: r.sourceCharacterId,
        relationType: r.type,
        direction: 'incoming' as const,
      };
    }
  });
  
  return {
    characterId,
    relations,
    relatedCharacters,
  };
}

// ==================== 导出 ====================

export const KnowledgeGraphService = {
  // 实体操作
  createEntity,
  createEntities,
  getEntity,
  queryEntities,
  updateEntity,
  deleteEntity,
  
  // 关系操作
  createRelation,
  createRelations,
  queryRelations,
  deleteRelation,
  
  // 复杂查询
  getEntityWithRelations,
  getPrerequisiteChain,
  getSubgraph,
  getNPCDialogueContext,
  getToolGenerationContext,
  
  // 可视化
  getGraphVisualizationData,
  
  // 导入导出
  exportKnowledgeGraph,
  importKnowledgeGraph,
  
  // NPC 配置
  upsertNPCKnowledgeConfig,
  getNPCKnowledgeConfig,
  
  // 角色关系
  createCharacterRelation,
  queryCharacterRelations,
  getCharacterRelationNetwork,
  
  // 缓存
  getCache,
  setCache,
  invalidateCacheForEntity,
};

export default KnowledgeGraphService;
