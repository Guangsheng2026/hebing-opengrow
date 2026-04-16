/**
 * 知识图谱自动生成服务
 * 
 * 从文档内容中自动提取知识实体和关系，构建知识图谱
 */

import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';
import { createEntity, createRelation } from '@/lib/knowledge-graph/knowledge-graph-service';
import type { KnowledgeEntityType, KnowledgeRelationType } from '@/lib/knowledge-graph/types';
import { getQuickModelId } from '@/lib/server/model-config-service';

/**
 * 知识图谱生成请求
 */
export interface KnowledgeGraphGenerateRequest {
  bookId: string;
  userId: string;
  textContent: string;
  bookTitle: string;
  customHeaders?: Record<string, string>;
}

/**
 * LLM 提取的知识实体
 */
interface ExtractedEntity {
  name: string;
  type: 'concept' | 'method' | 'principle' | 'fact' | 'person' | 'event' | 'term';
  description: string;
  importance: number; // 1-10
  relatedEntities: string[]; // 相关实体名称
}

/**
 * LLM 提取的知识关系
 */
interface ExtractedRelation {
  source: string;
  target: string;
  relationType: 'prerequisite' | 'contains' | 'applies' | 'related' | 'example_of' | 'contradicts';
  description?: string;
}

/**
 * LLM 提取结果
 */
interface ExtractionResult {
  entities: ExtractedEntity[];
  relations: ExtractedRelation[];
}

/**
 * 知识图谱生成器
 */
export class KnowledgeGraphGenerator {
  private llmClient: LLMClient;
  private customHeaders?: Record<string, string>;

  constructor(customHeaders?: Record<string, string>) {
    const config = new Config();
    this.llmClient = new LLMClient(config, customHeaders);
    this.customHeaders = customHeaders;
  }

  /**
   * 从文档内容生成知识图谱
   */
  async generate(request: KnowledgeGraphGenerateRequest): Promise<{
    success: boolean;
    entitiesCount: number;
    relationsCount: number;
    error?: string;
  }> {
    const { bookId, userId, textContent, bookTitle } = request;

    try {
      console.log(`[KnowledgeGraph] 开始为书籍 ${bookId} 生成知识图谱`);

      // 1. 分块处理长文本
      const chunks = this.splitText(textContent, 8000);
      const allEntities: ExtractedEntity[] = [];
      const allRelations: ExtractedRelation[] = [];

      // 2. 对每个块提取知识
      for (let i = 0; i < chunks.length; i++) {
        console.log(`[KnowledgeGraph] 处理第 ${i + 1}/${chunks.length} 个文本块`);
        
        const extraction = await this.extractKnowledge(chunks[i], bookTitle);
        allEntities.push(...extraction.entities);
        allRelations.push(...extraction.relations);
      }

      // 3. 去重和合并
      const { uniqueEntities, uniqueRelations } = this.deduplicate(allEntities, allRelations);

      console.log(`[KnowledgeGraph] 提取完成: ${uniqueEntities.length} 个实体, ${uniqueRelations.length} 个关系`);

      // 4. 保存到数据库
      await this.saveToDatabase(bookId, userId, uniqueEntities, uniqueRelations);

      return {
        success: true,
        entitiesCount: uniqueEntities.length,
        relationsCount: uniqueRelations.length,
      };
    } catch (error) {
      console.error('[KnowledgeGraph] 生成失败:', error);
      return {
        success: false,
        entitiesCount: 0,
        relationsCount: 0,
        error: error instanceof Error ? error.message : '生成失败',
      };
    }
  }

