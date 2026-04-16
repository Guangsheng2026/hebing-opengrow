/**
 * 场景服务
 * 
 * 从数据库获取场景数据
 */

import { getSupabaseClient } from '@/storage/database';
import type { TrainingScenario } from './types';

/**
 * 根据ID获取场景
 */
export async function getScenarioById(scenarioId: string): Promise<TrainingScenario | null> {
  try {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('training_scenarios')
      .select('*')
      .eq('id', scenarioId)
      .single();
    
    if (error || !data) {
      return null;
    }
    
    // 解析配置
    const config = data.config || {};
    
    // 构建场景对象
    const scenario: TrainingScenario = {
      id: data.id,
      title: data.title,
      description: data.description || '',
      background: config.background || {},
      characters: config.characters || [],
      tasks: config.tasks || [],
      currentTaskIndex: config.currentTaskIndex || 0,
      dialogues: [],
      status: data.status || 'ready',
      activeCharacterIds: config.activeCharacterIds || config.characters?.map((c: any) => c.id) || [],
      tools: config.tools || [],
      props: config.props || [],
      knowledgeGraph: config.knowledgeGraph,
      createdAt: data.created_at || new Date().toISOString(),
      updatedAt: data.updated_at,
    };
    
    return scenario;
  } catch (error) {
    console.error('[getScenarioById] 获取场景失败:', error);
    return null;
  }
}
