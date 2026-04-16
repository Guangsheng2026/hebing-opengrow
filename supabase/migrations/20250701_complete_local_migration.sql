-- ============================================================
-- AI智能教学平台 - 本地部署完整数据库迁移脚本
-- 包含所有功能模块的数据表
-- 使用方法: psql -h localhost -U postgres -d ai_teaching -f 20250701_complete_local_migration.sql
-- ============================================================

-- 启用必要的扩展
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- 核心基础表
-- ============================================================

-- 健康检查表
CREATE TABLE IF NOT EXISTS health_check (
  id SERIAL PRIMARY KEY,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 用户认证系统 (v2.0 - 多租户)
-- ============================================================

-- 租户表
CREATE TABLE IF NOT EXISTS tenants (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  code VARCHAR(50) UNIQUE,
  logo_url VARCHAR(500),
  description TEXT,
  domain VARCHAR(200),
  
  status VARCHAR(20) DEFAULT 'active',
  settings JSONB DEFAULT '{}',
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS tenants_code_idx ON tenants(code);
CREATE INDEX IF NOT EXISTS tenants_status_idx ON tenants(status);

-- 组织架构表
CREATE TABLE IF NOT EXISTS organizations (
  id VARCHAR(50) PRIMARY KEY,
  tenant_id VARCHAR(50) NOT NULL REFERENCES tenants(id),
  parent_id VARCHAR(50) REFERENCES organizations(id),
  
  name VARCHAR(200) NOT NULL,
  type VARCHAR(50) NOT NULL, -- school, college, major, class
  code VARCHAR(50),
  level INTEGER DEFAULT 1,
  path VARCHAR(500),
  
  description TEXT,
  metadata JSONB DEFAULT '{}',
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS organizations_tenant_id_idx ON organizations(tenant_id);
CREATE INDEX IF NOT EXISTS organizations_parent_id_idx ON organizations(parent_id);
CREATE INDEX IF NOT EXISTS organizations_type_idx ON organizations(type);
CREATE INDEX IF NOT EXISTS organizations_path_idx ON organizations(path);

-- 用户账号表
CREATE TABLE IF NOT EXISTS user_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(50) REFERENCES tenants(id),
  organization_id VARCHAR(50) REFERENCES organizations(id),

  email VARCHAR(100) UNIQUE,
  phone VARCHAR(20) UNIQUE,
  password_hash VARCHAR(255),
  password_salt VARCHAR(100),

  nickname VARCHAR(50),
  real_name VARCHAR(50),
  avatar_url VARCHAR(500),

  user_type VARCHAR(20) DEFAULT 'user', -- 'platform_admin' | 'tenant_admin' | 'user'
  status VARCHAR(20) DEFAULT 'active',
  last_login_at TIMESTAMPTZ,

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS user_accounts_tenant_id_idx ON user_accounts(tenant_id);
CREATE INDEX IF NOT EXISTS user_accounts_email_idx ON user_accounts(email);
CREATE INDEX IF NOT EXISTS user_accounts_phone_idx ON user_accounts(phone);
CREATE INDEX IF NOT EXISTS user_accounts_status_idx ON user_accounts(status);
CREATE INDEX IF NOT EXISTS user_accounts_user_type_idx ON user_accounts(user_type);

-- 用户表 (兼容旧版)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nickname VARCHAR(50) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'student',
  avatar VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  tenant_id VARCHAR(50) REFERENCES tenants(id)
);

CREATE INDEX IF NOT EXISTS users_role_idx ON users(role);
CREATE INDEX IF NOT EXISTS users_tenant_id_idx ON users(tenant_id);

-- 角色表
CREATE TABLE IF NOT EXISTS roles (
  id VARCHAR(50) PRIMARY KEY,
  tenant_id VARCHAR(50) REFERENCES tenants(id),
  
  name VARCHAR(50) NOT NULL,
  code VARCHAR(50) NOT NULL UNIQUE,
  description TEXT,
  level INTEGER DEFAULT 100,
  
  permissions JSONB DEFAULT '[]',
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS roles_tenant_id_idx ON roles(tenant_id);
CREATE INDEX IF NOT EXISTS roles_code_idx ON roles(code);

-- 用户角色关联表
CREATE TABLE IF NOT EXISTS user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_accounts(id) ON DELETE CASCADE,
  role_id VARCHAR(50) NOT NULL REFERENCES roles(id),
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS user_roles_user_id_idx ON user_roles(user_id);
CREATE INDEX IF NOT EXISTS user_roles_role_id_idx ON user_roles(role_id);

-- ============================================================
-- 教材系统
-- ============================================================

CREATE TABLE IF NOT EXISTS textbooks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(200) NOT NULL,
  description TEXT,
  cover_url VARCHAR(500),
  author_id UUID NOT NULL REFERENCES users(id),
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  language VARCHAR(10) DEFAULT 'zh-CN',
  metadata JSONB,
  access_code VARCHAR(10) UNIQUE,
  tenant_id VARCHAR(50) REFERENCES tenants(id),
  course_id VARCHAR(50),  -- 关联的课程 ID (organizations 表)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ
);

-- 添加外键约束 (延迟添加，因为可能在组织架构表创建之后)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'organizations') THEN
    ALTER TABLE textbooks
    ADD CONSTRAINT textbooks_course_id_fkey
    FOREIGN KEY (course_id) REFERENCES organizations(id)
    ON DELETE SET NULL
    ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS textbooks_author_id_idx ON textbooks(author_id);
CREATE INDEX IF NOT EXISTS textbooks_status_idx ON textbooks(status);
CREATE INDEX IF NOT EXISTS textbooks_access_code_idx ON textbooks(access_code);
CREATE INDEX IF NOT EXISTS textbooks_tenant_id_idx ON textbooks(tenant_id);
CREATE INDEX IF NOT EXISTS textbooks_course_id_idx ON textbooks(course_id);

-- 章节表
CREATE TABLE IF NOT EXISTS chapters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  textbook_id UUID NOT NULL REFERENCES textbooks(id) ON DELETE CASCADE,
  parent_id VARCHAR(36),
  title VARCHAR(200) NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  level INTEGER NOT NULL DEFAULT 1,
  type VARCHAR(20) NOT NULL DEFAULT 'content',
  classroom_id VARCHAR(100),
  content JSONB,
  raw_text TEXT,
  images JSONB,
  lesson_content JSONB,
  knowledge_graph JSONB,
  problem_graph JSONB,
  ability_graph JSONB,
  tenant_id VARCHAR(50) REFERENCES tenants(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS chapters_textbook_id_idx ON chapters(textbook_id);
CREATE INDEX IF NOT EXISTS chapters_parent_id_idx ON chapters(parent_id);
CREATE INDEX IF NOT EXISTS chapters_level_idx ON chapters(level);
CREATE INDEX IF NOT EXISTS chapters_tenant_id_idx ON chapters(tenant_id);

-- 学生教材关联表
CREATE TABLE IF NOT EXISTS student_textbooks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id),
  textbook_id UUID NOT NULL REFERENCES textbooks(id) ON DELETE CASCADE,
  access_code VARCHAR(10),
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(student_id, textbook_id)
);

