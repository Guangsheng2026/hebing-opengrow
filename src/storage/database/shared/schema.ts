import { sql } from "drizzle-orm";
import {
  pgTable,
  varchar,
  timestamp,
  boolean,
  integer,
  jsonb,
  text,
  index,
  serial,
  unique,
} from "drizzle-orm/pg-core";

// 导出多租户系统的表和类型
export * from './tenant-schema';

// ==================== 系统表（禁止删除） ====================

export const healthCheck = pgTable("health_check", {
  id: serial().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).defaultNow(),
});

// ==================== 用户表（兼容旧版本） ====================

/**
 * 用户表 - 支持老师和学生的简化版认证
 * 使用昵称登录，无密码验证
 * 
 * 注意：新系统使用 user_accounts 表，此表保留用于向后兼容
 */
export const users = pgTable(
  "users",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    nickname: varchar("nickname", { length: 50 }).notNull(),
    role: varchar("role", { length: 20 }).notNull().default("student"), // 'teacher' | 'student'
    avatar: varchar("avatar", { length: 500 }),
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("users_role_idx").on(table.role),
    index("users_tenant_id_idx").on(table.tenant_id),
  ]
);

// ==================== 教材表 ====================

/**
 * 教材表
 */
export const textbooks = pgTable(
  "textbooks",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    title: varchar("title", { length: 500 }).notNull(),
    description: text("description"),
    author_id: varchar("author_id", { length: 36 }),
    cover_url: varchar("cover_url", { length: 500 }),
    author_id: varchar("author_id", { length: 36 }).notNull().references(() => users.id),
    status: varchar("status", { length: 20 }).notNull().default("draft"), // 'draft' | 'published'
    language: varchar("language", { length: 10 }).default("zh-CN"),
    // 课程关联
    course_id: varchar("course_id", { length: 50 }), // 关联的课程ID
    // 教材元数据
    metadata: jsonb("metadata").$type<{
      subject?: string; // 学科
      grade?: string; // 年级
      total_pages?: number; // 总页数
      // 教学设计
      target_audience?: string; // 适用对象，如"大学本科生"、"高中生"
      teaching_style?: 'traditional' | 'project_based' | 'inquiry_based' | 'flipped'; // 教学风格
      language_style?: 'formal' | 'friendly' | 'humorous' | 'storytelling'; // 语言风格
      // 写作要求
      writing_requirements?: {
        use_examples?: boolean; // 多举例子
        use_stories?: boolean; // 使用故事
        use_analogies?: boolean; // 使用类比
        avoid_jargon?: boolean; // 避免术语堆砌
        interactive_questions?: boolean; // 加入互动问题
        real_world_connections?: boolean; // 联系实际应用
      };
      // 章节配置
      chapter_count?: number; // 章节数量
    }>(),
    // 教材码（发布后生成）
    access_code: varchar("access_code", { length: 10 }).unique(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
    published_at: timestamp("published_at", { withTimezone: true }),
  },
  (table) => [
    index("textbooks_tenant_id_idx").on(table.tenant_id),
    index("textbooks_author_id_idx").on(table.author_id),
    index("textbooks_status_idx").on(table.status),
    index("textbooks_access_code_idx").on(table.access_code),
    index("textbooks_course_id_idx").on(table.course_id),
  ]
);

// ==================== 互动课堂表 ====================

/**
 * 互动课堂表 - 存储生成的互动课堂数据
 */
export const classrooms = pgTable(
  "classrooms",
  {
    id: varchar("id", { length: 100 }).primaryKey(), // 格式: classroom-{timestamp}-{random}
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    textbook_id: varchar("textbook_id", { length: 36 }).references(() => textbooks.id, { onDelete: "cascade" }),
    chapter_id: varchar("chapter_id", { length: 36 }), // 关联的章节ID
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    // OpenMAIC Stage 数据（完整的舞台数据）
    stage: jsonb("stage").$type<{
      id: string;
      name: string;
      description?: string;
      language?: string;
      style?: string;
      createdAt: number;
      updatedAt: number;
    }>(),
    // OpenMAIC 场景数据
    scenes: jsonb("scenes").$type<Array<{
      id: string;
      title: string;
      type: string;
      duration?: number;
      content: Record<string, unknown>;
      actions?: unknown[];
      canvas?: unknown;
    }>>().default([]),
    // AI Agent 数据
    agents: jsonb("agents").$type<Array<{
      id: string;
      name: string;
      role: string;
      personality?: string;
    }>>().default([]),
    // 舞台配置
    stage_config: jsonb("stage_config").$type<{
      theme?: 'light' | 'dark';
      layout?: 'lecture' | 'discussion' | 'practice';
      features?: string[];
    }>().default({}),
    status: varchar("status", { length: 20 }).default("ready"), // 'generating' | 'ready' | 'error'
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("classrooms_tenant_id_idx").on(table.tenant_id),
    index("classrooms_textbook_id_idx").on(table.textbook_id),
    index("classrooms_chapter_id_idx").on(table.chapter_id),
    index("classrooms_status_idx").on(table.status),
  ]
);

