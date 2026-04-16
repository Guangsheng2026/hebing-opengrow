/**
 * 知识图谱引擎 - 数据库表结构
 * 
 * 使用 Drizzle ORM 定义 PostgreSQL 表结构
 */

import { sql } from "drizzle-orm";
import {
  pgTable,
  varchar,
  timestamp,
  integer,
  jsonb,
  text,
  index,
  serial,
  numeric,
} from "drizzle-orm/pg-core";
import { users } from "@/storage/database/shared/schema";
import { textbooks } from "@/storage/database/shared/schema";
import { chapters } from "@/storage/database/shared/schema";
import { trainingScenarios } from "@/storage/database/shared/schema";

// ==================== 知识实体表 ====================

/**
 * 知识实体表
 * 存储所有知识实体（专业、课程、知识点、技能点等）
 */
export const knowledgeEntities = pgTable(
  "knowledge_entities",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    // 实体类型
    type: varchar("type", { length: 20 }).notNull(), // 'major' | 'course' | 'knowledge' | 'skill' | ...
    // 实体名称
    name: varchar("name", { length: 200 }).notNull(),
    // 实体描述
    description: text("description"),
    // 父实体ID（支持层次结构）
    parent_id: varchar("parent_id", { length: 36 }),
    // 标签
    tags: jsonb("tags").$type<string[]>().default([]),
    // 难度级别 (1-5)
    level: integer("level"),
    // 重要性 (1-5)
    importance: integer("importance"),
    // 扩展属性
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    // 来源（手动创建/自动导入/AI生成）
    source: varchar("source", { length: 20 }).default("manual"), // 'manual' | 'imported' | 'ai_generated'
    // 创建者
    created_by: varchar("created_by", { length: 36 }).references(() => users.id),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("knowledge_entities_type_idx").on(table.type),
    index("knowledge_entities_parent_id_idx").on(table.parent_id),
    index("knowledge_entities_name_idx").on(table.name),
    index("knowledge_entities_source_idx").on(table.source),
  ]
);

// ==================== 知识关系表 ====================

/**
 * 知识关系表
 * 存储实体之间的关系
 */
export const knowledgeRelations = pgTable(
  "knowledge_relations",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    // 源实体
    source_id: varchar("source_id", { length: 36 }).notNull().references(() => knowledgeEntities.id, { onDelete: "cascade" }),
    // 目标实体
    target_id: varchar("target_id", { length: 36 }).notNull().references(() => knowledgeEntities.id, { onDelete: "cascade" }),
    // 关系类型
    type: varchar("type", { length: 20 }).notNull(), // 'prerequisite' | 'contains' | 'related' | ...
    // 关系权重 (0-1)
    weight: numeric("weight", { precision: 3, scale: 2 }),
    // 关系描述
    description: text("description"),
    // 关系依据/来源
    evidence: text("evidence"),
    // 扩展属性
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    // 来源
    source_type: varchar("source_type", { length: 20 }).default("manual"), // 'manual' | 'inferred' | 'imported'
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("knowledge_relations_source_id_idx").on(table.source_id),
    index("knowledge_relations_target_id_idx").on(table.target_id),
    index("knowledge_relations_type_idx").on(table.type),
    // 唯一约束：同一对实体之间的同类型关系只能有一条
    // 注意：在应用层实现，因为可能有多个不同来源的关系
  ]
);

// ==================== 实体关联表 ====================

/**
 * 实体-教材关联表
 * 建立知识实体与教材之间的关联
 */
export const entityTextbooks = pgTable(
  "entity_textbooks",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    entity_id: varchar("entity_id", { length: 36 }).notNull().references(() => knowledgeEntities.id, { onDelete: "cascade" }),
    textbook_id: varchar("textbook_id", { length: 36 }).notNull().references(() => textbooks.id, { onDelete: "cascade" }),
    // 相关度 (0-1)
    relevance: numeric("relevance", { precision: 3, scale: 2 }),
    // 角色
    role: varchar("role", { length: 20 }).default("primary"), // 'primary' | 'secondary' | 'reference'
    // 在教材中的位置描述
    position_description: text("position_description"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("entity_textbooks_entity_id_idx").on(table.entity_id),
    index("entity_textbooks_textbook_id_idx").on(table.textbook_id),
  ]
);

/**
 * 实体-章节关联表
 * 建立知识实体与章节之间的关联
 */
export const entityChapters = pgTable(
  "entity_chapters",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    entity_id: varchar("entity_id", { length: 36 }).notNull().references(() => knowledgeEntities.id, { onDelete: "cascade" }),
    chapter_id: varchar("chapter_id", { length: 36 }).notNull().references(() => chapters.id, { onDelete: "cascade" }),
    // 相关度 (0-1)
    relevance: numeric("relevance", { precision: 3, scale: 2 }),
    // 在章节中的位置
    position: varchar("position", { length: 100 }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("entity_chapters_entity_id_idx").on(table.entity_id),
    index("entity_chapters_chapter_id_idx").on(table.chapter_id),
  ]
);