CREATE INDEX IF NOT EXISTS student_textbooks_student_id_idx ON student_textbooks(student_id);
CREATE INDEX IF NOT EXISTS student_textbooks_textbook_id_idx ON student_textbooks(textbook_id);
CREATE INDEX IF NOT EXISTS student_textbooks_access_code_idx ON student_textbooks(access_code);

-- 聊天消息表
CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  textbook_id UUID REFERENCES textbooks(id) ON DELETE CASCADE,
  chapter_id UUID REFERENCES chapters(id),
  user_id UUID REFERENCES users(id),
  role VARCHAR(20) NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS chat_messages_textbook_id_idx ON chat_messages(textbook_id);
CREATE INDEX IF NOT EXISTS chat_messages_chapter_id_idx ON chat_messages(chapter_id);
CREATE INDEX IF NOT EXISTS chat_messages_user_id_idx ON chat_messages(user_id);
CREATE INDEX IF NOT EXISTS chat_messages_created_at_idx ON chat_messages(created_at);

-- 资源表
CREATE TABLE IF NOT EXISTS resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  type VARCHAR(20) NOT NULL, -- image, video, audio, document
  title VARCHAR(200) NOT NULL,
  description TEXT,
  file_url VARCHAR(500),
  file_size BIGINT,
  mime_type VARCHAR(100),
  tags JSONB DEFAULT '[]',
  tenant_id VARCHAR(50) REFERENCES tenants(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS resources_user_id_idx ON resources(user_id);
CREATE INDEX IF NOT EXISTS resources_type_idx ON resources(type);
CREATE INDEX IF NOT EXISTS resources_tags_idx ON resources USING GIN(tags);
CREATE INDEX IF NOT EXISTS resources_tenant_id_idx ON resources(tenant_id);

-- ============================================================
-- 作业考试系统
-- ============================================================

CREATE TABLE IF NOT EXISTS assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(200) NOT NULL,
  description TEXT,
  type VARCHAR(20) NOT NULL, -- homework, quiz, exam
  questions JSONB NOT NULL,
  time_limit INTEGER,
  pass_score INTEGER DEFAULT 60,
  creator_id UUID REFERENCES users(id),
  tenant_id VARCHAR(50) REFERENCES tenants(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS assignments_creator_id_idx ON assignments(creator_id);
CREATE INDEX IF NOT EXISTS assignments_type_idx ON assignments(type);
CREATE INDEX IF NOT EXISTS assignments_tenant_id_idx ON assignments(tenant_id);

CREATE TABLE IF NOT EXISTS submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id),
  answers JSONB NOT NULL,
  score INTEGER,
  status VARCHAR(20) DEFAULT 'submitted',
  submitted_at TIMESTAMPTZ DEFAULT NOW(),
  graded_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS submissions_assignment_id_idx ON submissions(assignment_id);
CREATE INDEX IF NOT EXISTS submissions_student_id_idx ON submissions(student_id);

-- ============================================================
-- 班级管理系统 (v3.2)
-- ============================================================

CREATE TABLE IF NOT EXISTS teaching_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(200) NOT NULL,
  description TEXT,
  join_code VARCHAR(8) UNIQUE,
  tenant_id VARCHAR(50) REFERENCES tenants(id),
  creator_id UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS teaching_classes_tenant_id_idx ON teaching_classes(tenant_id);
CREATE INDEX IF NOT EXISTS teaching_classes_join_code_idx ON teaching_classes(join_code);

CREATE TABLE IF NOT EXISTS class_teachers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES teaching_classes(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES users(id),
  role VARCHAR(20) NOT NULL, -- head_teacher, assistant
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(class_id, teacher_id)
);

CREATE INDEX IF NOT EXISTS class_teachers_class_id_idx ON class_teachers(class_id);
CREATE INDEX IF NOT EXISTS class_teachers_teacher_id_idx ON class_teachers(teacher_id);

CREATE TABLE IF NOT EXISTS class_students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES teaching_classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id),
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(class_id, student_id)
);