// ==================== 章节表 ====================

/**
 * 章节表
 */
export const chapters = pgTable(
  "chapters",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    textbook_id: varchar("textbook_id", { length: 36 }).notNull().references(() => textbooks.id, { onDelete: "cascade" }),
    parent_id: varchar("parent_id", { length: 36 }), // 支持多级章节（如 1.1, 1.2）
    title: varchar("title", { length: 200 }).notNull(),
    order_index: integer("order_index").notNull().default(0), // 排序序号
    level: integer("level").notNull().default(1), // 层级：1=章, 2=节, 3=点
    // 章节类型
    type: varchar("type", { length: 20 }).notNull().default("content"), // 'cover' | 'toc' | 'content'
    // 关联的互动课堂ID
    classroom_id: varchar("classroom_id", { length: 100 }),
    // 章节内容（存储为 JSON，复用 OpenMAIC 的 Slide 数据结构）
    content: jsonb("content").$type<{
      elements?: unknown[]; // 幻灯片元素
      background?: unknown; // 背景
      width?: number;
      height?: number;
    }>(),
    // 原始文本内容（用于 AI 处理）
    raw_text: text("raw_text"),
    // 章节配图（AI 生成的插图）
    images: jsonb("images").$type<string[]>(),
    // AI 生成的课程（OpenMAIC Scene 数据）
    lesson_content: jsonb("lesson_content").$type<{
      id?: string;
      type?: string;
      canvas?: unknown;
      actions?: unknown[];
    }>(),
    // 图谱数据
    knowledge_graph: jsonb("knowledge_graph").$type<{
      nodes: { id: string; label: string; type?: string }[];
      edges: { source: string; target: string; label?: string }[];
    }>(),
    problem_graph: jsonb("problem_graph").$type<{
      nodes: { id: string; label: string; type?: string }[];
      edges: { source: string; target: string; label?: string }[];
    }>(),
    ability_graph: jsonb("ability_graph").$type<{
      nodes: { id: string; label: string; level?: number }[];
      edges: { source: string; target: string }[];
    }>(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("chapters_tenant_id_idx").on(table.tenant_id),
    index("chapters_textbook_id_idx").on(table.textbook_id),
    index("chapters_parent_id_idx").on(table.parent_id),
    index("chapters_order_idx").on(table.order_index),
    index("chapters_classroom_id_idx").on(table.classroom_id),
  ]
);

// ==================== 学生-教材关联表 ====================

/**
 * 学生已加入的教材
 */
export const studentTextbooks = pgTable(
  "student_textbooks",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    student_id: varchar("student_id", { length: 36 }).notNull().references(() => users.id),
    textbook_id: varchar("textbook_id", { length: 36 }).notNull().references(() => textbooks.id, { onDelete: "cascade" }),
    // 学习进度
    progress: jsonb("progress").$type<{
      current_chapter_id?: string;
      completed_chapters?: string[];
      last_read_at?: string;
    }>(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("student_textbooks_tenant_id_idx").on(table.tenant_id),
    index("student_textbooks_student_id_idx").on(table.student_id),
    index("student_textbooks_textbook_id_idx").on(table.textbook_id),
  ]
);

// ==================== 智能助教对话历史表 ====================

/**
 * 智能助教对话历史
 */
export const chatMessages = pgTable(
  "chat_messages",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    textbook_id: varchar("textbook_id", { length: 36 }).notNull().references(() => textbooks.id, { onDelete: "cascade" }),
    student_id: varchar("student_id", { length: 36 }).notNull().references(() => users.id),
    role: varchar("role", { length: 20 }).notNull(), // 'user' | 'assistant'
    content: text("content").notNull(),
    // 引用的章节
    referenced_chapters: jsonb("referenced_chapters").$type<string[]>(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("chat_messages_tenant_id_idx").on(table.tenant_id),
    index("chat_messages_textbook_id_idx").on(table.textbook_id),
    index("chat_messages_student_id_idx").on(table.student_id),
  ]
);