  /**
   * 使用 LLM 从文本中提取知识
   */
  private async extractKnowledge(text: string, bookTitle: string): Promise<ExtractionResult> {
    const prompt = `你是一个知识图谱构建专家。请从以下文本中提取知识实体和它们之间的关系。

## 输出格式（JSON）

\`\`\`json
{
  "entities": [
    {
      "name": "实体名称",
      "type": "concept|method|principle|fact|person|event|term",
      "description": "实体描述（50字以内）",
      "importance": 1-10,
      "relatedEntities": ["相关实体1", "相关实体2"]
    }
  ],
  "relations": [
    {
      "source": "源实体名称",
      "target": "目标实体名称",
      "relationType": "prerequisite|contains|applies|related|example_of|contradicts",
      "description": "关系描述（可选）"
    }
  ]
}
\`\`\`

## 实体类型说明
- concept: 概念、理论、思想
- method: 方法、技术、流程
- principle: 原理、规则、定律
- fact: 事实、数据、事件
- person: 人物
- event: 历史事件
- term: 术语、专有名词

## 关系类型说明
- prerequisite: 前置关系（A是B的前置知识）
- contains: 包含关系（A包含B）
- applies: 应用关系（A应用于B）
- related: 相关关系
- example_of: 示例关系（A是B的示例）
- contradicts: 矛盾关系（A与B矛盾）

## 文本来源
书名：《${bookTitle}》

## 待提取文本

${text}

---
请提取核心知识点，避免过于琐碎的细节。每个实体要给出清晰的描述。`;

    try {
      const response = await this.llmClient.invoke([
        { role: 'user', content: prompt }
      ], {
        model: await getQuickModelId('llm'),
        temperature: 0.3,
      });

      // 解析 JSON
      const jsonMatch = response.content.match(/```json\s*([\s\S]*?)\s*```/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[1]);
      }

      // 尝试直接解析
      try {
        return JSON.parse(response.content);
      } catch {
        return { entities: [], relations: [] };
      }
    } catch (error) {
      console.error('[KnowledgeGraph] LLM 提取失败:', error);
      return { entities: [], relations: [] };
    }
  }

  /**
   * 分割长文本
   */
  private splitText(text: string, maxLength: number): string[] {
    if (text.length <= maxLength) {
      return [text];
    }

    const chunks: string[] = [];
    let start = 0;

    while (start < text.length) {
      let end = start + maxLength;
      
      // 尝试在句子边界分割
      if (end < text.length) {
        const lastPeriod = text.lastIndexOf('。', end);
        const lastQuestion = text.lastIndexOf('？', end);
        const lastExclaim = text.lastIndexOf('！', end);
        const boundary = Math.max(lastPeriod, lastQuestion, lastExclaim);
        
        if (boundary > start + maxLength / 2) {
          end = boundary + 1;
        }
      }

      chunks.push(text.slice(start, end));
      start = end;
    }

    return chunks;
  }

  /**
   * 去重
   */
  private deduplicate(
    entities: ExtractedEntity[],
    relations: ExtractedRelation[]
  ): {
    uniqueEntities: ExtractedEntity[];
    uniqueRelations: ExtractedRelation[];
  } {
    // 实体去重（按名称）
    const entityMap = new Map<string, ExtractedEntity>();
    for (const entity of entities) {
      const key = entity.name.toLowerCase();
      if (!entityMap.has(key) || entityMap.get(key)!.importance < entity.importance) {
        entityMap.set(key, entity);
      }
    }

    // 关系去重
    const relationSet = new Set<string>();
    const uniqueRelations: ExtractedRelation[] = [];
    for (const relation of relations) {
      const key = `${relation.source.toLowerCase()}-${relation.relationType}-${relation.target.toLowerCase()}`;
      if (!relationSet.has(key)) {
        relationSet.add(key);
        uniqueRelations.push(relation);
      }
    }

    return {
      uniqueEntities: Array.from(entityMap.values()),
      uniqueRelations,
    };
  }

  /**
   * 保存到数据库
   */
  private async saveToDatabase(
    bookId: string,
    userId: string,
    entities: ExtractedEntity[],
    relations: ExtractedRelation[]
  ): Promise<void> {
    const supabase = getSupabaseClient();

    // 类型映射（将提取的类型映射到系统支持的类型）
    const typeMap: Record<string, KnowledgeEntityType> = {
      concept: 'concept',
      method: 'method',
      principle: 'principle',
      fact: 'knowledge', // fact 归类为 knowledge
      person: 'resource', // person 归类为 resource
      event: 'application', // event 归类为 application
      term: 'concept', // term 归类为 concept
    };

    const relationTypeMap: Record<string, KnowledgeRelationType> = {
      prerequisite: 'prerequisite',
      contains: 'contains',
      applies: 'applies',
      related: 'related',
      example_of: 'references', // example_of 映射为 references
      contradicts: 'contradicts',
    };

    // 创建实体
    const entityNameToId = new Map<string, string>();
    for (const entity of entities) {
      try {
        const created = await createEntity({
          type: typeMap[entity.type] || 'concept',
          name: entity.name,
          description: entity.description,
          importance: entity.importance,
          tags: [],
          metadata: {
            source: 'bookshelf',
            bookId,
          },
        });
        entityNameToId.set(entity.name.toLowerCase(), created.id);
      } catch (error) {
        console.warn(`[KnowledgeGraph] 创建实体失败: ${entity.name}`, error);
      }
    }

    // 创建关系
    for (const relation of relations) {
      const sourceId = entityNameToId.get(relation.source.toLowerCase());
      const targetId = entityNameToId.get(relation.target.toLowerCase());

      if (sourceId && targetId) {
        try {
          await createRelation(
            sourceId,
            targetId,
            relationTypeMap[relation.relationType] || 'related',
            { description: relation.description }
          );
        } catch (error) {
          console.warn(`[KnowledgeGraph] 创建关系失败: ${relation.source} -> ${relation.target}`, error);
        }
      }
    }

    // 更新书籍记录，标记知识图谱已生成
    await supabase
      .from('user_bookshelf')
      .update({
        metadata: { knowledgeGraphGenerated: true },
        updated_at: new Date().toISOString(),
      })
      .eq('id', bookId);
  }
}

/**
 * 创建知识图谱生成器
 */
export function createKnowledgeGraphGenerator(customHeaders?: Record<string, string>): KnowledgeGraphGenerator {
  return new KnowledgeGraphGenerator(customHeaders);
}