CREATE INDEX IF NOT EXISTS class_students_class_id_idx ON class_students(class_id);
CREATE INDEX IF NOT EXISTS class_students_student_id_idx ON class_students(student_id);

CREATE TABLE IF NOT EXISTS class_announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES teaching_classes(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES users(id),
  title VARCHAR(200) NOT NULL,
  content TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS class_announcements_class_id_idx ON class_announcements(class_id);
CREATE INDEX IF NOT EXISTS class_announcements_created_at_idx ON class_announcements(created_at);

-- 公告阅读记录表
CREATE TABLE IF NOT EXISTS announcement_read_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id UUID NOT NULL REFERENCES class_announcements(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id),
  class_id UUID NOT NULL REFERENCES teaching_classes(id),
  read_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(announcement_id, student_id)
);

CREATE INDEX IF NOT EXISTS announcement_read_records_announcement_id_idx ON announcement_read_records(announcement_id);
CREATE INDEX IF NOT EXISTS announcement_read_records_student_id_idx ON announcement_read_records(student_id);

-- ============================================================
-- 线下授课系统
-- ============================================================

CREATE TABLE IF NOT EXISTS teaching_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_ids UUID[] NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  location VARCHAR(200),
  status VARCHAR(20) DEFAULT 'scheduled',
  settings JSONB DEFAULT '{}',
  teacher_id UUID REFERENCES users(id),
  tenant_id VARCHAR(50) REFERENCES tenants(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS teaching_sessions_teacher_id_idx ON teaching_sessions(teacher_id);
CREATE INDEX IF NOT EXISTS teaching_sessions_status_idx ON teaching_sessions(status);
CREATE INDEX IF NOT EXISTS teaching_sessions_tenant_id_idx ON teaching_sessions(tenant_id);

-- 班级内容关联表
CREATE TABLE IF NOT EXISTS class_contents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES teaching_classes(id) ON DELETE CASCADE,
  content_type VARCHAR(20) NOT NULL,
  content_id VARCHAR(100) NOT NULL,
  title VARCHAR(200),
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS class_contents_class_id_idx ON class_contents(class_id);
CREATE INDEX IF NOT EXISTS class_contents_content_type_idx ON class_contents(content_type);

-- 学生学习记录表
CREATE TABLE IF NOT EXISTS student_learning_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES teaching_classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id),
  content_type VARCHAR(20),
  content_id VARCHAR(100),
  task_completion_rate NUMERIC(5,2) DEFAULT 0,
  participation_score INTEGER DEFAULT 0,
  learning_time INTEGER DEFAULT 0,
  last_accessed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS student_learning_records_class_id_idx ON student_learning_records(class_id);
CREATE INDEX IF NOT EXISTS student_learning_records_student_id_idx ON student_learning_records(student_id);

-- ============================================================
-- 用户书架知识库
-- ============================================================