// ==================== 资源库表 ====================

/**
 * 资源库表 - 存储图片、视频等富媒体资源
 */
export const resources = pgTable(
  "resources",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    textbook_id: varchar("textbook_id", { length: 36 }).notNull().references(() => textbooks.id, { onDelete: "cascade" }),
    chapter_id: varchar("chapter_id", { length: 36 }), // 关联章节（可选）
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    type: varchar("type", { length: 20 }).notNull(), // 'image' | 'video' | 'audio' | 'document'
    category: varchar("category", { length: 50 }), // 分类：插图、背景、演示等
    tags: jsonb("tags").$type<string[]>().default([]), // 标签数组
    file_url: varchar("file_url", { length: 1000 }).notNull(), // 文件URL
    file_size: integer("file_size"), // 文件大小（字节）
    mime_type: varchar("mime_type", { length: 100 }), // MIME类型
    metadata: jsonb("metadata").$type<{
      width?: number;
      height?: number;
      duration?: number; // 视频/音频时长
      thumbnail?: string; // 缩略图
    }>(),
    // AI 生成相关
    is_ai_generated: boolean("is_ai_generated").default(false),
    ai_prompt: text("ai_prompt"), // AI 生成时的 prompt
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("resources_tenant_id_idx").on(table.tenant_id),
    index("resources_textbook_id_idx").on(table.textbook_id),
    index("resources_chapter_id_idx").on(table.chapter_id),
    index("resources_type_idx").on(table.type),
    index("resources_category_idx").on(table.category),
  ]
);

// ==================== 练习题表 ====================

/**
 * 练习题表 - 存储AI生成的练习题
 */
export const exercises = pgTable(
  "exercises",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    textbook_id: varchar("textbook_id", { length: 36 }).references(() => textbooks.id, { onDelete: "cascade" }),
    chapter_id: varchar("chapter_id", { length: 36 }).references(() => chapters.id, { onDelete: "cascade" }),
    question_type: varchar("question_type", { length: 20 }).notNull(), // 'choice' | 'fill' | 'short' | 'calculation' | 'proof'
    question: text("question").notNull(),
    options: jsonb("options").$type<string[]>(), // 选择题选项
    answer: text("answer").notNull(),
    explanation: text("explanation"),
    difficulty: varchar("difficulty", { length: 20 }).default("medium"), // 'easy' | 'medium' | 'hard'
    knowledge_points: jsonb("knowledge_points").$type<string[]>().default([]),
    order_index: integer("order_index").default(0),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("exercises_tenant_id_idx").on(table.tenant_id),
    index("exercises_textbook_id_idx").on(table.textbook_id),
    index("exercises_chapter_id_idx").on(table.chapter_id),
    index("exercises_type_idx").on(table.question_type),
  ]
);

// ==================== 学生答题记录表 ====================

/**
 * 学生答题记录表 - 记录学生答题和AI评价
 */