/**
 * 实体-实训场景关联表
 * 建立知识实体与实训场景之间的关联
 */
export const entityScenarios = pgTable(
  "entity_scenarios",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    entity_id: varchar("entity_id", { length: 36 }).notNull().references(() => knowledgeEntities.id, { onDelete: "cascade" }),
    scenario_id: varchar("scenario_id", { length: 100 }).notNull().references(() => trainingScenarios.id, { onDelete: "cascade" }),
    // 在场景中的角色
    role: varchar("role", { length: 20 }).default("objective"), // 'objective' | 'context' | 'skill' | 'tool'
    // 相关度 (0-1)
    relevance: numeric("relevance", { precision: 3, scale: 2 }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("entity_scenarios_entity_id_idx").on(table.entity_id),
    index("entity_scenarios_scenario_id_idx").on(table.scenario_id),
  ]
);

// ==================== NPC 知识配置表 ====================

/**
 * NPC 知识配置表
 * 定义 NPC 角色与知识图谱的关联
 */
export const npcKnowledgeConfigs = pgTable(
  "npc_knowledge_configs",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    // 角色ID（可以是实训场景中的角色ID，也可以是通用的 Agent ID）
    role_id: varchar("role_id", { length: 100 }).notNull(),
    // 场景ID（可选，如果角色是场景特定的）
    scenario_id: varchar("scenario_id", { length: 100 }),
    // 专长领域（知识实体ID列表）
    expertise_areas: jsonb("expertise_areas").$type<string[]>().default([]),
    // 可讨论话题（知识实体ID列表）
    discussable_topics: jsonb("discussable_topics").$type<string[]>().default([]),
    // 可使用工具（知识实体ID列表）
    usable_tools: jsonb("usable_tools").$type<string[]>().default([]),
    // 可解答问题类型
    answerable_questions: jsonb("answerable_questions").$type<string[]>().default([]),
    // 对话提示词模板（可包含知识实体占位符）
    dialogue_prompt_template: text("dialogue_prompt_template"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("npc_knowledge_configs_role_id_idx").on(table.role_id),
    index("npc_knowledge_configs_scenario_id_idx").on(table.scenario_id),
  ]
);

// ==================== 角色关系表 ====================

/**
 * 角色关系表
 * 存储 NPC 角色之间的关系（导师-学徒、同事、上下级等）
 */
export const characterRelations = pgTable(
  "character_relations",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    // 角色 A
    source_character_id: varchar("source_character_id", { length: 100 }).notNull(),
    // 角色 B
    target_character_id: varchar("target_character_id", { length: 100 }).notNull(),
    // 关系类型
    type: varchar("type", { length: 20 }).notNull(), // 'mentor' | 'colleague' | 'supervisor' | ...
    // 关系描述
    description: text("description"),
    // 所属场景ID（可选，如果关系是场景特定的）
    scenario_id: varchar("scenario_id", { length: 100 }),
    // 扩展属性
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("character_relations_source_character_id_idx").on(table.source_character_id),
    index("character_relations_target_character_id_idx").on(table.target_character_id),
    index("character_relations_scenario_id_idx").on(table.scenario_id),
  ]
);

// ==================== 知识图谱缓存表 ====================

/**
 * 知识图谱缓存表
 * 缓存常用查询结果，提升性能
 */
export const knowledgeGraphCache = pgTable(
  "knowledge_graph_cache",
  {
    id: serial("id").primaryKey(),
    // 缓存键
    cache_key: varchar("cache_key", { length: 200 }).notNull().unique(),
    // 缓存类型
    cache_type: varchar("cache_type", { length: 50 }).notNull(), // 'subgraph' | 'path' | 'context'
    // 缓存数据
    cache_data: jsonb("cache_data").notNull(),
    // 关联实体ID（用于失效检测）
    related_entity_ids: jsonb("related_entity_ids").$type<string[]>().default([]),
    // 过期时间
    expires_at: timestamp("expires_at", { withTimezone: true }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("knowledge_graph_cache_cache_key_idx").on(table.cache_key),
    index("knowledge_graph_cache_cache_type_idx").on(table.cache_type),
    index("knowledge_graph_cache_expires_at_idx").on(table.expires_at),
  ]
);

// ==================== 类型导出 ====================

export type KnowledgeEntityDB = typeof knowledgeEntities.$inferSelect;
export type KnowledgeRelationDB = typeof knowledgeRelations.$inferSelect;
export type EntityTextbookDB = typeof entityTextbooks.$inferSelect;
export type EntityChapterDB = typeof entityChapters.$inferSelect;
export type EntityScenarioDB = typeof entityScenarios.$inferSelect;
export type NPCKnowledgeConfigDB = typeof npcKnowledgeConfigs.$inferSelect;
export type KnowledgeGraphCacheDB = typeof knowledgeGraphCache.$inferSelect;
export type CharacterRelationDB = typeof characterRelations.$inferSelect;