CREATE TABLE IF NOT EXISTS user_bookshelf (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  title VARCHAR(200) NOT NULL,
  author VARCHAR(200),
  file_url VARCHAR(500),
  file_size BIGINT,
  mime_type VARCHAR(100),
  knowledge_dataset VARCHAR(100),
  status VARCHAR(20) DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS user_bookshelf_user_id_idx ON user_bookshelf(user_id);
CREATE INDEX IF NOT EXISTS user_bookshelf_knowledge_dataset_idx ON user_bookshelf(knowledge_dataset);

-- ============================================================
-- 开放麦系统
-- ============================================================

CREATE TABLE IF NOT EXISTS open_mic_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(200) NOT NULL,
  description TEXT,
  topic VARCHAR(200) NOT NULL,
  creator_id UUID NOT NULL REFERENCES users(id),
  creator_role VARCHAR(20) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  settings JSONB DEFAULT '{}',
  tenant_id VARCHAR(50) REFERENCES tenants(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS open_mic_sessions_creator_id_idx ON open_mic_sessions(creator_id);
CREATE INDEX IF NOT EXISTS open_mic_sessions_status_idx ON open_mic_sessions(status);
CREATE INDEX IF NOT EXISTS open_mic_sessions_tenant_id_idx ON open_mic_sessions(tenant_id);

CREATE TABLE IF NOT EXISTS open_mic_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES open_mic_sessions(id) ON DELETE CASCADE,
  name VARCHAR(50) NOT NULL,
  role VARCHAR(20) NOT NULL,
  personality TEXT,
  perspective TEXT,
  avatar_url VARCHAR(500),
  is_ai BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS open_mic_participants_session_id_idx ON open_mic_participants(session_id);

CREATE TABLE IF NOT EXISTS open_mic_dialogues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES open_mic_sessions(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES open_mic_participants(id),
  content TEXT NOT NULL,
  turn_order INTEGER,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS open_mic_dialogues_session_id_idx ON open_mic_dialogues(session_id);

CREATE TABLE IF NOT EXISTS open_mic_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES open_mic_sessions(id) ON DELETE CASCADE,
  main_points TEXT NOT NULL,
  conclusions TEXT,
  action_items JSONB DEFAULT '[]',
  key_takeaways TEXT[],
  tags TEXT[],
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS open_mic_summaries_session_id_idx ON open_mic_summaries(session_id);

CREATE TABLE IF NOT EXISTS open_mic_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES open_mic_sessions(id) ON DELETE CASCADE,
  summary_id UUID REFERENCES open_mic_summaries(id),
  visual_data JSONB,
  chart_type VARCHAR(20) NOT NULL,
  insights JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS open_mic_reports_session_id_idx ON open_mic_reports(session_id);

-- ============================================================
-- 专业建设系统
-- ============================================================

CREATE TABLE IF NOT EXISTS majors (
  id VARCHAR(50) PRIMARY KEY,
  tenant_id VARCHAR(50) NOT NULL REFERENCES tenants(id),
  organization_id VARCHAR(50) REFERENCES organizations(id),
  name VARCHAR(200) NOT NULL,
  code VARCHAR(50),
  description TEXT,
  status VARCHAR(20) DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS majors_tenant_id_idx ON majors(tenant_id);

-- ============================================================
-- 实训系统
-- ============================================================

CREATE TABLE IF NOT EXISTS generation_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type VARCHAR(50) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'queued',
  priority INTEGER DEFAULT 0,
  progress INTEGER DEFAULT 0,
  error_message TEXT,
  result JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS generation_jobs_status_idx ON generation_jobs(status);
CREATE INDEX IF NOT EXISTS generation_jobs_type_idx ON generation_jobs(type);

-- ============================================================
-- 互动课堂表
-- ============================================================

CREATE TABLE IF NOT EXISTS classrooms (
  id VARCHAR(100) PRIMARY KEY,
  tenant_id VARCHAR(50),
  textbook_id VARCHAR(36) REFERENCES textbooks(id) ON DELETE CASCADE,
  chapter_id VARCHAR(36),
  title VARCHAR(200) NOT NULL,
  description TEXT,
  stage JSONB,
  scenes JSONB DEFAULT '[]',
  agents JSONB DEFAULT '[]',
  stage_config JSONB DEFAULT '{}',
  status VARCHAR(20) DEFAULT 'ready',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS classrooms_tenant_id_idx ON classrooms(tenant_id);
CREATE INDEX IF NOT EXISTS classrooms_textbook_id_idx ON classrooms(textbook_id);
CREATE INDEX IF NOT EXISTS classrooms_chapter_id_idx ON classrooms(chapter_id);
CREATE INDEX IF NOT EXISTS classrooms_status_idx ON classrooms(status);

-- ============================================================
-- 练习题表
-- ============================================================

CREATE TABLE IF NOT EXISTS exercises (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(50),
  textbook_id VARCHAR(36) REFERENCES textbooks(id) ON DELETE CASCADE,
  chapter_id VARCHAR(36) REFERENCES chapters(id) ON DELETE CASCADE,
  question_type VARCHAR(20) NOT NULL,
  question TEXT NOT NULL,
  options JSONB,
  answer TEXT NOT NULL,
  explanation TEXT,
  difficulty VARCHAR(20) DEFAULT 'medium',
  knowledge_points JSONB DEFAULT '[]',
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS exercises_tenant_id_idx ON exercises(tenant_id);
CREATE INDEX IF NOT EXISTS exercises_textbook_id_idx ON exercises(textbook_id);
CREATE INDEX IF NOT EXISTS exercises_chapter_id_idx ON exercises(chapter_id);
CREATE INDEX IF NOT EXISTS exercises_type_idx ON exercises(question_type);

-- ============================================================
-- 学生答题记录表
-- ============================================================

CREATE TABLE IF NOT EXISTS student_answers (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(50),
  student_id VARCHAR(36) NOT NULL REFERENCES users(id),
  exercise_id VARCHAR(36) NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  student_answer TEXT NOT NULL,
  is_correct BOOLEAN DEFAULT FALSE,
  score INTEGER DEFAULT 0,
  ai_feedback TEXT,
  detailed_analysis TEXT,
  time_spent INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS student_answers_tenant_id_idx ON student_answers(tenant_id);
CREATE INDEX IF NOT EXISTS student_answers_student_id_idx ON student_answers(student_id);
CREATE INDEX IF NOT EXISTS student_answers_exercise_id_idx ON student_answers(exercise_id);

-- ============================================================
-- 学生笔记表
-- ============================================================

CREATE TABLE IF NOT EXISTS student_notes (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(50),
  student_id VARCHAR(36) NOT NULL REFERENCES users(id),
  textbook_id VARCHAR(36) NOT NULL REFERENCES textbooks(id) ON DELETE CASCADE,
  chapter_id VARCHAR(36) NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  content TEXT,
  note_type VARCHAR(20) NOT NULL DEFAULT 'note',
  selected_text TEXT,
  position_start INTEGER,
  position_end INTEGER,
  highlight_color VARCHAR(20) DEFAULT '#FEF08A',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS student_notes_tenant_id_idx ON student_notes(tenant_id);
CREATE INDEX IF NOT EXISTS student_notes_student_id_idx ON student_notes(student_id);
CREATE INDEX IF NOT EXISTS student_notes_chapter_id_idx ON student_notes(chapter_id);
CREATE INDEX IF NOT EXISTS student_notes_textbook_id_idx ON student_notes(textbook_id);

-- ============================================================
-- 实训场景表
-- ============================================================

CREATE TABLE IF NOT EXISTS training_scenarios (
  id VARCHAR(100) PRIMARY KEY,
  tenant_id VARCHAR(50),
  title VARCHAR(200) NOT NULL,
  description TEXT,
  config JSONB,
  author_id VARCHAR(36) REFERENCES users(id),
  difficulty VARCHAR(20) DEFAULT 'medium',
  status VARCHAR(20) DEFAULT 'draft',
  access_code VARCHAR(10) UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS training_scenarios_tenant_id_idx ON training_scenarios(tenant_id);
CREATE INDEX IF NOT EXISTS training_scenarios_author_id_idx ON training_scenarios(author_id);
CREATE INDEX IF NOT EXISTS training_scenarios_status_idx ON training_scenarios(status);
CREATE INDEX IF NOT EXISTS training_scenarios_access_code_idx ON training_scenarios(access_code);

-- ============================================================
-- 实训会话表
-- ============================================================

CREATE TABLE IF NOT EXISTS training_sessions (
  id VARCHAR(100) PRIMARY KEY,
  scenario_id VARCHAR(100) NOT NULL REFERENCES training_scenarios(id) ON DELETE CASCADE,
  student_id VARCHAR(36) NOT NULL REFERENCES users(id),
  tenant_id VARCHAR(50),
  current_task_index INTEGER DEFAULT 0,
  current_dialogue_id VARCHAR(50),
  dialogues JSONB DEFAULT '[]',
  task_states JSONB DEFAULT '{}',
  state VARCHAR(20) DEFAULT 'in_progress',
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS training_sessions_scenario_id_idx ON training_sessions(scenario_id);
CREATE INDEX IF NOT EXISTS training_sessions_student_id_idx ON training_sessions(student_id);
CREATE INDEX IF NOT EXISTS training_sessions_tenant_id_idx ON training_sessions(tenant_id);

-- ============================================================
-- 实训海报表
-- ============================================================

CREATE TABLE IF NOT EXISTS training_posters (
  id VARCHAR(100) PRIMARY KEY,
  scenario_id VARCHAR(100) NOT NULL REFERENCES training_scenarios(id) ON DELETE CASCADE,
  student_id VARCHAR(36),
  image_url VARCHAR(500),
  thumbnail_url VARCHAR(500),
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS training_posters_scenario_id_idx ON training_posters(scenario_id);

-- ============================================================
-- 实训评分表
-- ============================================================

CREATE TABLE IF NOT EXISTS training_ratings (
  id VARCHAR(100) PRIMARY KEY,
  session_id VARCHAR(100) NOT NULL REFERENCES training_sessions(id) ON DELETE CASCADE,
  student_id VARCHAR(36) NOT NULL REFERENCES users(id),
  tenant_id VARCHAR(50),
  scenario_id VARCHAR(100),
  overall_score INTEGER,
  feedback TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS training_ratings_session_id_idx ON training_ratings(session_id);
CREATE INDEX IF NOT EXISTS training_ratings_student_id_idx ON training_ratings(student_id);

-- ============================================================
-- 实训广场表
-- ============================================================

CREATE TABLE IF NOT EXISTS training_squares (
  id VARCHAR(100) PRIMARY KEY,
  scenario_id VARCHAR(100) NOT NULL REFERENCES training_scenarios(id) ON DELETE CASCADE,
  creator_id VARCHAR(36) NOT NULL REFERENCES users(id),
  tenant_id VARCHAR(50),
  title VARCHAR(200) NOT NULL,
  description TEXT,
  tags JSONB DEFAULT '[]',
  view_count INTEGER DEFAULT 0,
  like_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS training_squares_scenario_id_idx ON training_squares(scenario_id);
CREATE INDEX IF NOT EXISTS training_squares_creator_id_idx ON training_squares(creator_id);

-- ============================================================
-- 实训收藏表
-- ============================================================

CREATE TABLE IF NOT EXISTS training_favorites (
  id VARCHAR(100) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id),
  scenario_id VARCHAR(100) NOT NULL REFERENCES training_scenarios(id) ON DELETE CASCADE,
  tenant_id VARCHAR(50),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, scenario_id)
);

CREATE INDEX IF NOT EXISTS training_favorites_user_id_idx ON training_favorites(user_id);
CREATE INDEX IF NOT EXISTS training_favorites_scenario_id_idx ON training_favorites(scenario_id);

-- ============================================================
-- 学生能力画像表
-- ============================================================

CREATE TABLE IF NOT EXISTS student_capability_profiles (
  id VARCHAR(100) PRIMARY KEY,
  student_id VARCHAR(36) NOT NULL REFERENCES users(id),
  tenant_id VARCHAR(50),
  overall_score INTEGER,
  dimensions JSONB DEFAULT '{}',
  last_updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS student_capability_profiles_student_id_idx ON student_capability_profiles(student_id);

-- ============================================================
-- 能力评估记录表
-- ============================================================

CREATE TABLE IF NOT EXISTS capability_evaluation_records (
  id VARCHAR(100) PRIMARY KEY,
  student_id VARCHAR(36) NOT NULL REFERENCES users(id),
  scenario_id VARCHAR(100),
  session_id VARCHAR(100),
  tenant_id VARCHAR(50),
  evaluation_type VARCHAR(20),
  overall_score INTEGER,
  dimension_scores JSONB DEFAULT '{}',
  strengths JSONB DEFAULT '[]',
  improvements JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS capability_evaluation_records_student_id_idx ON capability_evaluation_records(student_id);
CREATE INDEX IF NOT EXISTS capability_evaluation_records_scenario_id_idx ON capability_evaluation_records(scenario_id);

-- ============================================================
-- 导师会话历史表
-- ============================================================

CREATE TABLE IF NOT EXISTS mentor_session_history (
  id VARCHAR(100) PRIMARY KEY,
  student_id VARCHAR(36) NOT NULL REFERENCES users(id),
  tenant_id VARCHAR(50),
  session_start TIMESTAMPTZ DEFAULT NOW(),
  session_end TIMESTAMPTZ,
  message_count INTEGER DEFAULT 0,
  summary TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS mentor_session_history_student_id_idx ON mentor_session_history(student_id);

-- ============================================================
-- 通知表
-- ============================================================

CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(100) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id),
  tenant_id VARCHAR(50),
  type VARCHAR(20) NOT NULL,
  title VARCHAR(200) NOT NULL,
  content TEXT,
  data JSONB DEFAULT '{}',
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS notifications_user_id_idx ON notifications(user_id);
CREATE INDEX IF NOT EXISTS notifications_tenant_id_idx ON notifications(tenant_id);
CREATE INDEX IF NOT EXISTS notifications_is_read_idx ON notifications(is_read);

-- ============================================================
-- 用户审核日志表
-- ============================================================

CREATE TABLE IF NOT EXISTS user_audit_logs (
  id VARCHAR(50) PRIMARY KEY,
  tenant_id VARCHAR(50) NOT NULL,
  user_id VARCHAR(50) NOT NULL,
  action VARCHAR(20) NOT NULL,
  from_status VARCHAR(20),
  to_status VARCHAR(20) NOT NULL,
  operator_id VARCHAR(50),
  operator_name VARCHAR(50),
  reason TEXT,
  remark TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS user_audit_logs_tenant_id_idx ON user_audit_logs(tenant_id);
CREATE INDEX IF NOT EXISTS user_audit_logs_user_id_idx ON user_audit_logs(user_id);
CREATE INDEX IF NOT EXISTS user_audit_logs_action_idx ON user_audit_logs(action);

-- ============================================================
-- 用户会话表
-- ============================================================

CREATE TABLE IF NOT EXISTS user_sessions (
  id VARCHAR(50) PRIMARY KEY,
  user_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50),
  access_token VARCHAR(500) NOT NULL,
  refresh_token VARCHAR(500),
  device_info JSONB,
  expires_at TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS user_sessions_user_id_idx ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS user_sessions_tenant_id_idx ON user_sessions(tenant_id);
CREATE INDEX IF NOT EXISTS user_sessions_access_token_idx ON user_sessions(access_token);
CREATE INDEX IF NOT EXISTS user_sessions_expires_at_idx ON user_sessions(expires_at);

-- ============================================================
-- 权限表
-- ============================================================

CREATE TABLE IF NOT EXISTS permissions (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  code VARCHAR(50) NOT NULL UNIQUE,
  description TEXT,
  module VARCHAR(50),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 角色权限关联表
-- ============================================================

CREATE TABLE IF NOT EXISTS role_permissions (
  id VARCHAR(50) PRIMARY KEY,
  role_id VARCHAR(50) NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id VARCHAR(50) NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(role_id, permission_id)
);

CREATE INDEX IF NOT EXISTS role_permissions_role_id_idx ON role_permissions(role_id);
CREATE INDEX IF NOT EXISTS role_permissions_permission_id_idx ON role_permissions(permission_id);

-- ============================================================
-- 操作日志表
-- ============================================================

CREATE TABLE IF NOT EXISTS operation_logs (
  id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(50),
  user_id VARCHAR(50),
  action VARCHAR(50) NOT NULL,
  resource_type VARCHAR(50),
  resource_id VARCHAR(50),
  details JSONB DEFAULT '{}',
  ip_address VARCHAR(50),
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS operation_logs_tenant_id_idx ON operation_logs(tenant_id);
CREATE INDEX IF NOT EXISTS operation_logs_user_id_idx ON operation_logs(user_id);
CREATE INDEX IF NOT EXISTS operation_logs_action_idx ON operation_logs(action);

-- ============================================================
-- OBE 工程认证专业建设系统表
-- ============================================================

CREATE TABLE IF NOT EXISTS major_managers (
  id VARCHAR(50) PRIMARY KEY,
  major_id VARCHAR(50) NOT NULL,
  user_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  role_type VARCHAR(20) DEFAULT 'manager',
  permissions TEXT[],
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(major_id, user_id)
);

CREATE TABLE IF NOT EXISTS training_goals (
  id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid(),
  major_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  content TEXT NOT NULL,
  version VARCHAR(20),
  is_active BOOLEAN DEFAULT TRUE,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS graduate_requirements (
  id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid(),
  major_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  category VARCHAR(50) NOT NULL,
  content TEXT NOT NULL,
  min_credits NUMERIC(5,1),
  is_active BOOLEAN DEFAULT TRUE,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS indicators (
  id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid(),
  major_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  weight NUMERIC(5,2) DEFAULT 0,
  target_value VARCHAR(100),
  is_active BOOLEAN DEFAULT TRUE,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS courses (
  id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid(),
  major_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  organization_id VARCHAR(50),
  code VARCHAR(32) UNIQUE,
  name VARCHAR(100) NOT NULL,
  credits NUMERIC(5,1),
  hours INTEGER,
  description TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS course_objectives (
  id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  content TEXT NOT NULL,
  bloom_level VARCHAR(20),
  is_active BOOLEAN DEFAULT TRUE,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS course_prerequisites (
  id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id VARCHAR(50) NOT NULL,
  prerequisite_course_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS goal_gr_mappings (
  id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id VARCHAR(50) NOT NULL,
  requirement_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS course_indicator_supports (
  id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id VARCHAR(50) NOT NULL,
  indicator_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  strength_level VARCHAR(20),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS teaching_chapters (
  id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  title VARCHAR(200) NOT NULL,
  order_index INTEGER DEFAULT 0,
  hours INTEGER,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS assessment_methods (
  id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  type VARCHAR(50) NOT NULL,
  weight NUMERIC(5,2) DEFAULT 0,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS course_syllabi (
  id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  version VARCHAR(20),
  syllabus_content TEXT,
  attachments JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS achievement_records (
  id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid(),
  indicator_id VARCHAR(50) NOT NULL,
  student_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  academic_year VARCHAR(20),
  semester VARCHAR(20),
  achievement_value NUMERIC(10,2),
  evidence JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS improvement_measures (
  id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid(),
  indicator_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  academic_year VARCHAR(20),
  description TEXT NOT NULL,
  responsible_person VARCHAR(100),
  deadline TIMESTAMPTZ,
  status VARCHAR(20) DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS version_histories (
  id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type VARCHAR(50) NOT NULL,
  target_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  version VARCHAR(20) NOT NULL,
  change_summary TEXT,
  changes JSONB DEFAULT '{}',
  operator_id VARCHAR(50),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS job_capability_mappings (
  id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id VARCHAR(50) NOT NULL,
  capability_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  importance_level VARCHAR(20),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 知识图谱系统表
-- ============================================================

CREATE TABLE IF NOT EXISTS knowledge_entities (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  type VARCHAR(20) NOT NULL,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  parent_id VARCHAR(36),
  tags JSONB DEFAULT '[]',
  level INTEGER,
  importance INTEGER,
  metadata JSONB DEFAULT '{}',
  source VARCHAR(20) DEFAULT 'manual',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS knowledge_entities_type_idx ON knowledge_entities(type);
CREATE INDEX IF NOT EXISTS knowledge_entities_parent_id_idx ON knowledge_entities(parent_id);

CREATE TABLE IF NOT EXISTS knowledge_relations (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id VARCHAR(36) NOT NULL REFERENCES knowledge_entities(id) ON DELETE CASCADE,
  target_id VARCHAR(36) NOT NULL REFERENCES knowledge_entities(id) ON DELETE CASCADE,
  relation_type VARCHAR(50) NOT NULL,
  strength NUMERIC(5,2) DEFAULT 1.0,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS knowledge_relations_source_id_idx ON knowledge_relations(source_id);
CREATE INDEX IF NOT EXISTS knowledge_relations_target_id_idx ON knowledge_relations(target_id);
CREATE INDEX IF NOT EXISTS knowledge_relations_type_idx ON knowledge_relations(relation_type);

CREATE TABLE IF NOT EXISTS entity_textbooks (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id VARCHAR(36) NOT NULL REFERENCES knowledge_entities(id) ON DELETE CASCADE,
  textbook_id VARCHAR(36) NOT NULL REFERENCES textbooks(id) ON DELETE CASCADE,
  relevance NUMERIC(5,2) DEFAULT 1.0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(entity_id, textbook_id)
);

CREATE TABLE IF NOT EXISTS entity_chapters (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id VARCHAR(36) NOT NULL REFERENCES knowledge_entities(id) ON DELETE CASCADE,
  chapter_id VARCHAR(36) NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  relevance NUMERIC(5,2) DEFAULT 1.0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(entity_id, chapter_id)
);

CREATE TABLE IF NOT EXISTS entity_scenarios (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id VARCHAR(36) NOT NULL REFERENCES knowledge_entities(id) ON DELETE CASCADE,
  scenario_id VARCHAR(100) NOT NULL REFERENCES training_scenarios(id) ON DELETE CASCADE,
  relevance NUMERIC(5,2) DEFAULT 1.0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(entity_id, scenario_id)
);

CREATE TABLE IF NOT EXISTS npc_knowledge_configs (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_id VARCHAR(100) NOT NULL REFERENCES training_scenarios(id) ON DELETE CASCADE,
  character_id VARCHAR(50) NOT NULL,
  entity_ids JSONB DEFAULT '[]',
  expertise_areas JSONB DEFAULT '[]',
  restrictions JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS npc_knowledge_configs_scenario_id_idx ON npc_knowledge_configs(scenario_id);

CREATE TABLE IF NOT EXISTS character_relations (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_id VARCHAR(100) NOT NULL REFERENCES training_scenarios(id) ON DELETE CASCADE,
  character_id_1 VARCHAR(50) NOT NULL,
  character_id_2 VARCHAR(50) NOT NULL,
  relation_type VARCHAR(50) NOT NULL,
  strength NUMERIC(5,2) DEFAULT 1.0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS character_relations_scenario_id_idx ON character_relations(scenario_id);

CREATE TABLE IF NOT EXISTS knowledge_graph_cache (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  cache_key VARCHAR(200) NOT NULL UNIQUE,
  graph_data JSONB NOT NULL,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 初始化完成
-- ============================================================

-- 插入系统角色（初始化数据）
INSERT INTO roles (id, tenant_id, name, code, description, level)
VALUES
  ('role_platform_admin', NULL, '平台超级管理员', 'platform_admin', '平台最高权限管理员，可管理所有租户', 1),
  ('role_tenant_admin', NULL, '学校管理员', 'tenant_admin', '租户（学校）管理员，管理本校所有事务', 100),
  ('role_college_admin', NULL, '学院管理员', 'college_admin', '学院级管理员，管理本院事务', 200),
  ('role_major_admin', NULL, '专业负责人', 'major_admin', '专业级管理员，管理本专业事务', 300),
  ('role_teacher', NULL, '教师', 'teacher', '教师，管理自己的课程和学生', 500),
  ('role_student', NULL, '学生', 'student', '学生，查看和参与学习', 1000)
ON CONFLICT (id) DO NOTHING;

-- 插入健康检查数据
INSERT INTO health_check (updated_at) VALUES (NOW()) ON CONFLICT DO NOTHING;

-- 注释说明
COMMENT ON TABLE tenants IS '租户表';
COMMENT ON TABLE organizations IS '组织架构表';
COMMENT ON TABLE user_accounts IS '用户账号表';
COMMENT ON TABLE textbooks IS '教材表';
COMMENT ON TABLE chapters IS '章节表';
COMMENT ON TABLE assignments IS '作业表';
COMMENT ON TABLE teaching_classes IS '班级表';
COMMENT ON TABLE open_mic_sessions IS '开放麦会话表';