export const studentAnswers = pgTable(
  "student_answers",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    student_id: varchar("student_id", { length: 36 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    exercise_id: varchar("exercise_id", { length: 36 }).notNull().references(() => exercises.id, { onDelete: "cascade" }),
    student_answer: text("student_answer").notNull(),
    is_correct: boolean("is_correct").default(false),
    score: integer("score").default(0),
    ai_feedback: text("ai_feedback"),
    detailed_analysis: text("detailed_analysis"),
    time_spent: integer("time_spent"), // 答题时间（秒）
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("student_answers_tenant_id_idx").on(table.tenant_id),
    index("student_answers_student_id_idx").on(table.student_id),
    index("student_answers_exercise_id_idx").on(table.exercise_id),
  ]
);

// ==================== 学生笔记表 ====================

/**
 * 学生笔记表 - 记录学生的高亮和笔记
 */
export const studentNotes = pgTable(
  "student_notes",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    student_id: varchar("student_id", { length: 36 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    textbook_id: varchar("textbook_id", { length: 36 }).notNull().references(() => textbooks.id, { onDelete: "cascade" }),
    chapter_id: varchar("chapter_id", { length: 36 }).notNull().references(() => chapters.id, { onDelete: "cascade" }),
    content: text("content"),
    note_type: varchar("note_type", { length: 20 }).notNull().default("note"), // 'highlight' | 'note' | 'question'
    selected_text: text("selected_text"),
    position_start: integer("position_start"),
    position_end: integer("position_end"),
    highlight_color: varchar("highlight_color", { length: 20 }).default("#FEF08A"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("student_notes_tenant_id_idx").on(table.tenant_id),
    index("student_notes_student_id_idx").on(table.student_id),
    index("student_notes_chapter_id_idx").on(table.chapter_id),
    index("student_notes_textbook_id_idx").on(table.textbook_id),
  ]
);

// ==================== 类型导出 ====================

export type User = typeof users.$inferSelect;
export type Textbook = typeof textbooks.$inferSelect;
export type Classroom = typeof classrooms.$inferSelect;
export type Chapter = typeof chapters.$inferSelect;
export type StudentTextbook = typeof studentTextbooks.$inferSelect;
export type ChatMessage = typeof chatMessages.$inferSelect;
export type Resource = typeof resources.$inferSelect;
export type Exercise = typeof exercises.$inferSelect;
export type StudentAnswer = typeof studentAnswers.$inferSelect;
export type StudentNote = typeof studentNotes.$inferSelect;

// ==================== 实训系统表 ====================

/**
 * 实训场景表 - 存储生成的实训场景
 */
export const trainingScenarios = pgTable(
  "training_scenarios",
  {
    id: varchar("id", { length: 100 }).primaryKey(),
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    // 场景配置（JSON）
    config: jsonb("config").$type<{
      background: {
        imageUrl: string;
        description: string;
        atmosphere: string;
      };
      characters: Array<{
        id: string;
        name: string;
        role: string;
        personality: string;
        background: string;
        position: { x: number; y: number };
      }>;
      tasks: Array<{
        id: string;
        title: string;
        description: string;
        type: string;
        requirements: string[];
        scoringDimensions: Array<{
          name: string;
          description: string;
          maxScore: number;
          weight: number;
        }>;
      }>;
      props: Array<{
        id: string;
        title: string;
        type: string;
        content: string;
      }>;
    }>(),
    // 创建者
    author_id: varchar("author_id", { length: 36 }).references(() => users.id),
    // 难度
    difficulty: varchar("difficulty", { length: 20 }).default("medium"),
    // 状态
    status: varchar("status", { length: 20 }).default("draft"), // 'draft' | 'published'
    // 教材码（发布后生成）
    access_code: varchar("access_code", { length: 10 }).unique(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("training_scenarios_tenant_id_idx").on(table.tenant_id),
    index("training_scenarios_author_id_idx").on(table.author_id),
    index("training_scenarios_status_idx").on(table.status),
    index("training_scenarios_access_code_idx").on(table.access_code),
  ]
);

/**
 * 实训会话表 - 存储学生的实训进度
 */
export const trainingSessions = pgTable(
  "training_sessions",
  {
    id: varchar("id", { length: 100 }).primaryKey(),
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    scenario_id: varchar("scenario_id", { length: 100 }).notNull().references(() => trainingScenarios.id, { onDelete: "cascade" }),
    student_id: varchar("student_id", { length: 36 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    // 会话状态
    status: varchar("status", { length: 20 }).notNull().default("in_progress"), // 'in_progress' | 'completed' | 'failed'
    // 当前任务索引
    current_task_index: integer("current_task_index").default(0),
    // 对话历史
    dialogues: jsonb("dialogues").$type<Array<{
      id: string;
      speakerId: string;
      speakerName: string;
      content: string;
      timestamp: string;
    }>>(),
    // 学生回答记录
    answers: jsonb("answers").$type<Array<{
      taskId: string;
      answer: string;
      submittedAt: string;
      score?: number;
      feedback?: string;
    }>>(),
    // 总分
    total_score: integer("total_score").default(0),
    // 各维度得分
    dimension_scores: jsonb("dimension_scores").$type<Record<string, number>>(),
    // 评估报告
    evaluation_report: jsonb("evaluation_report").$type<{
      totalScore: number;
      dimensionScores: Record<string, number>;
      strengths: string[];
      improvements: string[];
      suggestions: string[];
      generatedAt: string;
    }>(),
    // 时间记录
    started_at: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    completed_at: timestamp("completed_at", { withTimezone: true }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("training_sessions_tenant_id_idx").on(table.tenant_id),
    index("training_sessions_scenario_id_idx").on(table.scenario_id),
    index("training_sessions_student_id_idx").on(table.student_id),
    index("training_sessions_status_idx").on(table.status),
  ]
);

// ==================== 实训广场相关表 ====================

/**
 * 实训封面表 - 存储实训场景的海报信息
 */
export const trainingPosters = pgTable(
  "training_posters",
  {
    scenario_id: varchar("scenario_id", { length: 100 }).primaryKey().references(() => trainingScenarios.id, { onDelete: "cascade" }),
    // 封面URL
    poster_url: text("poster_url"),
    // 主题（中国电影海报风格）
    theme: varchar("theme", { length: 50 }).default("zhonghua_red"), // 'zhonghua_red' | 'ink_black' | 'imperial_gold' | 'dawn_purple' | 'bamboo_green' | 'jade_white'
    // 布局
    layout: varchar("layout", { length: 50 }).default("centered"), // 'centered' | 'split_left' | 'split_right' | 'vertical'
    // 标语
    tagline: varchar("tagline", { length: 200 }),
    // 生成参数（JSON）
    generation_params: jsonb("generation_params").$type<{
      title: string;
      subtitle?: string;
      description?: string;
      difficulty?: string;
      learner_count?: number;
      rating?: number;
    }>(),
    // 时间记录
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("training_posters_theme_idx").on(table.theme),
    index("training_posters_layout_idx").on(table.layout),
  ]
);

/**
 * 实训评分表 - 存储用户对实训的评分
 */
export const trainingRatings = pgTable(
  "training_ratings",
  {
    id: varchar("id", { length: 100 }).primaryKey(),
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    // 关联
    scenario_id: varchar("scenario_id", { length: 100 }).notNull().references(() => trainingScenarios.id, { onDelete: "cascade" }),
    user_id: varchar("user_id", { length: 36 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    // 评分（1-5星）
    rating: integer("rating").notNull(),
    // 评论
    comment: text("comment"),
    // 时间记录
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("training_ratings_tenant_id_idx").on(table.tenant_id),
    index("training_ratings_scenario_id_idx").on(table.scenario_id),
    index("training_ratings_user_id_idx").on(table.user_id),
    index("training_ratings_rating_idx").on(table.rating),
    // 唯一约束：每个用户对每个实训只能评分一次
    unique("training_ratings_unique_user_scenario").on(table.scenario_id, table.user_id),
  ]
);

/**
 * 实训广场表 - 管理实训在不同广场的发布
 */
export const trainingSquares = pgTable(
  "training_squares",
  {
    id: varchar("id", { length: 100 }).primaryKey(),
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    // 关联
    scenario_id: varchar("scenario_id", { length: 100 }).notNull().references(() => trainingScenarios.id, { onDelete: "cascade" }),
    // 广场级别
    level: varchar("level", { length: 20 }).notNull(), // 'platform' | 'campus' | 'college' | 'class' | 'personal'
    // 组织关联
    tenant_id_for_level: varchar("tenant_id_for_level", { length: 50 }), // 校园广场的租户ID
    organization_id: varchar("organization_id", { length: 100 }), // 学院/班级广场的组织ID
    // 状态
    status: varchar("status", { length: 20 }).notNull().default("published"), // 'draft' | 'published' | 'unpublished'
    // 精选设置
    featured_order: integer("featured_order"), // 精选排序（数字越小越靠前）
    is_featured: boolean("is_featured").default(false), // 是否精选
    // 统计
    view_count: integer("view_count").default(0), // 浏览量
    // 时间记录
    published_at: timestamp("published_at", { withTimezone: true }), // 发布时间
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("training_squares_tenant_id_idx").on(table.tenant_id),
    index("training_squares_scenario_id_idx").on(table.scenario_id),
    index("training_squares_level_idx").on(table.level),
    index("training_squares_tenant_id_for_level_idx").on(table.tenant_id_for_level),
    index("training_squares_organization_id_idx").on(table.organization_id),
    index("training_squares_status_idx").on(table.status),
    index("training_squares_is_featured_idx").on(table.is_featured),
    // 唯一约束：每个实训在每个级别只能发布一次
    unique("training_squares_unique_scenario_level").on(table.scenario_id, table.level, table.tenant_id_for_level, table.organization_id),
  ]
);

/**
 * 实训收藏表 - 存储用户收藏的实训
 */
export const trainingFavorites = pgTable(
  "training_favorites",
  {
    id: varchar("id", { length: 100 }).primaryKey(),
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    // 关联
    scenario_id: varchar("scenario_id", { length: 100 }).notNull().references(() => trainingScenarios.id, { onDelete: "cascade" }),
    user_id: varchar("user_id", { length: 36 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    // 时间记录
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("training_favorites_tenant_id_idx").on(table.tenant_id),
    index("training_favorites_scenario_id_idx").on(table.scenario_id),
    index("training_favorites_user_id_idx").on(table.user_id),
    // 唯一约束：每个用户对每个实训只能收藏一次
    unique("training_favorites_unique_user_scenario").on(table.scenario_id, table.user_id),
  ]
);

// ==================== 类型导出 ====================

export type TrainingScenarioDB = typeof trainingScenarios.$inferSelect;
export type TrainingSessionDB = typeof trainingSessions.$inferSelect;
export type TrainingPoster = typeof trainingPosters.$inferSelect;
export type TrainingRating = typeof trainingRatings.$inferSelect;
export type TrainingSquare = typeof trainingSquares.$inferSelect;
export type TrainingFavorite = typeof trainingFavorites.$inferSelect;

// ==================== 能力模型相关表 ====================

/**
 * 学生能力画像表
 * 持续跟踪学生的10维能力发展
 */
export const studentCapabilityProfiles = pgTable(
  "student_capability_profiles",
  {
    id: varchar("id", { length: 100 }).primaryKey(),
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    student_id: varchar("student_id", { length: 36 }).notNull().unique(),
    
    // 专业和年级（可选）
    major: varchar("major", { length: 100 }),
    grade: integer("grade"),
    
    // 10维能力状态（JSONB）
    capabilities: jsonb("capabilities").$type<Record<string, {
      score: number;
      level: number;
      trend: 'improving' | 'stable' | 'declining';
      lastUpdated: string;
      assessmentCount: number;
      averageScore: number;
      highestScore: number;
      lowestScore: number;
    }>>().notNull().default({}),
    
    // 薄弱能力和优势能力
    weaknesses: jsonb("weaknesses").$type<string[]>().default([]),
    strengths: jsonb("strengths").$type<string[]>().default([]),
    
    // 历史记录（用于生成成长曲线）
    history: jsonb("history").$type<Array<{
      date: string;
      sourceType: 'training' | 'course' | 'exam';
      sourceId: string;
      sourceName: string;
      capabilities: Record<string, number>;
      overallScore: number;
    }>>().default([]),
    
    // 时间记录
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("student_capability_profiles_tenant_id_idx").on(table.tenant_id),
    index("student_capability_profiles_student_id_idx").on(table.student_id),
    index("student_capability_profiles_major_idx").on(table.major),
  ]
);

/**
 * 能力评估记录表
 * 记录每次评估的详细结果
 */
export const capabilityEvaluationRecords = pgTable(
  "capability_evaluation_records",
  {
    id: varchar("id", { length: 100 }).primaryKey(),
    
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    
    // 关联信息
    scenario_id: varchar("scenario_id", { length: 100 }).notNull(),
    session_id: varchar("session_id", { length: 100 }).notNull(),
    student_id: varchar("student_id", { length: 36 }).notNull(),
    task_id: varchar("task_id", { length: 100 }),
    
    // 评估类型
    evaluation_type: varchar("evaluation_type", { length: 20 }).notNull(), // 'task' | 'checkpoint' | 'final'
    
    // 各维度评估详情（JSONB）
    capability_details: jsonb("capability_details").$type<Array<{
      dimensionId: string;
      score: number;
      level: number;
      indicatorScores: Record<string, number>;
      evidence: Array<{
        sourceType: 'dialogue' | 'operation' | 'output' | 'document';
        sourceId: string;
        content: string;
        analysis: string;
        scoreContribution: number;
        timestamp: string;
      }>;
      deductions: Array<{
        reason: string;
        points: number;
        improvement: string;
      }>;
      strengths: string[];
      improvements: string[];
    }>>().notNull(),
    
    // 综合结果
    overall_score: integer("overall_score").notNull(),
    overall_level: integer("overall_level").notNull(),
    
    // 综合反馈
    summary: text("summary"),
    strengths: jsonb("strengths").$type<string[]>().default([]),
    improvements: jsonb("improvements").$type<string[]>().default([]),
    
    // 是否通过
    passed: boolean("passed").default(false),
    
    // 评估时间
    evaluated_at: timestamp("evaluated_at", { withTimezone: true }).defaultNow().notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("capability_evaluation_records_tenant_id_idx").on(table.tenant_id),
    index("capability_evaluation_records_scenario_id_idx").on(table.scenario_id),
    index("capability_evaluation_records_session_id_idx").on(table.session_id),
    index("capability_evaluation_records_student_id_idx").on(table.student_id),
    index("capability_evaluation_records_evaluation_type_idx").on(table.evaluation_type),
  ]
);

/**
 * 导师会话历史表
 * 记录学生与导师的每次对话
 */
export const mentorSessionHistory = pgTable(
  "mentor_session_history",
  {
    id: varchar("id", { length: 100 }).primaryKey(),
    
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    
    // 关联信息
    student_id: varchar("student_id", { length: 36 }).notNull(),
    scenario_id: varchar("scenario_id", { length: 100 }),
    training_session_id: varchar("training_session_id", { length: 100 }),
    
    // 会话信息
    session_type: varchar("session_type", { length: 20 }).notNull(), // 'help' | 'guidance' | 'explanation'
    
    // 对话内容（JSONB）
    messages: jsonb("messages").$type<Array<{
      id: string;
      role: 'student' | 'mentor';
      content: string;
      timestamp: string;
    }>>().notNull(),
    
    // 会话摘要
    summary: text("summary"),
    
    // 涉及的能力维度（可选）
    related_capabilities: jsonb("related_capabilities").$type<string[]>().default([]),
    
    // 学生反馈
    student_feedback: jsonb("student_feedback").$type<{
      rating: number;  // 1-5
      comment: string;
    }>(),
    
    // 时间记录
    started_at: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    ended_at: timestamp("ended_at", { withTimezone: true }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("mentor_session_history_tenant_id_idx").on(table.tenant_id),
    index("mentor_session_history_student_id_idx").on(table.student_id),
    index("mentor_session_history_scenario_id_idx").on(table.scenario_id),
    index("mentor_session_history_session_type_idx").on(table.session_type),
  ]
);

// ==================== 能力模型类型导出 ====================

export type StudentCapabilityProfileDB = typeof studentCapabilityProfiles.$inferSelect;
export type CapabilityEvaluationRecordDB = typeof capabilityEvaluationRecords.$inferSelect;
export type MentorSessionHistoryDB = typeof mentorSessionHistory.$inferSelect;

// ==================== 通知系统表 ====================

/**
 * 通知表 - 存储用户通知
 */
export const notifications = pgTable(
  "notifications",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    // 多租户字段
    tenant_id: varchar("tenant_id", { length: 50 }),
    // 接收用户
    user_id: varchar("user_id", { length: 36 }).notNull(),
    // 通知类型
    type: varchar("type", { length: 20 }).notNull(), // 'system' | 'course' | 'assignment' | 'grade' | 'message' | 'announcement'
    // 标题
    title: varchar("title", { length: 200 }).notNull(),
    // 内容
    content: text("content"),
    // 优先级
    priority: varchar("priority", { length: 20 }).default("normal"), // 'low' | 'normal' | 'high' | 'urgent'
    // 状态
    status: varchar("status", { length: 20 }).default("unread"), // 'unread' | 'read' | 'archived'
    // 关联实体类型（可选）
    entity_type: varchar("entity_type", { length: 50 }),
    // 关联实体ID（可选）
    entity_id: varchar("entity_id", { length: 100 }),
    // 元数据
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    // 阅读时间
    read_at: timestamp("read_at", { withTimezone: true }),
    // 过期时间
    expires_at: timestamp("expires_at", { withTimezone: true }),
    // 时间记录
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("notifications_tenant_id_idx").on(table.tenant_id),
    index("notifications_user_id_idx").on(table.user_id),
    index("notifications_type_idx").on(table.type),
    index("notifications_status_idx").on(table.status),
    index("notifications_created_at_idx").on(table.created_at),
  ]
);

// ==================== 通知类型导出 ====================

export type NotificationDB = typeof notifications.$inferSelect;
